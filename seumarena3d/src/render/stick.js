// 원본 SeumArena 처럼 납작한 스틱맨. 판판한 판 하나에 팀 색 막대·동그란 머리·모자·무기를 그리고,
// 카메라 쪽으로 몸을 돌린 채(빌보드) 조준 방향으로 팔을 뻗는다. 왼쪽을 보면 좌우로 뒤집는다.
import * as THREE from 'three';

export const TEAM_COLORS = ['#4d9dff', '#ff5d5d'];
const W = .085;      // 팔다리 굵기

/* 둥근 끝 막대 (0,0) 에서 아래로 len */
function capsuleGeo(len, w) {
  const s = new THREE.Shape(), r = w / 2;
  s.moveTo(-r, 0); s.lineTo(-r, -len); s.absarc(0, -len, r, Math.PI, 0, false); s.lineTo(r, 0); s.absarc(0, 0, r, 0, Math.PI, false);
  return new THREE.ShapeGeometry(s, 6);
}
function polyGeo(pts) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return new THREE.ShapeGeometry(s); }
const GEO = {
  leg: capsuleGeo(.42, W), torso: capsuleGeo(.34, W * 1.05), arm: capsuleGeo(.34, W),
  head: new THREE.CircleGeometry(.15, 28),
  dome: (() => { const s = new THREE.Shape(); s.absarc(0, 0, .165, 0, Math.PI, false); s.lineTo(.165, 0); return new THREE.ShapeGeometry(s, 16); })(),
};

import { COSM } from '../cosmetics.js';
import { gunTexture, isMelee } from './gunart.js';
export function makeCharacter(hero, team, hat = 'none') {
  const look = Object.assign({}, hero.look, { hat: null }), tc = TEAM_COLORS[team], mats = [];
  const M = (c, o = {}) => { const m = new THREE.MeshBasicMaterial(Object.assign({ color: c, side: THREE.DoubleSide }, o)); m.userData.base = new THREE.Color(c); mats.push(m); return m; };
  const mesh = (geo, m, x = 0, y = 0, z = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.z = rz; o.castShadow = true; return o; };
  const skin = M(tc);
  const root = new THREE.Group();
  const fig = new THREE.Group(); root.add(fig);          // 카메라 쪽으로 기울이는 판
  const body = new THREE.Group(); fig.add(body);         // 좌우 뒤집기·흔들기
  const hip = new THREE.Group(); hip.position.y = .44; body.add(hip);
  const legL = new THREE.Group(), legR = new THREE.Group(); hip.add(legL, legR);
  legL.add(mesh(GEO.leg, skin)); legR.add(mesh(GEO.leg, skin));
  const torso = new THREE.Group(); hip.add(torso);
  const tm = mesh(GEO.torso, skin, 0, .34); torso.add(tm);
  const head = new THREE.Group(); head.position.y = .49; torso.add(head);
  head.add(mesh(GEO.head, skin, 0, 0, .002));
  const arm = new THREE.Group(); arm.position.set(0, .3, .006); torso.add(arm);
  arm.add(mesh(GEO.arm, skin));
  const hand = new THREE.Group(); hand.position.y = -.34; arm.add(hand);
  const back = new THREE.Group(); back.position.set(0, .3, -.004); torso.add(back);      // 뒤쪽 팔 (활을 잡는 손 등)
  // 모자 (원본 그림 그대로)
  const glow = [];
  if (look.hat === 'helmet') {      // 군용 철모
    head.add(mesh(GEO.dome, M('#5b6b3a'), 0, -.005, .004));
    head.add(mesh(new THREE.PlaneGeometry(.38, .04), M('#3f4b27'), 0, -.01, .006));
  } else if (look.hat === 'cap') {      // 거꾸로 쓴 모자
    head.add(mesh(GEO.dome, M('#2a2e35'), 0, .01, .004));
    head.add(mesh(new THREE.PlaneGeometry(.16, .04), M('#2a2e35'), -.2, .02, .005));
  } else if (look.hat === 'beret') {
    head.add(mesh(polyGeo([[-.17, .06], [.12, .06], [.2, .12], [.1, .19], [-.12, .17]]), M('#8a1f2a'), 0, 0, .004));
  } else if (look.hat === 'hood' && look.weapon === 'sniper') {      // 위장 두건
    const s = new THREE.Shape(); s.moveTo(-.18, .02); s.quadraticCurveTo(-.16, .21, 0, .21); s.quadraticCurveTo(.16, .21, .18, .02); s.lineTo(-.18, .02);
    head.add(mesh(new THREE.ShapeGeometry(s, 12), M('#4a5a34'), 0, 0, .004));
    head.add(mesh(new THREE.PlaneGeometry(.3, .03), M('#2f3a22'), 0, .05, .006));
  } else if (look.hat === 'wizard') {
    head.add(mesh(new THREE.PlaneGeometry(.4, .045), M('#ffd84a'), 0, .1, .006));
    head.add(mesh(polyGeo([[-.15, .12], [.15, .12], [.1, .3], [.02, .44], [.1, .52], [.04, .55], [-.04, .45], [-.1, .3]]), M('#cc2030'), 0, 0, .004));
  } else if (look.hat === 'hood') {
    const s = new THREE.Shape(); s.moveTo(-.175, .03); s.quadraticCurveTo(-.15, .2, 0, .2); s.quadraticCurveTo(.15, .2, .175, .03); s.lineTo(-.175, .03);
    head.add(mesh(new THREE.ShapeGeometry(s, 12), M('#2a6b3a'), 0, 0, .004));
  } else if (look.hat === 'goggles') {
    head.add(mesh(new THREE.RingGeometry(.07, .1, 24), M('#26262c'), .03, .05, .005));
    const lens = M('#8fe4ff'); glow.push(lens); head.add(mesh(new THREE.CircleGeometry(.07, 24), lens, .03, .05, .004));
  }
  // 치장품 모자: 무기와 상관없이 고른 것 (cosmetics.js 좌표: 머리 반지름 1)
  { const c = COSM[hat];
    if (c && c.ring) { const m = M(c.parts[0].c); glow.push(m); const o = mesh(new THREE.RingGeometry(.084, .118, 28), m, 0, .213, .006); o.scale.y = .26; head.add(o); }
    else if (c) c.parts.forEach((s, i) => head.add(mesh(polyGeo(s.pts.map(([x, y]) => [x * .15, y * .15])), M(s.c), 0, 0, .004 + i * .0006))); }
  // 무기 (손 끝, 팔 방향 = -Y)
  const weapon = new THREE.Group(); hand.add(weapon); const tip = new THREE.Object3D();
  if (hero.art && (look.weapon === 'gun' || isMelee(hero))) {
    // 무기 그림(SVG)을 그대로 붙인 판. 총구가 팔 방향(-Y), 손잡이가 손 자리
    const T = gunTexture(hero), a = hero.art, s = isMelee(hero) ? .0017 : a.pistol ? .0012 : .00165;
    const Wp = T.vb[2] * s, Hp = T.vb[3] * s, geo = new THREE.PlaneGeometry(Wp, Hp);
    geo.translate(-(T.gx - .5) * Wp, -(.5 - T.gy) * Hp, 0);
    const m = M('#ffffff', { map: T.tex, alphaTest: .5, transparent: true });
    const o = mesh(geo, m, 0, 0, .004, -Math.PI / 2); o.castShadow = false; weapon.add(o);
    tip.position.y = -(a.special ? 170 : a.pistol ? 110 : (a.rl ?? 70) + (a.hl ?? 60) + (a.bl ?? 40) - (a.gx ?? 10) + 10) * s;
  } else if (look.weapon === 'sword') {
    weapon.add(mesh(new THREE.PlaneGeometry(.035, .1), M('#8a5a2b'), 0, -.02, .003, 0));
    weapon.add(mesh(new THREE.PlaneGeometry(.14, .035), M('#8a5a2b'), 0, -.07, .004));
    const blade = M('#e6ecf8'); glow.push(blade);
    weapon.add(mesh(polyGeo([[-.03, -.08], [.03, -.08], [.03, -.5], [0, -.55], [-.03, -.5]]), blade, 0, 0, .003));
    tip.position.y = -.55;
  } else if (look.weapon === 'staff') {
    weapon.add(mesh(new THREE.PlaneGeometry(.04, .5), M('#6b4423'), 0, -.2, .003));
    weapon.add(mesh(new THREE.CircleGeometry(.06, 20), M('#ffd84a'), 0, -.46, .004));
    const orb = M('#e0303a'); glow.push(orb); weapon.add(mesh(new THREE.CircleGeometry(.045, 20), orb, 0, -.46, .005));
    tip.position.y = -.46;
  } else if (look.weapon === 'bow') {
    const s = new THREE.Shape(), r = .2; s.absarc(0, 0, r, -1.1, 1.1, false); s.absarc(0, 0, r - .035, 1.1, -1.1, true);
    const bow = mesh(new THREE.ShapeGeometry(s, 16), M('#c9a05a'), 0, 0, .003, -Math.PI / 2); bow.position.y = -.12; weapon.add(bow);
    weapon.add(mesh(new THREE.PlaneGeometry(.012, .36), M('#efe6cf'), 0, -.04, .002, Math.PI / 2));
    weapon.add(mesh(new THREE.PlaneGeometry(.025, .42), M('#7a4a22'), 0, -.12, .004));
    weapon.add(mesh(polyGeo([[-.04, 0], [.04, 0], [0, -.07]]), M('#9aa3b5'), 0, -.33, .005));
    tip.position.y = -.38;
  } else if (look.weapon === 'gun') {
    // 총: 팔 방향(-Y)으로 총열. 무기 종류(model)와 그림 색(art)으로 모양을 만든다
    const md = hero.model, a = hero.art || {}, dark = M('#23262c'), body = M(a.rc || (md === 'laser' ? '#d9dde6' : md === 'rpg' ? '#4c5a3a' : md === 'flame' ? '#5a2a2a' : '#3d434d'));
    const stockM = M(a.wood || a.sc || '#3d434d'), handM = M(a.wood && (a.hand === 'wood' || a.hand === 'pumpw') ? a.wood : a.hc || '#4a515d');
    const L = { sniper: .64, shotgun: .54, smg: .32, lmg: .56, pistol: .2, crossbow: .44, gl: .4, coil: .44, flame: .46, rpg: .66, laser: .46 }[md] || .46;
    if (md === 'rpg') {
      weapon.add(mesh(new THREE.PlaneGeometry(.09, L), body, 0, -L * .35, .004));
      weapon.add(mesh(polyGeo([[-.06, 0], [.06, 0], [0, -.12]]), M('#c9a04a'), 0, -L * .85, .005));
      weapon.add(mesh(new THREE.PlaneGeometry(.04, .07), dark, -.06, -.02, .005));
    } else if (md === 'pistol') {
      weapon.add(mesh(new THREE.PlaneGeometry(.06, L), body, 0, -L * .45, .004));
      weapon.add(mesh(new THREE.PlaneGeometry(.09, .045), dark, -.04, -.03, .005));
    } else {
      weapon.add(mesh(new THREE.PlaneGeometry(.075, L * .5), body, 0, -L * .2, .004));      // 몸통
      weapon.add(mesh(new THREE.PlaneGeometry(.065, L * .25), handM, 0, -L * .55, .0045));      // 총열덮개
      weapon.add(mesh(new THREE.PlaneGeometry(md === 'lmg' ? .04 : .03, L * .4), dark, 0, -L * .8, .004));      // 총열
      if (a.stock !== 'none' && a.stock !== 'wire') weapon.add(mesh(new THREE.PlaneGeometry(.06, .16), stockM, 0, .1, .003));      // 개머리판
      if (a.mag === 'drum') weapon.add(mesh(new THREE.CircleGeometry(.06, 16), dark, -.08, -L * .2, .005));
      else if (a.mag === 'box') weapon.add(mesh(new THREE.PlaneGeometry(.1, .1), dark, -.08, -L * .2, .005));
      else if (a.mag && a.mag !== 'none') weapon.add(mesh(new THREE.PlaneGeometry(.1, .05), dark, -.07, -L * .2, .005, 0));      // 탄창
      if (a.opt === 'scope') weapon.add(mesh(new THREE.PlaneGeometry(.045, .2), M('#16181c'), .055, -L * .25, .006));      // 조준경
      if (md === 'flame') weapon.add(mesh(new THREE.CircleGeometry(.06, 16), M('#c0303a'), -.08, -L * .3, .006));
      if (md === 'coil') { const c = M('#3fe0c5'); glow.push(c); for (let i = 0; i < 3; i++) weapon.add(mesh(new THREE.PlaneGeometry(.1, .018), c, 0, -L * (.6 + i * .1), .006)); }
      if (md === 'laser') { const c = M('#b77cff'); glow.push(c); weapon.add(mesh(new THREE.PlaneGeometry(.03, L * .4), c, 0, -L * .3, .006)); }
      if (md === 'crossbow') weapon.add(mesh(new THREE.PlaneGeometry(.34, .03), M('#858ea0'), 0, -L * .85, .006));
      if (a.stripe) { const c = M(a.stripe); weapon.add(mesh(new THREE.PlaneGeometry(.015, L * .4), c, .03, -L * .2, .006)); }
    }
    tip.position.y = -L * .95;
  } else if (look.weapon === 'bomb') {
    weapon.add(mesh(new THREE.CircleGeometry(.085, 24), M('#2a2a2e'), 0, -.07, .004));
    const fuse = M('#ffb02e'); glow.push(fuse); weapon.add(mesh(new THREE.PlaneGeometry(.02, .07), fuse, .05, -.0, .005, .6));
    tip.position.y = -.07;
  }
  weapon.add(tip);
  // 발밑 팀 고리
  const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .38, 32), new THREE.MeshBasicMaterial({ color: tc, transparent: true, opacity: .8, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .02; root.add(ring);
  // 기절 별
  const stars = new THREE.Group(); stars.position.y = .2; head.add(stars); const starM = new THREE.MeshBasicMaterial({ color: '#ffe14a', toneMapped: false });
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.CircleGeometry(.04, 5), starM); s.position.set(Math.cos(i * 2.1) * .2, Math.sin(i * 2.1) * .05, .01); stars.add(s); }
  stars.visible = false;
  // 부활 보호막
  const bubble = new THREE.Mesh(new THREE.CircleGeometry(.6, 32), new THREE.MeshBasicMaterial({ color: tc, transparent: true, opacity: .18, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  bubble.position.set(0, .6, -.01); bubble.visible = false; fig.add(bubble);
  root.traverse(o => { if (o.isMesh) o.userData.baseOpacity = o.material.opacity; });
  return { root, fig, body, hip, torso, head, legL, legR, arm, back, hand, weapon, tip, ring, stars, bubble, mats, glow, phase: 0, hero, team, alpha: 1, flashK: -1, face: 1, armA: -1.2 };
}

const ease = t => 1 - (1 - t) * (1 - t);
const tmpV = new THREE.Vector3();
let CAM = null, TILT = 0;
export const setCamera = c => { CAM = c; };
export const setTilt = t => { TILT = t; };
export function animate(ch, f, t, dt, simT, cam = CAM) {
  const { root, fig, body, legL, legR, arm, torso, head } = ch;
  root.position.set(f.x, f.z, f.y);
  // 카메라를 향하는 판 (좌우만 돌리고 뒤로 살짝 눕힘)
  const yaw = cam ? Math.atan2(cam.position.x - f.x, cam.position.z - f.y) : 0;
  root.rotation.y = yaw; fig.rotation.x = TILT;
  // 조준 방향을 판 위의 각도로: 오른쪽 = +X, 화면 위쪽(먼 쪽) = +Y
  const ax = Math.cos(f.aim), az = Math.sin(f.aim), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const lx = ax * cy - az * sy, lz = ax * sy + az * cy;
  const want = lx < -.08 ? -1 : lx > .08 ? 1 : ch.face; ch.face = want;
  body.scale.x = want;
  const phi = Math.atan2(-lz * .7, Math.abs(lx));        // 몸 기준 팔 각도 (0 = 앞으로 수평)
  // 걷기
  const mv = Math.min(1.3, f.moving || 0);
  ch.phase += dt * (7 + 7 * mv) * (mv > .05 ? 1 : 0);
  const sw = Math.sin(ch.phase) * .55 * Math.min(1, mv);
  legL.rotation.z = .2 + sw; legR.rotation.z = -.2 - sw;
  body.position.y = Math.abs(Math.cos(ch.phase)) * .04 * Math.min(1, mv);
  body.rotation.z = -.08 * Math.min(1, mv) * want;
  torso.rotation.z = 0; head.rotation.z = 0;
  if (f.z > .05) { legL.rotation.z = .9; legR.rotation.z = .3; }
  if (f.dash && f.z <= .05) { body.rotation.z = -.35 * want; legL.rotation.z = .7; legR.rotation.z = -.5; }
  // 팔: 기본은 조준 방향 (아래로 늘어진 팔을 phi 로 돌리려면 +PI/2)
  let a = phi + Math.PI / 2;
  const ts = simT - f.swingT, k = f.swingKind;
  if (ts >= 0 && ts < .3) {
    const p = ease(Math.min(1, ts / .15));
    if (k === 'slash') a = phi + Math.PI / 2 + 1.3 - p * 2.4;
    else if (k === 'spin') { a = phi + Math.PI / 2; body.scale.x = Math.cos(ts * 40) >= 0 ? 1 : -1; }
    else if (k === 'cast') a = phi + Math.PI / 2 + .25 * (1 - p);
    else if (k === 'draw') { a = phi + Math.PI / 2; ch.weapon.position.y = .05 * (1 - p); }
    else if (k === 'throw') a = phi + Math.PI / 2 + 2.6 - p * 2.8;
    else if (k === 'gun') { a = phi + Math.PI / 2 + .1 * (1 - p); ch.weapon.position.y = .04 * (1 - p); }
  } else if (!(f.dash && f.z <= .05) && f.hero === 'sword' && mv < .1) a = phi + Math.PI / 2 - .35;
  if (f.chan && f.chan.kind === 'spin') { body.scale.x = Math.cos(simT * 30) >= 0 ? 1 : -1; a = Math.PI / 2; }
  arm.rotation.z = a;
  // 맞으면 맞은 방향으로 몸이 꺾인다 (옆으로 기울고, 멀어지는 쪽이면 뒤로 젖혀짐)
  head.position.x = 0;
  if (ch.flinch > 0) {
    ch.flinch = Math.max(0, ch.flinch - dt * 6); const q = ch.flinch * ch.flinch, da = ch.flinchA || 0;
    const hx = Math.cos(da) * cy - Math.sin(da) * sy;
    const away = cam ? (Math.cos(da) * (f.x - cam.position.x) + Math.sin(da) * (f.y - cam.position.z)) / (Math.hypot(f.x - cam.position.x, f.y - cam.position.z) || 1) : 0;
    body.rotation.z -= hx * .55 * q; fig.rotation.x = TILT - Math.max(0, away) * .5 * q;
    torso.rotation.z = -hx * want * .25 * q;
    if (ch.flinchHead) head.position.x = (hx * want * .12 + .05) * q;
    root.position.x += Math.cos(da) * .12 * q; root.position.z += Math.sin(da) * .12 * q;
  }
  // 맞으면 찌그러짐
  const fl = Math.max(0, f.flash) / .12;
  const sq = 1 + fl * .1; fig.scale.set(sq, 1 / sq, 1);
  ch.stars.visible = f.stun > 0 && !f.dead; if (ch.stars.visible) ch.stars.rotation.z = t * 5;
  ch.bubble.visible = f.spawnT > 0; if (ch.bubble.visible) ch.bubble.material.opacity = .14 + Math.sin(t * 12) * .05;
  ch.ring.position.y = .02 - f.z;
  // 번쩍임(하양)·각성(금빛)
  const aw = f.aw && f.aw.t > 0 ? .3 + Math.sin(t * 8) * .15 : 0;
  const key = Math.round(fl * 20) + Math.round(aw * 20) * 100;
  if (key !== ch.flashK) {
    ch.flashK = key;
    for (const m of ch.mats) { m.color.copy(m.userData.base); if (aw) m.color.lerp(GOLD, aw); if (fl) m.color.lerp(WHITE, Math.min(1, fl * 1.2)); }
  }
}
const WHITE = new THREE.Color('#ffffff'), GOLD = new THREE.Color('#ffe07a');
export function setAlpha(ch, a) {
  if (Math.abs(ch.alpha - a) < .01) return;
  ch.alpha = a;
  ch.root.traverse(o => {
    if (!o.isMesh || o === ch.bubble) return;
    const m = o.material, b = o.userData.baseOpacity ?? 1;
    m.transparent = a < .99 || b < 1; m.opacity = b * a; m.depthWrite = a > .99;
  });
}
export function tipWorld(ch, out = tmpV) { ch.tip.getWorldPosition(out); return out; }
