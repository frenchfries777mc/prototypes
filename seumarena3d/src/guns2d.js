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
  const o = [];
  if (k === 'crossbow') {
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
