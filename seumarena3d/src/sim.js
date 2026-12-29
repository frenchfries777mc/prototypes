// 판 계산(규칙·충돌·피해). three.js 를 쓰지 않아서 Node 에서도 돌릴 수 있다(tools/sim_test.mjs).
// 단위는 타일(원본의 64px = 1). 화면 쪽은 S.ev 로 나오는 사건과 S.fighters / S.shots / S.zones / S.strikes 를 읽어서 그린다.
import { MAPS } from './maps.js';

export const SPEED = 205 / 64;          // 원본 SPEED 205px/s
export const DASH_D = 3.2, DASH_T = .16, DASH_CD = 1.5;
export const ULT_CD = 45, ULT_KILL = 10, CD1 = 5, CD2 = 10;
export const RESPAWN = 3, SPAWN_SHIELD = 1.5, AW_TIME = 12.5;
export const R_BODY = .31;

export const MODES = {
  team: { id: 'team', name: '팀 아웃', desc: '8대8 · 먼저 60킬 하는 팀이 이겨요 · 3분', per: 8, win: 60, time: 180, respawn: true },
  duel: { id: 'duel', name: '듀얼 배틀', desc: '1대1 · 3판 2선승 · 부활 없음', per: 1, win: 2, time: 0, respawn: false, rounds: true },
};

export const S = {
  t: 0, fighters: [], shots: [], zones: [], strikes: [], ev: [], nextId: 1,
  map: null, grid: null, cols: 0, rows: 0, mode: MODES.team, score: [0, 0], timeLeft: 0, overtime: false,
  over: false, winner: -1, phase: 'play', phaseT: 0, round: 1, timeScale: 1, hitstop: 0, ventT: 8,
};

export const HEROES = {};       // heroes.js 가 채운다
export const ROSTER = [];

/* ---------- 작은 도구 ---------- */
export const rnd = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const angTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const emit = (type, o) => { o.type = type; S.ev.push(o); return o; };
const id = () => S.nextId++;

/* ---------- 타일 ---------- */
export const tile = (c, r) => (c < 0 || r < 0 || c >= S.cols || r >= S.rows) ? '#' : S.grid[r][c];
export const tileAt = (x, y) => tile(Math.floor(x), Math.floor(y));
export const isWall = (c, r) => tile(c, r) === '#';
export const blocksWalk = (c, r) => { const t = tile(c, r); return t === '#' || t === 'w'; };
export const wallAt = (x, y) => isWall(Math.floor(x), Math.floor(y));
export const bushAt = (x, y) => tileAt(x, y) === 'g';
export const isBorder = (c, r) => c <= 0 || r <= 0 || c >= S.cols - 1 || r >= S.rows - 1;

/* 선분 위에 벽이 있는지 (총알이 지나가는지): 짧은 간격으로 걸으며 본다 */
export function losClear(ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / .2);
  for (let i = 1; i < n; i++) { const k = i / n; if (wallAt(ax + (bx - ax) * k, ay + (by - ay) * k)) return false; }
  return true;
}

/* 원과 타일 격자 충돌: 축마다 따로 밀어서 벽을 따라 미끄러지게 */
function collides(x, y, r, fly) {
  const c0 = Math.floor(x - r), c1 = Math.floor(x + r), r0 = Math.floor(y - r), r1 = Math.floor(y + r);
  for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
    const blocked = fly ? (fly === 2 ? isBorder(cc, rr) : isWall(cc, rr)) : blocksWalk(cc, rr);
    if (!blocked) continue;
    const nx = clamp(x, cc, cc + 1), ny = clamp(y, rr, rr + 1);
    if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return true;
  }
  return false;
}
export const canStand = (x, y, r = R_BODY) => !collides(x, y, r);
export function moveBody(f, dx, dy, fly) {
  let hit = false;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .15));
  for (let i = 0; i < steps; i++) {
    const sx = dx / steps, sy = dy / steps;
    if (!collides(f.x + sx, f.y, f.r, fly)) f.x += sx; else hit = true;
    if (!collides(f.x, f.y + sy, f.r, fly)) f.y += sy; else hit = true;
  }
  return hit;
}
/* 물·벽 속에 갇히면 가장 가까운 빈 자리로 꺼낸다 */
export function unstick(f) { if (collides(f.x, f.y, f.r)) { const p = freeNear(f.x, f.y); f.x = p.x; f.y = p.y; } }
export function freeNear(x, y) {
  if (!collides(x, y, R_BODY)) return { x, y };
  for (let rad = .5; rad < 14; rad += .5) for (let a = 0; a < 16; a++) {
    const px = x + Math.cos(a / 16 * Math.PI * 2) * rad, py = y + Math.sin(a / 16 * Math.PI * 2) * rad;
    if (!collides(px, py, R_BODY)) return { x: px, y: py };
  }
  return { x, y };
}

/* 길찾기: 목표 칸에서 퍼지는 거리장 (봇이 벽을 돌아가게) */
export function flowFrom(tx, ty) {
  const W = S.cols, H = S.rows, d = new Int16Array(W * H).fill(-1), q = [];
  const c0 = clamp(Math.floor(tx), 0, W - 1), r0 = clamp(Math.floor(ty), 0, H - 1);
  d[c0 + r0 * W] = 0; q.push(c0 + r0 * W);
  for (let qi = 0; qi < q.length; qi++) {
    const k = q[qi], c = k % W, r = (k - c) / W;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr; if (nc < 0 || nr < 0 || nc >= W || nr >= H) continue;
      const nk = nc + nr * W; if (d[nk] >= 0 || blocksWalk(nc, nr)) continue;
      d[nk] = d[k] + 1; q.push(nk);
    }
  }
  return d;
}

/* ---------- 경기 준비 ---------- */
export function loadMap(i) {
  S.map = MAPS[i]; S.grid = S.map.grid.map(r => r.split('')); S.rows = S.grid.length; S.cols = S.grid[0].length;
}
/* 길(레인): 맵 위·가운데·아래. 팀원이 세 길로 나뉘어 움직이고 되살아나서, 적이 여러 방향에서 온다 */
export const LANES = [.2, .5, .8];
export const laneY = l => S.rows * LANES[l];
export function spawnPoint(team, slot, per, lane) {
  const x = team === 0 ? 2.2 : S.cols - 2.2;
  if (per === 1) return freeNear(x, S.rows / 2);
  const l = lane ?? slot % 3;
  return freeNear(x, laneY(l) + ((slot / 3 | 0) - .5) * 2.2);
}

export function makeFighter(team, slot, heroId, o = {}) {
  const h = HEROES[heroId], kit = o.kit || [heroId];
  const f = {
    id: id(), team, slot, lane: slot % 3, hero: heroId, h, name: o.name || h.name, isPlayer: !!o.player, bot: !o.player,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, r: R_BODY, aim: team === 0 ? 0 : Math.PI, tx: 0, ty: 0,
    hp: h.hp, mhp: h.hp, dead: false, respawnT: 0, kills: 0, deaths: 0, dealt: 0, streak: 0,
    atkCd: 0, dashCd: 0, skCd: [0, 0], ultCd: ULT_CD * .5, sk: (o.loadout || h.loadout || h.skills.slice(0, 2).map(s => s.id)).map(k => h.skills.find(s => s.id === k)),
    dash: null, knock: null, stun: 0, root: 0, slowT: 0, slowK: 1, buffs: {}, dots: [], shield: 0, spawnT: 0,
    lastAtk: -9, lastHurt: -9, lastBy: null, swingT: -9, swingKind: '', castT: -9, flash: 0, chan: null,
    aw: { g: 0, t: 0 }, st: {}, moving: 0, kit, ws: 0, lastWs: 1, ammoBy: {}, swapT: -9, kc: {}, ammo: h.gun ? h.gun.mag : 0, reloadT: 0, ads: false, inBush: false, seenT: 0, ai: {}, input: blankInput(),
  };
  return f;
}
export const blankInput = () => ({ mx: 0, my: 0, ax: 0, ay: 0, fire: false, firePress: false, dash: false, sk: [false, false], ult: false, reload: false, ads: false, jump: false, sprint: false, swap: -1 });

export function startMatch(o) {
  const mode = MODES[o.mode || 'team'];
  S.mode = mode; S.t = 0; S.fighters = []; S.shots = []; S.zones = []; S.strikes = []; S.ev = []; S.score = [0, 0];
  S.timeLeft = mode.time; S.overtime = false; S.over = false; S.winner = -1; S.round = 1; S.phase = 'intro'; S.phaseT = 2.2; S.ventT = rnd(6, 9);
  loadMap(o.map ?? 0);
  const used = new Set(o.player ? [o.player.hero] : []);
  const gunCat = k => !['sp', 'melee'].includes(HEROES[k].cat);
  const pool = ROSTER.filter(k => !used.has(k) && gunCat(k));
  for (let team = 0; team < 2; team++) for (let i = 0; i < mode.per; i++) {
    const slot = mode.per === 1 ? 1 : i;
    const me = o.player && team === 0 && slot === (mode.per === 1 ? 1 : Math.floor(mode.per / 2));
    let hero;
    if (me) hero = o.player.hero; else { if (!pool.length) pool.push(...ROSTER.filter(gunCat)); hero = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; }
    const kit = me && o.player.kit ? o.player.kit : [hero, pick(ROSTER.filter(k => HEROES[k].cat === 'sp')), pick(ROSTER.filter(k => HEROES[k].cat === 'melee'))];
    const f = makeFighter(team, slot, kit[0], me ? { player: true, name: o.player.name || '나', kit } : { name: HEROES[kit[0]].name, kit });
    if (o.botLevel != null) f.ai.lv = o.botLevel;
    S.fighters.push(f);
  }
  for (const f of S.fighters) placeAtSpawn(f);
  emit('matchStart', {});
}
function placeAtSpawn(f) {
  const p = spawnPoint(f.team, f.slot, S.mode.per, f.lane);
  f.x = p.x; f.y = p.y; f.z = 0; f.vz = 0; f.vx = f.vy = 0; f.dash = null; f.knock = null; f.aim = f.team === 0 ? 0 : Math.PI;
}
export const player = () => S.fighters.find(f => f.isPlayer);

/* ---------- 상태 효과 ---------- */
export const B = (f, k) => f.buffs[k] && f.buffs[k].t > 0 ? f.buffs[k] : null;
export function buff(f, k, t, v = 1) { const b = f.buffs[k]; if (b && b.t > t && b.v >= v) return; f.buffs[k] = { t, v }; }
export const canAct = f => !f.dead && f.stun <= 0 && !f.dash && !f.chan?.lock && S.phase === 'play';
export function stunF(f, t) { if (f.dead || f.spawnT > 0) return; f.stun = Math.max(f.stun, t); f.chan = null; emit('stun', { f, t }); }
export function knockF(f, fromX, fromY, power, t = .18) {
  if (f.dead || f.spawnT > 0 || f.dash?.unstoppable) return;
  const a = Math.atan2(f.y - fromY, f.x - fromX), v = power / t;
  f.knock = { vx: Math.cos(a) * v, vy: Math.sin(a) * v, t };
}
export function addDot(f, o) { f.dots.push(Object.assign({ tick: .5, acc: 0 }, o)); }
export const REGEN_WAIT = 5, REGEN_RATE = .08;
export function heal(f, amt, by) {
  if (f.dead || amt <= 0) return 0;
  const n = Math.min(f.mhp - f.hp, amt); if (n <= 0) return 0;
  f.hp += n; emit('heal', { f, amt: n, by }); return n;
}
export const dmgMul = f => 1 * (B(f, 'power') ? 1 + B(f, 'power').v : 1) * (inZoneBuff(f));
function inZoneBuff(f) { for (const z of S.zones) if (z.allyPower && z.team === f.team && Math.hypot(f.x - z.x, f.y - z.y) < z.r) return 1 + z.allyPower; return 1; }

/* 피해: 숫자는 공략집 그대로(체력 수천, 한 방 수백) */
export function damage(t, amt, by, o = {}) {
  if (!t || t.dead || amt <= 0 || S.phase !== 'play') return false;
  if (t.spawnT > 0 || t.dash?.invuln) { emit('immune', { f: t }); return false; }
  if (by && by.team === t.team && by !== t) return false;
  let a = amt * (by && !o.raw ? dmgMul(by) : 1);
  if (by && by.h.passive?.onDeal) a = by.h.passive.onDeal(by, t, a, o) ?? a;
  if (B(t, 'guard')) a *= 1 - B(t, 'guard').v;
  if (t.shield > 0) { const s = Math.min(t.shield, a); t.shield -= s; a -= s; }
  a = Math.round(a);
  t.hp -= a; t.lastHurt = S.t; t.flash = .12; if (by) { t.lastBy = by; by.dealt += a; by.lastAtk = S.t; }
  emit('hit', { f: t, by, amt: a, x: t.x, y: t.y, crit: !!o.crit, head: !!o.head, dir: o.dir, heavy: !!o.heavy || a >= t.mhp * .4, kind: o.kind || '' });
  if (by && o.aw && by.h.aw && by.h.aw.kind === o.aw && by.aw.t <= 0) awGain(by, o.awN || 1);
  if (t.hp <= 0) kill(t, by || t.lastBy, Object.assign({ hitAmt: a }, o));
  return true;
}
export function awGain(f, n) {
  if (f.aw.t > 0) return;
  f.aw.g += n;
  if (f.aw.g >= f.h.aw.need) { f.aw.g = 0; f.aw.t = AW_TIME; emit('awaken', { f }); }
}
function kill(t, by, o) {
  t.hp = 0; t.dead = true; t.deaths++; t.streak = 0; t.respawnT = RESPAWN; t.dash = null; t.knock = null; t.chan = null; t.dots = []; t.buffs = {}; t.stun = 0; t.aw.t = 0; t.shield = 0;
  for (const z of S.zones) if (z.stuck === t) z.stuck = null;
  if (by && by !== t) { by.kc[by.h.cat] = (by.kc[by.h.cat] || 0) + 1; by.kills++; by.streak++; by.ultCd = Math.max(0, by.ultCd - ULT_KILL); }
  if (S.mode.id === 'team') S.score[1 - t.team]++;
  emit('kill', { f: t, by: by && by !== t ? by : null, x: t.x, y: t.y, hitAmt: o.hitAmt || 0, head: !!o.head, dir: o.dir });
  checkEnd();
}

/* ---------- 투사체 ---------- */
const HEADK = { bullet: 1.5, pierce: 1.5, arrow: 1.5, laser: 1.5, bloodarrow: 1.5 };      // 헤드샷 배율
export function shoot(f, ang, o) {
  const s = Object.assign({
    id: id(), owner: f, team: f.team, x: f.x + Math.cos(ang) * .35, y: f.y + Math.sin(ang) * .35, ang,
    spd: 12, r: .14, dmg: 100, range: 8, trav: 0, pierce: false, wallPass: false, hitSet: new Set(), kind: 'bolt', dead: false, z: .55,
  }, o);
  s.vx = Math.cos(ang) * s.spd; s.vy = Math.sin(ang) * s.spd;
  if (s.lob) { s.sx = s.x; s.sy = s.y; s.flight = s.lob.T; s.ft = 0; s.wallPass = true; }
  if (HEADK[s.kind]) { s.h0 = (f.z || 0) + .98; s.slope = f.slope || 0; }      // 위아래 조준: 머리에 맞으면 헤드샷
  S.shots.push(s); emit('shot', { s, f }); return s;
}
function stepShots(dt) {
  for (const s of S.shots) {
    if (s.dead) continue;
    if (s.lob) {        // 포물선으로 던지는 폭탄: 벽을 넘어가서 떨어진 곳에서 터진다
      s.ft += dt; const k = Math.min(1, s.ft / s.flight);
      s.x = s.sx + (s.lob.tx - s.sx) * k; s.y = s.sy + (s.lob.ty - s.sy) * k; s.z = .5 + Math.sin(k * Math.PI) * (s.lob.h || 2.2);
      if (k >= 1) { s.dead = true; s.onLand && s.onLand(s); emit('shotEnd', { s }); }
      continue;
    }
    if (s.home && s.home.dead === false) { const a = Math.atan2(s.home.y - s.y, s.home.x - s.x), d = angDiff(s.ang, a); s.ang += clamp(d, -6 * dt, 6 * dt); s.vx = Math.cos(s.ang) * s.spd; s.vy = Math.sin(s.ang) * s.spd; }
    const n = Math.max(1, Math.ceil(s.spd * dt / .12));
    for (let i = 0; i < n && !s.dead; i++) {
      s.x += s.vx * dt / n; s.y += s.vy * dt / n; s.trav += s.spd * dt / n;
      if (s.onTravel) s.onTravel(s, dt / n);
      if (!s.wallPass && wallAt(s.x, s.y)) { s.dead = true; s.onWall ? s.onWall(s) : s.onEnd && s.onEnd(s, null); emit('shotEnd', { s, wall: true }); break; }
      for (const e of S.fighters) {
        if (e.dead || e.team === s.team || s.hitSet.has(e) || e.z > 1.2) continue;
        if (Math.hypot(e.x - s.x, e.y - s.y) > e.r + s.r) continue;
        s.hitSet.add(e);
        const rel = s.h0 !== undefined ? s.h0 + s.slope * s.trav - e.z : 0, head = rel > .78 && rel < 1.16;
        if (s.onHit) s.onHit(s, e); else damage(e, s.dmg * (head ? HEADK[s.kind] : 1), s.owner, { aw: s.aw, kind: s.kind, heavy: s.heavy, head, crit: head, dir: s.ang });
        if (!s.pierce) { s.dead = true; s.onEnd && s.onEnd(s, e); emit('shotEnd', { s, e }); break; }
      }
      if (!s.dead && s.trav >= s.range) { s.dead = true; s.onEnd && s.onEnd(s, null); emit('shotEnd', { s, fizzle: true }); }
    }
  }
  S.shots = S.shots.filter(s => !s.dead);
}

/* ---------- 범위 공격 ---------- */
export function blast(by, x, y, r, dmg, o = {}) {
  let n = 0;
  for (const e of S.fighters) {
    if (e.dead || (by && e.team === by.team) || Math.hypot(e.x - x, e.y - y) > r + e.r) continue;
    if (o.needLos && !losClear(x, y, e.x, e.y)) continue;
    if (damage(e, dmg, by, o)) { n++; if (o.knock) knockF(e, x, y, o.knock); if (o.stun) stunF(e, o.stun); if (o.slow) { e.slowT = o.slow[0]; e.slowK = o.slow[1]; } if (o.each) o.each(e); }
  }
  emit('blast', { x, y, r, by, kind: o.kind || 'boom', color: o.color });
  return n;
}
export function arcHit(f, range, half, dmg, o = {}) {      // 근접 부채꼴 (half 는 반각)
  let n = 0;
  for (const e of S.fighters) {
    if (e.dead || e.team === f.team) continue;
    const d = dist(f, e); if (d > range + e.r) continue;
    if (half < Math.PI && Math.abs(angDiff(f.aim, angTo(f, e))) > half + Math.atan2(e.r, Math.max(d, .1))) continue;
    if (!losClear(f.x, f.y, e.x, e.y)) continue;
    if (damage(e, dmg, f, o)) { n++; if (o.knock) knockF(e, f.x, f.y, o.knock); if (o.stun) stunF(e, o.stun); }
  }
  return n;
}
export function strike(by, x, y, r, delay, fn, o = {}) {        // 경고 원 → delay 뒤 터짐
  const s = Object.assign({ id: id(), by, team: by ? by.team : -1, x, y, r, t: delay, T: delay, fn, kind: 'warn', dead: false }, o);
  S.strikes.push(s); emit('strike', { s }); return s;
}
export function zone(by, x, y, r, dur, o = {}) {
  const z = Object.assign({ id: id(), by, team: by ? by.team : -1, x, y, r, t: dur, T: dur, tick: .5, acc: 0, kind: 'fire', dead: false }, o);
  S.zones.push(z); emit('zone', { z }); return z;
}

/* ---------- 행동 ---------- */
export function lunge(f, ang, d, dur, o = {}) {
  f.dash = Object.assign({ t: dur, T: dur, dx: Math.cos(ang), dy: Math.sin(ang), v: d / dur, hit: new Set(), skill: 1 }, o);
}
function tryDash(f, mx, my) {
  if (f.dashCd > 0 || !canAct(f) || f.root > 0) return;
  let a = Math.hypot(mx, my) > .1 ? Math.atan2(my, mx) : f.aim;
  f.dash = { t: DASH_T, T: DASH_T, dx: Math.cos(a), dy: Math.sin(a), v: DASH_D / DASH_T, hit: new Set(), basic: 1 };
  f.dashCd = DASH_CD; emit('dash', { f, a });
}
function useSkill(f, i) {
  const s = f.sk[i]; if (!s || f.skCd[i] > 0 || !canAct(f) || B(f, 'mute')) return;
  const r = s.use(f, { slot: i, aw: f.aw.t > 0 });
  if (r === false) return;       // 쓸 수 없는 상황 (처형: 상대 없음)
  f.skCd[i] = i === 0 ? CD1 : CD2; f.castT = S.t; emit('skill', { f, s, i });
}
function useUlt(f) {
  if (f.ultCd > 0 || !canAct(f)) return;
  const r = f.h.ult.use(f, { aw: f.aw.t > 0 }); if (r === false) return;
  f.ultCd = ULT_CD; f.castT = S.t; emit('ult', { f, u: f.h.ult });
}
function basicAtk(f) {
  if (f.atkCd > 0 || !canAct(f) || f.chan) return;
  const g = f.h.gun, inf = B(f, 'rapid');
  if (g && !inf) { if (f.reloadT > 0) return; if (f.ammo <= 0) { startReload(f); return; } }
  f.h.attack(f, { aw: f.aw.t > 0 });
  f.atkCd = f.h.cd * (inf ? 1 - inf.v * .6 : 1); f.lastAtk = S.t;
  if (g && !inf) { f.ammo--; if (f.ammo <= 0) startReload(f); }
}
/* 무기 바꾸기 (일반·특수·냉병기). 탄은 무기마다 따로 기억 */
export function swapTo(f, i, quiet) {
  const id = f.kit[i]; if (!id || i === f.ws || f.dead && !quiet) return;
  f.ammoBy[f.hero] = f.ammo;
  f.lastWs = f.ws; f.ws = i; f.hero = id; f.h = HEROES[id];
  f.ammo = f.ammoBy[id] ?? (f.h.gun ? f.h.gun.mag : 0); f.reloadT = 0; f.chan = null;
  if (!quiet) { f.swapT = S.t; f.atkCd = Math.max(f.atkCd, .28); emit('swap', { f }); }
}
function resetKit(f) { f.ammoBy = {}; swapTo(f, 0, true); f.ammo = f.h.gun ? f.h.gun.mag : 0; }
/* 재장전: 탄창이 비면 저절로, R 로 언제든 */
export function startReload(f) {
  const g = f.h.gun; if (!g || f.dead || f.reloadT > 0 || f.ammo >= g.mag || B(f, 'rapid')) return;
  f.reloadT = g.reload; emit('reload', { f });
}

/* ---------- 프레임 ---------- */
export function step(dt) {
  S.ev.length = 0;
  if (S.hitstop > 0) { S.hitstop -= dt; return; }
  dt *= S.timeScale;
  S.t += dt;
  if (S.phase === 'intro') { S.phaseT -= dt; if (S.phaseT <= 0) { S.phase = 'play'; emit('go', {}); } }
  else if (S.phase === 'roundEnd') { S.phaseT -= dt; if (S.phaseT <= 0) nextRound(); }
  else if (S.phase === 'end') { S.phaseT -= dt; }
  if (S.phase === 'play' && S.mode.time) {
    if (!S.overtime) { S.timeLeft -= dt; if (S.timeLeft <= 0) { S.timeLeft = 0; timeUp(); } }
    else { S.timeLeft -= dt; if (S.timeLeft <= 0) { S.timeLeft = 0; finish(S.score[0] > S.score[1] ? 0 : S.score[1] > S.score[0] ? 1 : -1); } }
  }
  for (const f of S.fighters) stepFighter(f, dt);
  separate();
  stepShots(dt);
  for (const s of S.strikes) { s.t -= dt; if (s.t <= 0 && !s.dead) { s.dead = true; s.fn(s); emit('strikeEnd', { s }); } }
  S.strikes = S.strikes.filter(s => !s.dead);
  for (const z of S.zones) {
    z.t -= dt; if (z.stuck) { z.x = z.stuck.x; z.y = z.stuck.y; }
    if (z.onStep) z.onStep(z, dt);
    z.acc += dt; while (z.acc >= z.tick && z.t > 0) { z.acc -= z.tick; z.onTick && z.onTick(z); }
    if (z.t <= 0 && !z.dead) { z.dead = true; z.onEnd && z.onEnd(z); emit('zoneEnd', { z }); }
  }
  S.zones = S.zones.filter(z => !z.dead);
  if (S.map.env?.vents && S.phase === 'play') { S.ventT -= dt; if (S.ventT <= 0) { S.ventT = rnd(7, 11); erupt(); } }
}

function stepFighter(f, dt) {
  const inp = f.input;
  if (f.dead) {
    if (S.mode.respawn && S.phase === 'play') { f.respawnT -= dt; if (f.respawnT <= 0) respawn(f); }
    return;
  }
  // 시간
  if (f.reloadT > 0) { f.reloadT -= dt; if (f.reloadT <= 0) { f.reloadT = 0; f.ammo = f.h.gun.mag; emit('reloaded', { f }); } }
  f.ads = !!inp.ads;
  f.atkCd -= dt; f.dashCd -= dt; f.flash -= dt; f.spawnT -= dt; f.stun -= dt; f.root -= dt; f.slowT -= dt;
  const charge = f.aw.t > 0 ? 2 : 1;
  for (let i = 0; i < 2; i++) f.skCd[i] -= dt * charge;
  if (S.phase === 'play') f.ultCd -= dt * charge;
  if (f.aw.t > 0) { f.aw.t -= dt; if (f.aw.t <= 0) emit('awakenEnd', { f }); }
  for (const k in f.buffs) f.buffs[k].t -= dt;
  for (const d of f.dots) { d.t -= dt; d.acc += dt; while (d.acc >= d.tick && d.t > -1e-6) { d.acc -= d.tick; damage(f, d.dps * d.tick, d.by, { kind: d.kind, dot: 1 }); if (f.dead) return; } }
  f.dots = f.dots.filter(d => d.t > 0);
  // 바닥
  const tt = tileAt(f.x, f.y);
  if (tt === 'h' && S.phase === 'play') { f.st.pad = (f.st.pad || 0) + dt; if (f.st.pad >= .5) { f.st.pad -= .5; heal(f, f.mhp * .025, null); } }
  if (tt === 'p') buff(f, 'haste', 1.5, .5);
  // 자연회복: 5초 동안 안 맞으면 초당 최대 체력의 8%씩 찬다 (조용히, 숫자 안 띄움)
  if (S.phase === 'play' && f.hp < f.mhp && S.t - (f.lastHurt ?? -99) > REGEN_WAIT) f.hp = Math.min(f.mhp, f.hp + f.mhp * REGEN_RATE * dt);
  f.inBush = bushAt(f.x, f.y);
  // 조준 (마우스는 매 프레임)
  if (!f.dead && (Math.abs(inp.ax - f.x) + Math.abs(inp.ay - f.y)) > .01 && f.stun <= 0) { f.aim = Math.atan2(inp.ay - f.y, inp.ax - f.x); f.tx = inp.ax; f.ty = inp.ay; }
  // 채널링 스킬 (칼 회전 등)
  if (f.chan) { f.chan.t -= dt; f.chan.step && f.chan.step(f, dt); if (f.chan && f.chan.t <= 0) { const c = f.chan; f.chan = null; c.end && c.end(f); } }
  // 점프: 땅에 있을 때만, 대쉬 중엔 안 됨 (높이 약 0.85칸, 0.65초)
  if (inp.jump && !f.dash && f.z <= 0 && f.stun <= 0 && f.root <= 0 && S.phase === 'play') { f.vz = 5.2; emit('jump', { f }); }
  inp.jump = false;
  if (!f.dash && (f.z > 0 || f.vz > 0)) { f.vz -= 16 * dt; f.z += f.vz * dt; if (f.z <= 0) { f.z = 0; f.vz = 0; emit('land', { f }); } }
  // 대쉬·돌진
  if (f.dash) {
    const d = f.dash, st = Math.min(dt, d.t);
    const wall = moveBody(f, d.dx * d.v * st, d.dy * d.v * st, d.fly);
    if (d.arc) f.z = Math.sin(clamp(1 - (d.t - st) / d.T, 0, 1) * Math.PI) * d.arc;
    if (d.onStep) d.onStep(f, d);
    if (d.touch) for (const e of S.fighters) if (!e.dead && e.team !== f.team && !d.hit.has(e) && dist(f, e) < f.r + e.r + .25) { d.hit.add(e); d.touch(f, e, d); if (!f.dash) break; }
    if (f.dash) { d.t -= st; if (d.t <= 0 || (wall && d.stopOnWall !== false && !d.fly)) { f.dash = null; f.z = 0; unstick(f); d.end && d.end(f, d); } }
    f.moving = 1;
  } else if (f.knock) {
    const k = f.knock, st = Math.min(dt, k.t);
    moveBody(f, k.vx * st, k.vy * st); k.t -= st; if (k.t <= 0) f.knock = null;
  } else {
    // 걷기 (혹시 물·벽 속에 끼어 있으면 먼저 꺼낸다)
    unstick(f);
    let mx = inp.mx, my = inp.my; const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    if (f.stun > 0 || f.root > 0 || f.chan?.lock || S.phase !== 'play') { mx = 0; my = 0; }
    let spd = SPEED * (f.h.spd || 1) * (B(f, 'haste') ? 1 + B(f, 'haste').v : 1) * (f.slowT > 0 ? f.slowK : 1) * (f.chan?.slow || 1);
    if (f.ads) spd *= .65;
    f.sprint = !!inp.sprint && !f.ads && !inp.fire && (mx || my) && f.stun <= 0;      // Shift 달리기: 조준·사격 중엔 안 됨
    if (f.sprint) spd *= 1.7;
    for (const z of S.zones) if (z.allyHaste && z.team === f.team && Math.hypot(f.x - z.x, f.y - z.y) < z.r) spd *= 1 + z.allyHaste;
    if (tt === 'i') {       // 얼음: 미끄러짐
      f.vx += (mx * spd - f.vx) * Math.min(1, dt * 2.2); f.vy += (my * spd - f.vy) * Math.min(1, dt * 2.2);
    } else { f.vx = mx * spd; f.vy = my * spd; }
    moveBody(f, f.vx * dt, f.vy * dt);
    f.moving = Math.hypot(f.vx, f.vy) / SPEED;
  }
  // 입력 → 행동
  if (f.isPlayer || f.bot) {
    if (inp.swap >= 0) { swapTo(f, inp.swap); inp.swap = -1; }
    if (inp.reload) startReload(f);
    if (inp.fire) basicAtk(f);
    inp.reload = false;
    inp.dash = false; inp.sk[0] = inp.sk[1] = false; inp.ult = false;
  }
}
function separate() {      // 몸끼리 살짝 밀어내기
  const fs = S.fighters;
  for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) {
    const a = fs[i], b = fs[j]; if (a.dead || b.dead || a.z > .3 || b.z > .3) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r - .05;
    if (d > 0 && d < m) { const p = (m - d) / 2, nx = dx / d, ny = dy / d; moveBody(a, -nx * p, -ny * p); moveBody(b, nx * p, ny * p); }
  }
}
/* 전선 부활: 같은 길에서 적과 가장 가까운(하지만 지금 싸우고 있지 않은) 아군 뒤쪽에서 되살아난다. 마땅한 아군이 없으면 그 길의 기지 */
function frontSpawn(f) {
  const foes = S.fighters.filter(e => e.team !== f.team && !e.dead);
  let best = null, bs = 1e9;
  for (const m of S.fighters) {
    if (m === f || m.team !== f.team || m.lane !== f.lane || m.dead || m.spawnT > 0) continue;      // 같은 길의 아군 뒤에서만
    let dn = 1e9, near = false;
    for (const e of foes) { const d = Math.hypot(e.x - m.x, e.y - m.y); dn = Math.min(dn, d); if (d < 9) near = true; }
    if (near || dn > 60) continue;
    if (dn < bs) { bs = dn; best = m; }
  }
  if (!best) return null;
  const home = f.team === 0 ? -1 : 1;      // 자기 기지 쪽으로 조금 물러난 자리
  for (let k = 0; k < 8; k++) {
    const p = freeNear(best.x + home * rnd(3, 6), best.y + rnd(-2.5, 2.5));
    if (foes.every(e => Math.hypot(e.x - p.x, e.y - p.y) > 9 && !losClear(e.x, e.y, p.x, p.y))) return p;
  }
  return null;
}
function respawn(f) {
  if (S.mode.per > 2 && Math.random() < .3) f.lane = Math.floor(Math.random() * 3);      // 가끔 다른 길로
  f.dead = false; f.hp = f.mhp; resetKit(f); placeAtSpawn(f);
  { const p = frontSpawn(f); if (p) { f.x = p.x; f.y = p.y; } } f.spawnT = SPAWN_SHIELD; f.atkCd = 0; f.ammo = f.h.gun ? f.h.gun.mag : 0; f.reloadT = 0; emit('respawn', { f });
}

/* ---------- 맵 환경: 용암 분출 ---------- */
function erupt() {
  const vs = []; for (let r = 1; r < S.rows - 1; r++) for (let c = 1; c < S.cols >> 1; c++) if (S.grid[r][c] === 'v') vs.push([c, r]);
  if (!vs.length) return;
  const [c, r] = pick(vs);
  for (const cc of [c, S.cols - 1 - c]) strike(null, cc + .5, r + .5, 1.22, 1.4, s => {
    for (const e of S.fighters) if (!e.dead && Math.hypot(e.x - s.x, e.y - s.y) < s.r + e.r) {
      if (damage(e, 40, null, { kind: 'fire' })) { knockF(e, s.x, s.y, 1.6); e.slowT = 1.5; e.slowK = .7; addDot(e, { t: 2, dps: 8, by: null, kind: 'fire' }); }
    }
    emit('blast', { x: s.x, y: s.y, r: s.r, kind: 'lava' });
  }, { kind: 'vent' });
}

/* ---------- 승패 ---------- */
function alive(team) { return S.fighters.some(f => f.team === team && !f.dead); }
function checkEnd() {
  if (S.phase !== 'play') return;
  if (S.mode.id === 'team') {
    if (S.overtime && S.score[0] !== S.score[1]) return finish(S.score[0] > S.score[1] ? 0 : 1);
    if (S.score[0] >= S.mode.win) return finish(0);
    if (S.score[1] >= S.mode.win) return finish(1);
  } else if (S.mode.rounds) {
    const a0 = alive(0), a1 = alive(1);
    if (a0 && a1) return;
    const w = a0 ? 0 : a1 ? 1 : -1;
    if (w >= 0) S.score[w]++;
    emit('roundEnd', { w, round: S.round });
    if (S.score[0] >= S.mode.win || S.score[1] >= S.mode.win) return finish(S.score[0] >= S.mode.win ? 0 : 1, 1.4);
    S.phase = 'roundEnd'; S.phaseT = 2.4;
  }
}
function timeUp() {
  if (S.score[0] === S.score[1]) { S.overtime = true; S.timeLeft = 60; emit('overtime', {}); return; }
  finish(S.score[0] > S.score[1] ? 0 : 1);
}
function finish(w, delay = 0) {
  S.over = true; S.winner = w; S.phase = 'end'; S.phaseT = 4 + delay; emit('end', { w });
}
function nextRound() {
  S.round++; S.shots = []; S.zones = []; S.strikes = [];
  for (const f of S.fighters) { resetKit(f); f.dead = false; f.hp = f.mhp; f.dots = []; f.buffs = {}; f.stun = 0; f.skCd = [0, 0]; f.dashCd = 0; f.atkCd = 0; f.ammo = f.h.gun ? f.h.gun.mag : 0; f.reloadT = 0; placeAtSpawn(f); f.spawnT = 0; }
  S.phase = 'intro'; S.phaseT = 1.6; emit('round', { n: S.round });
}
