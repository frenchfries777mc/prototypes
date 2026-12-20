// 경험치·레벨·무기 해금. 이 브라우저(localStorage)에 저장. 레벨에는 끝이 없다.
import { HEROES, ROSTER } from './sim.js';
import { CATS } from './heroes.js';

const KEY = 'sa3d.prog';
const blank = () => ({ xp: 0, kills: {}, snipe: 0, lmgMvp: 0, pistolWins: 0, best: {}, unlocked: [], seen: [], matches: 0, wins: 0, deaths: 0, heads: 0, dealt: 0,
  tickets: 10, shards: 0, cos: { own: [], on: 'none' }, pity: { leg: 0, skin: 0 }, skins: {}, skinOn: {}, pulls: 0 });
let P = blank();
try { P = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { } };

export const need = lv => 300 + 40 * (lv - 1);      // lv → lv+1 에 필요한 경험치
export function levelOf(xp) { let lv = 1; while (xp >= need(lv)) { xp -= need(lv); lv++; } return { lv, cur: xp, next: need(lv) }; }
export const level = () => levelOf(P.xp);

const CH = {
  smg25: { txt: '기관단총으로 한 판에 25 처치', v: () => P.best.smg || 0, n: 25 },
  sg18: { txt: '산탄총으로 한 판에 18 처치', v: () => P.best.sg || 0, n: 18 },
  snipe150: { txt: '저격총 한 발(80 피해 이상)로 처치 150번', v: () => P.snipe, n: 150 },
  lmgMvp15: { txt: '기관총으로 팀 최다 처치 15판', v: () => P.lmgMvp, n: 15 },
  melee8: { txt: '냉병기로 한 판에 8 처치', v: () => P.best.melee || 0, n: 8 },
  pistolWin10: { txt: '권총만 들고 경기 10번 이기기', v: () => P.pistolWins, n: 10 },
};
const catName = id => CATS.find(c => c.id === id).name;

/* 조건 목록: [{txt, v, n}] — 모두 채우면 해금 */
export function conds(w) {
  const u = w.un, out = [];
  if (u.start) return out;
  if (u.gacha) return [{ txt: '보급에서만 나와요', v: 0, n: 1, gacha: 1 }];
  if (u.lv) out.push({ txt: `레벨 ${u.lv}`, v: level().lv, n: u.lv });
  if (u.kills) out.push({ txt: `${catName(u.kills[0])} 처치 ${u.kills[1]}`, v: P.kills[u.kills[0]] || 0, n: u.kills[1] });
  if (u.ch) { const c = CH[u.ch]; out.push({ txt: c.txt, v: c.v(), n: c.n }); }
  return out;
}
export const isOpen = id => { const w = HEROES[id]; return !!w && (w.un.start || P.unlocked.includes(id)); };
export const isNew = id => isOpen(id) && !HEROES[id].un.start && !P.seen.includes(id);
export function markSeen(id) { if (!P.seen.includes(id)) { P.seen.push(id); save(); } }
export const openCount = () => ROSTER.filter(isOpen).length;
export const anyNew = () => ROSTER.some(isNew);
function refresh() {
  const got = [];
  for (const id of ROSTER) if (!isOpen(id)) { const c = conds(HEROES[id]); if (c.length && c.every(x => x.v >= x.n)) { P.unlocked.push(id); got.push(id); } }
  return got;
}

/* 경기 결과 반영: me = 내 fighter, won/draw, snipes = 이번 판 한 발 처치 수 */
export function award(me, w, snipes, heads = 0) {
  const cat = HEROES[(me.kit || [me.hero])[0]].cat, won = w === me.team, before = level();
  const mvp = me.kills > 0 && me.kills >= me.teamBest;
  const items = [['경기 끝까지', 30], [`처치 ${me.kills}번`, me.kills * 5], [won ? '승리' : w < 0 ? '무승부' : '패배', won ? 60 : 15]];
  if (mvp) items.push(['팀 최다 처치', 20]);
  const gained = items.reduce((a, b) => a + b[1], 0);
  P.xp += gained; P.matches++; if (won) P.wins++; P.deaths += me.deaths || 0; P.heads += heads; P.dealt += Math.round(me.dealt || 0);
  for (const [c, n] of Object.entries(me.kc || { [cat]: me.kills })) { P.kills[c] = (P.kills[c] || 0) + n; P.best[c] = Math.max(P.best[c] || 0, n); }
  if (cat === 'sr') P.snipe += snipes;
  if (cat === 'lmg' && mvp) P.lmgMvp++;
  if (cat === 'pistol' && won) P.pistolWins++;
  const got = refresh(), after = level(), tk = 1 + 5 * Math.max(0, after.lv - before.lv);
  P.tickets += tk; save();
  return { items, gained, before, after, got, tickets: tk };
}
refresh(); save();
export const progress = P;
/* 스킨: 무기마다 가진 스킨 목록과 씌운 스킨 */
export const skinOf = id => (P.skinOn[id] && (P.skins[id] || []).includes(P.skinOn[id])) ? P.skinOn[id] : null;
export function setSkin(id, sk) { if (sk) P.skinOn[id] = sk; else delete P.skinOn[id]; save(); }
export const hasSkin = (id, sk) => (P.skins[id] || []).includes(sk);
export function giveSkin(id, sk) { (P.skins[id] ||= []).includes(sk) || P.skins[id].push(sk); }
import { COSM } from './cosmetics.js';
export const hasCos = id => !!COSM[id] && (COSM[id].free || P.cos.own.includes(id));
export function giveCos(id) { if (!P.cos.own.includes(id)) P.cos.own.push(id); }
export const cosOn = () => hasCos(P.cos.on) ? P.cos.on : 'none';
export function setCos(id) { if (hasCos(id)) { P.cos.on = id; save(); } }
export function giveWeapon(id) { if (!P.unlocked.includes(id)) P.unlocked.push(id); }
