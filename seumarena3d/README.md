# SeumArena 3D (프로토타입)

SeumArena 를 1인칭 3D 로 다시 만든 프로토타입 (three.js). 캐릭터는 원본처럼 납작한 스틱맨, 맵은 원본의 큰 맵(최대 69×47)을 큐브(벽돌·돌판 픽셀 텍스처)로 세웠다. 1인칭 손·무기, 조준점과 맞힘 표시, 맞은 방향 표시, 미니맵, 조명·그림자·블룸·큐브 파편·히트스톱·슬로모션.

- 실행: `python3 -m http.server` 후 `index.html` (ES 모듈이라 파일로 바로 열면 안 됨)
- 조작: 화면을 클릭하면 마우스가 잠기고 둘러볼 수 있다. WASD 이동(보는 방향 기준) · 왼쪽 클릭 공격 · 아래를 볼수록 가까이 던지고 내려찍음 · Shift/Q 대쉬 · F·E 스킬 · R/Space/오른쪽 클릭 궁극기 · M 소리 · Esc 일시정지. 폰은 왼쪽 이동 스틱, 오른쪽을 끌어서 둘러보기, 공격·스킬 버튼.
- 내용: 캐릭터 4명(기사·마법사·궁수·폭발광, 숫자는 원본 공략집 2026-12-15 기준), 캐릭터마다 스킬 3개 중 2개 고르기, 궁극기, 각성. 모드 팀 아웃(5대5, 15킬, 3분, 연장전)과 듀얼(1대1, 3판 2선승). 원본 큰 맵 10개(덤불 숨기, 물·용암, 얼음, 속도·치유 패드, 용암 분출).
- 구조: `src/sim.js`(규칙, three.js 없이 Node 에서 돈다) `heroes.js` `ai.js` `maps.js` `audio.js`(WebAudio 합성음) `render/stick.js`(납작한 스틱맨, 카메라를 향함) `render/world3d.js` `render/fx.js` `main.js`(화면·입력·HUD·카메라)
- 시험: `node tools/sim_test.mjs 24` 봇끼리 경기. 주소에 `?play&auto` 를 붙이면 바로 시작하고 내 캐릭터도 봇이 움직인다.
- three.js r187 (MIT, `vendor/LICENSE-three.txt`) 에 후처리(블룸)·RoomEnvironment 를 묶은 한 파일.
