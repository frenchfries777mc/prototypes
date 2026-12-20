// 봇: 원본 봇처럼 가까운 적을 노리고, 원거리는 거리를 재며 옆으로 움직이고, 근접은 파고들고, 체력이 낮으면 물러난다.
import { S, dist, angTo, losClear, flowFrom, rnd, clamp, tileAt, blocksWalk, bushAt, B, laneY } from './sim.js';

const LV = [
  { aim: .26, lead: .45, react: .38, sk: .55, ult: .5, kdash: .5 },     // 쉬움
  { aim: .15, hs: .14, lead: .75, react: .24, sk: .9, ult: .8, kdash: .8 },      // 보통
  { aim: .08, lead: .9, react: .14, sk: 1.3, ult: 1.2, kdash: 1.2 },    // 어려움
];
export let BOT_LEVEL = 1;
export const setBotLevel = n => { BOT_LEVEL = n; };

export function visibleTo(f, e) {        // 덤불 속 적은 가까이 가거나 방금 공격했을 때만 보인다
  if (e.dead) return false;
  if (!e.inBush) return true;
  if (dist(f, e) < 2.3) return true;
  if (S.t - e.lastAtk < .8 || S.t - e.lastHurt < .6) return true;
  return false;
}

export function think(f, dt) {
  const inp = f.input, a = f.ai, L = LV[a.lv ?? BOT_LEVEL];
  inp.fire = false;
  if (f.dead) { a.target = null; a.flee = undefined; return; }
  if (a.flee === undefined) a.flee = Math.random() < .5;
  a.t = (a.t || 0) - dt; a.strafeT = (a.strafeT || 0) - dt; a.pathT = (a.pathT || 0) - dt;
  // 목표 고르기
  if (a.t <= 0) {
    a.t = L.react;
    let best = null, bs = 1e9;
    for (const e of S.fighters) {
      if (e.team === f.team || !visibleTo(f, e)) continue;
      const d = dist(f, e); if (d > Math.max(13, f.h.range + 3)) continue;
      const sc = d + (e.hp / e.mhp) * 3 - (e === a.target ? 1.5 : 0);
      if (sc < bs) { bs = sc; best = e; }
    }
    a.target = best;
    if (best) a.mem = { x: best.x, y: best.y, t: S.t };
  }
  const e = a.target && !a.target.dead && visibleTo(f, a.target) ? a.target : null;
  pickWeapon(f, e, a);
  const melee = f.h.type === 'melee', range = f.h.range;
  const low = f.hp / f.mhp < .3 && a.flee;
  let goal = null, mx = 0, my = 0;
  // 위험한 원(경고·불길)에서 나오기
  const esc = escapeDanger(f);
  if (esc) { mx = esc[0]; my = esc[1]; }
  else if (low) {      // 회복하러 물러나기
    goal = healSpot(f);
  } else if (e) {
    const d = dist(f, e), see = losClear(f.x, f.y, e.x, e.y);
    const want = melee ? .6 : range * (f.h.cat === 'sr' ? .75 : f.h.cat === 'sg' ? .55 : f.h.id === 'inferno' ? .5 : .62);
    if (!see || d > want + 1.2) goal = e;
    else {
      if (a.strafeT <= 0) { a.strafeT = rnd(.5, 1.3); a.sdir = Math.random() < .5 ? -1 : 1; }
      const ang = angTo(f, e), perp = ang + Math.PI / 2 * a.sdir;
      const radial = melee ? 1 : clamp((d - want) * .9, -1, 1);
      mx = Math.cos(perp) * (melee ? .35 : .8) + Math.cos(ang) * radial; my = Math.sin(perp) * (melee ? .35 : .8) + Math.sin(ang) * radial;
    }
  } else if (a.mem && S.t - a.mem.t < 4) goal = a.mem;
  else if (S.mode.rounds) goal = S.fighters.find(x => x.team !== f.team && !x.dead) || roamSpot(f);      // 듀얼: 숨은 상대도 찾아간다
  else goal = roamSpot(f);
  if (goal) { const v = pathDir(f, goal); mx = v[0]; my = v[1]; }
  const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
  inp.mx = mx; inp.my = my;
  // 조준과 공격
  if (e) {
    const d = dist(f, e), spdShot = f.h.gun ? f.h.gun.spd : 12;
    let t = melee ? 0 : Math.min(d / spdShot, .8) * L.lead;
    const err = (Math.random() - .5) * 2 * L.aim * (a.errK ?? 1);
    a.errK = clamp((a.errK ?? 1) * .98 + (Math.random() - .5) * .1, .5, 1.5);
    const px = e.x + (e.vx || 0) * t, py = e.y + (e.vy || 0) * t, aa = Math.atan2(py - f.y, px - f.x) + err, dd = Math.hypot(px - f.x, py - f.y);
    inp.ax = f.x + Math.cos(aa) * dd; inp.ay = f.y + Math.sin(aa) * dd;
    f.slope = ((e.z || 0) + (Math.random() < (L.hs ?? .14) ? .95 : .3 + Math.random() * .4) - (f.z || 0) - .98) / Math.max(1, d);      // 가끔 머리를 노린다
    const see = losClear(f.x, f.y, e.x, e.y);
    if (see && d < range + (melee ? .2 : .3)) inp.fire = true;
    inp.ads = !!f.h.gun && (f.h.gun.scope || f.h.cat === 'sp') && see && d > 4;
    inp.sprint = !see && d > 6;      // 적이 안 보이면 달려서 접근
  } else {
    f.slope = 0; inp.ads = false; inp.sprint = true;      // 싸움이 없으면 달려서 이동
    if (f.h.gun && f.ammo < f.h.gun.mag * .6) inp.reload = true;      // 싸움이 없을 때 미리 재장전
    if (Math.hypot(mx, my) > .1) { inp.ax = f.x + mx * 3; inp.ay = f.y + my * 3; }
  }
}

function escapeDanger(f) {
  for (const s of S.strikes) {
    if (s.kind === 'none' || s.team === f.team) continue;
    const d = Math.hypot(f.x - s.x, f.y - s.y); if (d < s.r + .5) return d > .01 ? [(f.x - s.x) / d, (f.y - s.y) / d] : [1, 0];
  }
  for (const z of S.zones) {
    if (z.team === f.team || z.kind === 'circle' && false) continue;
    if (z.kind !== 'fire' && z.kind !== 'circle') continue;
    const d = Math.hypot(f.x - z.x, f.y - z.y); if (d < z.r + .3) return d > .01 ? [(f.x - z.x) / d, (f.y - z.y) / d] : [1, 0];
  }
  return null;
}
let heals = null, healMap = null;
function healSpot(f) {
  if (healMap !== S.grid) { healMap = S.grid; heals = []; for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) if (S.grid[r][c] === 'h') heals.push({ x: c + .5, y: r + .5 }); }
  let best = null, bd = 1e9; for (const h of heals) { const d = dist(f, h); if (d < bd) { bd = d; best = h; } }
  return best || { x: f.team === 0 ? 2 : S.cols - 2, y: S.rows / 2 };
}
function roamSpot(f) {
  const a = f.ai;
  if (!a.roam || dist(f, a.roam) < 1 || S.t > a.roamT) {
    a.roamT = S.t + rnd(3, 6);
    // 대개 가장 가까운 적 쪽(대충 그 근처)으로 간다: 큰 맵에서도 싸움이 나게
    // 자기 길(위·가운데·아래)에 있는 적만 쫓고, 없으면 그 길을 따라 적 기지 쪽으로 나아간다
    const ly = laneY(f.lane ?? 1), band = S.rows * .2;
    // 가끔(20%) 옆 길로 돌아 들어가서 적의 옆·뒤를 친다
    if (S.mode.per > 2 && Math.random() < .2) {
      const foes = S.fighters.filter(e => e.team !== f.team && !e.dead);
      if (foes.length) { const e = foes[Math.floor(Math.random() * foes.length)], dir = f.team === 0 ? 1 : -1;
        for (let k = 0; k < 20; k++) { const x = clamp(e.x + dir * rnd(3, 9), 2, S.cols - 2), y = clamp(e.y + (Math.random() < .5 ? -1 : 1) * rnd(6, 12), 2, S.rows - 2); if (!blocksWalk(Math.floor(x), Math.floor(y))) { a.roam = { x, y }; a.roamT = S.t + rnd(6, 9); return a.roam; } } }
    }
    let foe = null, fd = 1e9; for (const e of S.fighters) if (e.team !== f.team && !e.dead && (S.mode.per <= 2 || Math.abs(e.y - ly) < band)) { const d = dist(f, e); if (d < fd) { fd = d; foe = e; } }
    if (!foe && S.mode.per > 2) { const dir = f.team === 0 ? 1 : -1; for (let k = 0; k < 20; k++) { const x = clamp(f.x + dir * rnd(8, 18), 2, S.cols - 2), y = clamp(ly + rnd(-5, 5), 2, S.rows - 2); if (!blocksWalk(Math.floor(x), Math.floor(y))) { a.roam = { x, y }; return a.roam; } } }
    if (foe && Math.random() < .8) { for (let k = 0; k < 20; k++) { const x = foe.x + rnd(-6, 6), y = foe.y + rnd(-6, 6); if (x > 1 && y > 1 && x < S.cols - 1 && y < S.rows - 1 && !blocksWalk(Math.floor(x), Math.floor(y))) { a.roam = { x, y }; return a.roam; } } }
    for (let k = 0; k < 20; k++) { const x = rnd(3, S.cols - 3), y = rnd(2, S.rows - 2); if (!blocksWalk(Math.floor(x), Math.floor(y))) { a.roam = { x, y }; break; } }
  }
  return a.roam || { x: S.cols / 2, y: S.rows / 2 };
}
/* 목표 칸에서 퍼진 거리장을 따라 한 칸씩 */
const flows = new Map();
function pathDir(f, g) {
  const key = Math.floor(g.x) + ',' + Math.floor(g.y);
  let fl = flows.get(key);
  if (!fl || fl.grid !== S.grid) { fl = { d: flowFrom(g.x, g.y), grid: S.grid }; flows.set(key, fl); if (flows.size > 200) flows.delete(flows.keys().next().value); }
  const W = S.cols, c = Math.floor(f.x), r = Math.floor(f.y), here = fl.d[c + r * W];
  if (here <= 1 || here < 0) { const dx = g.x - f.x, dy = g.y - f.y, l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; }
  let bc = c, br = r, bv = here;
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const nc = c + dc, nr = r + dr, v = fl.d[nc + nr * W];
    if (v < 0 || v >= bv) continue;
    if (dc && dr && (blocksWalk(c + dc, r) || blocksWalk(c, r + dr))) continue;     // 대각선은 모서리를 깎지 않게
    bc = nc; br = nr; bv = v;
  }
  const dx = bc + .5 - f.x, dy = br + .5 - f.y, l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
}

/* 무기 고르기: 붙으면 냉병기, 주무기 재장전 중이거나 가끔은 특수 무기, 특수 탄을 다 쓰면 주무기 */
function pickWeapon(f, e, a) {
  if (!f.kit || f.kit.length < 3 || S.t - f.swapT < .6) return;
  const inp = f.input, d = e ? dist(f, e) : 99, spAmmo = f.ws === 1 ? f.ammo : f.ammoBy[f.kit[1]] ?? 1;
  let want = 0;
  if (e && d < 1.9) want = 2;
  else if (f.ws === 1 && spAmmo > 0 && f.reloadT <= 0 && e) want = 1;
  else if (e && spAmmo > 0 && (f.ws === 0 && f.reloadT > .4 || (a.spT ?? 0) < S.t && Math.random() < .01)) { want = 1; a.spT = S.t + rnd(8, 16); }
  else if (f.ws === 2 && d < 3) want = 2;
  if (want !== f.ws) inp.swap = want;
}
