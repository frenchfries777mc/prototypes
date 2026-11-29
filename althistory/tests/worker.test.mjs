// Gemini 중계 Worker 단위 테스트(네트워크·실제 키 없이): 모델 고정, 한도, 키 비노출, 429 전달, CORS
import worker from '../worker/gemini-proxy.mjs';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const realFetch = globalThis.fetch; let sent = null, upStatus = 200;
globalThis.fetch = async (u, init) => { sent = { u, init, body: JSON.parse(init.body) }; return new Response(JSON.stringify(upStatus === 200 ? { choices: [{ message: { content: '{}' } }] } : { error: { message: 'quota' } }), { status: upStatus, headers: { 'Content-Type': 'application/json' } }); };
const mkReq = (body, o = {}) => new Request('https://w.test/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://x.test' }, body: typeof body === 'string' ? body : JSON.stringify(body), ...o });
const env = { GEMINI_KEY: 'SECRET-KEY-VALUE' };
let r = await worker.fetch(mkReq({ model: 'gemini-2.5-pro', messages: [{ role: 'user', content: 'hi' }], max_tokens: 999999, tools: [{ x: 1 }], stream: true }), env);
ok(r.status === 200 && sent.body.model === 'gemini-2.5-flash' && sent.body.max_tokens === 6000 && !('tools' in sent.body) && !('stream' in sent.body), `모델 고정·출력 한도·허용 필드만 전달 (model=${sent.body.model}, max_tokens=${sent.body.max_tokens})`);
ok(sent.init.headers.Authorization === 'Bearer SECRET-KEY-VALUE' && !(await r.clone().text()).includes('SECRET-KEY-VALUE') && r.headers.get('Access-Control-Allow-Origin') === '*', '키는 Gemini 로만 나가고 응답에는 없음, CORS 허용');
r = await worker.fetch(mkReq({ messages: [{ role: 'user', content: 'x'.repeat(61000) }] }), env); ok(r.status === 413 && /Prompt too long/.test(await r.text()), '요청이 너무 길면 413(게임이 프롬프트를 줄여 다시 보냄)');
upStatus = 429; r = await worker.fetch(mkReq({ messages: [{ role: 'user', content: 'a' }] }), env); ok(r.status === 429, 'Gemini 한도(429)는 그대로 전달해 게임이 다른 서비스로 넘어가게 함'); upStatus = 401;
r = await worker.fetch(mkReq({ messages: [{ role: 'user', content: 'a' }] }), env); const t401 = await r.text(); ok(r.status === 502 && !t401.includes('SECRET'), '키가 틀려도 502로 바꾸고 내용 숨김'); upStatus = 200;
r = await worker.fetch(mkReq({ messages: [{ role: 'user', content: 'a' }] }), { GEMINI_KEY: 'k', LIMITER: { limit: async () => ({ success: false }) } }); ok(r.status === 429 && r.headers.get('Retry-After') === '30', 'IP 호출 제한에 걸리면 429 + Retry-After');
r = await worker.fetch(mkReq({ messages: [] }), env); ok(r.status === 400, '메시지가 없으면 400');
r = await worker.fetch(mkReq({ messages: [{ role: 'user', content: 'a' }] }), {}); ok(r.status === 500, '서버에 키가 없으면 500');
r = await worker.fetch(new Request('https://w.test/v1/chat/completions', { method: 'OPTIONS', headers: { Origin: 'https://x.test' } }), env); ok(r.status === 204, 'CORS 사전 요청(OPTIONS) 처리');
r = await worker.fetch(new Request('https://w.test/other', { method: 'POST', body: '{}' }), env); ok(r.status === 404, '다른 경로는 404');
globalThis.fetch = realFetch; console.log(fail ? `\n실패 ${fail}건` : '\n모두 통과'); process.exit(fail ? 1 : 0);
