// 무기 옆모습 그림 (SVG). 로비·무기 선택 화면에서 쓴다. 총구가 오른쪽.
// 부품(개머리판·탄창·총열덮개·조준경·총구)을 무기마다 다르게 조합한다.
const D = '#3e444f', B = '#626a79', M = '#858ea0', L = '#b4bccb';
const n = v => Math.round(v);
const R = (x, y, w, h, f, rx = 2) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${rx}" fill="${f}"/>`;
const P = (pts, f) => `<polygon points="${pts.map(([a, b]) => n(a) + ',' + n(b)).join(' ')}" fill="${f}"/>`;
const C = (x, y, r, f) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}"/>`;

function gun(g) {
  const o = [], wood = g.wood, y = 46, h = g.rh ?? 20, r0 = g.r0 ?? 70, r1 = r0 + (g.rl ?? 70), hg = g.hl ?? 60, bl = g.bl ?? 40, bt = g.bt ?? 6, by = y + 5;
  const st = g.stock ?? 'solid', sc = wood || g.sc || B;
  if (st === 'solid') { o.push(P([[r0, y + 2], [r0, y + h + 4], [r0 - 34, y + h + 18], [8, y + h + 22], [8, y + 4], [r0 - 40, y + 6]], sc)); o.push(R(6, y + 3, 6, h + 20, D)); }
  else if (st === 'skeleton') { o.push(P([[r0, y + 3], [8, y + 2], [8, y + h + 20], [r0, y + h + 2], [r0, y + h - 4], [18, y + h + 12], [18, y + 9], [r0, y + 9]], sc)); o.push(R(6, y + 1, 7, h + 22, D)); }
  else if (st === 'wire') { o.push(R(r0 - 48, y + 4, 48, 4, D, 1)); o.push(R(r0 - 48, y + h - 2, 48, 4, D, 1)); o.push(R(r0 - 50, y + 3, 5, h + 2, D, 1)); }
  else if (st === 'thumb') { o.push(P([[r0, y], [r0, y + h + 6], [r0 - 22, y + h + 8], [r0 - 30, y + h + 26], [10, y + h + 28], [6, y - 2], [r0 - 40, y - 2]], sc)); o.push(P([[r0 - 22, y + 8], [r0 - 8, y + 8], [r0 - 8, y + h], [r0 - 26, y + h + 2]], '#0c0e13')); o.push(R(4, y - 3, 6, h + 32, D)); }
  else if (st === 'pump') { o.push(P([[r0, y + 2], [r0, y + h + 2], [r0 - 20, y + h + 6], [r0 - 30, y + h + 26], [r0 - 42, y + h + 24], [r0 - 34, y + h + 2], [8, y + h + 14], [8, y + 2]], sc)); o.push(R(6, y + 1, 6, h + 15, D)); }
  const gx = r0 + (g.gx ?? 10);
  o.push(P([[gx, y + h], [gx + 14, y + h], [gx + 8, y + h + 28], [gx - 6, y + h + 28]], g.gc || D));
  o.push(P([[gx + 14, y + h], [gx + 30, y + h], [gx + 30, y + h + 8], [gx + 20, y + h + 12]], D));
  const hx = r1, bx = hx + hg, ex = bx + bl, mz = g.mz ?? 'flash';
  o.push(R(hx, by, hg + bl, bt, D, 1));
  if (g.twin) o.push(R(hx, by + bt + 1, hg + bl, bt, M, 1));
  if (mz === 'flash') { o.push(R(ex, by - 1, 12, bt + 2, D, 1)); o.push(R(ex + 3, by - 1, 2, bt + 2, M, 0)); o.push(R(ex + 7, by - 1, 2, bt + 2, M, 0)); }
  else if (mz === 'brake') { o.push(R(ex, by - 3, 16, bt + 6, D)); o.push(R(ex + 4, by - 3, 3, bt + 6, M, 0)); o.push(R(ex + 10, by - 3, 3, bt + 6, M, 0)); }
  else if (mz === 'supp') { o.push(R(ex, by - 5, 46, bt + 10, '#2c3038', 5)); o.push(R(ex + 4, by - 5, 38, 2, L, 1)); }
  else if (mz === 'shot') { o.push(R(ex, by - 1, 8, bt + 2, D, 1)); o.push(C(ex + 4, by - 3, 2, '#c9a04a')); }
  const mg = g.mag ?? 'curved', mx = r0 + (g.mx ?? 40), mc = g.mc || D;
  if (mg === 'curved') o.push(P([[mx, y + h], [mx + 16, y + h], [mx + 26, y + h + 30], [mx + 12, y + h + 34]], mc));
  else if (mg === 'straight') o.push(R(mx, y + h - 2, 13, g.ml ?? 32, mc));
  else if (mg === 'long') o.push(R(mx, y + h - 2, 12, 46, mc));
  else if (mg === 'drum') { o.push(R(mx, y + h - 2, 14, 8, mc, 1)); o.push(C(mx + 8, y + h + 16, 15, mc)); o.push(C(mx + 8, y + h + 16, 6, M)); }
  else if (mg === 'box') { o.push(R(mx - 4, y + h - 2, 34, 26, mc, 3)); o.push(R(mx - 2, y + h + 4, 30, 3, M, 1)); o.push(R(mx + 24, y + h - 10, 24, 6, '#c9a04a', 1)); }
  else if (mg === 'short') o.push(R(mx, y + h - 2, 14, 16, mc));
  o.push(R(r0, y, r1 - r0, h, g.rc || B, 3)); o.push(R(r0 + 2, y, r1 - r0 - 4, 2, L, 1)); o.push(R(r0 + (r1 - r0) * .55, y + 5, 14, 4, D, 1));
  const ht = g.hand ?? 'rail', hc = wood && (ht === 'wood' || ht === 'pumpw') ? wood : g.hc || M;
  if (ht === 'rail') { o.push(R(hx, y + 1, hg, h - 3, hc)); for (let i = hx + 5; i < hx + hg - 5; i += 8) o.push(R(i, y + 1, 4, 3, D, 0)); for (let i = hx + 8; i < hx + hg - 8; i += 12) o.push(R(i, y + 9, 6, 3, D, 1)); }
  else if (ht === 'smooth') { o.push(R(hx, y + 2, hg, h - 6, hc, 5)); o.push(R(hx + 3, y + 3, hg - 6, 2, L, 1)); }
  else if (ht === 'wood') { o.push(R(hx, y + 3, hg, h - 6, hc, 6)); o.push(R(hx + 3, y + 5, hg - 6, 2, '#d3a56c', 1)); }
  else if (ht === 'pump' || ht === 'pumpw') { o.push(R(hx, by + bt + 1, hg + bl - 10, 5, D, 1)); o.push(R(hx + hg * .3, by + bt - 2, hg * .6, 14, hc, 4)); for (let i = 0; i < 4; i++) o.push(R(hx + hg * .34 + i * hg * .13, by + bt, 3, 10, D, 1)); }
  else if (ht === 'heavy') { o.push(R(hx, y - 2, hg, h + 2, hc)); for (let i = hx + 6; i < hx + hg - 6; i += 9) o.push(R(i, y + 4, 5, h - 10, D)); }
  const op = g.opt ?? 'dot', ox = r0 + (g.ox ?? 20);
  if (op === 'dot') { o.push(R(ox, y - 14, 26, 12, D, 4)); o.push(R(ox + 4, y - 4, 18, 4, D, 1)); o.push(C(ox + 23, y - 8, 3, '#ff4d4d')); }
  else if (op === 'holo') { o.push(R(ox, y - 16, 30, 14, D, 3)); o.push(R(ox + 5, y - 13, 18, 8, '#3fe0c5', 2)); o.push(R(ox + 2, y - 4, 26, 4, D, 1)); }
  else if (op === 'scope') { const sl = g.sl ?? 78; o.push(R(ox, y - 14, sl, 11, D, 5)); o.push(R(ox - 8, y - 17, 14, 17, D, 4)); o.push(R(ox + sl - 10, y - 19, 18, 20, D, 4)); o.push(R(ox + sl * .4, y - 20, 10, 8, M)); o.push(R(ox + 2, y - 12, sl - 4, 2, L, 1)); o.push(R(ox + 10, y - 4, 8, 5, D, 1)); o.push(R(ox + sl - 22, y - 4, 8, 5, D, 1)); }
  else if (op === 'carry') { o.push(P([[r0 + 8, y], [r0 + 12, y - 12], [r1 - 20, y - 12], [r1 - 14, y]], D)); o.push(R(r0 + 20, y - 9, r1 - r0 - 48, 5, '#0c0e13', 1)); }
  else if (op === 'iron') { o.push(R(r0 + 6, y - 6, 8, 6, D, 1)); o.push(R(ex - 10, by - 8, 4, 8, D, 1)); }
  if (g.bipod) { const fx = bx - 6; o.push(P([[fx, by + bt], [fx + 4, by + bt], [fx - 10, by + bt + 34], [fx - 14, by + bt + 34]], D)); o.push(P([[fx + 2, by + bt], [fx + 6, by + bt], [fx + 18, by + bt + 34], [fx + 14, by + bt + 34]], D)); }
  if (g.vgrip) o.push(R(hx + hg * .45, y + h - 4, 9, 24, D, 3));
  if (g.handle) o.push(P([[r1 - 10, y], [r1 - 4, y - 12], [r1 + 22, y - 12], [r1 + 16, y]], D));
  if (g.stripe) o.push(R(r0 + 4, y + h - 6, r1 - r0 - 8, 3, g.stripe, 1));
  return o.join('');
}

function pistol(g) {
  const o = [], sl = g.sl ?? 120, x0 = 90, y = 40, sc = g.slc || B, fc = g.fc || D;
  if (g.rev) {
    o.push(R(x0 + 40, y + 4, sl, 10, D)); o.push(R(x0 + 10, y, 40, 22, sc, 6)); o.push(C(x0 + 30, y + 12, 8, M));
    o.push(P([[x0 + 8, y + 18], [x0 + 24, y + 18], [x0 + 12, y + 64], [x0 - 12, y + 60]], g.gc || '#8a5a2b')); o.push(R(x0 + 24, y + 20, 16, 8, D, 3));
    o.push(R(x0 + 40 + sl - 6, y - 4, 4, 6, D, 1)); o.push(P([[x0 + 8, y + 2], [x0 - 2, y - 6], [x0 + 2, y + 6]], D));
    return o.join('');
  }
  o.push(R(x0, y + 16, sl - 6, 12, fc, 3));
  o.push(P([[x0 + 4, y + 26], [x0 + 30, y + 26], [x0 + 18, y + 70], [x0 - 10, y + 68]], fc));
  o.push(P([[x0 + 30, y + 26], [x0 + 50, y + 26], [x0 + 50, y + 34], [x0 + 38, y + 40]], fc));
  o.push(R(x0 - 6, y, sl, 18, sc, 3)); o.push(R(x0 - 4, y, sl - 4, 2, L, 1));
  for (let i = 0; i < 5; i++) o.push(R(x0 + i * 5, y + 4, 2, 10, D, 0));
  o.push(R(x0 + sl * .45, y + 3, 16, 5, D, 1));
  if (g.ext) o.push(R(x0 + 14, y + 66, 18, 22, D));
  if (g.supp) o.push(R(x0 + sl - 6, y + 3, 44, 12, '#2c3038', 5));
  if (g.dot) { o.push(R(x0 + 30, y - 10, 22, 10, D, 3)); o.push(C(x0 + 48, y - 5, 2, '#ff4d4d')); }
  if (g.auto) o.push(R(x0 - 6, y + 2, 4, 14, '#ff4d4d', 1));
  return o.join('');
}

/* 특수 무기 */
function special(k) {
  if (k === 'blood') {      // 피의 석궁: 석궁 그림을 피 색으로
    const m = { '#8a5a2b': '#4a0c14', '#3e444f': '#2a0a10', '#626a79': '#7a1422', '#858ea0': '#c0283a', '#b4bccb': '#ff8a98', '#c9a04a': '#ff3048', '#e9e2cc': '#ff9aa8' };
    return special('crossbow').replace(/#[0-9a-f]{6}/gi, c => m[c.toLowerCase()] || c) + `<path d="M120 30 q-6 10 0 14 q6 -4 0 -14z" fill="#ff3048"/>`;
  }
  if (k === 'pop') {      // 팝 런처: 썬더 GL 그림을 주황으로
    const m = { '#4c5a3a': '#c0612a', '#7c8a5a': '#ffb070', '#ffd54a': '#fff0a0' };
    return special('gl').replace(/#[0-9a-f]{6}/gi, c => m[c.toLowerCase()] || c);
  }
  const o = [];
  const hilt = (x, y, len, col = '#2b2f36', wrap = '#5a3a22') => { o.push(R(x, y - 6, len, 12, col, 4)); for (let i = 0; i < len / 10 - 1; i++) o.push(R(x + 6 + i * 10, y - 6, 4, 12, wrap, 1)); };
  if (k === 'knife') {
    hilt(40, 56, 70); o.push(R(108, 44, 10, 24, D, 2));
    o.push(P([[118, 48], [220, 50], [250, 56], [220, 62], [118, 64]], '#c9d0dc')); o.push(P([[118, 48], [220, 50], [250, 56], [118, 54]], '#eef2f8'));
    o.push(R(130, 58, 70, 3, '#9aa3b5', 1));
  } else if (k === 'machete') {
    hilt(20, 60, 64, '#2b2f36', '#3a3f48'); o.push(R(82, 48, 8, 24, D, 2));
    o.push(`<path d="M90 52 L230 40 Q262 40 258 58 L246 70 L90 68 Z" fill="#c9d0dc"/><path d="M90 52 L230 40 Q262 40 258 50 L90 58 Z" fill="#eef2f8"/>`);
  } else if (k === 'axe') {
    o.push(R(14, 52, 210, 12, '#8a3a2a', 5)); o.push(R(14, 52, 210, 3, '#b8604a', 1)); o.push(R(14, 50, 30, 16, '#2b2f36', 4));
    o.push(`<path d="M196 50 L196 20 Q232 22 250 10 Q262 46 250 84 Q232 72 196 76 Z" fill="#c03030"/><path d="M240 14 Q256 46 244 80" fill="none" stroke="#eef2f8" stroke-width="6"/>`);
    o.push(P([[196, 50], [176, 40], [176, 76], [196, 66]], '#2b2f36'));
  } else if (k === 'baton') {
    hilt(30, 56, 80); o.push(R(108, 50, 120, 12, '#2a3340', 5)); for (let i = 0; i < 4; i++) o.push(R(130 + i * 24, 48, 6, 16, '#3fe0c5', 2));
    o.push(C(234, 56, 9, '#3fe0c5')); o.push(`<path d="M244 46 l10 -8 l-2 10 l10 -2 l-12 12" fill="none" stroke="#7ff0e0" stroke-width="3"/>`);
  } else if (k === 'katana') {
    hilt(8, 62, 70, '#1d1d24', '#b03030'); o.push(`<ellipse cx="82" cy="62" rx="6" ry="14" fill="#c9a04a"/>`);
    o.push(`<path d="M88 58 Q190 52 268 34 Q200 66 88 68 Z" fill="#dfe6f0"/><path d="M88 58 Q190 52 268 34 Q200 58 88 62 Z" fill="#ffffff"/>`);
  } else if (k === 'hammer') {
    o.push(R(14, 52, 190, 12, '#3a3f48', 5)); o.push(R(14, 50, 40, 16, '#2b2f36', 4)); o.push(R(14, 52, 190, 3, '#626a79', 1));
    o.push(R(196, 18, 64, 78, '#4a505c', 8)); o.push(R(200, 22, 56, 8, '#858ea0', 3)); o.push(R(192, 44, 72, 26, '#2b2f36', 4)); o.push(R(206, 50, 44, 14, '#ffd54a', 3));
  } else if (k === 'crossbow') {
    o.push(P([[70, 50], [70, 66], [36, 76], [8, 78], [8, 54], [40, 52]], '#8a5a2b')); o.push(R(6, 52, 6, 28, D));
    o.push(R(70, 48, 150, 14, B, 3)); o.push(R(72, 48, 146, 2, L, 1));
    o.push(P([[86, 62], [100, 62], [94, 90], [80, 90]], D));
    o.push(`<path d="M204 56 Q224 24 210 6" fill="none" stroke="${M}" stroke-width="7" stroke-linecap="round"/><path d="M204 56 Q224 88 210 106" fill="none" stroke="${M}" stroke-width="7" stroke-linecap="round"/>`);
    o.push(`<path d="M210 6 L150 55 L210 106" fill="none" stroke="#e9e2cc" stroke-width="2"/>`);
    o.push(R(140, 44, 110, 4, '#c9a04a', 1)); o.push(P([[250, 40], [262, 46], [250, 52]], L)); o.push(R(140, 40, 10, 12, '#ff4d4d', 1));
    o.push(R(110, 34, 30, 10, D, 4)); o.push(C(136, 39, 3, '#ff4d4d'));
  } else if (k === 'gl') {
    o.push(P([[70, 48], [70, 64], [36, 72], [8, 74], [8, 52], [40, 50]], B)); o.push(R(6, 50, 6, 26, D));
    o.push(R(70, 44, 60, 22, B, 3)); o.push(R(72, 44, 56, 2, L, 1));
    o.push(R(118, 34, 54, 42, D, 10)); for (let i = 0; i < 3; i++) o.push(R(124 + i * 16, 38, 10, 34, M, 4));
    o.push(R(172, 42, 90, 22, '#4c5a3a', 6)); o.push(R(176, 44, 82, 3, '#7c8a5a', 1)); o.push(R(258, 40, 10, 26, D, 3));
    o.push(P([[84, 66], [98, 66], [92, 94], [78, 94]], D)); o.push(R(190, 64, 12, 22, D, 3));
    o.push(R(100, 30, 26, 10, D, 3)); o.push(R(105, 32, 14, 6, '#ffd54a', 2));
  } else if (k === 'coil') {
    o.push(P([[70, 50], [70, 64], [36, 72], [8, 72], [8, 52], [40, 50]], '#2f3a46')); o.push(R(6, 50, 6, 24, D));
    o.push(R(70, 44, 80, 24, '#2f3a46', 4)); o.push(R(72, 44, 76, 2, L, 1));
    o.push(R(150, 50, 100, 10, D, 3));
    for (let i = 0; i < 5; i++) o.push(`<ellipse cx="${160 + i * 18}" cy="55" rx="5" ry="15" fill="none" stroke="#3fe0c5" stroke-width="4"/>`);
    o.push(C(256, 55, 8, '#3fe0c5')); o.push(C(256, 55, 4, '#eafffb'));
    o.push(R(96, 32, 40, 12, D, 3)); o.push(R(100, 35, 32, 6, '#3fe0c5', 2));
    o.push(P([[84, 68], [98, 68], [92, 94], [78, 94]], D)); o.push(R(110, 66, 22, 18, '#1d2a33', 3));
  } else if (k === 'flame') {
    o.push(P([[70, 50], [70, 64], [40, 70], [14, 70], [14, 54], [40, 50]], B)); o.push(R(12, 52, 6, 20, D));
    o.push(R(70, 44, 70, 22, '#5a2a2a', 4)); o.push(R(72, 44, 66, 2, '#c08080', 1));
    o.push(R(140, 48, 90, 12, D, 3)); o.push(R(146, 46, 60, 4, '#c0303a', 1));
    o.push(P([[230, 44], [250, 40], [250, 68], [230, 64]], D)); o.push(R(250, 46, 8, 16, M, 2));
    o.push(R(96, 68, 70, 24, '#c0303a', 12)); o.push(R(100, 71, 62, 4, '#ff8a7a', 2)); o.push(R(122, 64, 6, 6, D, 1));
    o.push(`<path d="M262 54 q10 -8 6 -16 q12 8 4 22 z" fill="#ff7a1a"/><path d="M263 55 q6 -4 3 -9 q7 5 2 12 z" fill="#ffd54a"/>`);
    o.push(P([[84, 66], [98, 66], [92, 90], [78, 90]], D));
  } else if (k === 'rpg') {
    o.push(R(20, 44, 200, 20, '#4c5a3a', 8)); o.push(R(24, 45, 192, 3, '#7c8a5a', 1));
    o.push(R(14, 40, 14, 28, D, 4)); o.push(R(212, 40, 12, 28, D, 4));
    o.push(P([[224, 38], [252, 46], [270, 54], [252, 62], [224, 70]], '#8a8f6a')); o.push(P([[224, 38], [236, 41], [236, 67], [224, 70]], '#c9a04a'));
    o.push(P([[90, 64], [104, 64], [98, 92], [84, 92]], D)); o.push(P([[130, 64], [142, 64], [140, 86], [128, 86]], D));
    o.push(R(96, 28, 34, 14, D, 3)); o.push(R(122, 31, 6, 8, '#ff4d4d', 2));
  } else if (k === 'laser') {
    o.push(P([[70, 50], [70, 64], [36, 72], [10, 70], [10, 52], [40, 48]], '#d9dde6')); o.push(R(8, 50, 6, 22, '#7a8296'));
    o.push(R(70, 42, 110, 26, '#e8ebf1', 8)); o.push(R(74, 44, 102, 3, '#ffffff', 1));
    o.push(R(90, 52, 70, 6, '#b77cff', 3)); o.push(R(180, 48, 60, 14, '#c6cbd6', 6));
    o.push(P([[240, 44], [262, 55], [240, 66]], '#b77cff')); o.push(P([[244, 50], [254, 55], [244, 60]], '#f3e8ff'));
    o.push(P([[90, 68], [104, 68], [98, 94], [84, 94]], '#7a8296')); o.push(R(110, 30, 34, 12, '#7a8296', 4)); o.push(C(138, 36, 3, '#b77cff'));
  } else if (k === 'disc') {      // 리턴 디스크: 톱날 원반을 쏘면 되돌아온다
    o.push(P([[70, 52], [70, 66], [40, 72], [12, 72], [12, 54], [40, 50]], '#2f3a46')); o.push(R(10, 52, 6, 22, D));
    o.push(R(70, 44, 96, 26, '#2f3a46', 6)); o.push(R(74, 46, 88, 3, L, 1)); o.push(R(166, 50, 40, 14, D, 3));
    o.push(C(222, 57, 26, '#ff8a2a')); o.push(C(222, 57, 18, '#2b1a10')); o.push(C(222, 57, 8, '#ffd54a'));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; o.push(P([[222 + Math.cos(a) * 24, 57 + Math.sin(a) * 24], [222 + Math.cos(a + .25) * 32, 57 + Math.sin(a + .25) * 32], [222 + Math.cos(a + .4) * 24, 57 + Math.sin(a + .4) * 24]], '#ff8a2a')); }
    o.push(P([[86, 70], [100, 70], [94, 96], [80, 96]], D)); o.push(R(104, 32, 30, 12, D, 4)); o.push(R(108, 35, 22, 6, '#ff8a2a', 2));
  } else if (k === 'freeze') {      // 블리자드: 맞은 적을 얼려 느리게
    o.push(P([[70, 50], [70, 64], [40, 70], [12, 70], [12, 54], [40, 50]], '#cfe3f0')); o.push(R(10, 52, 6, 20, '#6f8aa0'));
    o.push(R(70, 42, 90, 26, '#e6f2fa', 8)); o.push(R(74, 44, 82, 3, '#ffffff', 1));
    o.push(R(100, 68, 46, 26, '#5ab8ff', 10)); o.push(R(104, 71, 38, 4, '#c8ecff', 2));
    o.push(R(160, 48, 70, 14, '#6f8aa0', 5)); for (let i = 0; i < 4; i++) o.push(R(168 + i * 15, 44, 6, 22, '#9fd4ff', 3));
    o.push(P([[230, 44], [258, 50], [258, 60], [230, 66]], '#6f8aa0'));
    o.push(`<g stroke="#bfe8ff" stroke-width="3" stroke-linecap="round"><path d="M268 43 v24 M257 49 l22 12 M257 61 l22 -12"/></g>`);
    o.push(P([[82, 68], [96, 68], [90, 94], [76, 94]], '#6f8aa0'));
  } else if (k === 'pinball') {      // 핀볼: 벽에 맞으면 한 번 튕긴다
    o.push(R(60, 44, 70, 24, '#ff4fa3', 6)); o.push(R(64, 46, 62, 3, '#ffc2e0', 1)); o.push(R(30, 50, 32, 6, D, 2)); o.push(R(26, 48, 6, 22, D, 2));
    o.push(R(130, 48, 80, 12, D, 3)); o.push(R(210, 46, 16, 16, D, 3));
    for (let i = 0; i < 4; i++) o.push(C(146 + i * 16, 54, 4, '#ffd54a'));
    o.push(P([[84, 68], [98, 68], [92, 94], [78, 94]], D)); o.push(R(104, 66, 14, 30, '#ff4fa3', 3));
    o.push(`<path d="M232 30 l10 14 l12 -8 l8 16" fill="none" stroke="#ffd54a" stroke-width="3" stroke-dasharray="4 4"/>`); o.push(C(262, 52, 5, '#ffd54a'));
  } else if (k === 'seeker') {      // 시커: 조준선 근처 적에게 휘어 날아가는 유도탄
    o.push(P([[70, 50], [70, 64], [40, 72], [12, 72], [12, 54], [40, 50]], '#26303c')); o.push(R(10, 52, 6, 22, D));
    o.push(R(70, 42, 110, 28, '#26303c', 6)); o.push(R(74, 44, 102, 3, '#5f6f84', 1));
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) o.push(C(150 + c * 12, 50 + r * 12, 4, '#ff4d4d'));
    o.push(R(180, 46, 60, 18, D, 4)); o.push(P([[240, 44], [256, 55], [240, 66]], D));
    o.push(R(92, 26, 46, 14, D, 4)); o.push(`<circle cx="115" cy="33" r="5" fill="none" stroke="#ff4d4d" stroke-width="2"/>`); o.push(R(114, 32, 2, 2, '#ff4d4d', 0));
    o.push(P([[84, 70], [98, 70], [92, 96], [78, 96]], D));
  } else if (k === 'gravity') {      // 그래비티 웰: 적을 빨아들였다가 터지는 구체
    o.push(P([[70, 50], [70, 64], [40, 72], [12, 72], [12, 54], [40, 50]], '#1b1630')); o.push(R(10, 52, 6, 22, '#3a2d60'));
    o.push(R(70, 40, 100, 32, '#1b1630', 8)); o.push(R(74, 42, 92, 3, '#6d5bd0', 1));
    o.push(`<path d="M170 40 q30 -12 60 0 v32 q-30 12 -60 0 z" fill="#2a2148"/>`);
    o.push(C(236, 56, 20, '#120d24')); o.push(`<circle cx="236" cy="56" r="20" fill="none" stroke="#9c7bff" stroke-width="3"/><circle cx="236" cy="56" r="12" fill="none" stroke="#c6b2ff" stroke-width="2" stroke-dasharray="5 4"/>`); o.push(C(236, 56, 5, '#efe7ff'));
    o.push(P([[86, 72], [100, 72], [94, 98], [80, 98]], '#3a2d60')); o.push(R(96, 28, 40, 12, '#3a2d60', 4)); o.push(R(100, 31, 32, 6, '#9c7bff', 2));
  } else if (k === 'nail') {      // 타카: 맞은 적을 잠깐 바닥에 박아 둔다
    o.push(R(40, 46, 120, 30, '#ffb02e', 8)); o.push(R(44, 48, 112, 4, '#ffe0a0', 2)); o.push(R(40, 66, 120, 10, '#2b2f36', 3));
    o.push(R(160, 50, 60, 14, D, 3)); o.push(R(220, 44, 26, 26, '#2b2f36', 4)); o.push(R(246, 54, 18, 6, '#c9ced8', 1));
    o.push(R(70, 76, 110, 12, D, 3)); for (let i = 0; i < 9; i++) o.push(R(76 + i * 11, 78, 4, 8, '#c9ced8', 0));
    o.push(P([[52, 76], [70, 76], [64, 104], [46, 104]], '#2b2f36'));
  } else if (k === 'shock') {      // 쇼크 캐논: 앞쪽 부채꼴로 밀쳐내는 충격파
    o.push(P([[60, 50], [60, 66], [34, 72], [10, 72], [10, 54], [34, 50]], B)); o.push(R(8, 52, 6, 22, D));
    o.push(R(60, 40, 90, 34, B, 8)); o.push(R(64, 42, 82, 3, L, 1));
    o.push(P([[150, 44], [210, 30], [232, 30], [232, 84], [210, 84], [150, 70]], D));
    for (let i = 0; i < 3; i++) o.push(`<path d="M${244 + i * 10} ${36 + i * 2} q12 21 0 ${42 - i * 4}" fill="none" stroke="#3fe0c5" stroke-width="${4 - i}" stroke-linecap="round" opacity="${1 - i * .25}"/>`);
    o.push(R(166, 50, 40, 14, '#3fe0c5', 4)); o.push(P([[82, 74], [96, 74], [90, 100], [76, 100]], D));
  } else if (k === 'akimbo') {      // 쌍권총: 양손으로 번갈아 쏜다
    const one = (dx, dy, c) => { o.push(R(dx + 60, dy + 18, 108, 16, c, 3)); o.push(R(dx + 62, dy + 18, 104, 2, L, 1)); o.push(R(dx + 66, dy + 33, 90, 10, D, 3)); o.push(P([[dx + 70, dy + 40], [dx + 94, dy + 40], [dx + 84, dy + 80], [dx + 58, dy + 78]], D)); for (let i = 0; i < 4; i++) o.push(R(dx + 70 + i * 5, dy + 22, 2, 9, D, 0)); };
    one(40, 22, '#c9a04a'); one(0, 0, B);
  }
  return o.join('');
}

/* 무기 그림 SVG 한 장 (viewBox 를 그림에 맞춤) */
export function gunSvg(w, width = 260, height = 104) {
  const a = w.art; let inner, vb;
  if (a.special) { inner = special(a.special); vb = '0 0 276 110'; }
  else if (a.pistol) { inner = pistol(a); vb = '62 18 236 106'; }
  else {
    inner = gun(a);
    const r0 = a.r0 ?? 70, ex = r0 + (a.rl ?? 70) + (a.hl ?? 60) + (a.bl ?? 40) + (a.mz === 'supp' ? 46 : 16), W = ex + 14;
    vb = `-6 14 ${W} ${Math.round(Math.max(100, W / 2.5))}`;
  }
  return `<svg width="${width}" height="${height}" viewBox="${vb}" aria-hidden="true">${inner}</svg>`;
}
/* 캐릭터 손에 들린 총 (로비 그림): 총만 <g> 로, 대략 260 폭 */
export function gunInner(w) { const a = w.art; return a.special ? special(a.special) : a.pistol ? pistol(a) : gun(a); }

/* 스킨: 기본 회색 부품 색을 스킨 색으로 바꾼다 */
export const SKINS = {
  gold: { name: '황금', map: { '#3e444f': '#7a5a12', '#626a79': '#d4a520', '#858ea0': '#f2cf5a', '#b4bccb': '#fff1b8' } },
  neon: { name: '네온', map: { '#3e444f': '#141a2a', '#626a79': '#2a1f4a', '#858ea0': '#ff4fd8', '#b4bccb': '#7ff0ff' } },
  camo: { name: '정글 위장', map: { '#3e444f': '#2f3a22', '#626a79': '#5b6b3a', '#858ea0': '#8a7a4a', '#b4bccb': '#b8b08a' } },
  lava: { name: '용암', map: { '#3e444f': '#1c1210', '#626a79': '#3a1a12', '#858ea0': '#ff5a1a', '#b4bccb': '#ffc23a' } },
  frost: { name: '서리', map: { '#3e444f': '#3a5068', '#626a79': '#9fc4e0', '#858ea0': '#d8eefc', '#b4bccb': '#ffffff' } },
  candy: { name: '캔디', map: { '#3e444f': '#7a2a5a', '#626a79': '#ff8ac8', '#858ea0': '#8af0d0', '#b4bccb': '#fff0fa' } },
};
export function skinSvg(svg, id) { const m = SKINS[id]; if (!m) return svg; return svg.replace(/#[0-9a-f]{6}/gi, c => m.map[c.toLowerCase()] || c); }
