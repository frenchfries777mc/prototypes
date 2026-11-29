/**
 * "제공 무료 AI"(Gemini 중계 서버) 주소. worker/README.md 대로 Worker 를 배포한 뒤 그 주소 + /v1 을 적고 다시 빌드한다.
 * 예: 'https://althist-gemini-proxy.내이름.workers.dev/v1'
 * 비워 두면 이 서비스는 무료 자동 분배에서 빠진다. ※ API 키는 절대 여기에 적지 않는다(Worker 비밀값으로만 둔다).
 */
export const HOUSE_AI_URL = 'https://althist-gemini-proxy.frenchfries777mc.workers.dev/v1';
