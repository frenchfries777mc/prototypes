# Gemini 중계 서버 (선택)

게임이 모든 플레이어에게 "제공 무료 AI"로 내 Gemini 키를 쓰게 하려면, **키를 게임 파일에 넣지 말고** 이 Worker 뒤에 숨깁니다.
`althist.html`은 누구나 열어 볼 수 있고 깃에도 남기 때문에, 거기에 키를 넣으면 공개되어 한도를 남이 다 쓰게 됩니다.

## 배포 (사용자님이 직접, 키는 채팅에 붙여넣지 마세요)
```bash
cd worker
npx wrangler login
npx wrangler secret put GEMINI_KEYS     # 입력 프롬프트에 Gemini API 키를 붙여넣기(화면에 안 보임). 여러 개면 쉼표로 이어서
npx wrangler deploy                     # 끝나면 https://althist-gemini-proxy.<이름>.workers.dev 가 나옵니다
```
## 게임에 연결
`src/llm/house.ts` 의 `HOUSE_AI_URL` 에 그 주소 + `/v1` 을 적고 `npm run build:single` 합니다
(예: `https://althist-gemini-proxy.<이름>.workers.dev/v1`). 비워 두면 이 서비스는 자동 분배에서 빠집니다.

## 안전 장치
모델 고정(기본 gemini-flash-latest, Cloudflare 변수 `GEMINI_MODEL` 로 변경 가능), 요청 6만 자·출력 6,000토큰 한도, IP당 분당 6번. 한도를 넘으면 429 를 돌려줘서 게임이 다른 무료 서비스로 넘어갑니다.
Gemini 쪽 사용량·한도는 Google AI Studio 에서 확인하고, 유료 결제를 연결한 키는 쓰지 마세요(무료 한도 키 권장). 키가 의심스러우면 AI Studio 에서 폐기하고 `wrangler secret put` 으로 교체합니다.
참고: 이 서버를 거치는 모든 플레이어의 명령 내용이 서버를 지나갑니다. 로그를 켜지 않으면 저장하지 않지만, 게임 안에 "제공 서버로 전송됩니다" 안내를 넣어 두었습니다.

## 키가 여러 개일 때
비밀값 `GEMINI_KEYS` 에 키를 쉼표(또는 줄바꿈)로 이어서 넣습니다(`GEMINI_KEY` 하나만 넣어도 동작). 요청마다 무작위 키부터 시도하고, 한도 초과(429)나 키 오류(401/403)가 난 키는 건너뛰고 다음 키로 갑니다(최대 4개). 모두 막히면 429 를 돌려줘 게임이 다른 무료 서비스로 넘어갑니다.
※ Google AI Studio 약관은 한도를 피하려고 여러 계정·프로젝트를 만드는 것을 금지합니다. 한 사람의 키를 교체·백업용으로 여러 개 두는 정도로만 쓰세요.
