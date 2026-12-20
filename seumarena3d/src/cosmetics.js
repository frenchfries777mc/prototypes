// 스틱맨 치장품 (모자). 무기와 상관없이 내가 고른 것을 쓴다.
// 모양은 머리 반지름 = 1, 머리 가운데 = (0,0), 위쪽이 +y 인 좌표로 적어 두고 SVG(로비)와 3D(경기) 둘 다 여기서 만든다.
const p = (pts, c) => ({ t: 'p', pts, c }), r = (x, y, w, h, c) => p([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c);
const arc = (cx, cy, rx, ry, a0, a1, n = 14) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return o; };
const circ = (cx, cy, rr, c) => p(arc(cx, cy, rr, rr, 0, Math.PI * 2, 20), c);
export const COS = [
  { id: 'none', name: '없음', tier: '일반', free: 1, parts: [] },
  { id: 'cap', name: '야구 모자', tier: '일반', free: 1, parts: [p(arc(0, -.1, 1, .95, 0, Math.PI), '#2b2f38'), r(-.05, -.12, 1.5, .24, '#2b2f38')] },
  { id: 'helmet', name: '철모', tier: '일반', free: 1, parts: [p(arc(0, -.08, 1.06, 1.04, 0, Math.PI), '#5e6b3a'), r(-1.18, -.18, 2.36, .2, '#4c5730')] },
  { id: 'beret', name: '베레모', tier: '고급', parts: [p([[-1.02, .38], [.95, .42], [1.12, .62], [.6, 1.02], [-.4, 1.08], [-.95, .8]], '#8a1f2a')] },
  { id: 'goggles', name: '고글', tier: '고급', parts: [r(-1.05, .08, 2.1, .2, '#26262c'), circ(.42, .18, .34, '#26262c'), circ(.42, .18, .22, '#8fe4ff')] },
  { id: 'hood', name: '두건', tier: '고급', parts: [p(arc(0, -.15, 1.12, 1.2, 0, Math.PI).concat([[-1.12, -.4], [1.12, -.4]].reverse()), '#4c5a3a'), r(-1, .1, 2, .14, '#3a4630')] },
  { id: 'headband', name: '머리띠', tier: '희귀', parts: [r(-1.02, .3, 2.04, .26, '#e83a3a'), p([[-.95, .4], [-1.6, .05], [-1.5, -.1], [-.9, .3]], '#e83a3a'), p([[-.95, .36], [-1.4, -.25], [-1.25, -.32], [-.88, .3]], '#c02a2a')] },
  { id: 'cat', name: '고양이 귀', tier: '희귀', parts: [p([[-.85, .5], [-.75, 1.45], [-.15, .92]], '#2b2f38'), p([[-.68, .7], [-.65, 1.2], [-.33, .9]], '#ff9ac0'), p([[.85, .5], [.75, 1.45], [.15, .92]], '#2b2f38'), p([[.68, .7], [.65, 1.2], [.33, .9]], '#ff9ac0')] },
  { id: 'tophat', name: '실크해트', tier: '희귀', parts: [r(-1.2, .72, 2.4, .2, '#1d1d24'), r(-.72, .88, 1.44, 1.2, '#1d1d24'), r(-.72, .95, 1.44, .2, '#c02a3a')] },
  { id: 'party', name: '고깔모자', tier: '영웅', parts: [p([[-.62, .7], [.62, .7], [.05, 2.05]], '#ffd54a'), p([[-.4, 1.15], [.4, 1.15], [.27, 1.42], [-.2, 1.42]], '#ff4d8a'), p([[-.12, 1.68], [.22, 1.68], [.12, 1.85], [0, 1.85]], '#3fe0c5'), circ(.05, 2.08, .16, '#ff4d8a')] },
  { id: 'horns', name: '악마 뿔', tier: '영웅', parts: [p([[-.75, .6], [-.4, .8], [-.95, 1.6], [-1.1, 1.0]], '#d0202a'), p([[.75, .6], [.4, .8], [.95, 1.6], [1.1, 1.0]], '#d0202a')] },
  { id: 'crown', name: '왕관', tier: '영웅', parts: [p([[-.8, .62], [.8, .62], [.9, 1.42], [.45, 1.0], [0, 1.5], [-.45, 1.0], [-.9, 1.42]], '#ffcf3a'), r(-.8, .62, 1.6, .18, '#d9a520'), circ(0, .95, .12, '#ff4d4d'), circ(-.5, .82, .08, '#3fe0c5'), circ(.5, .82, .08, '#3fe0c5')] },
  { id: 'halo', name: '천사 링', tier: '영웅', ring: 1, parts: [p(arc(0, 1.42, .78, .2, 0, Math.PI * 2, 24).concat(arc(0, 1.42, .56, .11, Math.PI * 2, 0, 24)), '#ffe680')] },
  { id: 'wizard', name: '마법사 모자', tier: '영웅', parts: [r(-1.3, .55, 2.6, .2, '#4a2a8a'), p([[-.8, .72], [.8, .72], [.45, 1.6], [.95, 2.2], [.1, 1.9], [-.4, 1.5]], '#5a32a8'), circ(.1, 1.2, .1, '#ffd54a')] },
];
export const COSM = Object.fromEntries(COS.map(c => [c.id, c]));
/* 로비 SVG: 머리 가운데 (cx,cy), 반지름 R */
export function hatSvg(id, cx = 200, cy = 96, R = 52) {
  const c = COSM[id]; if (!c) return '';
  return c.parts.map(s => `<path d="M${s.pts.map(([x, y]) => `${(cx + x * R).toFixed(1)} ${(cy - y * R).toFixed(1)}`).join('L')}Z" fill="${s.c}" fill-rule="evenodd"/>`).join('');
}
/* 아이콘 하나 (머리 + 모자) */
export function cosIcon(id, size = 64, tc = '#5aa9ff') {
  return `<svg width="${size}" height="${size}" viewBox="120 -20 160 160" aria-hidden="true"><circle cx="200" cy="96" r="52" fill="${tc}"/>${hatSvg(id)}</svg>`;
}
