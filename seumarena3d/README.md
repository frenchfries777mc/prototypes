# SeumArena 3D (프로토타입)

SeumArena 를 three.js 3D 로 옮긴 프로토타입. 캐릭터는 원본처럼 납작한 스틱맨, 맵은 큐브(벽돌·돌판 픽셀 텍스처)로 만들고, 고퀄 느낌은 조명·그림자·블룸·큐브 파편 이펙트·화면 흔들림·히트스톱·슬로모션으로 낸다.

- 실행: `python3 -m http.server` 후 `index.html` (ES 모듈이라 파일로 바로 열면 안 됨)
- 조작: WASD 이동 · 마우스 조준 · 왼쪽 클릭 공격 · Shift/Q 대쉬 · F·E 스킬 · R/Space/오른쪽 클릭 궁극기 · M 소리 · Esc 일시정지. 폰은 왼쪽 이동 스틱, 오른쪽 조준 스틱(떼면 발사, 톡 치면 자동 조준)과 버튼.
- 내용: 캐릭터 4명(기사·마법사·궁수·폭발광, 숫자는 원본 공략집 2026-12-15 기준), 캐릭터마다 스킬 3개 중 2개 고르기, 궁극기, 각성. 모드 팀 아웃(3대3, 10킬, 2분 30초, 연장전)과 듀얼(1대1, 3판 2선승). 원본 작은 맵 5개(덤불 숨기, 물·용암, 얼음, 속도·치유 패드, 용암 분출).
- 구조: `src/sim.js`(규칙, three.js 없이 Node 에서 돈다) `heroes.js` `ai.js` `maps.js` `audio.js`(WebAudio 합성음) `render/stick.js` `render/world3d.js` `render/fx.js` `main.js`(화면·입력·HUD·카메라)
- 시험: `node tools/sim_test.mjs 24` 봇끼리 경기. 주소에 `?play&auto` 를 붙이면 바로 시작하고 내 캐릭터도 봇이 움직인다.
- three.js r187 (MIT, `vendor/LICENSE-three.txt`) 에 후처리(블룸)·RoomEnvironment 를 묶은 한 파일.
