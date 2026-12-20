// 이펙트: 큐브 파편·불꽃·충격파 고리·번쩍이는 빛, 투사체·장판·경고 원 모양.
import * as THREE from 'three';
import { S } from '../sim.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpC = new THREE.Color();
const rnd = (a, b) => a + Math.random() * (b - a);

/* ---------- 큐브 입자 묶음 (InstancedMesh 하나로) ---------- */
class Pool {
  constructor(scene, cap, material, shadow) {
    this.cap = cap; this.n = 0; this.p = [];
    this.mesh = new THREE.InstancedMesh(BOX, material, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.mesh.frustumCulled = false; this.mesh.castShadow = !!shadow; this.mesh.count = 0;
    scene.add(this.mesh);
  }
  add(o) {
    if (this.p.length >= this.cap) this.p.shift();
    this.p.push(o); return o;
  }
  update(dt) {
    const out = [];
    for (const q of this.p) {
      q.life -= dt; if (q.life <= 0) continue;
      q.vy -= (q.g ?? 9) * dt; const dr = Math.exp(-(q.drag ?? 1) * dt); q.vx *= dr; q.vz *= dr; if (q.g < 0) q.vy *= dr;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.y < q.s * .5 && q.bounce !== false) { q.y = q.s * .5; q.vy *= -.35; q.vx *= .7; q.vz *= .7; q.spin *= .6; }
      q.rx += q.spin * dt; q.ry += q.spin * .7 * dt;
      out.push(q);
    }
    this.p = out;
    const m = this.mesh; let i = 0;
    for (const q of out) {
      const k = q.life / q.L, sc = q.s * (q.shrink === false ? 1 : Math.min(1, k * 2.2));
      tmpE.set(q.rx, q.ry, 0); tmpQ.setFromEuler(tmpE); tmpS.set(sc * (q.sx || 1), sc * (q.sy || 1), sc * (q.sz || 1)); tmpP.set(q.x, q.y, q.z);
      tmpM.compose(tmpP, tmpQ, tmpS); m.setMatrixAt(i, tmpM);
      tmpC.copy(q.c); if (q.fade) tmpC.multiplyScalar(Math.min(1, k * 1.6) * (q.bright || 1)); else if (q.bright) tmpC.multiplyScalar(q.bright);
      m.setColorAt(i, tmpC); i++;
    }
    m.count = i; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}

/* ---------- 캔버스 무늬 ---------- */
function canvasTex(draw, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const TEX = {};
function texMagic() {
  return TEX.magic ||= canvasTex((g, n) => {
    const c = n / 2; g.translate(c, c); g.strokeStyle = '#fff'; g.lineWidth = 6;
    g.beginPath(); g.arc(0, 0, c - 6, 0, Math.PI * 2); g.stroke(); g.lineWidth = 3;
    g.beginPath(); g.arc(0, 0, c - 26, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(0, 0, c * .42, 0, Math.PI * 2); g.stroke();
    for (const off of [0, Math.PI / 3]) { g.beginPath(); for (let i = 0; i <= 3; i++) { const a = off + i * Math.PI * 2 / 3 - Math.PI / 2; const x = Math.cos(a) * (c - 26), y = Math.sin(a) * (c - 26); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    g.font = 'bold 22px monospace'; g.fillStyle = '#fff'; g.textAlign = 'center';
    for (let i = 0; i < 16; i++) { g.save(); g.rotate(i * Math.PI / 8); g.fillRect(-5, -(c - 16), 10, 6); g.restore(); }
  }, 512);
}
function texWarn() {
  return TEX.warn ||= canvasTex((g, n) => { const c = n / 2; g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.arc(c, c, c - 6, 0, Math.PI * 2); g.stroke(); });
}
function texDisc() {
  return TEX.disc ||= canvasTex((g, n) => { const c = n / 2, gr = g.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.6, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); });
}
function texFill() {
  return TEX.fill ||= canvasTex((g, n) => { const c = n / 2, gr = g.createRadialGradient(c, c, c * .5, c, c, c); gr.addColorStop(0, 'rgba(255,255,255,.12)'); gr.addColorStop(.92, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); });
}
const addMat = (color, opacity = 1, map) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, map: map || null, side: THREE.DoubleSide });
const flatDisc = (r, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), mat); m.rotation.x = -Math.PI / 2; return m; };

/* ---------- 투사체 모양 ---------- */
function stdMat(c, o = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .5 }, o)); }
function shotMesh(s) {
  const g = new THREE.Group(); const add = (m, sx, sy, sz, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(BOX, m); b.scale.set(sx, sy, sz); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
  switch (s.kind) {
    case 'bolt': add(stdMat('#e9dcff', { emissive: '#a070ff', emissiveIntensity: 3 }), .2, .2, .2).rotation.set(.7, .7, 0); break;
    case 'orb': add(stdMat('#ffffff', { emissive: '#b080ff', emissiveIntensity: 3.5 }), s.r * 1.5, s.r * 1.5, s.r * 1.5).rotation.set(.7, .7, 0); add(addMat('#9b6bff', .35), s.r * 2.4, s.r * 2.4, s.r * 2.4); break;
    case 'bloodarrow': add(stdMat('#5a0c16', { emissive: '#ff1030', emissiveIntensity: 1.5 }), .6, .05, .05); add(stdMat('#ff3048', { emissive: '#ff1030', emissiveIntensity: 3 }), .16, .1, .1, .31); add(addMat('#ff2040', .6), .5, .09, .09, -.25); break;
    case 'grav': add(stdMat('#120d24', { emissive: '#6d4bff', emissiveIntensity: 1.2 }), .34, .34, .34).rotation.set(.7, .7, 0); add(addMat('#9c7bff', .5), .55, .55, .55); break;
    case 'disc': { const d = new THREE.Group(); g.add(d); g.userData.spin = d;
      const m1 = stdMat('#ff8a2a', { metalness: .6, roughness: .3, emissive: '#ff6a00', emissiveIntensity: .8 });
      for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(BOX, m1); b.scale.set(.62, .04, .16); b.rotation.y = i * Math.PI / 4; d.add(b); }
      const c = new THREE.Mesh(BOX, stdMat('#ffd54a', { emissive: '#ffb000', emissiveIntensity: 1.5 })); c.scale.set(.2, .07, .2); d.add(c); break; }
    case 'seek': add(stdMat('#26303c'), .32, .08, .08); add(stdMat('#ff4d4d', { emissive: '#ff2020', emissiveIntensity: 2 }), .08, .07, .07, .19); add(addMat('#ffb347', 1), .16, .06, .06, -.22); break;
    case 'frost': add(addMat('#7fd0ff', .35), .22, .22, .22).rotation.set(.6, .6, 0); add(addMat('#e8f8ff', .45), .1, .1, .1); break;
    case 'nail': add(stdMat('#c9ced8', { metalness: .8, roughness: .25 }), .34, .03, .03); add(stdMat('#c9ced8', { metalness: .8 }), .03, .08, .08, -.17); add(addMat('#fff2c0', .6), .5, .015, .015, -.3); break;
    case 'arrow': case 'hook': case 'firearrow': {
      const k = s.big ? 1.5 : 1, fire = s.kind === 'firearrow', hook = s.kind === 'hook';
      add(stdMat(fire ? '#ffb347' : '#8a5a2b', fire ? { emissive: '#ff6a00', emissiveIntensity: 2.5 } : {}), .55 * k, .05 * k, .05 * k);
      add(stdMat(hook ? '#9aa3b5' : '#dfe6f0', { metalness: .6, roughness: .3, ...(s.big && !fire ? { emissive: '#7fe0ff', emissiveIntensity: 2 } : {}) }), .14 * k, .1 * k, .1 * k, .3 * k);
      add(stdMat('#f4f1e6'), .12 * k, .02, .14 * k, -.24 * k);
      if (hook) { add(stdMat('#9aa3b5', { metalness: .6 }), .04, .04, .22, .3, 0, 0); }
      break;
    }
    case 'bomb': case 'molotov': case 'sticky': {
      const k = s.big ? 1.3 : 1;
      if (s.kind === 'bomb') { add(stdMat('#26262c', { roughness: .35 }), .24 * k, .24 * k, .24 * k); add(stdMat('#ffb02e', { emissive: '#ff8a00', emissiveIntensity: 3 }), .05, .1, .05, 0, .16 * k, 0); }
      else if (s.kind === 'molotov') { add(stdMat('#5fd18b', { transparent: true, opacity: .85, roughness: .1 }), .14, .24, .14); add(stdMat('#ff7a1a', { emissive: '#ff5a00', emissiveIntensity: 3 }), .06, .1, .06, 0, .17, 0); }
      else add(stdMat('#7cff6a', { emissive: '#2f9a20', emissiveIntensity: 1.5, roughness: .2 }), .24, .24, .24);
      break;
    }
    case 'bullet': add(addMat('#ffe7a8', .95), .9, .025, .025, -.35); break;      // 예광탄 줄
    case 'zap': add(addMat('#7ff0e0', 1), .7, .06, .06, -.25); add(addMat('#ffffff', 1), .3, .03, .03); break;
    case 'laser': add(addMat('#d6a8ff', 1), 2.4, .04, .04, -1.1); add(addMat('#ffffff', 1), 1.6, .018, .018, -.8); break;
    case 'flame': add(addMat('#ff7a1a', .35), .2, .2, .2).rotation.set(.6, .6, 0); add(addMat('#ffd54a', .4), .1, .1, .1); break;
    case 'rocket': add(stdMat('#5e6b3a'), .5, .1, .1); add(stdMat('#c9a04a'), .12, .08, .08, .3); add(addMat('#ffb347', 1), .2, .07, .07, -.32); break;
    case 'pierce': add(addMat('#9fe8ff', 1), 1.4, .05, .05, -.5); break;
    case 'wave': add(addMat('#d8ecff', .8), .35, .25, 1.1); break;
    case 'beam': add(addMat('#e8f0ff', .9), .25, .1, .9); break;
    default: add(stdMat('#fff', { emissive: '#fff', emissiveIntensity: 2 }), .15, .15, .15);
  }
  return g;
}

/* 거대한 검 (천검) */
function bigSword() {
  const g = new THREE.Group(); const add = (m, sx, sy, sz, x, y, z) => { const b = new THREE.Mesh(BOX, m); b.scale.set(sx, sy, sz); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
  const blade = stdMat('#eef3ff', { metalness: .7, roughness: .2, emissive: '#7fb2ff', emissiveIntensity: .6 });
  add(blade, .55, 3.6, .14, 0, 2.2, 0); add(blade, .35, .45, .14, 0, .25, 0); add(blade, .15, .3, .14, 0, -.05, 0);
  add(stdMat('#ffd34a', { metalness: .8, roughness: .3, emissive: '#7a5200', emissiveIntensity: .4 }), 1.5, .22, .3, 0, 4.1, 0);
  add(stdMat('#5a2f1a'), .18, .9, .18, 0, 4.65, 0);
  add(stdMat('#ffd34a', { metalness: .8, roughness: .3 }), .3, .3, .3, 0, 5.2, 0);
  return g;
}

export class FX {
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera;
    this.lit = new Pool(scene, 2400, new THREE.MeshLambertMaterial({ color: '#fff' }), true);
    this.glow = new Pool(scene, 2600, new THREE.MeshBasicMaterial({ color: '#fff', toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), false);
    this.rings = []; this.lights = []; this.objs = []; this.shotV = new Map(); this.zoneV = new Map(); this.strikeV = new Map(); this.trails = [];
    for (let i = 0; i < 6; i++) { const l = new THREE.PointLight('#fff', 0, 6, 1.6); l.castShadow = false; scene.add(l); this.lights.push({ l, life: 0, L: 1, I: 0 }); }
    this.shake = 0; this.kick = new THREE.Vector3(); this.k = 1; this.eye = null;
  }
  /* 기본 도구 */
  burst(x, y, z, o = {}) {
    if (o.near ? this.tooClose(x, y, z, .6) : this.tooClose(x, y, z)) return;
    const n = o.n ?? 12, col = new THREE.Color(o.color || '#fff'), pool = o.glow ? this.glow : this.lit, K = this.k;
    for (let i = 0; i < n; i++) {
      const a = o.dir !== undefined ? o.dir + rnd(-1, 1) * (o.cone ?? .7) : Math.random() * Math.PI * 2, sp = (o.speed ?? 4) * rnd(.4, 1), up = (o.up ?? 3) * rnd(.4, 1.1);
      const c = col.clone(); if (o.jitter !== false) c.offsetHSL(0, 0, rnd(-.08, .08));
      const L = (o.life ?? .7) * rnd(.6, 1.2);
      pool.add({ x: x + rnd(-.1, .1) * (o.spread ?? 1), y: y + rnd(-.05, .05), z: z + rnd(-.1, .1) * (o.spread ?? 1), vx: Math.cos(a) * sp, vy: up, vz: Math.sin(a) * sp,
        life: L, L, s: (o.size ?? .12) * K * rnd(.6, 1.3), c, g: o.g ?? 12, drag: o.drag ?? 1.5, spin: rnd(-10, 10), rx: rnd(0, 6), ry: rnd(0, 6), fade: !!o.glow, bright: o.bright, bounce: o.bounce });
    }
  }
  puff(x, y, z, o = {}) {        // 연기처럼 천천히 오르는 큐브
    if (this.tooClose(x, y, z)) return;
    for (let i = 0; i < (o.n ?? 6); i++) {
      const L = (o.life ?? 1) * rnd(.7, 1.2);
      this.lit.add({ x: x + rnd(-.3, .3) * (o.spread ?? 1), y: y + rnd(0, .2), z: z + rnd(-.3, .3) * (o.spread ?? 1), vx: rnd(-.5, .5), vy: rnd(.6, 1.6) * (o.up ?? 1), vz: rnd(-.5, .5), life: L, L, s: (o.size ?? .3) * this.k * rnd(.6, 1.2), c: new THREE.Color(o.color || '#888').offsetHSL(0, 0, rnd(-.05, .05)), g: -.5, drag: 1.2, spin: rnd(-2, 2), rx: rnd(0, 6), ry: rnd(0, 6), bounce: false });
    }
  }
  tooClose(x, y, z, r = 2) { const e = this.eye; return !!e && (x - e.x) ** 2 + (y - e.y) ** 2 + (z - e.z) ** 2 < r * r; }
  /* 벽 탄흔: 작은 검은 판을 벽면에 붙인다 (오래된 것부터 지움) */
  decal(x, y, z, nx, nz) {
    if (!this.dec) {
      const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 240);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(240 * 3), 3); m.count = 0; m.frustumCulled = false; m.renderOrder = 2; this.scene.add(m); this.dec = { m, i: 0 };
    }
    const D = this.dec, sz = rnd(.09, .14);
    tmpE.set(0, Math.atan2(nx, nz), rnd(0, 6)); tmpQ.setFromEuler(tmpE); tmpS.set(sz, sz, 1); tmpP.set(x + nx * .012, y, z + nz * .012);
    tmpM.compose(tmpP, tmpQ, tmpS); D.m.setMatrixAt(D.i, tmpM); D.m.setColorAt(D.i, tmpC.set('#14161b'));
    D.i = (D.i + 1) % 240; D.m.count = Math.max(D.m.count, D.i === 0 ? 240 : D.i); D.m.instanceMatrix.needsUpdate = true; D.m.instanceColor.needsUpdate = true;
  }
  clearDecals() { if (this.dec) { this.dec.m.count = 0; this.dec.i = 0; } }
  spark(x, y, z, vx, vy, vz, color, life = .4, size = .08, g = 0) {
    this.glow.add({ x, y, z, vx, vy, vz, life, L: life, s: size, c: new THREE.Color(color), g, drag: 2, spin: 8, rx: 0, ry: 0, fade: true, bounce: false });
  }
  ring(x, z, r, color, life = .4, o = {}) {
    const m = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 48), addMat(color, o.opacity ?? .9));
    m.rotation.x = -Math.PI / 2; m.position.set(x, o.y ?? .06, z); m.scale.setScalar(.01); this.scene.add(m);
    this.rings.push({ m, life, L: life, r, r0: o.r0 ?? .1 });
  }
  flash(x, y, z, color, I = 6, life = .25, distance = 6) {
    let best = this.lights[0]; for (const L of this.lights) if (L.life <= 0) { best = L; break; } else if (L.life < best.life) best = L;
    best.l.position.set(x, y, z); best.l.color.set(color); best.l.distance = distance; best.life = life; best.L = life; best.I = I * (this.k < 1 ? .45 : 1);
  }
  addShake(k) { this.shake = Math.min(1.2, this.shake + k); }
  arc(f, range, half, color) {       // 근접 휘두르기 잔상
    const segs = 28, geo = new THREE.RingGeometry(range * .35, range, segs, 1, -half, half * 2);
    const m = new THREE.Mesh(geo, addMat(color, .75)); m.rotation.x = -Math.PI / 2; m.rotation.z = -f.aim; m.position.set(f.x, .5 + f.z, f.y);
    this.scene.add(m); this.objs.push({ m, life: .16, L: .16, fade: 1, grow: .15 });
  }
  temp(m, life, o = {}) { this.scene.add(m); this.objs.push(Object.assign({ m, life, L: life }, o)); return m; }

  /* ---------- 투사체·장판·경고 원 맞추기 ---------- */
  sync(dt, t) {
    // 투사체
    const live = new Set();
    for (const s of S.shots) {
      live.add(s.id);
      let v = this.shotV.get(s.id);
      if (!v) { v = { g: shotMesh(s), s }; this.scene.add(v.g); this.shotV.set(s.id, v); }
      const y = s.lob ? s.z : s.hy ?? (s.kind === 'wave' ? .15 : .55);
      v.g.position.set(s.x, y, s.y);
      if (s.kind === 'bolt' || s.kind === 'orb') { v.g.rotation.x += dt * 9; v.g.rotation.y += dt * 7; this.spark(s.x, y, s.y, rnd(-.4, .4), rnd(-.2, .4), rnd(-.4, .4), s.kind === 'orb' ? '#c09aff' : '#a477ff', .3, s.kind === 'orb' ? .16 : .09); }
      else if (s.lob) { v.g.rotation.x += dt * 8; v.g.rotation.z += dt * 5; if (Math.random() < .6) this.spark(s.x, y + .18, s.y, rnd(-.3, .3), .8, rnd(-.3, .3), s.kind === 'molotov' ? '#ff7a1a' : '#ffb02e', .25, .05); }
      else { v.g.rotation.y = -s.ang; }
      if (s.kind === 'firearrow') this.spark(s.x - Math.cos(s.ang) * .3, y, s.y - Math.sin(s.ang) * .3, rnd(-.5, .5), rnd(.2, 1), rnd(-.5, .5), Math.random() < .5 ? '#ff7a1a' : '#ffd24a', .35, .1);
      if (s.kind === 'arrow' && s.big) this.spark(s.x, y, s.y, 0, 0, 0, '#7fe0ff', .25, .07);
      if (s.kind === 'wave' || s.kind === 'beam') { v.g.rotation.y = -s.ang; if (s.kind === 'wave') this.burst(s.x, .1, s.y, { n: 1, color: '#8a7a6a', speed: 1, up: 2, life: .5, size: .12 }); }
      if (s.kind === 'sticky') v.g.rotation.y += dt * 6;
      if (s.kind === 'flame') { const k = Math.min(2.2, .5 + s.trav * .35); v.g.scale.setScalar(k); v.g.rotation.x += dt * 8; if (Math.random() < .3) this.spark(s.x, y, s.y, rnd(-.3, .3), rnd(.5, 1.5), rnd(-.3, .3), Math.random() < .5 ? '#ff7a1a' : '#ffd24a', .3, .08); }
      if (s.kind === 'rocket') { this.puff(s.x - Math.cos(s.ang) * .4, y, s.y - Math.sin(s.ang) * .4, { n: 1, color: '#9a948a', life: .7, size: .18, up: .3 }); this.spark(s.x - Math.cos(s.ang) * .35, y, s.y - Math.sin(s.ang) * .35, 0, 0, 0, '#ffb347', .15, .1); }
      if (s.kind === 'hook') this.chain(v, s.owner, s.x, s.y);
      if (s.kind === 'disc') { v.g.rotation.y = 0; v.g.userData.spin.rotation.y += dt * 22; if (Math.random() < .5) this.spark(s.x, y, s.y, rnd(-.6, .6), rnd(0, .5), rnd(-.6, .6), '#ffb347', .2, .05); }
      if (s.kind === 'grav') { v.g.rotation.x += dt * 5; v.g.rotation.z += dt * 4; for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28; this.spark(s.x + Math.cos(a) * .5, y + rnd(-.3, .3), s.y + Math.sin(a) * .5, -Math.cos(a) * 1.5, 0, -Math.sin(a) * 1.5, '#b49cff', .3, .06, 0); } }
      if (s.kind === 'seek') this.puff(s.x - Math.cos(s.ang) * .25, y, s.y - Math.sin(s.ang) * .25, { n: 1, color: '#b8b2aa', life: .45, size: .1, up: .2 });
      if (s.kind === 'frost') { const k = Math.min(2, .5 + s.trav * .3); v.g.scale.setScalar(k); v.g.rotation.x += dt * 6; if (Math.random() < .3) this.spark(s.x, y, s.y, rnd(-.3, .3), rnd(-.2, .5), rnd(-.3, .3), Math.random() < .5 ? '#bfe8ff' : '#ffffff', .4, .06); }
      if (s.kind === 'bloodarrow' && Math.random() < .7) this.spark(s.x, y, s.y, rnd(-.2, .2), rnd(-.4, 0), rnd(-.2, .2), '#ff2040', .35, .05);
    }
    for (const [id, v] of this.shotV) if (!live.has(id)) { this.scene.remove(v.g); if (v.line) this.scene.remove(v.line); this.shotV.delete(id); }
    // 갈고리로 끌려가는 동안 줄
    for (const f of S.fighters) {
      const h = f.dash && f.dash.hook;
      if (h) { f._hv = f._hv || { }; this.chain(f._hv, f, h.x, h.y); }
      else if (f._hv && f._hv.line) { this.scene.remove(f._hv.line); f._hv.line = null; }
    }
    // 장판
    const lz = new Set();
    for (const z of S.zones) {
      lz.add(z.id);
      let v = this.zoneV.get(z.id);
      if (!v) { v = this.makeZone(z); this.zoneV.set(z.id, v); }
      this.stepZone(v, z, dt, t);
    }
    for (const [id, v] of this.zoneV) if (!lz.has(id)) { this.scene.remove(v.g); this.zoneV.delete(id); }
    // 경고 원
    const ls = new Set();
    for (const s of S.strikes) {
      if (s.kind === 'none') continue;
      ls.add(s.id);
      let v = this.strikeV.get(s.id);
      if (!v) { v = this.makeStrike(s); this.strikeV.set(s.id, v); }
      const p = 1 - Math.max(0, s.t) / s.T;
      v.fill.scale.setScalar(Math.max(.01, p)); v.edge.material.opacity = .55 + Math.sin(t * 20) * .25;
      if (v.sword) { const k = 1 - p; v.sword.position.y = .2 + k * k * 16; v.sword.rotation.y += dt * 2 * k; }
    }
    for (const [id, v] of this.strikeV) if (!ls.has(id)) {
      this.scene.remove(v.g);
      if (v.sword) { this.temp(v.sword, 1.4, { sink: 1 }); v.g.remove(v.sword); v.sword.position.set(v.s.x, .2, v.s.y); }
      this.strikeV.delete(id);
    }
  }
  zap(x1, y1, x2, y2) {      // 체인 코일: 적과 적 사이 전기 줄
    const d = Math.hypot(x2 - x1, y2 - y1), m = new THREE.Mesh(BOX, addMat('#7ff0e0', 1));
    m.scale.set(d, .05, .05); m.position.set((x1 + x2) / 2, .8, (y1 + y2) / 2); m.rotation.set(0, -Math.atan2(y2 - y1, x2 - x1), 0);
    this.temp(m, .18, { fade: 1 }); this.burst(x2, .8, y2, { n: 6, color: '#7ff0e0', glow: true, speed: 3, up: 1, life: .2, size: .06, g: 0 });
  }
  chain(v, from, x, y) {
    if (!v.line) {
      v.line = new THREE.Mesh(BOX, new THREE.MeshStandardMaterial({ color: '#c8ccd8', metalness: .7, roughness: .3 })); v.line.castShadow = true; this.scene.add(v.line);
    }
    const ax = from.x, ay = from.y, d = Math.hypot(x - ax, y - ay);
    v.line.scale.set(d, .035, .035); v.line.position.set((ax + x) / 2, .55 + from.z, (ay + y) / 2); v.line.rotation.set(0, -Math.atan2(y - ay, x - ax), 0);
  }
  makeZone(z) {
    const g = new THREE.Group(); g.position.set(z.x, .04, z.y); this.scene.add(g);
    const v = { g, z };
    if (z.kind === 'circle') {
      const col = z.fancy ? '#ffd34a' : '#a070ff';
      v.disc = flatDisc(z.r, addMat(col, .45, texDisc())); v.disc.scale.setScalar(1); g.add(v.disc);
      v.rune = flatDisc(z.r, addMat(col, .95, texMagic())); v.rune.position.y = .02; g.add(v.rune);
      v.rune2 = flatDisc(z.r * .6, addMat(z.fancy ? '#fff0a8' : '#d9c2ff', .8, texMagic())); v.rune2.position.y = .03; g.add(v.rune2);
      this.ring(z.x, z.y, z.r, col, .6);
    } else if (z.kind === 'well') {
      v.disc = flatDisc(z.r, addMat('#6d4bff', .5, texDisc())); g.add(v.disc);
      v.rune = flatDisc(z.r, addMat('#b49cff', .9, texMagic())); v.rune.position.y = .02; g.add(v.rune);
      v.core = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: '#120d24' })); v.core.scale.setScalar(.5); v.core.position.y = .8; g.add(v.core);
      v.halo = new THREE.Mesh(BOX, addMat('#9c7bff', .55)); v.halo.scale.setScalar(.8); v.halo.position.y = .8; g.add(v.halo);
    } else if (z.kind === 'fire') {
      v.disc = flatDisc(1, addMat('#ff6a10', .75, texDisc())); g.add(v.disc);
    } else if (z.kind === 'sticky') {
      v.disc = flatDisc(1, addMat('#ff3030', .9, texWarn())); g.add(v.disc);
    }
    return v;
  }
  stepZone(v, z, dt, t) {
    v.g.position.set(z.x, .04, z.y);
    const fade = Math.min(1, z.t / .4);
    if (z.kind === 'circle') {
      v.rune.rotation.z += dt * .6; v.rune2.rotation.z -= dt * 1.2; v.rune.material.opacity = .95 * fade; v.disc.material.opacity = (.35 + Math.sin(t * 4) * .08) * fade; v.rune2.material.opacity = .8 * fade;
      if (Math.random() < dt * 30) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * z.r; this.spark(z.x + Math.cos(a) * r, .1, z.y + Math.sin(a) * r, 0, rnd(1, 2.4), 0, z.fancy ? '#ffe17a' : '#b48cff', .9, .07); }
    } else if (z.kind === 'well') {
      const k = 1 - z.t / z.T; v.rune.rotation.z += dt * (4 + k * 14); v.rune.scale.setScalar(1 - k * .55); v.disc.material.opacity = .35 + k * .4;
      v.core.rotation.set(t * 3, t * 4, 0); v.halo.rotation.set(-t * 5, t * 2, t); v.halo.scale.setScalar(.8 + Math.sin(t * 30) * .1 + k * .5);
      for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28, r = z.r * rnd(.6, 1); this.spark(z.x + Math.cos(a) * r, rnd(.2, 1.4), z.y + Math.sin(a) * r, -Math.cos(a) * r * 2.5, 0, -Math.sin(a) * r * 2.5, Math.random() < .5 ? '#9c7bff' : '#e8dfff', .35, .07, 0); }
    } else if (z.kind === 'fire') {
      v.disc.scale.setScalar(z.r); v.disc.material.opacity = (.6 + Math.sin(t * 25) * .12) * fade;
      for (let i = 0; i < z.r * z.r * 40 * dt; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * z.r; this.spark(z.x + Math.cos(a) * r, .05, z.y + Math.sin(a) * r, rnd(-.2, .2), rnd(1.2, 2.8), rnd(-.2, .2), Math.random() < .5 ? '#ff5a10' : '#ffc23a', rnd(.3, .6), rnd(.08, .16), -1); }
      if (Math.random() < dt * 3) this.puff(z.x, .3, z.y, { n: 1, color: '#3a3030', life: 1.2, spread: z.r });
    } else if (z.kind === 'sticky') {
      const k = 1 - z.t / z.T; v.disc.scale.setScalar(z.r * (1 - k * .3)); v.disc.material.opacity = (Math.sin(t * (10 + k * 30)) > 0 ? .95 : .3);
    }
  }
  makeStrike(s) {
    const g = new THREE.Group(); g.position.set(s.x, .05, s.y); this.scene.add(g);
    const col = s.kind === 'skysword' ? '#7fb2ff' : s.kind === 'rain' ? '#ffd24a' : '#ff5a2a';
    const edge = flatDisc(s.r, addMat(col, .8, texWarn())); g.add(edge);
    const fill = flatDisc(s.r, addMat(col, .55, texFill())); fill.position.y = .01; g.add(fill);
    const v = { g, edge, fill, s };
    if (s.kind === 'skysword') { v.sword = bigSword(); v.sword.position.y = 16; g.add(v.sword); }
    if (s.kind === 'vent') { for (let i = 0; i < 10; i++) this.spark(s.x + rnd(-.5, .5), .1, s.y + rnd(-.5, .5), 0, rnd(1, 3), 0, '#ff7a1a', .8, .1); }
    return v;
  }

  update(dt) {
    this.lit.update(dt); this.glow.update(dt);
    for (const r of this.rings) { r.life -= dt; const k = 1 - r.life / r.L, e = 1 - (1 - k) ** 3; r.m.scale.setScalar(r.r0 + (r.r - r.r0) * e); r.m.material.opacity = Math.max(0, r.life / r.L) * .9; if (r.life <= 0) { this.scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); } }
    this.rings = this.rings.filter(r => r.life > 0);
    for (const o of this.objs) {
      o.life -= dt; const k = Math.max(0, o.life / o.L);
      if (o.fade) o.m.traverse(x => { if (x.material) x.material.opacity = k * .8; });
      if (o.grow) o.m.scale.setScalar(1 + (1 - k) * o.grow);
      if (o.sink && o.life < .5) o.m.position.y -= dt * 3;
      if (o.life <= 0) this.scene.remove(o.m);
    }
    this.objs = this.objs.filter(o => o.life > 0);
    for (const L of this.lights) { L.life -= dt; L.l.intensity = L.life > 0 ? L.I * (L.life / L.L) ** 1.5 : 0; }
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }
}
