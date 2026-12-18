// 캐릭터 4명: 숫자와 스킬은 원본 공략집(docs/seumarena-guide.md, 2026-12-15) 그대로, 타일 단위로 옮김.
// 스킬은 원본처럼 캐릭터마다 여러 개 중 2개를 골라 1번 칸(5초)·2번 칸(10초)에 넣는다.
import {
  S, HEROES, ROSTER, emit, damage, shoot, blast, arcHit, strike, zone, lunge, stunF, knockF, addDot, heal, awGain,
  clamp, dist, angTo, angDiff, rnd, losClear, wallAt, moveBody, canStand,
} from './sim.js';

/* 도구 */
const after = (t, fn) => strike(null, 0, 0, 0, t, fn, { kind: 'none' });
const aimDist = (f, max, min = 0) => clamp(Math.hypot(f.tx - f.x, f.ty - f.y), min, max);
const aimPt = (f, max, min = 0) => { const d = aimDist(f, max, min); return { x: f.x + Math.cos(f.aim) * d, y: f.y + Math.sin(f.aim) * d }; };
function nearestFoe(f, range, from = f) {
  let best = null, bd = range;
  for (const e of S.fighters) if (!e.dead && e.team !== f.team) { const d = dist(from, e); if (d < bd) { bd = d; best = e; } }
  return best;
}
function landPoint(f, ang, d) {       // 뛰어넘는 스킬이 벽 위에 떨어지지 않게 가장 먼 빈 자리
  for (let k = d; k > .2; k -= .25) { const x = f.x + Math.cos(ang) * k, y = f.y + Math.sin(ang) * k; if (canStand(x, y) && x > 1.3 && y > 1.3 && x < S.cols - 1.3 && y < S.rows - 1.3) return k; }
  return 0;
}
function def(h) { HEROES[h.id] = h; ROSTER.push(h.id); h.loadout = h.loadout || h.skills.slice(0, 2).map(s => s.id); }

/* ================= 기사 ================= */
def({
  id: 'sword', name: '기사', weapon: '칼', type: 'melee', hp: 4158, cd: .55, range: 1.7, spd: 1,
  blurb: '근접 · 돌진과 기절로 파고들어 큰 한 방을 넣어요',
  look: { hat: 'helmet', weapon: 'sword', accent: '#c8ccd8', trim: '#23262e' },
  passive: { name: '기사도', desc: '피해를 줄 때마다 5% 확률로 120 추가 피해',
    onDeal(f, t, a, o) { if (!o.dot && Math.random() < .05) { emit('proc', { f: t, by: f }); return a + 120; } } },
  attack(f, o) {
    f.swingT = S.t; f.swingKind = o.aw ? 'spin' : 'slash';
    emit('swing', { f, range: 1.7, half: o.aw ? Math.PI : 1.05, color: '#e8f0ff' });
    arcHit(f, 1.7, o.aw ? Math.PI : 1.05, 475, { kind: 'slash', heavy: true });
  },
  aw: { kind: 'sky', need: 1, desc: '천검으로 적 1명 맞히기 → 일반 공격이 한 바퀴를 빙 돌아요' },
  skills: [
    { id: 'rush', name: '돌진 베기', tag: '이동', icon: '➤', desc: '앞으로 돌진하며(무적) 처음 닿은 적에게 668 피해를 주고 멈춤', ai: { range: 4, kind: 'engage' },
      use(f) {
        f.swingT = S.t; f.swingKind = 'spin';
        lunge(f, f.aim, 4, .3, { invuln: true, kind: 'rush', touch(f, e) { damage(e, 668, f, { heavy: true, kind: 'slash' }); f.dash = null; emit('impact', { x: e.x, y: e.y, f }); } });
      } },
    { id: 'slam', name: '강타', tag: '이동', icon: '⤓', desc: '앞으로 도약해(벽도 넘음) 내려찍기 · 0.5초 기절 + 668 피해', ai: { range: 4.5, kind: 'engage' },
      use(f, o) {
        const d = landPoint(f, f.aim, aimDist(f, 4.5, 1.5)); if (d <= 0) return false;
        const a = f.aim;
        lunge(f, a, d, .5, { fly: 2, arc: 1.8, kind: 'leap', end(f) {
          const r = o.aw ? 1.75 : 1.1;
          blast(f, f.x, f.y, r, 668, { stun: .5, heavy: true, kind: 'slam' });
          if (o.aw) shoot(f, a, { kind: 'wave', spd: 12, r: .45, range: 5, pierce: true, wallPass: true, dmg: 300, z: .05 });
          emit('quake', { x: f.x, y: f.y, r, f });
        } });
      } },
    { id: 'spin', name: '칼 회전', tag: '공격', icon: '✺', desc: '1.2초 동안 제자리에서 칼을 돌림 · 0.2초마다 주변 적에게 104 피해', ai: { range: 1.6, kind: 'close' },
      use(f, o) {
        f.chan = { t: 1.2, lock: false, slow: .35, kind: 'spin', acc: 0, step(f, dt) {
          this.acc += dt; f.swingT = S.t; f.swingKind = 'spin';
          while (this.acc >= .2) { this.acc -= .2; blast(f, f.x, f.y, 1.6, 104, { kind: 'spin' }); }
        } };
        if (o.aw) for (const k of [0, 1]) after(k * .5, () => { for (let i = 0; i < 4; i++) shoot(f, f.aim + i * Math.PI / 2 + k * Math.PI / 4, { kind: 'beam', spd: 10, r: .3, range: 4, pierce: true, dmg: 180 }); });
      } },
  ],
  ult: { name: '천검', icon: '⚔', desc: '가장 가까운 적(없으면 조준한 곳) 머리 위로 거대한 검이 떨어져 876 피해', ai: { range: 9 },
    use(f, o) {
      const e = nearestFoe(f, 9), c = e ? { x: e.x, y: e.y } : aimPt(f, 9);
      const n = o.aw ? 3 : 1, perp = angTo(f, c) + Math.PI / 2;
      for (let i = 0; i < n; i++) {
        const k = n === 1 ? 0 : (i - 1) * 2.2, x = c.x + Math.cos(perp) * k, y = c.y + Math.sin(perp) * k;
        strike(f, x, y, 1.8, .75 + i * .12, s => { blast(f, s.x, s.y, s.r, 876, { heavy: true, kind: 'skysword', aw: 'sky' }); emit('quake', { x: s.x, y: s.y, r: s.r, big: 1 }); }, { kind: 'skysword' });
      }
    } },
});

/* ================= 마법사 ================= */
const bolt = (f, a, o = {}) => shoot(f, a, Object.assign({ kind: 'bolt', spd: 11, r: .16, range: 9.5, dmg: 132, pierce: true, wallPass: true, aw: 'pen', color: '#b48cff' }, o));
def({
  id: 'wizard', name: '마법사', weapon: '지팡이', type: 'ranged', hp: 4000, cd: .7, range: 9.5, spd: 1,
  blurb: '원거리 · 벽과 적을 꿰뚫는 마법탄, 마법진으로 팀을 강하게',
  look: { hat: 'wizard', weapon: 'staff', accent: '#6b3fd6', trim: '#ffd84a' },
  passive: { name: '마법진의 파동', desc: '일반 공격과 스킬 탄은 상대와 벽을 관통' },
  attack(f, o) {
    f.swingT = S.t; f.swingKind = 'cast';
    if (o.aw) for (const k of [-.18, 0, .18]) bolt(f, f.aim + k); else bolt(f, f.aim);
  },
  aw: { kind: 'pen', need: 15, desc: '관통 마법탄 15번 맞히기 → 탄 3발을 부채꼴로' },
  skills: [
    { id: 'burst', name: '마력 연사', tag: '공격', icon: '⁂', desc: '조준 방향으로 마법탄 세 발을 연속으로 쏨', ai: { range: 9, kind: 'poke' },
      use(f) { for (let i = 0; i < 3; i++) after(i * .11, () => { if (!f.dead) { f.swingT = S.t; bolt(f, f.aim); } }); } },
    { id: 'shock', name: '충격파', tag: '공격', icon: '◎', desc: '주변 적을 아주 크게 밀쳐내는 충격파 (94 피해)', ai: { range: 2.2, kind: 'peel' },
      use(f, o) { blast(f, f.x, f.y, 2.4, 94, { knock: o.aw ? 6 : 3, kind: 'shock', color: '#b48cff' }); } },
    { id: 'orb', name: '마력 압축', tag: '공격', icon: '●', desc: '2배 큰 탄환 · 무한 관통 · 189 피해', ai: { range: 9, kind: 'poke' },
      use(f, o) {
        bolt(f, f.aim, { kind: 'orb', r: o.aw ? .5 : .34, spd: 8.5, dmg: 189, range: 10,
          onHit(s, e) { if (damage(e, 189, f, { aw: 'pen', kind: 'orb' }) && o.aw) heal(f, 100, f); } });
      } },
  ],
  ult: { name: '마법진', icon: '✡', desc: '10초 동안 마법진: 안의 아군 공격력 +30%, 초당 120 회복 · 들어온 적은 초당 85 피해', ai: { range: 3 },
    use(f, o) {
      zone(f, f.x, f.y, 3, 10, { kind: 'circle', tick: .5, allyPower: .3, allyHaste: o.aw ? .25 : 0, fancy: !!o.aw,
        onTick(z) {
          for (const e of S.fighters) if (!e.dead && Math.hypot(e.x - z.x, e.y - z.y) < z.r) {
            if (e.team === f.team) heal(e, 60, f); else damage(e, 42.5, f, { kind: 'circle', dot: 1 });
          }
        } });
    } },
});

/* ================= 궁수 ================= */
const arrowDmg = trav => 115 + (416 - 115) * clamp(trav / 10.3, 0, 1);
def({
  id: 'bow', name: '궁수', weapon: '활', type: 'ranged', hp: 4614, cd: 1.35, range: 10.3, spd: 1,
  blurb: '원거리 · 멀리 맞힐수록 아픈 화살, 갈고리로 치고 빠지기',
  look: { hat: 'hood', weapon: 'bow', accent: '#2f8a3e', trim: '#8a5a2b' },
  passive: { name: '원거리 사격', desc: '화살이 멀리 날아갈수록 피해가 커짐 (115 ~ 416)' },
  attack(f, o) {
    f.swingT = S.t; f.swingKind = 'draw';
    shoot(f, f.aim, { kind: 'arrow', spd: 17, r: .13, range: 10.3, pierce: !!o.aw, wallPass: !!o.aw, big: !!o.aw,
      onHit(s, e) {
        const d = arrowDmg(s.trav) * (o.aw ? 1.075 : 1);
        damage(e, d, f, { kind: 'arrow', heavy: d > 330 });
        if (s.trav > 6 && f.aw.t <= 0) awGain(f, 1);
      } });
  },
  aw: { kind: 'far', need: 2, desc: '6타일 넘게 떨어진 적에게 화살 2번 맞히기 → 화살이 커지고 벽과 적을 관통' },
  skills: [
    { id: 'hook', name: '갈고리 화살', tag: '이동', icon: '⚓', desc: '벽에 맞으면 그 자리로 끌려감 · 적에게 맞으면 끌려간 뒤 231 피해 + 0.8초 기절', ai: { range: 7, kind: 'engage' },
      use(f, o) {
        const foe = o.aw ? (() => { let b = null, bd = 1; for (const e of S.fighters) if (!e.dead && e.team !== f.team && dist(f, e) < 8) { const d = Math.abs(angDiff(f.aim, angTo(f, e))); if (d < bd) { bd = d; b = e; } } return b; })() : null;
        shoot(f, foe ? angTo(f, foe) : f.aim, { kind: 'hook', spd: 20, r: .16, range: 7.5, home: foe,
          onWall(s) { const d = dist(f, s) - .5; if (d > .4) lunge(f, angTo(f, s), d, Math.max(.12, d / 16), { kind: 'pull', hook: { x: s.x, y: s.y } }); },
          onHit(s, e) {
            const d = dist(f, e) - .7;
            const fin = () => { damage(e, 231, f, { kind: 'hook', heavy: true }); knockF(e, f.x, f.y, 1.2); stunF(e, .8); emit('impact', { x: e.x, y: e.y, f }); };
            if (d > .3) lunge(f, angTo(f, e), d, Math.max(.12, d / 16), { kind: 'pull', hook: e, end: fin }); else fin();
          } });
      } },
    { id: 'rain', name: '화살비', tag: '공격', icon: '☔', desc: '조준한 곳에 화살 8발이 쏟아짐 (발당 81)', ai: { range: 8.5, kind: 'poke' },
      use(f, o) {
        const p = aimPt(f, 8.5), n = o.aw ? 16 : 8, R = o.aw ? 2.1 : 1.5;
        strike(f, p.x, p.y, R, .55, s => {
          for (let i = 0; i < n; i++) after(i * .045, () => {
            const a = rnd(0, Math.PI * 2), rr = Math.sqrt(Math.random()) * R, x = s.x + Math.cos(a) * rr, y = s.y + Math.sin(a) * rr;
            emit('rainArrow', { x, y });
            for (const e of S.fighters) if (!e.dead && e.team !== f.team && Math.hypot(e.x - x, e.y - y) < .75) damage(e, 81, f, { kind: 'arrow' });
          });
        }, { kind: 'rain' });
      } },
    { id: 'boom', name: '폭발 화살', tag: '공격', icon: '✸', desc: '맞은 자리에서 폭발 · 151 피해 + 넉백', ai: { range: 9, kind: 'poke' },
      use(f) {
        f.swingT = S.t; f.swingKind = 'draw';
        shoot(f, f.aim, { kind: 'firearrow', spd: 15, r: .16, range: 9.5, dmg: 0,
          onHit() { }, onEnd(s) { blast(f, s.x, s.y, 1.3, 151, { knock: 1.6, kind: 'boom' }); }, onWall(s) { blast(f, s.x - Math.cos(s.ang) * .2, s.y - Math.sin(s.ang) * .2, 1.3, 151, { knock: 1.6, kind: 'boom' }); } });
      } },
  ],
  ult: { name: '불화살', icon: '🔥', desc: '불화살 3발 동시 발사 · 맞으면 300 피해 + 3초 동안 불탐', ai: { range: 9 },
    use(f) {
      f.swingT = S.t; f.swingKind = 'draw';
      for (const k of [-.16, 0, .16]) shoot(f, f.aim + k, { kind: 'firearrow', big: true, spd: 16, r: .2, range: 11,
        onHit(s, e) { damage(e, 300, f, { kind: 'fire', heavy: true }); addDot(e, { t: 3, dps: 110, by: f, kind: 'fire' }); } });
    } },
});

/* ================= 폭발광 ================= */
function lob(f, tx, ty, o = {}) {
  const d = Math.hypot(tx - f.x, ty - f.y);
  return shoot(f, Math.atan2(ty - f.y, tx - f.x), Object.assign({ kind: 'bomb', lob: { tx, ty, T: .3 + d * .04, h: 1.3 + d * .2 } }, o));
}
const bombBlast = (f, r, dmg, kind = 'boom') => s => {
  const n = blast(f, s.x, s.y, r, dmg, { kind, heavy: dmg >= 290 });
  if (n && f.aw.t <= 0) awGain(f, n);
};
def({
  id: 'grenade', name: '폭발광', weapon: '수류탄', type: 'ranged', hp: 3375, cd: 2, range: 5.6, spd: 1,
  blurb: '원거리 · 벽 너머로 폭탄을 던지고 폭발 점프로 날아다녀요',
  look: { hat: 'goggles', weapon: 'bomb', accent: '#2a2a2e', trim: '#8fe4ff' },
  passive: { name: '폭발광', desc: '폭발 점프로 피해를 주면 착지 때 근처 상대를 밀치고 0.4초 기절' },
  attack(f, o) {
    f.swingT = S.t; f.swingKind = 'throw';
    const p = aimPt(f, 5.6, .8);
    if (o.aw) { for (const k of [-.35, 0, .35]) { const a = f.aim + k, d = Math.hypot(p.x - f.x, p.y - f.y); lob(f, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, { onLand: bombBlast(f, .95, 200) }); } }
    else lob(f, p.x, p.y, { onLand: bombBlast(f, 1.25, 290) });
  },
  aw: { kind: 'bomb', need: 15, desc: '폭탄으로 적 15명 맞히기 → 작은 폭탄 3개를 던져요' },
  skills: [
    { id: 'jump', name: '폭발 점프', tag: '이동', icon: '⇡', desc: '폭발로 높이 뛰어올라(벽도 넘음) 착지하며 주변에 319 피해', ai: { range: 5, kind: 'engage' },
      use(f, o) {
        const d = landPoint(f, f.aim, aimDist(f, 5, 2)); if (d <= 0) return false;
        emit('blast', { x: f.x, y: f.y, r: .8, by: f, kind: 'puff' });
        lunge(f, f.aim, d, .62, { fly: 2, arc: 2.4, kind: 'leap', end(f) {
          const n = blast(f, f.x, f.y, 1.4, 319, { kind: 'boom', heavy: true });
          if (n) for (const e of S.fighters) if (!e.dead && e.team !== f.team && dist(f, e) < 2) { knockF(e, f.x, f.y, 1.4); stunF(e, .4); }
          if (o.aw) firePool(f, f.x, f.y, 1.6, 3);
          emit('quake', { x: f.x, y: f.y, r: 1.4, f });
        } });
      } },
    { id: 'sticky', name: '끈끈이 폭탄', tag: '공격', icon: '◉', desc: '맞은 적에게 붙어(85 피해) 1.5초 뒤 크게 터짐 (398 피해 + 넉백)', ai: { range: 7, kind: 'poke' },
      use(f, o) {
        f.swingT = S.t; f.swingKind = 'throw';
        shoot(f, f.aim, { kind: 'sticky', spd: 12, r: .2, range: 7,
          onHit(s, e) {
            damage(e, 85, f, { kind: 'sticky' });
            const r = o.aw ? 2.3 : 1.4;
            zone(f, e.x, e.y, r, 1.5, { kind: 'sticky', stuck: e, onEnd(z) { bombBlast(f, r, 398)(z); for (const x of S.fighters) if (!x.dead && x.team !== f.team && Math.hypot(x.x - z.x, x.y - z.y) < r + .3) knockF(x, z.x, z.y, 2); } });
          } });
      } },
    { id: 'molotov', name: '화염병', tag: '공격', icon: '♨', desc: '조준한 곳에 화염병 · 3초 동안 불길, 안에 있는 적은 초당 114 피해', ai: { range: 6, kind: 'poke' },
      use(f, o) {
        f.swingT = S.t; f.swingKind = 'throw';
        const p = aimPt(f, 6, 1);
        lob(f, p.x, p.y, { kind: 'molotov', onLand(s) { emit('blast', { x: s.x, y: s.y, r: .7, by: f, kind: 'glass' }); firePool(f, s.x, s.y, o.aw ? 2.8 : 1.4, 3, !!o.aw); } });
      } },
  ],
  ult: { name: '집속탄', icon: '✹', desc: '수류탄 5개를 부채꼴로 던짐 (각 290 피해)', ai: { range: 6 },
    use(f) {
      f.swingT = S.t; f.swingKind = 'throw';
      const d = aimDist(f, 5.6, 2.5);
      for (let i = 0; i < 5; i++) { const a = f.aim + (i - 2) * .24; lob(f, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, { big: true, onLand: bombBlast(f, 1.25, 290) }); }
    } },
});
function firePool(f, x, y, r, t, grow) {
  zone(f, x, y, grow ? r / 2 : r, t, { kind: 'fire', tick: .5, r0: grow ? r / 2 : r, r1: r,
    onStep(z) { if (z.r1 !== z.r0) z.r = z.r0 + (z.r1 - z.r0) * clamp((z.T - z.t) / 1.5, 0, 1); },
    onTick(z) { for (const e of S.fighters) if (!e.dead && e.team !== f.team && Math.hypot(e.x - z.x, e.y - z.y) < z.r + e.r) damage(e, 57, f, { kind: 'fire', dot: 1 }); } });
}

export { HEROES, ROSTER };
