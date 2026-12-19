// 병과 4개: 총(탄창·재장전·탄 퍼짐)이 기본 공격이고, 스킬 2개와 궁극기가 있다.
// 체력·피해는 총 게임처럼 100 단위. 스킬 1번 칸 5초, 2번 칸 10초.
import {
  S, HEROES, ROSTER, emit, damage, shoot, blast, strike, zone, lunge, stunF, knockF, heal, buff, B,
  clamp, dist, angTo, angDiff, rnd, canStand,
} from './sim.js';

/* 도구 */
const after = (t, fn) => strike(null, 0, 0, 0, t, fn, { kind: 'none' });
const aimDist = (f, max, min = 0) => clamp(Math.hypot(f.tx - f.x, f.ty - f.y), min, max);
const aimPt = (f, max, min = 0) => { const d = aimDist(f, max, min); return { x: f.x + Math.cos(f.aim) * d, y: f.y + Math.sin(f.aim) * d }; };
function def(h) { HEROES[h.id] = h; ROSTER.push(h.id); h.loadout = h.loadout || h.skills.slice(0, 2).map(s => s.id); h.aw = { kind: 'none', need: 999, desc: '' }; }

/* 총 쏘기: 움직이면 더 퍼지고, 조준(우클릭)하면 덜 퍼짐 */
function fireGun(f, o = {}) {
  const g = f.h.gun, n = g.pellets || 1;
  const spread = g.spread * (1 + Math.min(1, f.moving) * (g.moveSpread ?? 1.2)) * (f.ads ? g.adsK ?? .45 : 1);
  f.swingT = S.t; f.swingKind = 'gun';
  for (let i = 0; i < n; i++) {
    const a = f.aim + (Math.random() - .5) * 2 * spread;
    shoot(f, a, Object.assign({ kind: 'bullet', spd: g.spd, r: g.r || .08, dmg: g.dmg, range: g.range * rnd(.95, 1.05), hy: .82, falloff: g.falloff, gun: f.hero }, o));
  }
  emit('gun', { f, hero: f.hero });
}
function lob(f, tx, ty, o = {}) {
  const d = Math.hypot(tx - f.x, ty - f.y);
  return shoot(f, Math.atan2(ty - f.y, tx - f.x), Object.assign({ kind: 'bomb', lob: { tx, ty, T: .3 + d * .045, h: 1.2 + d * .18 } }, o));
}
function firePool(f, x, y, r, t, dps) {
  zone(f, x, y, r, t, { kind: 'fire', tick: .5,
    onTick(z) { for (const e of S.fighters) if (!e.dead && e.team !== f.team && Math.hypot(e.x - z.x, e.y - z.y) < z.r + e.r) damage(e, dps / 2, f, { kind: 'fire', dot: 1 }); } });
}
const grenadeSkill = { id: 'frag', name: '수류탄', tag: '공격', icon: '●', desc: '조준한 곳에 수류탄 · 터지면 반경 안 적에게 85 피해', ai: { range: 7, kind: 'poke' },
  use(f) { f.swingT = S.t; f.swingKind = 'throw'; const p = aimPt(f, 7, 1.5); lob(f, p.x, p.y, { onLand(s) { blast(f, s.x, s.y, 1.5, 85, { kind: 'boom', heavy: true, knock: .8 }); } }); } };

/* ================= 돌격병 ================= */
def({
  id: 'rifle', name: '돌격병', weapon: '돌격소총', type: 'ranged', hp: 240, cd: .115, range: 11, spd: 1,
  blurb: '중거리 · 연사가 빠르고 정확한 만능 소총',
  look: { hat: 'helmet', weapon: 'rifle' },
  gun: { mag: 30, reload: 1.8, dmg: 21, spd: 46, spread: .028, range: 13 },
  attack(f) { fireGun(f); },
  skills: [
    { id: 'medkit', name: '구급상자', tag: '회복', icon: '✚', desc: '바로 체력 90 회복', ai: { range: 99, kind: 'self' },
      use(f) { if (f.hp >= f.mhp) return false; heal(f, 90, f); emit('blast', { x: f.x, y: f.y, r: .7, by: f, kind: 'heal' }); } },
    grenadeSkill,
  ],
  ult: { name: '공습', icon: '✈', desc: '조준한 방향 일직선으로 폭격 6발 (발당 90 피해)', ai: { range: 10 },
    use(f) {
      const a = f.aim;
      for (let i = 0; i < 6; i++) { const d = 2.5 + i * 1.6, x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d; strike(f, x, y, 1.4, .9 + i * .14, s => blast(f, s.x, s.y, s.r, 90, { kind: 'boom', heavy: true, knock: 1 }), { kind: 'rain' }); }
    } },
});

/* ================= 침투병 ================= */
def({
  id: 'smg', name: '침투병', weapon: '기관단총', type: 'ranged', hp: 210, cd: .072, range: 7.5, spd: 1.12,
  blurb: '근거리 · 아주 빠른 연사와 빠른 발로 파고들어요',
  look: { hat: 'cap', weapon: 'smg' },
  gun: { mag: 35, reload: 1.5, dmg: 12, spd: 42, spread: .065, range: 9, moveSpread: .5 },
  attack(f) { fireGun(f); },
  skills: [
    { id: 'adren', name: '아드레날린', tag: '이동', icon: '⚡', desc: '4초 동안 이동 속도 40% 증가', ai: { range: 9, kind: 'buff' },
      use(f) { buff(f, 'haste', 4, .4); emit('blast', { x: f.x, y: f.y, r: .6, by: f, kind: 'puff' }); } },
    { id: 'flash', name: '섬광탄', tag: '방해', icon: '✦', desc: '조준한 곳에 섬광탄 · 반경 안 적 1초 기절', ai: { range: 7, kind: 'poke' },
      use(f) { f.swingT = S.t; f.swingKind = 'throw'; const p = aimPt(f, 7, 1.5); lob(f, p.x, p.y, { kind: 'flashbang', onLand(s) { blast(f, s.x, s.y, 1.9, 10, { kind: 'flash', stun: 1 }); } }); } },
  ],
  ult: { name: '무한 탄창', icon: '∞', desc: '6초 동안 재장전 없이 연사 속도 1.6배', ai: { range: 8 },
    use(f) { buff(f, 'rapid', 6, .6); f.ammo = f.h.gun.mag; f.reloadT = 0; } },
});

/* ================= 돌파병 ================= */
def({
  id: 'shotgun', name: '돌파병', weapon: '산탄총', type: 'ranged', hp: 290, cd: .85, range: 4.8, spd: 1,
  blurb: '근거리 · 가까이서 한 방에 크게 터트리는 산탄총',
  look: { hat: 'beret', weapon: 'shotgun' },
  gun: { mag: 6, reload: 2.2, dmg: 15, pellets: 9, spd: 36, spread: .19, range: 6.5, adsK: .7 },
  attack(f) { fireGun(f); },
  skills: [
    { id: 'shield', name: '방탄 장비', tag: '방어', icon: '⛨', desc: '3초 동안 받는 피해 50% 감소', ai: { range: 6, kind: 'buff' },
      use(f) { buff(f, 'guard', 3, .5); emit('blast', { x: f.x, y: f.y, r: .8, by: f, kind: 'guard' }); } },
    { id: 'molotov', name: '화염병', tag: '공격', icon: '♨', desc: '조준한 곳에 화염병 · 3초 동안 불길 (초당 28 피해)', ai: { range: 6, kind: 'poke' },
      use(f) { f.swingT = S.t; f.swingKind = 'throw'; const p = aimPt(f, 6, 1); lob(f, p.x, p.y, { kind: 'molotov', onLand(s) { emit('blast', { x: s.x, y: s.y, r: .7, by: f, kind: 'glass' }); firePool(f, s.x, s.y, 1.5, 3, 28); } }); } },
  ],
  ult: { name: '돌격', icon: '➤', desc: '앞으로 돌진(무적) · 부딪힌 적에게 80 피해 + 밀침', ai: { range: 5 },
    use(f) {
      lunge(f, f.aim, 5, .38, { invuln: true, kind: 'rush', touch(f, e) { damage(e, 80, f, { heavy: true, kind: 'slam' }); knockF(e, f.x, f.y, 2.2); stunF(e, .5); emit('impact', { x: e.x, y: e.y, f }); } });
    } },
});

/* ================= 저격수 ================= */
def({
  id: 'sniper', name: '저격수', weapon: '저격총', type: 'ranged', hp: 180, cd: 1.25, range: 17, spd: .95,
  blurb: '원거리 · 우클릭으로 조준경을 보고 멀리서 한 방',
  look: { hat: 'hood', weapon: 'sniper' },
  gun: { mag: 5, reload: 2.5, dmg: 95, spd: 70, spread: .045, range: 22, adsK: .02, moveSpread: 2, r: .07 },
  attack(f) { fireGun(f, { heavy: true }); },
  skills: [
    { id: 'roll', name: '구르기', tag: '이동', icon: '↶', desc: '움직이는 방향으로 빠르게 굴러서 피하기', ai: { range: 4, kind: 'escape' },
      use(f) {
        const m = Math.hypot(f.input.mx, f.input.my) > .1 ? Math.atan2(f.input.my, f.input.mx) : f.aim + Math.PI;
        lunge(f, m, 3, .28, { invuln: true, kind: 'roll' });
      } },
    { id: 'mine', name: '지뢰', tag: '함정', icon: '✱', desc: '발밑에 지뢰 설치 · 적이 밟으면 100 피해 (20초)', ai: { range: 5, kind: 'poke' },
      use(f) {
        zone(f, f.x, f.y, .9, 20, { kind: 'mine', tick: .1, onTick(z) {
          if (z.armed === undefined) z.armed = S.t + .8;
          if (S.t < z.armed) return;
          for (const e of S.fighters) if (!e.dead && e.team !== f.team && Math.hypot(e.x - z.x, e.y - z.y) < z.r) { blast(f, z.x, z.y, 1.5, 100, { kind: 'boom', heavy: true, knock: 1.2 }); z.t = 0; break; }
        } });
      } },
  ],
  ult: { name: '관통탄', icon: '◎', desc: '벽과 적을 꿰뚫는 탄 3발을 연달아 발사 (발당 120 피해)', ai: { range: 18 },
    use(f) {
      for (let i = 0; i < 3; i++) after(i * .3, () => { if (!f.dead) fireGun(f, { dmg: 120, pierce: true, wallPass: true, kind: 'pierce', range: 26, heavy: true }); });
    } },
});

export { HEROES, ROSTER };
