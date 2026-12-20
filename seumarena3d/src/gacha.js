// 보급(뽑기). 보급권은 경기를 해서만 얻는다 (1판 1장, 레벨업 5장).
// 확률: 전설 1% · 영웅 5% · 희귀 19% · 고급 75%. 80번 안에 전설 확정, 10회는 희귀 이상 1개 확정. 중복은 조각으로.
import { HEROES, ROSTER } from './sim.js';
import { SKINS } from './guns2d.js';
import * as PG from './progress.js';
import { COS } from './cosmetics.js';

export const SKIN_TIER = { gold: '영웅', lava: '영웅', neon: '희귀', frost: '희귀', camo: '고급', candy: '고급' };
export const SHARD = { 고급: 5, 희귀: 10, 영웅: 25, 전설: 60 };
export const PITY = { leg: 80, skin: 50 };
export const EXCHANGE = 300;
const pickOne = a => a[Math.floor(Math.random() * a.length)];
export const legends = () => ROSTER.filter(id => HEROES[id].tier === '전설');
export const skinable = () => ROSTER.filter(id => !HEROES[id].art.special && HEROES[id].tier !== '전설');

/* 이번 주 확률 UP 전설 (매주 월요일에 바뀜) */
export function featured() {
  const L = legends(), wk = Math.floor((Date.now() / 864e5 + 3) / 7);      // 1970-01-01 은 목요일 → +3 이면 월요일 기준
  const id = L[((wk % L.length) + L.length) % L.length];
  const left = 7 - Math.floor((Date.now() / 864e5 + 3) % 7);
  return { id, left };
}
export const BANNERS = {
  leg: { name: '전설 무기 보급', rates: [['전설', .01], ['영웅', .05], ['희귀', .19], ['고급', .75]], pity: 'leg', skinK: .3 },
  skin: { name: '스킨 · 치장 보급', rates: [['영웅', .06], ['희귀', .19], ['고급', .75]], pity: 'skin', skinK: 1 },
  std: { name: '상시 보급', rates: [['전설', .01], ['영웅', .05], ['희귀', .19], ['고급', .75]], pity: 'leg', skinK: .5 },
};
function rollTier(b) {
  let r = Math.random();
  for (const [t, p] of b.rates) { if (r < p) return t; r -= p; }
  return '고급';
}
function itemOf(bk, tier) {
  const b = BANNERS[bk];
  if (tier === '전설') { const f = featured().id; return { type: 'w', id: bk === 'leg' && Math.random() < .5 ? f : pickOne(legends()), tier }; }
  const ws = ROSTER.filter(id => HEROES[id].tier === tier && !HEROES[id].un.start);
  const ss = Object.keys(SKINS).filter(k => SKIN_TIER[k] === tier);
  if (ss.length && (Math.random() < b.skinK || !ws.length)) {
    const cs = COS.filter(c => !c.free && c.tier === tier);
    if (cs.length && Math.random() < .5) return { type: 'c', id: pickOne(cs).id, tier };      // 스틱맨 치장품
    return { type: 's', id: pickOne(skinable().filter(PG.isOpen)), skin: pickOne(ss), tier };      // 가진 무기에만 스킨
  }
  return { type: 'w', id: pickOne(ws), tier };
}
/* n번 보급. 보급권이 모자라면 null */
export function pull(bk, n) {
  const P = PG.progress, b = BANNERS[bk];
  if (P.tickets < n) return null;
  P.tickets -= n; P.pulls += n;
  const top = b.rates[0][0], out = [];
  for (let i = 0; i < n; i++) {
    P.pity[b.pity] = (P.pity[b.pity] || 0) + 1;
    let tier = P.pity[b.pity] >= PITY[b.pity] ? top : rollTier(b);
    if (n >= 10 && i === n - 1 && !out.some(x => x.tier !== '고급') && tier === '고급') tier = '희귀';
    if (tier === top) P.pity[b.pity] = 0;
    out.push(itemOf(bk, tier));
  }
  for (const it of out) grant(it);
  PG.save();
  return out;
}
function grant(it) {
  const P = PG.progress;
  const have = it.type === 'w' ? PG.isOpen(it.id) : it.type === 'c' ? PG.hasCos(it.id) : PG.hasSkin(it.id, it.skin);
  it.isNew = !have;
  if (have) { it.shards = SHARD[it.tier]; P.shards += it.shards; }
  else if (it.type === 'w') PG.giveWeapon(it.id); else if (it.type === 'c') PG.giveCos(it.id); else PG.giveSkin(it.id, it.skin);
}
/* 조각 300 → 이번 주 확률 UP 전설 */
export function exchange() {
  const P = PG.progress, f = featured().id;
  if (P.shards < EXCHANGE || PG.isOpen(f)) return false;
  P.shards -= EXCHANGE; PG.giveWeapon(f); PG.save(); return f;
}
