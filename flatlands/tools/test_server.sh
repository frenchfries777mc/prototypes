#!/bin/bash
# 공식 마인크래프트 서버로 데이터 팩을 실제로 돌려 월드를 만들고, 결과를 tools/check_world.py 로 분석한다.
#
#   ACCEPT_EULA=true tools/test_server.sh <server.jar> <데이터 팩 zip> [시드=12345] [작업 폴더]
#
#   - server.jar : Mojang 공식 1.21.1 서버(Java 21 필요). 이 스크립트는 받아 주지 않는다.
#   - ACCEPT_EULA=true : https://aka.ms/MinecraftEULA 에 동의한다는 뜻이다. 동의는 직접 해야 하므로 지정하지 않으면 실행하지 않는다.
#   - 서버는 127.0.0.1 에서 오프라인 모드로만 뜨고, 월드를 만든 뒤 스스로 종료한다.
#   - BOXES 환경변수로 생성 범위(forceload 구역, 한 구역 256×256블록)를 바꿀 수 있다. 기본은 2구역(512×256블록).
#   - 월드 유형은 LEVEL_TYPE(기본 flatlands:flatlands; BoP 팩은 서버에 BoP 가 없어 이 방식으로는 검사할 수 없다)
set -u
JAR=${1:-}; ZIP=${2:-}; SEED=${3:-12345}; WORK=${4:-$(mktemp -d)}
[ -f "$JAR" ] && [ -f "$ZIP" ] || { sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }
[ "${ACCEPT_EULA:-}" = "true" ] || { echo "Mojang EULA 에 동의하려면 ACCEPT_EULA=true 를 지정하세요: https://aka.ms/MinecraftEULA"; exit 2; }
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$WORK/world/datapacks"; cp "$JAR" "$WORK/server.jar"; cp "$ZIP" "$WORK/world/datapacks/pack.zip"
printf 'eula=true\n' > "$WORK/eula.txt"
cat > "$WORK/server.properties" <<EOF
online-mode=false
server-ip=127.0.0.1
server-port=$((25600 + RANDOM % 300))
level-type=${LEVEL_TYPE:-flatlands:flatlands}
level-seed=$SEED
initial-enabled-packs=vanilla,file/pack.zip
spawn-protection=0
view-distance=4
simulation-distance=4
max-players=1
max-tick-time=-1
sync-chunk-writes=false
EOF
case "${BOXES:-2}" in
  1) BOXLIST=("-128 -128 127 127");;
  2) BOXLIST=("-128 -128 127 127" "128 -128 383 127");;
  *) BOXLIST=("-128 -128 127 127" "128 -128 383 127" "-128 128 127 383" "128 128 383 383");;
esac
cd "$WORK" || exit 1
rm -f server.fifo; mkfifo server.fifo
java -Xmx2g -jar server.jar nogui < server.fifo > server.log 2>&1 &
JP=$!; exec 3>server.fifo
for i in $(seq 1 240); do grep -q 'Done (' server.log 2>/dev/null && break; kill -0 $JP 2>/dev/null || break; sleep 1; done
if ! grep -q 'Done (' server.log; then echo "서버가 시작되지 않았습니다. $WORK/server.log 를 확인하세요."; tail -20 server.log; exit 1; fi
for b in "${BOXLIST[@]}"; do echo "forceload add $b" >&3; sleep 1; done
last=0; stable=0
for i in $(seq 1 300); do sz=$(stat -c %s server.log); if [ "$sz" = "$last" ]; then stable=$((stable+1)); else stable=0; fi; last=$sz; [ $stable -ge 12 ] && break; sleep 2; done
echo "save-all flush" >&3; sleep 8; echo "stop" >&3; wait $JP
echo "== 서버 로그 요약 ($WORK/server.log): ERROR/예외 $(grep -cE 'ERROR|Exception' server.log)건, 엔진 경고(오프라인 안내·부하 메시지 제외) $(grep 'WARN' server.log | grep -vcE 'OFFLINE|authenticate|online-mode|internet|hackers|keep up')건"
python3 -I "$HERE/check_world.py" "$WORK/world"
