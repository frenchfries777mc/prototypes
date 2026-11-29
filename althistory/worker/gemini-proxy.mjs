// Gemini 중계 서버(Cloudflare Worker). 게임이 "제공 무료 AI"로 부르는 곳이다.
// 키(GEMINI_KEYS, 여러 개면 쉼표나 줄바꿈으로 구분. 하나면 GEMINI_KEY 도 됨)는 Worker 의 비밀값으로만 있고 게임 파일·코드·깃 어디에도 없다. 배포 방법은 worker/README.md.
// 하는 일: OpenAI 호환 요청을 받아 ① 모델을 고정하고 ② 크기·출력 한도를 걸고 ③ IP당 호출 수를 제한한 뒤 Gemini 에 대신 보낸다.

const UPSTREAM = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const MODEL = 'gemini-flash-latest'; // 최신 flash 별칭. 모델이 막히면 Cloudflare 변수 GEMINI_MODEL(예: gemini-3.8-flash)로 코드 수정 없이 바꾼다
const MAX_BODY_CHARS = 60_000;      // 요청 본문 한도(게임의 가장 긴 프롬프트보다 넉넉하게)
const MAX_OUT_TOKENS = 6000;        // 출력 한도
const MAX_TRIES = 4;                // 키가 여러 개일 때 한 요청에서 시도할 키 수의 상한
const keysOf = (env) => String(env.GEMINI_KEYS ?? env.GEMINI_KEY ?? '').split(/[\s,]+/).filter(Boolean);
const ALLOWED_FIELDS = ['messages', 'temperature', 'response_format', 'max_tokens', 'max_completion_tokens'];

const cors = (origin, env) => {
  const allow = (env.ALLOWED_ORIGINS ?? '*').split(',').map((s) => s.trim());
  const ok = allow.includes('*') || (origin && allow.includes(origin));
  return { 'Access-Control-Allow-Origin': ok ? (allow.includes('*') ? '*' : origin) : 'null', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
};
const json = (status, body, headers, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers, ...extra } });

export default {
  async fetch(req, env) {
    const h = cors(req.headers.get('Origin'), env);
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (req.method !== 'POST' || !url.pathname.endsWith('/chat/completions')) return json(404, { error: { message: 'not found' } }, h);
    const keys = keysOf(env);
    if (!keys.length) return json(500, { error: { message: '서버에 키가 설정되지 않았습니다(GEMINI_KEYS).' } }, h);
    // IP당 호출 제한(wrangler.toml 의 ratelimit 바인딩). 걸리면 게임이 알아서 다른 무료 서비스로 넘어간다.
    if (env.LIMITER) {
      const ip = req.headers.get('CF-Connecting-IP') ?? 'anon';
      const { success } = await env.LIMITER.limit({ key: ip });
      if (!success) return json(429, { error: { message: 'Rate limit: too many requests. Retry after 30s' } }, h, { 'Retry-After': '30' });
    }
    const text = await req.text();
    if (text.length > MAX_BODY_CHARS) return json(413, { error: { message: `Prompt too long: ${MAX_BODY_CHARS} characters max` } }, h);
    let body; try { body = JSON.parse(text); } catch { return json(400, { error: { message: 'invalid json' } }, h); }
    if (!Array.isArray(body.messages) || !body.messages.length) return json(400, { error: { message: 'messages required' } }, h);
    const clean = Object.fromEntries(Object.entries(body).filter(([k]) => ALLOWED_FIELDS.includes(k)));
    clean.model = env.GEMINI_MODEL || MODEL;                              // 클라이언트가 모델을 못 고른다(비싼 모델 방지)
    clean.max_tokens = Math.min(Number(clean.max_tokens ?? clean.max_completion_tokens ?? MAX_OUT_TOKENS) || MAX_OUT_TOKENS, MAX_OUT_TOKENS);
    delete clean.max_completion_tokens;
    // 키를 무작위 위치부터 돌려 가며 시도한다: 한도 초과(429)나 키 오류(401/403)가 난 키는 건너뛰고 다음 키로 간다.
    const start = Math.floor(Math.random() * keys.length);
    let last = null;
    for (let n = 0; n < Math.min(keys.length, MAX_TRIES); n++) {
      const key = keys[(start + n) % keys.length];
      const up = await fetch(UPSTREAM, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify(clean) });
      const out = await up.text();
      if (up.status === 429 || up.status === 401 || up.status === 403) { last = { status: up.status, retry: up.headers.get('Retry-After') }; continue; }
      return new Response(out, { status: up.status, headers: { 'Content-Type': up.headers.get('Content-Type') ?? 'application/json', ...h } });
    }
    // 모든 키가 막혔다. 한도 초과면 429 로 알려 게임이 다른 무료 서비스로 넘어가게 하고, 키 오류면 내용을 숨긴 502.
    if (last.status === 429) return json(429, { error: { message: 'Rate limit: free quota exhausted. Retry after 60s' } }, h, { 'Retry-After': last.retry ?? '60' });
    return json(502, { error: { message: '제공 서버의 Gemini 설정에 문제가 있습니다.' } }, h);
  },
};
