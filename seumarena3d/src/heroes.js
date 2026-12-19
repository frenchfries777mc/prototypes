// 무기 30종. 캐릭터(병과)는 없고, 무기를 골라 싸운다. 스킬·궁극기 없음.
// 각 무기는 sim 쪽에서 "hero" 자리에 들어간다 (f.h = 무기). 체력은 모두 200.
import { S, HEROES, ROSTER, emit, damage, shoot, blast, addDot, rnd, clamp } from './sim.js';

export const CATS = [
  { id: 'ar', name: '돌격소총', en: 'ASSAULT RIFLE' },
  { id: 'smg', name: '기관단총', en: 'SMG' },
  { id: 'sg', name: '산탄총', en: 'SHOTGUN' },
  { id: 'sr', name: '저격총', en: 'SNIPER' },
  { id: 'lmg', name: '기관총', en: 'LMG' },
  { id: 'pistol', name: '권총', en: 'PISTOL' },
  { id: 'sp', name: '특수', en: 'SPECIAL' },
];
export const TIERS = { '일반': '#9aa3b5', '고급': '#5aa9ff', '희귀': '#b77cff', '영웅': '#ffd54a' };
const HP = 300;

/* 종류별 기본값 */
const BASE = {
  ar: { spd: 260, spread: .018, reload: 1.8, move: 1, model: 'rifle', kick: .005, rec: .55 },
  smg: { spd: 240, spread: .04, reload: 1.5, move: 1.12, moveSpread: .5, model: 'smg', kick: .0035, rec: .45 },
  sg: { spd: 200, spread: .15, reload: 2.2, move: 1, adsK: .7, pellets: 9, model: 'shotgun', kick: .025, rec: 1.3 },
  sr: { spd: 320, spread: .04, reload: 2.5, move: .95, adsK: .02, moveSpread: 2, r: .1, scope: true, heavy: true, model: 'sniper', kick: .03, rec: 1.6 },
  lmg: { spd: 250, spread: .032, reload: 3.4, move: .88, model: 'lmg', kick: .006, rec: .6 },
  pistol: { spd: 240, spread: .02, reload: 1.3, move: 1.1, model: 'pistol', kick: .012, rec: .8 },
  sp: { spd: 40, spread: .03, reload: 2, move: 1, model: 'rifle', kick: .01, rec: .8 },
};

/* 총 쏘기: 움직이면 더 퍼지고, 조준(우클릭)하면 덜 퍼짐 */
function fireGun(f, o = {}) {
  const g = f.h.gun, n = g.pellets || 1;
  const spread = g.spread * (1 + Math.min(1, f.moving) * (g.moveSpread ?? .6)) * (f.ads ? g.adsK ?? .45 : 1);
  f.swingT = S.t; f.swingKind = 'gun';
  for (let i = 0; i < n; i++) {
    const a = f.aim + (Math.random() - .5) * 2 * spread;
    shoot(f, a, Object.assign({ kind: 'bullet', spd: g.spd, r: g.r || .12, dmg: g.dmg, range: g.range * rnd(.95, 1.05), hy: .82, heavy: g.heavy, gun: f.hero, cat: f.h.cat }, o));
  }
  emit('gun', { f, hero: f.hero });
}
const aimPt = (f, max, min = 0) => { const d = clamp(Math.hypot(f.tx - f.x, f.ty - f.y), min, max); return { x: f.x + Math.cos(f.aim) * d, y: f.y + Math.sin(f.aim) * d }; };

/* 무기 정의
   dmg = 한 발 피해 (산탄총은 한 번 쏠 때 모든 알갱이 합), rof = 초당 발사, rng = 사거리(칸), mag = 탄창
   art = 옆모습 그림 부품, un = 해금 조건 */
const W = '#8a5a2b', TAN = '#a88a5c', OD = '#5e6b3a';
const LIST = [
  // 돌격소총
  { id: 'k7', name: '스톰 K7', cat: 'ar', tier: '일반', blurb: '어디서나 무난한 주력 소총', dmg: 26, rof: 7.9, rng: 12, mag: 30, un: { start: 1 },
    art: { stock: 'solid', mag: 'curved', hand: 'rail', opt: 'dot', mz: 'flash' } },
  { id: 'vulcan', name: '벌컨 AR', cat: 'ar', tier: '고급', blurb: '빠른 연사, 근중거리 압박', dmg: 23, rof: 9.5, rng: 11, mag: 30, un: { lv: 6 },
    art: { stock: 'skeleton', mag: 'straight', ml: 30, hand: 'rail', opt: 'holo', mz: 'brake', vgrip: 1, hc: TAN, sc: TAN } },
  { id: 'tiger', name: '타이거 47', cat: 'ar', tier: '고급', blurb: '한 발이 묵직한 나무 소총', dmg: 33, rof: 6.4, rng: 12, mag: 30, un: { lv: 18 },
    art: { stock: 'solid', wood: W, mag: 'curved', mc: '#b06a2b', hand: 'wood', opt: 'iron', mz: 'flash', rl: 64 } },
  { id: 'phantom', name: '팬텀 SR', cat: 'ar', tier: '희귀', blurb: '소음기로 조용한 정밀 소총', dmg: 29, rof: 7.0, rng: 14, mag: 25, un: { lv: 26, kills: ['ar', 400] }, quiet: 1,
    art: { stock: 'skeleton', mag: 'straight', ml: 26, hand: 'smooth', opt: 'scope', sl: 56, mz: 'supp', bl: 12, hc: '#2f3a2f', sc: '#2f3a2f' } },
  // 기관단총
  { id: 'stinger', name: '스팅어 9', cat: 'smg', tier: '일반', blurb: '빠르게 파고드는 근접 사격', dmg: 17, rof: 13.5, rng: 7, mag: 35, un: { start: 1 },
    art: { stock: 'wire', mag: 'long', hand: 'smooth', hl: 34, bl: 18, rl: 56, r0: 80, mx: 16, gx: 34, opt: 'iron', mz: 'flash' } },
  { id: 'hornet', name: '호넷 V', cat: 'smg', tier: '고급', blurb: '반동이 적은 각진 기관단총', dmg: 18, rof: 13.0, rng: 8, mag: 30, un: { lv: 3 }, spreadK: .8,
    art: { stock: 'skeleton', mag: 'straight', ml: 30, rh: 24, hand: 'smooth', hl: 30, bl: 14, rl: 70, mx: 30, opt: 'dot', mz: 'flash', rc: '#4a4f5a' } },
  { id: 'viper', name: '바이퍼 S', cat: 'smg', tier: '희귀', blurb: '소음기 달린 기습용', dmg: 16, rof: 15.5, rng: 7, mag: 32, un: { lv: 28, kills: ['smg', 400] }, quiet: 1,
    art: { stock: 'wire', mag: 'straight', ml: 30, hand: 'rail', hl: 30, bl: 4, rl: 58, r0: 82, mx: 22, opt: 'holo', mz: 'supp' } },
  { id: 'drum', name: '드럼 90', cat: 'smg', tier: '영웅', blurb: '드럼 탄창으로 오래 쏘는', dmg: 15, rof: 16.0, rng: 7, mag: 60, un: { lv: 36, ch: 'smg25' },
    art: { stock: 'solid', mag: 'drum', mx: 34, hand: 'smooth', hl: 36, bl: 14, rl: 64, opt: 'dot', mz: 'flash', stripe: '#ffd54a' } },
  // 산탄총
  { id: 'bruiser', name: '브루저 12', cat: 'sg', tier: '일반', blurb: '가까이서 한 방이 큰 펌프식', dmg: 90, rof: 1.1, rng: 4, mag: 6, un: { start: 1 },
    art: { stock: 'pump', wood: W, mag: 'none', hand: 'pumpw', hl: 60, bl: 56, rl: 52, bt: 7, opt: 'none', mz: 'shot' } },
  { id: 'twin', name: '트윈 배럴', cat: 'sg', tier: '고급', blurb: '두 발을 한꺼번에', dmg: 120, rof: .8, rng: 3, mag: 2, un: { lv: 12 }, pellets: 12, spreadK: 1.25,
    art: { stock: 'solid', wood: W, mag: 'none', hand: 'wood', hl: 40, bl: 70, bt: 8, rl: 46, opt: 'none', mz: 'none', twin: 1 } },
  { id: 'sweeper', name: '스위퍼 AS', cat: 'sg', tier: '희귀', blurb: '자동으로 쏘는 산탄총', dmg: 60, rof: 3.5, rng: 5, mag: 10, un: { lv: 30, kills: ['sg', 250] }, pellets: 8,
    art: { stock: 'skeleton', mag: 'box', mx: 34, hand: 'rail', hl: 46, bl: 36, bt: 8, rl: 66, opt: 'dot', mz: 'brake' } },
  { id: 'dragon', name: '드래곤 브레스', cat: 'sg', tier: '영웅', blurb: '불꽃 탄으로 넓게 태우는', dmg: 75, rof: 1.6, rng: 5, mag: 8, un: { lv: 36, ch: 'sg18' }, burn: 1,
    art: { stock: 'pump', mag: 'none', hand: 'pump', hl: 56, bl: 50, bt: 8, rl: 56, opt: 'holo', mz: 'brake', rc: '#5a2a2a', hc: '#c0303a', sc: '#3b2a2a', stripe: '#ff7a2a' } },
  // 저격총
  { id: 'hunter', name: '헌터 BR', cat: 'sr', tier: '일반', blurb: '가볍게 쓰는 볼트 저격총', dmg: 86, rof: .9, rng: 16, mag: 5, un: { start: 1 },
    art: { stock: 'solid', wood: W, mag: 'short', mx: 36, hand: 'wood', hl: 56, bl: 58, rl: 62, opt: 'scope', sl: 70, mz: 'none' } },
  { id: 'marks', name: '마크스맨 M', cat: 'sr', tier: '고급', blurb: '연사 가능한 지정사수 소총', dmg: 52, rof: 2.5, rng: 15, mag: 15, un: { lv: 15 },
    art: { stock: 'skeleton', mag: 'straight', ml: 24, mx: 38, hand: 'rail', hl: 60, bl: 40, rl: 66, opt: 'scope', sl: 60, mz: 'flash', vgrip: 1 } },
  { id: 'longshot', name: '롱샷 50', cat: 'sr', tier: '희귀', blurb: '먼 거리에서 한 발로 끝내는', dmg: 104, rof: .7, rng: 18, mag: 5, un: { lv: 32, kills: ['sr', 200] },
    art: { stock: 'thumb', sc: OD, mag: 'short', mx: 34, hand: 'smooth', hc: OD, hl: 50, bl: 70, rl: 66, opt: 'scope', sl: 80, mz: 'brake', bipod: 1 } },
  { id: 'railgun', name: '레일건 X', cat: 'sr', tier: '영웅', blurb: '벽과 적을 꿰뚫는 전기 탄환', dmg: 140, rof: .5, rng: 20, mag: 3, un: { lv: 36, ch: 'snipe150' }, pierce: 1,
    art: { stock: 'thumb', sc: '#2a3340', mag: 'box', mx: 30, mc: '#1d2a33', hand: 'heavy', hc: '#2a3340', hl: 64, bl: 60, bt: 8, rl: 66, opt: 'scope', sl: 74, mz: 'brake', rc: '#2a3340', stripe: '#3fe0c5', bipod: 1 } },
  // 기관총
  { id: 'legion', name: '레기온 46', cat: 'lmg', tier: '일반', blurb: '가벼운 분대 지원 화기', dmg: 21, rof: 11.0, rng: 11, mag: 75, un: { start: 1 },
    art: { stock: 'skeleton', mag: 'drum', mx: 40, hand: 'rail', hl: 50, bl: 44, rl: 70, opt: 'dot', mz: 'flash', bipod: 1, sc: TAN } },
  { id: 'titan', name: '타이탄 M', cat: 'lmg', tier: '고급', blurb: '탄띠로 오래 쏟아붓는', dmg: 24, rof: 10.0, rng: 12, mag: 100, un: { lv: 21 },
    art: { stock: 'solid', mag: 'box', mx: 36, hand: 'heavy', hl: 54, bl: 50, bt: 8, rl: 74, opt: 'iron', mz: 'flash', bipod: 1, handle: 1 } },
  { id: 'howler', name: '하울러 60', cat: 'lmg', tier: '희귀', blurb: '큰 탄으로 엄폐물 뒤까지 압박하는', dmg: 30, rof: 8.5, rng: 13, mag: 100, un: { lv: 34, kills: ['lmg', 400] },
    art: { stock: 'solid', sc: OD, mag: 'box', mx: 34, hand: 'heavy', hc: OD, hl: 60, bl: 48, bt: 8, rl: 76, opt: 'carry', mz: 'brake', bipod: 1, rc: OD } },
  { id: 'minigun', name: '미니건 6', cat: 'lmg', tier: '영웅', blurb: '돌기 시작하면 멈추지 않는', dmg: 14, rof: 25.0, rng: 9, mag: 200, un: { lv: 36, ch: 'lmgMvp15' }, move: .78,
    art: { stock: 'none', mag: 'box', mx: 30, hand: 'heavy', hl: 44, bl: 64, bt: 12, rl: 80, opt: 'none', mz: 'brake', handle: 1, stripe: '#ffd54a' } },
  // 권총
  { id: 'm9', name: 'M9 사이드', cat: 'pistol', tier: '일반', blurb: '기본 보조 권총', dmg: 24, rof: 4.0, rng: 7, mag: 15, un: { start: 1 }, art: { pistol: 1, sl: 116 } },
  { id: 'deagle', name: '데저트 50', cat: 'pistol', tier: '고급', blurb: '크고 묵직한 한 발', dmg: 55, rof: 1.8, rng: 9, mag: 7, un: { lv: 9 }, art: { pistol: 1, sl: 140, slc: '#a3a9b3', fc: '#5d6370' } },
  { id: 'revolver', name: '리볼버 R', cat: 'pistol', tier: '희귀', blurb: '여섯 발, 높은 피해', dmg: 62, rof: 1.4, rng: 9, mag: 6, un: { lv: 24, kills: ['pistol', 150] }, art: { pistol: 1, rev: 1, sl: 96 } },
  { id: 'mpistol', name: '머신 피스톨', cat: 'pistol', tier: '영웅', blurb: '연사 되는 권총', dmg: 15, rof: 15.0, rng: 5, mag: 33, un: { lv: 36, ch: 'pistolWin10' }, art: { pistol: 1, sl: 112, ext: 1, dot: 1, auto: 1, supp: 1 } },
  // 특수
  { id: 'crossbow', name: '볼트 크로스', cat: 'sp', tier: '희귀', blurb: '조용히 꿰뚫는 석궁 화살', dmg: 110, rof: 1, rng: 16, mag: 1, un: { lv: 38 }, reload: 1.1, quiet: 1, model: 'crossbow', art: { special: 'crossbow' },
    fire(f) { f.swingT = S.t; f.swingKind = 'gun'; const s = f.ads ? .004 : .02; shoot(f, f.aim + (Math.random() - .5) * 2 * s, { kind: 'arrow', spd: 30, r: .1, dmg: 110, range: 18, pierce: true, hy: .82, heavy: true, cat: 'sp' }); emit('gun', { f, hero: f.hero }); } },
  { id: 'gl', name: '썬더 GL', cat: 'sp', tier: '희귀', blurb: '벽 너머로 떨어져 터지는 유탄', dmg: 70, rof: 1.3, rng: 12, mag: 6, un: { lv: 40 }, reload: 2.8, model: 'gl', art: { special: 'gl' },
    fire(f) {
      f.swingT = S.t; f.swingKind = 'gun';
      const p = aimPt(f, 12, 2), d = Math.hypot(p.x - f.x, p.y - f.y);
      shoot(f, f.aim, { kind: 'bomb', lob: { tx: p.x, ty: p.y, T: .3 + d * .05, h: 1 + d * .14 }, onLand(s) { blast(f, s.x, s.y, 1.6, 70, { kind: 'boom', heavy: true, knock: .8 }); } });
      emit('gun', { f, hero: f.hero });
    } },
  { id: 'coil', name: '체인 코일', cat: 'sp', tier: '영웅', blurb: '맞은 적에서 옆 적에게 전기가 튀는', dmg: 34, rof: 3, rng: 12, mag: 12, un: { lv: 42 }, reload: 2, model: 'coil', art: { special: 'coil' },
    fire(f) {
      f.swingT = S.t; f.swingKind = 'gun';
      shoot(f, f.aim + (Math.random() - .5) * (f.ads ? .01 : .03), { kind: 'zap', spd: 60, r: .1, dmg: 34, range: 13, hy: .82, cat: 'sp',
        onHit(s, e) {
          damage(e, 34, f, { kind: 'zap' });
          let from = e; const done = new Set([e]);
          for (let k = 0; k < 2; k++) {
            let best = null, bd = 3.6;
            for (const x of S.fighters) if (!x.dead && x.team !== f.team && !done.has(x)) { const d = Math.hypot(x.x - from.x, x.y - from.y); if (d < bd) { bd = d; best = x; } }
            if (!best) break;
            done.add(best); emit('zap', { x1: from.x, y1: from.y, x2: best.x, y2: best.y }); damage(best, 24, f, { kind: 'zap' }); from = best;
          }
        } });
      emit('gun', { f, hero: f.hero });
    } },
  { id: 'inferno', name: '인페르노', cat: 'sp', tier: '영웅', blurb: '가까이 불길을 뿜어 태우는', dmg: 6, rof: 15, rng: 4, mag: 100, un: { lv: 45 }, reload: 2.6, model: 'flame', art: { special: 'flame' },
    fire(f) {
      f.swingT = S.t; f.swingKind = 'gun';
      for (let i = 0; i < 2; i++) shoot(f, f.aim + (Math.random() - .5) * .22, { kind: 'flame', spd: rnd(8, 10), r: .32, dmg: 6, range: 4.3, pierce: true, hy: .7, cat: 'sp',
        onHit(s, e) {
          damage(e, 3, f, { kind: 'fire' });
          const d = e.dots.find(x => x.kind === 'fire' && x.by === f);
          if (d) d.t = 2; else addDot(e, { t: 2, dps: 18, by: f, kind: 'fire' });
        } });
      emit('gun', { f, hero: f.hero });
    } },
  { id: 'rpg', name: '보머 RPG', cat: 'sp', tier: '영웅', blurb: '닿으면 크게 터지는 로켓', dmg: 150, rof: 1, rng: 28, mag: 1, un: { lv: 48 }, reload: 2.8, move: .9, model: 'rpg', art: { special: 'rpg' },
    fire(f) {
      f.swingT = S.t; f.swingKind = 'gun';
      const boom = s => blast(f, s.x, s.y, 1.9, 150, { kind: 'boom', heavy: true, knock: 1.4 });
      shoot(f, f.aim + (Math.random() - .5) * (f.ads ? .005 : .02), { kind: 'rocket', spd: 17, r: .16, dmg: 0, range: 28, hy: .82, cat: 'sp', onHit() { }, onWall: boom, onEnd: boom });
      emit('gun', { f, hero: f.hero });
    } },
  { id: 'prism', name: '프리즘 빔', cat: 'sp', tier: '영웅', blurb: '누르는 동안 곧게 닿는 레이저', dmg: 11, rof: 10, rng: 16, mag: 60, un: { lv: 50 }, reload: 2.4, heat: 1, model: 'laser', art: { special: 'laser' },
    fire(f) { f.swingT = S.t; f.swingKind = 'gun'; shoot(f, f.aim + (Math.random() - .5) * (f.ads ? .002 : .008), { kind: 'laser', spd: 150, r: .07, dmg: 11, range: 17, hy: .82, cat: 'sp' }); emit('gun', { f, hero: f.hero }); } },
];

for (const w of LIST) {
  const b = BASE[w.cat];
  const sg = w.cat === 'sg', pel = w.pellets || b.pellets || 1;
  const gun = {
    mag: w.mag, reload: w.reload ?? b.reload, dmg: Math.round(w.dmg / pel * 10) / 10, pellets: pel > 1 ? pel : 0,
    spd: b.spd, spread: b.spread * (w.spreadK || 1), range: sg ? w.rng + 3 : Math.max(22, w.rng * 2), adsK: b.adsK, moveSpread: b.moveSpread, r: b.r,
    scope: !!b.scope, heavy: b.heavy || w.dmg >= 50, kick: b.kick, rec: b.rec, heat: !!w.heat,
  };
  const h = Object.assign({}, w, {
    hp: HP, cd: 1 / w.rof, range: sg ? w.rng + 1.5 : w.rng * 1.3, spd: w.move ?? b.move, type: 'ranged', weapon: CATS.find(c => c.id === w.cat).name,
    model: w.model || b.model, gun, skills: [], loadout: [], aw: { kind: 'none', need: 999, desc: '' }, look: { hat: { ar: 'helmet', smg: 'cap', sg: 'beret', sr: 'hood', lmg: 'helmet', pistol: 'cap', sp: 'goggles' }[w.cat], weapon: 'gun' },
    attack: w.fire || (f => fireGun(f, w.pierce ? { pierce: true, wallPass: true, kind: 'pierce' } : w.burn ? { kind: 'bullet', onHit(s, e) { damage(e, s.dmg, f, { kind: 'fire' }); const d = e.dots.find(x => x.kind === 'fire' && x.by === f); if (d) d.t = 1.5; else addDot(e, { t: 1.5, dps: 14, by: f, kind: 'fire' }); } } : {})),
  });
  HEROES[w.id] = h; ROSTER.push(w.id);
}
export const WEAPONS = HEROES;
export { HEROES, ROSTER };
