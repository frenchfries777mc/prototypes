// 신문 화면, 난이도, 명령(군대+일반) 통합 UI 검사
const { chromium } = require('playwright');
let URL = process.env.URL || 'file://' + require('path').resolve(__dirname, '../althist.html');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
(async () => {
  const srv = process.env.URL ? null : await require('./_serve.cjs')(); if (srv) URL = srv.url; // file:// 대신 로컬 HTTP(헤드리스 file:// 저장소 소실 회피)
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 900 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(() => { try { if (!localStorage.getItem('althist-config-v1')) localStorage.setItem('althist-config-v1', JSON.stringify({ provider: 'gemini', geminiKey: 'K', geminiModel: 'gemini-flash-latest' })); } catch (e) { /* 무시 */ } });
  let adj = null, reqs = [];
  await page.route('https://generativelanguage.googleapis.com/**', (r) => { reqs.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(adj) }] } }] }) }); });
  const mk = (o) => ({ interpretation: '한국이 일본과 협정을 추진한다', feasibility: 100, reasoning: '양국 관계가 나쁘지 않다',
    if_success: { narrative: '서울과 도쿄는 반도체 소재와 물류, 해상 안보에 관한 포괄 협력 협정에 서명했다. 양국 기업의 투자가 늘고 무역이 활기를 띠었다.', headlines: ['한일 포괄 협력 협정 체결', '소재 수출 규제 해제'],
      relation_changes: [{ a: 'KOR', b: 'JPN', delta: 12 }], stat_changes: [{ country: 'KOR', stat: 'economy', delta: 4 }, { country: 'KOR', stat: 'influence', delta: 3 }, { country: 'KOR', stat: 'stability', delta: -2 }] },
    if_failure: { narrative: '협상은 결렬되었다.', headlines: ['협상 결렬'] },
    world_events: { narrative: '북한이 동해상으로 단거리 미사일을 시험발사했다.', headlines: ['북한 미사일 발사'], relation_changes: [{ a: 'PRK', b: 'KOR', delta: -8 }] }, ...o });
  adj = mk({});
  const S = () => page.evaluate(() => window.__game.state);
  const waitIdle = () => page.waitForFunction(() => !document.getElementById('btn-go').disabled, null, { timeout: 60000 });
  const settle = () => page.evaluate(() => new Promise((r) => { const m = window.__map; m.once('idle', r); m.triggerRepaint(); setTimeout(r, 6000); }));

  await page.goto(URL); await page.waitForFunction(() => window.__ready === true, null, { timeout: 40000 });

  // ---- 난이도 선택(시작 화면의 AI 단계) ----
  await page.click('.tpl[data-id="modern-2026"]'); await page.click('#btn-to-ai');
  ok((await page.locator('#intro-ai .diff-card').count()) === 4 && (await page.inputValue('#intro-ai input[name=in-diff]:checked')) === 'normal', 'AI 선택 단계에 난이도 4종, 기본은 보통');
  ok((await page.textContent('#intro-ai .ai-diff')).includes('지옥') && /AI와 난이도 선택/.test(await page.textContent('#intro h2:has-text("AI")')), '난이도 이름과 단계 제목');
  await page.click('#intro-ai label.diff-card[data-d=brutal]');
  ok((await page.getAttribute('#intro-ai label.diff-card[data-d=brutal]', 'class')).includes('on'), '난이도 카드 선택 표시');
  await page.click('#btn-next'); await page.waitForTimeout(600);
  await page.evaluate(() => window.__game.start('KOR', 'modern-2026')); await page.waitForTimeout(700);
  ok((await S()).difficulty === 'brutal', '고른 난이도(지옥)가 게임에 저장됨');

  // ---- 명령 영역: 탭 없이 군대와 일반 명령이 한 곳에 ----
  ok((await page.locator('.g-tabs, #g-log').count()) === 0 && (await page.locator('#g-army .ac').count()) >= 2 && (await page.locator('#g-cmd').count()) === 1, '탭 없음: 군대 목록과 명령창이 한 영역');
  await page.click('#g-army .ac .ac-h'); await page.waitForTimeout(100);
  ok((await page.locator('#g-army .ac.focus button[data-act=mv]').count()) === 1 && (await page.locator('#g-army .ac.focus button[data-act=atk]').count()) === 1, '군대를 고르면 이동·공격·방어 버튼이 나타남');
  await page.click('#g-army .ac.focus button[data-act=mv]');
  ok(/○○/.test(await page.inputValue('#g-cmd')) && /이동시킨다/.test(await page.inputValue('#g-cmd')), '목표 없이 누르면 ○○로 문장을 만들고 안내: ' + (await page.inputValue('#g-cmd')));
  await page.fill('#g-cmd', '');
  await page.evaluate(() => window.__map.jumpTo({ center: [127.0, 37.5], zoom: 5 })); await settle();
  const px = await page.evaluate(() => { const p = window.__map.project([128.6, 35.2]); return [p.x, p.y]; }); await page.mouse.click(px[0], px[1]); await page.waitForTimeout(300);
  const prov = await page.evaluate(() => document.querySelector('#info .prov b')?.textContent ?? '');
  await page.click('#g-army .ac.focus button[data-act=atk]');
  const sent = await page.inputValue('#g-cmd');
  ok(prov && sent.includes(prov) && /공격해 점령한다/.test(sent) && !sent.includes('○○'), `지도에서 고른 주(${prov})가 군대 명령 문장에 들어감: ${sent}`);
  await page.click('#g-army button[data-act=levy]');
  ok((await page.inputValue('#g-cmd')).includes(' / 군대를 신편한다'), '여러 명령은 " / "로 이어 붙음');
  await page.fill('#g-cmd', '');

  // ---- 난이도가 판정에 들어감 ----
  await page.evaluate(() => { const s = window.__game.state; s.stats[s.playerId].stability = 50; }); // 숨은 안정도 보정을 0으로 고정
  adj = mk({ feasibility: 70 });
  await page.fill('#g-cmd', '일본과 협정을 추진한다'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle();
  let rec = (await S()).log.at(-1);
  ok(rec.base === 70 && rec.feasibility === 53 && rec.difficulty === 'brutal', `지옥: AI 확률 70% → 53%로 보정 (${rec.base} → ${rec.feasibility})`);
  ok(reqs.at(-1).contents[0].parts[0].text.includes('DIFFICULTY: BRUTAL'), 'AI 요청에 난이도 지침이 들어감');
  const hardSheet = await page.textContent('#paper-sheet');
  ok(!/성공 확률|굴림|판정|난이도|정정 보도|성 공|실 패/.test(hardSheet) && (await page.locator('.np-stamp, .np-odds-bar, .np-side, .np-stats').count()) === 0, '신문에는 판정(성패 도장·확률·굴림·난이도·판정 AI) 정보가 없고 소식만 실림');
  await page.keyboard.press('Escape');

  // 메뉴에서 난이도를 바꾸면 이어서 적용
  await page.click('#btn-menu'); await page.click('#overlay label.diff-card[data-d=easy]'); await page.click('#ov-apply');
  ok((await S()).difficulty === 'easy', '메뉴에서 난이도 변경(쉬움)');
  await page.evaluate(() => { const s = window.__game.state; s.stats[s.playerId].stability = 50; });
  adj = mk({ feasibility: 70 }); reqs = [];
  await page.fill('#g-cmd', '다시 추진한다'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle();
  rec = (await S()).log.at(-1);
  ok(rec.base === 70 && rec.feasibility === 81 && !reqs.at(-1).contents[0].parts[0].text.includes('DIFFICULTY: BRUTAL') && reqs.at(-1).contents[0].parts[0].text.includes('DIFFICULTY: EASY'), `쉬움: 70% → 81% (${rec.feasibility}) 그리고 지침도 바뀜`);
  await page.keyboard.press('Escape');

  // 쉬움 + 확실한 성공: 이득은 크게(×1.5), 손실은 작게(×0.6)
  adj = mk({ feasibility: 100 }); const b0 = (await S()).stats.KOR;
  await page.fill('#g-cmd', '확실한 일'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle();
  const s1 = await S(), r1 = s1.log.at(-1);
  ok(r1.outcome === 'success' && r1.report.stats.economy[1] - r1.report.stats.economy[0] === 6 && r1.report.stats.influence[1] - r1.report.stats.influence[0] === 5, '쉬움: 능력치 +4→+6, +3→+5(반올림)');
  ok(s1.stats.KOR.economy === Math.min(100, b0.economy + 6), '배율이 실제 능력치에 반영');

  // ---- 신문 내용 ----
  const sheet = await page.textContent('#paper-sheet'), html = await page.innerHTML('#paper-sheet');
  ok(/대한민국 일보/.test(await page.textContent('.np-name')) && (await page.textContent('.np-hl')) === '한일 포괄 협력 협정 체결', '큰 제호와 대표 제목');
  const [ea, eb] = r1.report.stats.economy, [ia, ib] = r1.report.stats.influence;
  ok(/세계 소식/.test(sheet) && /북한 미사일 발사/.test(sheet) && new RegExp(`경제 지표가 ${ea}에서 ${eb}(으로|로) 올랐다`).test(sheet) && new RegExp(`영향력이 ${ia}에서 ${ib}(으로|로) 올랐다`).test(sheet) && /국정 동향/.test(sheet), `능력치 변화는 표가 아니라 기사 문장으로: ${(sheet.match(/경제 지표가[^.]*\./) ?? [''])[0]}`);
  ok(/외교 소식/.test(sheet) && /일본과의 관계가 뚜렷이 가까워졌다/.test(sheet), '관계 변화도 문장으로(일본과의 관계가 뚜렷이 가까워졌다)');
  ok(html.includes('np-body long'), '긴 기사는 2단 조판');
  ok((await page.textContent('#g-latest')) !== '아직 발행된 신문이 없습니다', '패널의 신문 띠에 최신 제목');
  await page.keyboard.press('Escape'); ok(await page.isHidden('#paper'), 'Esc로 신문 닫기');
  ok((await page.textContent('#g-latest')) === '한일 포괄 협력 협정 체결', '신문 띠 제목: ' + await page.textContent('#g-latest'));

  // ---- 명령 없이 넘기기 / 이전·다음 호 / 보관함 ----
  await page.click('#btn-pass'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle();
  ok(/명령 없이 시간이 흘렀다/.test(await page.textContent('.np-sub')) && (await page.locator('.np-stamp').count()) === 0, '명령 없는 호: 소식만("명령 없이 시간이 흘렀다")')
  const n = (await S()).log.length;
  ok((await page.textContent('#paper-pos')) === `${n} / ${n}호` && await page.isDisabled('#paper-next'), `호수 표시와 마지막 호에서 다음 호 비활성: ${await page.textContent('#paper-pos')}`);
  await page.click('#paper-prev'); ok((await page.textContent('#paper-pos')) === `${n - 1} / ${n}호` && /제 3호|제 \d+호/.test(await page.textContent('.np-top')), '이전 호로 넘어감');
  await page.keyboard.press('ArrowRight'); ok((await page.textContent('#paper-pos')) === `${n} / ${n}호`, '방향키로 다음 호');
  await page.click('#paper-close');
  await page.click('#btn-archive');
  ok((await page.locator('#archive-list .arch-row').count()) === n && /제 \d+호/.test(await page.textContent('#archive-list .arch-row')), `지난 신문 보관함: ${n}개 호`);
  await page.click('#archive-list .arch-row:last-child'); await page.waitForSelector('#paper:not([hidden])');
  ok((await page.textContent('#paper-pos')).startsWith('1 /'), '보관함에서 첫 호를 열면 1호');
  await page.click('#paper-close');

  // ---- 자동 펼치기 끄기 ----
  await page.click('#btn-paper'); await page.uncheck('#paper-auto'); await page.click('#paper-close');
  await page.fill('#g-cmd', '조용히 지낸다'); await page.click('#btn-go'); await waitIdle(); await page.waitForTimeout(300);
  ok(await page.isHidden('#paper') && (await page.textContent('#g-latest')).length > 0, '자동 펼치기를 끄면 턴이 끝나도 신문이 뜨지 않고 띠만 갱신');
  await page.click('#btn-paper'); await page.check('#paper-auto'); await page.click('#paper-close');

  // ---- HTML 이스케이프, 서술이 비어도 신문이 비지 않음 ----
  adj = mk({ if_success: { narrative: '', headlines: ['<img src=x onerror=alert(1)>'] }, world_events: { narrative: '<script>alert(1)</script>', headlines: [] } });
  await page.fill('#g-cmd', '시험'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle();
  const h2 = await page.innerHTML('#paper-sheet');
  ok(!h2.includes('<img') && !h2.includes('<script') && h2.includes('&lt;img'), 'AI가 보낸 HTML은 신문에서도 이스케이프');
  ok(/뜻대로|성공했다/.test(await page.textContent('.np-body')), '서술이 비면 해석·이유로 채워 기사가 비지 않음');
  await page.click('#paper-close');

  // ---- 긴 글이 칸(세로 구분선)을 넘어 옆 칸과 겹치지 않음 ----
  const longTxt = '대한민국정부는이번협정을통해반도체소재공급망을안정화하고동시에해상안보협력체계를확대하기로합의하였으며'.repeat(2);
  adj = mk({ interpretation: longTxt, if_success: { narrative: `${longTxt}\n짧은 문단 https://example.com/very/long/url/${'x'.repeat(80)}`, headlines: ['한일 ' + longTxt.slice(0, 70)] }, world_events: { narrative: longTxt, headlines: [longTxt.slice(0, 40)] } });
  for (const w of [1500, 1000, 700]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.fill('#g-cmd', '긴 글 시험'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle();
    const over = await page.evaluate(() => { const bad = [];
      for (const el of document.querySelectorAll('.np *')) { if (getComputedStyle(el).display === 'inline') continue; const r = el.getBoundingClientRect(); if (!r.width) continue;
        const box = (el.closest('.np-col') ?? el.closest('.np-lead') ?? document.querySelector('.np')).getBoundingClientRect();
        if (el.scrollWidth > el.clientWidth + 1 || r.right > box.right + 1 || r.left < box.left - 1) bad.push(el.className || el.tagName); }
      return bad.slice(0, 5); });
    ok(over.length === 0, `${w}px: 긴 글이 칸 밖으로 넘치거나 옆 칸과 겹치지 않음 ${over.join(',')}`);
    await page.click('#paper-close');
  }
  await page.setViewportSize({ width: 1500, height: 900 });

  // ---- 저장 후 불러와도 난이도 유지 ----
  await page.reload(); await page.waitForFunction(() => window.__ready === true, null, { timeout: 40000 });
  await page.click('#btn-continue'); await page.waitForTimeout(500);
  ok((await S()).difficulty === 'easy', '저장·이어하기 후에도 난이도 유지');
  await page.click('#btn-menu'); ok((await page.inputValue('#ov-ai input[name=ov-diff]:checked')) === 'easy', '메뉴를 열면 현재 난이도가 선택되어 있음');

  // ---- 입력 길이 한도: 키 없는 Pollinations는 요청 전체 16,000자까지 ----
  await page.keyboard.press('Escape'); await page.click('#ov-close').catch(() => {});
  await page.evaluate(() => { window.__game.setRetry([20, 20], 0); window.__game.setCfg({ provider: 'free', freeOnly: 'pollinations', freePreset: 'pollinations', freeKeys: {}, freeModels: {} }); window.__game.start('HAB', 'thirty-years-1618'); });
  await page.waitForTimeout(700);
  const sz = (b) => b.messages.reduce((n, m) => n + m.content.length, 0);
  const okBody = (t) => JSON.stringify({ choices: [{ message: { role: 'assistant', content: t }, finish_reason: 'stop' }] });
  let plReqs = [], want413 = false;
  await page.route('https://text.pollinations.ai/openai/chat/completions', (route) => { const b = JSON.parse(route.request().postData()); plReqs.push({ size: sz(b), auth: route.request().headers()['authorization'], sys: b.messages[0].content });
    if (want413) { want413 = false; return route.fulfill({ status: 413, contentType: 'application/json', body: '{"error":{"message":"Prompt too long for the free Classic API: 16,000 characters max (about 4,000 tokens), counting messages and tools."}}' }); }
    return route.fulfill({ status: 200, contentType: 'application/json', body: okBody(JSON.stringify(mk({}))) }); });
  const sizes = await page.evaluate(() => window.__game.promptSizes());
  ok(sizes[0] > 16000 && sizes[1] <= 14500, `큰 템플릿(1618년)은 전체 프롬프트가 한도를 넘고(${sizes[0]}자) 줄인 단계는 한도 안(${sizes[1]}자)`);
  await page.fill('#g-cmd', '시험'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle(); await page.click('#paper-close');
  ok(plReqs.length === 1 && plReqs[0].size <= 16000 && plReqs[0].sys.includes('MAJOR_COUNTRY_IDS'), `키 없이 보낼 때 요청이 16,000자 이하(${plReqs[0]?.size}자)이고 주요 나라 목록은 유지`);
  plReqs = []; want413 = true;
  await page.fill('#g-cmd', '시험 둘'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle(); await page.click('#paper-close');
  ok(plReqs.length === 2 && plReqs[1].size < plReqs[0].size && (await S()).log.at(-1).mode.startsWith('Pollinations'), `서버가 413을 주면 한 단계 줄여 다시 보내 성공: ${plReqs.map((r) => r.size).join(' → ')}`);
  plReqs = [];
  await page.evaluate(() => window.__game.setCfg({ freeKeys: { pollinations: 'pk-TEST' } }));
  await page.fill('#g-cmd', '시험 셋'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle(); await page.click('#paper-close');
  ok(plReqs.length === 1 && plReqs[0].size > 16000 && plReqs[0].auth === 'Bearer pk-TEST', `Pollinations 키가 있으면 줄이지 않고 전체 프롬프트를 보냄: ${plReqs[0]?.size}자`);

  // ---- 키 없는 무료 서비스 번갈아 쓰기: Pollinations 한도에 걸리면 기다리지 않고 LLM7로 ----
  await page.evaluate(() => window.__game.setCfg({ provider: 'free', freeOnly: '', freePreset: 'pollinations', freeKeys: {}, freeModels: {} }));
  await page.evaluate(() => window.__game.resetFree());
  let pl2 = 0, l7 = []; await page.unroute('https://text.pollinations.ai/openai/chat/completions');
  await page.route('https://text.pollinations.ai/openai/chat/completions', (r) => { pl2++; return r.fulfill({ status: 429, contentType: 'application/json', body: '{"error":{"message":"Free limit reached: 1 reply every 45 seconds per IP. Retry after 40s"}}' }); });
  await page.route('https://api.llm7.io/v1/chat/completions', (r) => { const b = JSON.parse(r.request().postData()); l7.push({ auth: r.request().headers()['authorization'], model: b.model }); return r.fulfill({ status: 200, contentType: 'application/json', body: okBody(JSON.stringify(mk({}))) }); });
  const t0 = Date.now();
  await page.fill('#g-cmd', '번갈아 하나'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle(); await page.click('#paper-close');
  const rec1 = (await S()).log.at(-1);
  ok(pl2 === 1 && l7.length === 1 && rec1.mode.startsWith('LLM7') && l7[0].auth === 'Bearer unused' && l7[0].model === 'gpt-oss:20b' && Date.now() - t0 < 8000, `Pollinations가 한도에 걸리면 기다리지 않고 LLM7로 즉시 전환(${Date.now() - t0}ms, ${rec1.mode})`);
  await page.fill('#g-cmd', '번갈아 둘'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle(); await page.click('#paper-close');
  ok(pl2 === 1 && l7.length === 2, `한도에 걸린 서비스는 쉬는 동안 건너뜀(Pollinations ${pl2}번, LLM7 ${l7.length}번)`);

  // ---- 자동 분배: 둘 다 쓸 수 있으면 가장 오래 안 쓴 서비스로 번갈아 간다 ----
  await page.evaluate(() => window.__game.resetFree()); await page.unroute('https://text.pollinations.ai/openai/chat/completions'); await page.unroute('https://api.llm7.io/v1/chat/completions');
  const seq = [];
  await page.route('https://text.pollinations.ai/openai/chat/completions', (r) => { seq.push('P'); return r.fulfill({ status: 200, contentType: 'application/json', body: okBody(JSON.stringify(mk({}))) }); });
  const l7m = [];
  await page.route('https://api.llm7.io/v1/chat/completions', (r) => { seq.push('L'); l7m.push(JSON.parse(r.request().postData()).model); return r.fulfill({ status: 200, contentType: 'application/json', body: okBody(JSON.stringify(mk({}))) }); });
  for (const c of ['분배 하나', '분배 둘', '분배 셋', '분배 넷']) { await page.fill('#g-cmd', c); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle(); await page.click('#paper-close'); }
  ok(seq.join('') === 'PLLL' && new Set(l7m).size === 3, `무료 서비스를 자동으로 번갈아 씀(Pollinations, LLM7 모델 3개): ${seq.join('')} / ${l7m.join(', ')}`);

  // ---- 한도 소진: 서버가 알려 준 실제 시간(3시간)만큼 그 서비스를 쉬게 한다(1분마다 헛호출하지 않음) ----
  await page.evaluate(() => { window.__game.resetFree(); window.__game.setCfg({ houseUrl: '' }); });
  await page.unroute('https://api.llm7.io/v1/chat/completions'); await page.unroute('https://text.pollinations.ai/openai/chat/completions');
  let l7calls = 0, pcalls = 0;
  await page.route('https://api.llm7.io/v1/chat/completions', (r) => { l7calls++; return r.fulfill({ status: 429, contentType: 'application/json', body: '{"error":{"message":"Your free token allowance has been reached. Please retry in 10800 seconds."}}' }); });
  await page.route('https://text.pollinations.ai/openai/chat/completions', (r) => { pcalls++; return r.fulfill({ status: 200, contentType: 'application/json', body: okBody(JSON.stringify(mk({}))) }); });
  for (const c of ['소진 하나', '소진 둘', '소진 셋', '소진 넷', '소진 다섯']) { await page.fill('#g-cmd', c); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle(); await page.click('#paper-close'); }
  ok(l7calls <= 3 && pcalls >= 5, `LLM7이 한도 소진(3시간)을 알리면 그 모델은 계속 건너뜀: LLM7 ${l7calls}번(모델 3개 한 번씩이 최대), Pollinations ${pcalls}번`);
  await page.unroute('https://api.llm7.io/v1/chat/completions'); await page.unroute('https://text.pollinations.ai/openai/chat/completions');
  await page.route('https://text.pollinations.ai/openai/chat/completions', (r) => { seq.push('P'); return r.fulfill({ status: 200, contentType: 'application/json', body: okBody(JSON.stringify(mk({}))) }); });
  await page.route('https://api.llm7.io/v1/chat/completions', (r) => { seq.push('L'); return r.fulfill({ status: 200, contentType: 'application/json', body: okBody(JSON.stringify(mk({}))) }); });

  // ---- 제공 Gemini(중계 서버): 주소가 있으면 풀에 합류하고 키 없이 호출됨 ----
  await page.evaluate(() => { window.__game.resetFree(); window.__game.setCfg({ houseUrl: 'https://house.test/v1' }); });
  const hReq = []; await page.route('https://house.test/v1/chat/completions', (r) => { hReq.push({ auth: r.request().headers()['authorization'], model: JSON.parse(r.request().postData()).model }); seq.push('H'); return r.fulfill({ status: 200, contentType: 'application/json', body: okBody(JSON.stringify(mk({}))) }); });
  seq.length = 0;
  for (const c of ['제공 하나', '제공 둘', '제공 셋', '제공 넷', '제공 다섯']) { await page.fill('#g-cmd', c); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle(); await page.click('#paper-close'); }
  ok(new Set(seq).size === 3 && hReq.length === 1 && !hReq[0].auth && (await S()).log.some((l) => l.mode.startsWith('Gemini (gemini-flash-latest)')), `제공 Gemini가 풀에 합류해 셋이 돌아가며 쓰임: ${seq.join('')}, 키 헤더 없음`);
  await page.evaluate(() => window.__game.setCfg({ houseUrl: '' }));

  // 모델별 프롬프트: 작은 모델(flash-lite)은 간추린 프롬프트 + 지침 + 예시, 큰 모델(pro)은 전체
  await page.evaluate(() => window.__game.setCfg({ provider: 'gemini', geminiKey: 'K', geminiModel: 'gemini-2.5-flash-lite' })); reqs = []; adj = mk({ feasibility: 70 });
  await page.fill('#g-cmd', '일본과 대화한다'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle(); await page.keyboard.press('Escape');
  const sysS = reqs.at(-1).systemInstruction.parts[0].text, usrS = reqs.at(-1).contents[0].parts[0].text;
  ok(sysS.includes('【지침】') && sysS.includes('예시 출력') && usrS.includes('LEDGER'), `작은 모델: 지침·예시가 붙고 LEDGER 포함 (시스템 ${sysS.length}자)`);
  await page.evaluate(() => window.__game.setCfg({ provider: 'gemini', geminiKey: 'K', geminiModel: 'gemini-2.5-pro' })); reqs = [];
  await page.fill('#g-cmd', '일본과 다시 대화한다'); await page.click('#btn-go'); await page.waitForSelector('#paper:not([hidden])'); await waitIdle(); await page.keyboard.press('Escape');
  const sysL = reqs.at(-1).systemInstruction.parts[0].text;
  ok(!sysL.includes('【지침】') && sysL.length > sysS.length, `큰 모델: 전체 프롬프트·지침 없음 (시스템 ${sysL.length}자)`);
  console.log('페이지 오류:', errs.length ? errs.join(' ; ') : '없음'); if (errs.length) fail++;
  await browser.close(); console.log(fail ? `\n실패 ${fail}건` : '\n모두 통과'); process.exit(fail ? 1 : 0);
})();
