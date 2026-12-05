// TIDEFALL 첫 판: 섬 이동, 몬스터 전투, 장비 줍기, 차오르는 바다. 다른 플레이어(봇)는 아직 없다.
import * as THREE from 'three';
import { R, TOP, PLAT, hgt, rnd, PHASES, END_TIME, phaseAt, seaAt, buildWorld } from './world.js';
import { buildSmith, buildSlime, buildGolem, buildChest, setFlash } from './models.js';

const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
$('view').appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#14576e'); scene.fog = new THREE.Fog('#14576e', 75, 140);
const cam = new THREE.PerspectiveCamera(30, 1, 1, 400);
const CAM_OFF = new THREE.Vector3(0, 35, 33);
scene.add(new THREE.HemisphereLight('#cfeaff', '#4d6b3a', 1.25));
const sun = new THREE.DirectionalLight('#fff0d2', 3.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 160 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight('#dfeaff', 1.0); fill.position.set(8, 30, 40); scene.add(fill);
const world = buildWorld(scene);

function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------- 소리 (파일 없이 합성)
let ac = null;
function sfx(kind) {
  if (!ac) return;
  const t = ac.currentTime, out = ac.createGain(); out.connect(ac.destination);
  const tone = (f0, f1, dur, vol, type = 'sine') => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur); };
  const noise = (dur, vol, freq, q = 1, type = 'bandpass') => { const n = ac.sampleRate * dur, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ac.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(out); s.start(t); };
  if (kind === 'swing') noise(0.14, 0.25, 1400, 0.8);
  else if (kind === 'hit') { tone(150, 55, 0.14, 0.7); noise(0.07, 0.5, 2600, 0.7); }
  else if (kind === 'big') { tone(110, 35, 0.3, 0.9); noise(0.16, 0.7, 900, 0.5); tone(700, 240, 0.12, 0.2, 'triangle'); }
  else if (kind === 'hurt') { tone(260, 120, 0.18, 0.4, 'square'); }
  else if (kind === 'roll') noise(0.2, 0.18, 700, 0.6);
  else if (kind === 'pickup') { tone(660, 660, 0.09, 0.3, 'triangle'); setTimeout(() => ac && sfx('pickup2'), 90); }
  else if (kind === 'pickup2') tone(990, 990, 0.16, 0.3, 'triangle');
  else if (kind === 'level') { tone(520, 1040, 0.35, 0.35, 'triangle'); }
  else if (kind === 'die') { tone(300, 60, 0.3, 0.3, 'sawtooth'); }
}

// ---------- 입력
const keys = {}; const mouse = { x: 0, y: 0, l: false, r: false };
addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener('mousedown', (e) => { if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; });
const pressed = {}; // 한 번 누름 감지
const once = (code) => { if (keys[code] && !pressed[code]) { pressed[code] = true; return true; } if (!keys[code]) pressed[code] = false; return false; };

// ---------- 플레이어
const TIER = ['일반', '희귀', '영웅'], TIER_COL = ['#c9d1d9', '#9ccbff', '#d2b8ff'], TIER_BORDER = ['#8d97a3', '#5aa9ff', '#b98cff'];
const GEAR = {
  weapon: { label: '무기', names: ['무쇠 망치', '강철 망치', '별철 망치'], vals: [15, 35, 60], unit: '공격력 +' },
  armor: { label: '갑옷', names: ['가죽 갑옷', '강철 갑옷', '별철 갑옷'], vals: [150, 350, 600], unit: '체력 +' },
  trinket: { label: '장신구', names: ['바람 부적', '질풍 반지', '폭풍 목걸이'], vals: [5, 10, 16], unit: '이동 속도 +', pct: true },
};
const hero = buildSmith(); scene.add(hero.g);
const P = { pos: new THREE.Vector3(0, TOP, 5), face: 0, hp: 1000, level: 1, xp: 0, state: 'idle', t: 0, dur: 0, combo: -1, comboT: 0, hitDone: false, kx: 0, kz: 0, inv: 0, cdQ: 0, cdDash: 0, cdRoll: 0, dir: new THREE.Vector3(0, 0, 1), gear: { weapon: null, armor: null, trinket: null }, kills: 0, walk: 0, hurtT: 0 };
const atk = () => 60 + (P.level - 1) * 8 + (P.gear.weapon ? P.gear.weapon.val : 0);
const maxHp = () => 1000 + (P.level - 1) * 80 + (P.gear.armor ? P.gear.armor.val : 0);
const speed = () => 9.5 * (1 + (P.gear.trinket ? P.gear.trinket.val : 0) / 100);
const xpNeed = () => 60 + P.level * 40;

// 휘두른 자국
function swoosh(a0) { const g = new THREE.TorusGeometry(2.15, 0.13, 4, 14, 1.5); g.rotateX(Math.PI / 2); g.rotateY(-a0); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#fff7d6', transparent: true, opacity: 0, depthWrite: false })); hero.arm.add(m); return m; }
const TH = Math.atan2(2.1, 0.62), swA = swoosh(TH - 1.5), swB = swoosh(TH);

// ---------- 몬스터, 상자, 효과
const mobs = [], chests = [], sparks = [], rings = [];
const sparkGeo = new THREE.OctahedronGeometry(0.2, 0), sparkMat = new THREE.MeshBasicMaterial({ color: '#ffd35a' });
function burst(x, y, z, n, col) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(sparkGeo, col ? new THREE.MeshBasicMaterial({ color: col }) : sparkMat); m.position.set(x, y, z); scene.add(m);
    const a = Math.random() * 6.283, s = 4 + Math.random() * 7; sparks.push({ m, vx: Math.cos(a) * s, vy: 4 + Math.random() * 7, vz: Math.sin(a) * s, t: 0.35 + Math.random() * 0.25 });
  }
}
function ringFx(x, y, z, r, col, dur) { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.15, z); scene.add(m); rings.push({ m, r, t: 0, dur }); }
function dryPoint(minD, maxD, sea, away) {
  for (let i = 0; i < 30; i++) { const a = Math.random() * 6.283, d = minD + Math.sqrt(Math.random()) * (maxD - minD), x = Math.cos(a) * d, z = Math.sin(a) * d; if (hgt(x, z) > sea + 1.2 && (!away || Math.hypot(x - P.pos.x, z - P.pos.z) > away)) return [x, z]; }
  return null;
}
function spawnMob(time, away) {
  const sea = seaAt(time), pt = dryPoint(PLAT + 4, R - 8, sea, away); if (!pt) return;
  const d = Math.hypot(pt[0], pt[1]), golem = Math.random() < (d < 60 ? 0.32 : 0.14), grow = 1 + time / 330;
  const model = golem ? buildGolem() : buildSlime(Math.random() < 0.25 ? '#f0a04e' : '#4fd0b5');
  scene.add(model.g);
  const hp = (golem ? 620 : 150) * grow;
  mobs.push({ golem, model, pos: new THREE.Vector3(pt[0], hgt(pt[0], pt[1]), pt[1]), hp, maxHp: hp, dmg: (golem ? 160 : 45) * (0.8 + grow * 0.2), xp: golem ? 90 : 22, rad: golem ? 1.9 : 1.0, state: 'idle', t: Math.random() * 2, kx: 0, kz: 0, stun: 0, flashT: 0, face: Math.random() * 6.28, home: pt, air: 0, bar: null, tele: null });
}
function spawnChest(x, z, tier) {
  const slots = ['weapon', 'armor', 'trinket'], slot = slots[Math.floor(Math.random() * 3)], c = buildChest(tier);
  c.g.position.set(x, hgt(x, z), z); scene.add(c.g); chests.push({ slot, tier, val: GEAR[slot].vals[tier], name: GEAR[slot].names[tier], pos: c.g.position, model: c });
}

// ---------- HUD
const dmgLayer = $('dmg'), v3 = new THREE.Vector3();
function toScreen(x, y, z) { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight, v3.z < 1]; }
function dmgText(x, y, z, txt, cls) { const [sx, sy] = toScreen(x, y, z), e = document.createElement('div'); e.className = 'num ' + (cls || ''); e.textContent = txt; e.style.left = sx + (Math.random() - 0.5) * 30 + 'px'; e.style.top = sy + 'px'; dmgLayer.appendChild(e); setTimeout(() => e.remove(), 700); }
function toast(txt) { const e = $('toast'); e.textContent = txt; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
function drawGear() {
  for (const slot of ['weapon', 'armor', 'trinket']) {
    const el = $('g-' + slot), it = P.gear[slot];
    el.style.borderColor = it ? TIER_BORDER[it.tier] : '#8d97a3'; el.style.borderStyle = it ? 'solid' : 'dashed';
    el.querySelector('b').textContent = it ? it.name : '비어 있음'; el.querySelector('b').style.color = it ? TIER_COL[it.tier] : '#c9d1d9';
  }
}
// 미니맵: 높이 격자를 미리 구해 두고 수위와 비교해 칠한다
const MM = 90, mmH = new Float32Array(MM * MM), mmSpan = (R + 12) * 2, mmCtx = $('minimap').getContext('2d'), mmImg = mmCtx.createImageData(MM, MM);
for (let j = 0; j < MM; j++) for (let i = 0; i < MM; i++) mmH[j * MM + i] = hgt((i / (MM - 1) - 0.5) * mmSpan, (j / (MM - 1) - 0.5) * mmSpan);
const mmBuf = document.createElement('canvas'); mmBuf.width = mmBuf.height = MM;
function drawMinimap(sea, time) {
  const d = mmImg.data;
  for (let k = 0; k < MM * MM; k++) { const h = mmH[k]; let c = h > sea + 0.1 ? [127, 176, 105] : h > sea - 0.1 ? [232, 246, 244] : h > sea - 1.6 ? [72, 160, 190] : [31, 111, 139]; d[k * 4] = c[0]; d[k * 4 + 1] = c[1]; d[k * 4 + 2] = c[2]; d[k * 4 + 3] = 255; }
  mmBuf.getContext('2d').putImageData(mmImg, 0, 0);
  mmCtx.imageSmoothingEnabled = false; mmCtx.drawImage(mmBuf, 0, 0, 180, 180);
  const sc = 180 / mmSpan, cx = 90, ph = phaseAt(time);
  if (ph.p.to > sea + 0.05) { const t = Math.pow(ph.p.to / TOP, 1 / 1.3), rr = (PLAT + (1 - t) * (R - PLAT)) * sc; mmCtx.strokeStyle = '#eaffff'; mmCtx.lineWidth = 1.5; mmCtx.setLineDash([5, 4]); mmCtx.beginPath(); mmCtx.arc(cx, cx, rr, 0, 6.283); mmCtx.stroke(); mmCtx.setLineDash([]); }
  mmCtx.fillStyle = '#f2c14e'; for (const c of chests) mmCtx.fillRect(cx + c.pos.x * sc - 2.5, cx + c.pos.z * sc - 2.5, 5, 5);
  mmCtx.fillStyle = '#fff'; mmCtx.strokeStyle = '#12181f'; mmCtx.lineWidth = 2; mmCtx.beginPath(); mmCtx.arc(cx + P.pos.x * sc, cx + P.pos.z * sc, 4.5, 0, 6.283); mmCtx.fill(); mmCtx.stroke();
}
const fmt = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

// ---------- 피해 처리
let freeze = 0, shake = 0, time = 0, running = false, over = false;
function hitMob(m, dmg, kb, dirx, dirz, big) {
  if (m.dead) return;
  m.hp -= dmg; m.flashT = 0.1; setFlash(m.model.flash, true);
  const k = m.golem ? 0.35 : 1; m.kx += dirx * kb * k; m.kz += dirz * kb * k;
  dmgText(m.pos.x, m.pos.y + (m.golem ? 5 : 2.4), m.pos.z, Math.round(dmg), big ? 'big' : '');
  burst(m.pos.x, m.pos.y + (m.golem ? 2.6 : 1), m.pos.z, big ? 10 : 5);
  if (m.hp <= 0) killMob(m, true);
}
function killMob(m, byPlayer) {
  m.dead = true; m.t = 0;
  if (m.tele) { scene.remove(m.tele); m.tele = null; }
  if (m.bar) { m.bar.remove(); m.bar = null; }
  if (!byPlayer) return;
  P.kills++; P.xp += m.xp; sfx('die');
  burst(m.pos.x, m.pos.y + 1, m.pos.z, 12, m.golem ? '#b3ad9b' : '#8ff0dc');
  while (P.xp >= xpNeed()) { P.xp -= xpNeed(); P.level++; P.hp = Math.min(maxHp(), P.hp + maxHp() * 0.3); toast('레벨 ' + P.level + ' 달성'); sfx('level'); ringFx(P.pos.x, P.pos.y, P.pos.z, 5, '#f2c14e', 0.5); }
  if (Math.random() < (m.golem ? 0.65 : 0.13)) { const r = Math.random(), late = time > 300 ? 0.15 : 0; spawnChest(m.pos.x, m.pos.z, r < 0.1 + late ? 2 : r < 0.42 + late ? 1 : 0); }
}
function hurtPlayer(dmg, fromx, fromz, kb) {
  if (P.inv > 0 || P.state === 'dead') return;
  P.hp -= dmg; P.hurtT = 0.25; setFlash(hero.flash, true); sfx('hurt'); shake = Math.max(shake, 0.5);
  const dx = P.pos.x - fromx, dz = P.pos.z - fromz, d = Math.hypot(dx, dz) || 1; P.kx += dx / d * kb; P.kz += dz / d * kb;
  dmgText(P.pos.x, P.pos.y + 4.5, P.pos.z, '-' + Math.round(dmg), 'hurt');
  $('vignette').classList.remove('on'); void $('vignette').offsetWidth; $('vignette').classList.add('on');
}
function die(reason) {
  if (over) return; over = true; P.state = 'dead'; P.hp = 0; sfx('die');
  $('end-title').textContent = reason; $('end-stats').textContent = '생존 시간 ' + fmt(time) + ' · 레벨 ' + P.level + ' · 처치 ' + P.kills;
  setTimeout(() => $('end').classList.add('show'), 700);
}

// ---------- 한 틀 갱신
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), aim = new THREE.Vector3();
function meleeHit(range, arc, mult, kb, big) {
  let any = false;
  for (const m of mobs) {
    if (m.dead) continue;
    const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d - m.rad > range) continue;
    let da = Math.atan2(dx, dz) - P.face; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) > arc && d > m.rad + 0.6) continue;
    hitMob(m, atk() * mult * (0.92 + Math.random() * 0.16), kb, dx / (d || 1), dz / (d || 1), big); any = true;
  }
  if (any) { freeze = big ? 0.11 : 0.055; shake = Math.max(shake, big ? 0.9 : 0.35); sfx(big ? 'big' : 'hit'); }
  return any;
}
function updatePlayer(dt, sea) {
  P.cdQ -= dt; P.cdDash -= dt; P.cdRoll -= dt; P.inv -= dt; P.comboT -= dt;
  if (P.hurtT > 0) { P.hurtT -= dt; if (P.hurtT <= 0) setFlash(hero.flash, false); }
  // 조준: 마우스가 가리키는 땅
  ndc.set(mouse.x / innerWidth * 2 - 1, -(mouse.y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); plane.constant = -P.pos.y;
  if (ray.ray.intersectPlane(plane, aim)) { const ax = aim.x - P.pos.x, az = aim.z - P.pos.z; if (ax * ax + az * az > 0.3 && (P.state === 'idle' || (P.state === 'attack' && P.t < 0.06))) P.face = Math.atan2(ax, az); }
  let mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), mz = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0); const ml = Math.hypot(mx, mz); if (ml) { mx /= ml; mz /= ml; }
  const fx = Math.sin(P.face), fz = Math.cos(P.face);
  let vx = 0, vz = 0, sp = speed();
  const depth = sea - hgt(P.pos.x, P.pos.z);
  if (depth > 0.5) sp *= 0.6;
  P.t += dt;
  if (P.state === 'idle') {
    vx = mx * sp; vz = mz * sp;
    if (once('Space') && P.cdRoll <= 0) { P.state = 'roll'; P.t = 0; P.dur = 0.36; P.cdRoll = 0.85; P.inv = 0.36; P.dir.set(ml ? mx : fx, 0, ml ? mz : fz); sfx('roll'); }
    else if (once('KeyQ') && P.cdQ <= 0) { P.state = 'slam'; P.t = 0; P.dur = 0.62; P.cdQ = 6; P.hitDone = false; sfx('swing'); }
    else if (mouse.r && P.cdDash <= 0) { P.state = 'dash'; P.t = 0; P.dur = 0.2; P.cdDash = 4; P.hitDone = false; P.dir.set(fx, 0, fz); sfx('roll'); }
    else if (mouse.l) { P.combo = P.comboT > 0 ? (P.combo + 1) % 3 : 0; P.state = 'attack'; P.t = 0; P.dur = P.combo === 2 ? 0.44 : 0.27; P.hitDone = false; sfx('swing'); }
  } else if (P.state === 'attack') {
    const k = P.t / P.dur; vx = mx * sp * 0.3 + (k < 0.4 ? fx * 6 : 0); vz = mz * sp * 0.3 + (k < 0.4 ? fz * 6 : 0);
    if (!P.hitDone && k >= 0.42) { P.hitDone = true; if (P.combo === 2) meleeHit(4.6, 4, 1.7, 13, true); else meleeHit(4.3, 1.25, 1, 5, false); }
    if (k >= 1) { P.state = 'idle'; P.comboT = 0.45; }
  } else if (P.state === 'roll') { vx = P.dir.x * 21; vz = P.dir.z * 21; if (P.t >= P.dur) P.state = 'idle'; }
  else if (P.state === 'dash') {
    vx = P.dir.x * 36; vz = P.dir.z * 36;
    for (const m of mobs) { if (m.dead || m.dashed === P.cdDash) continue; const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d < m.rad + 1.6) { m.dashed = P.cdDash; hitMob(m, atk() * 1.2, 11, P.dir.x, P.dir.z, false); freeze = 0.06; shake = Math.max(shake, 0.5); sfx('hit'); } }
    if (P.t >= P.dur) P.state = 'idle';
  } else if (P.state === 'slam') {
    const k = P.t / P.dur; vx = fx * (k < 0.5 ? 9 : 0); vz = fz * (k < 0.5 ? 9 : 0);
    if (!P.hitDone && k >= 0.55) {
      P.hitDone = true; let any = false;
      for (const m of mobs) { if (m.dead) continue; const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d - m.rad < 6) { hitMob(m, atk() * 1.9, 9, dx / (d || 1), dz / (d || 1), true); m.stun = 1.1; any = true; } }
      ringFx(P.pos.x, P.pos.y, P.pos.z, 6.2, '#fff7d6', 0.35); burst(P.pos.x, P.pos.y + 0.4, P.pos.z, 14, '#d9c38a'); shake = 1.1; freeze = any ? 0.12 : 0.04; sfx('big');
    }
    if (k >= 1) P.state = 'idle';
  }
  P.pos.x += (vx + P.kx) * dt; P.pos.z += (vz + P.kz) * dt; P.kx *= Math.pow(0.002, dt); P.kz *= Math.pow(0.002, dt);
  world.pushOut(P.pos, 0.9);
  const dd = Math.hypot(P.pos.x, P.pos.z); if (dd > R + 14) { P.pos.x *= (R + 14) / dd; P.pos.z *= (R + 14) / dd; }
  const ground = hgt(P.pos.x, P.pos.z); P.pos.y = Math.max(ground, sea - 1.7);
  // 바닷물 피해
  const wet = depth > 0.5; $('seawarn').classList.toggle('show', wet);
  if (wet) { P.hp -= (40 + depth * 25) * dt; if (P.hp <= 0) die('바닷물에 휩쓸렸습니다'); }
  // 모델 자세
  const g = hero.g; g.position.copy(P.pos); g.rotation.y = P.face;
  const moving = (vx * vx + vz * vz) > 4 && P.state === 'idle'; P.walk += dt * (moving ? 13 : 0);
  hero.legL.rotation.x = moving ? Math.sin(P.walk) * 0.8 : 0; hero.legR.rotation.x = moving ? -Math.sin(P.walk) * 0.8 : 0;
  hero.body.position.y = moving ? Math.abs(Math.sin(P.walk)) * 0.18 : 0; hero.body.rotation.x = 0; hero.torso.rotation.x = 0; hero.arm.rotation.set(0, 0.55, 0);
  swA.material.opacity = 0; swB.material.opacity = 0;
  if (P.state === 'attack') {
    const k = Math.min(1, P.t / P.dur), e = 1 - Math.pow(1 - k, 2.2), fade = Math.sin(Math.min(1, k * 1.15) * Math.PI);
    if (P.combo === 0) { hero.arm.rotation.y = 1.6 - e * 3.2; swA.material.opacity = fade; }
    else if (P.combo === 1) { hero.arm.rotation.y = -1.6 + e * 3.2; swB.material.opacity = fade; }
    else { hero.arm.rotation.y = 1.6 - e * 6.6; swA.material.opacity = fade; hero.body.position.y = Math.sin(k * Math.PI) * 0.5; }
    hero.torso.rotation.x = 0.12;
  } else if (P.state === 'roll') { hero.body.rotation.x = (P.t / P.dur) * 6.283; hero.body.position.y = 1.2 * Math.sin((P.t / P.dur) * Math.PI) + 0.6; g.rotation.y = Math.atan2(P.dir.x, P.dir.z); }
  else if (P.state === 'dash') { hero.torso.rotation.x = 0.45; hero.arm.rotation.y = -0.3; }
  else if (P.state === 'slam') { const k = P.t / P.dur; hero.body.position.y = k < 0.55 ? Math.sin(k / 0.55 * Math.PI) * 3.2 : 0; hero.arm.rotation.set(k < 0.55 ? -1.9 * Math.min(1, k / 0.3) : 0.4, 0, 0); }
  else if (P.state === 'dead') { hero.body.rotation.x = -1.5; hero.body.position.y = 0.6; }
}
const HPBARS = $('bars');
function updateMobs(dt, sea) {
  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i], g = m.model.g;
    if (m.dead) { m.t += dt; g.scale.setScalar(Math.max(0.01, 1 - m.t * 4)); if (m.t > 0.25) { scene.remove(g); mobs.splice(i, 1); } continue; }
    if (m.flashT > 0) { m.flashT -= dt; if (m.flashT <= 0) setFlash(m.model.flash, false); }
    const dx = P.pos.x - m.pos.x, dz = P.pos.z - m.pos.z, d = Math.hypot(dx, dz);
    if (d > 70) { g.visible = false; if (m.bar) m.bar.style.display = 'none'; if (hgt(m.pos.x, m.pos.z) < sea - 0.2) killMob(m, false); continue; }
    g.visible = true;
    let vx = 0, vz = 0; m.t -= dt; m.stun -= dt;
    const alive = P.state !== 'dead', nx = dx / (d || 1), nz = dz / (d || 1);
    if (m.stun > 0) { /* 기절 */ }
    else if (m.golem) {
      if (m.state === 'idle') {
        if (alive && d < 20) { m.face = Math.atan2(dx, dz); if (d > 4.2) { vx = nx * 3.1; vz = nz * 3.1; } else { m.state = 'wind'; m.t = 0.85; m.tele = new THREE.Mesh(new THREE.RingGeometry(0.2, 4.8, 28), new THREE.MeshBasicMaterial({ color: '#ff6b4a', transparent: true, opacity: 0.35, depthWrite: false })); m.tele.rotation.x = -Math.PI / 2; m.tele.position.set(m.pos.x, m.pos.y + 0.12, m.pos.z); scene.add(m.tele); } }
        m.model.arms.rotation.x = 0;
      } else if (m.state === 'wind') {
        m.model.arms.rotation.x = -2.4 * Math.min(1, (0.85 - m.t) / 0.5);
        if (m.t <= 0) { m.state = 'rec'; m.t = 1.0; m.model.arms.rotation.x = 0.5; scene.remove(m.tele); m.tele = null; ringFx(m.pos.x, m.pos.y, m.pos.z, 4.8, '#ff6b4a', 0.3); burst(m.pos.x + Math.sin(m.face) * 2, m.pos.y + 0.3, m.pos.z + Math.cos(m.face) * 2, 8, '#d9c38a'); if (d < 5.2) { hurtPlayer(m.dmg, m.pos.x, m.pos.z, 16); shake = 1; } else if (d < 30) shake = Math.max(shake, 0.4); sfx('big'); }
      } else if (m.state === 'rec') { if (m.t <= 0) m.state = 'idle'; }
    } else {
      // 슬라임: 통통 뛰어 다가와 몸으로 부딪친다
      if (m.air > 0) { m.air -= dt; vx = m.hx; vz = m.hz; if (m.air <= 0 && alive && d < 2.3) hurtPlayer(m.dmg, m.pos.x, m.pos.z, 9); }
      else if (m.t <= 0) {
        m.t = 0.75 + Math.random() * 0.5; m.air = 0.42;
        if (alive && d < 16) { m.face = Math.atan2(dx, dz); const s = Math.min(9, d / 0.42); m.hx = nx * s; m.hz = nz * s; }
        else { const a = Math.random() * 6.283; m.face = a; m.hx = Math.sin(a) * 3; m.hz = Math.cos(a) * 3; }
      }
      const k = m.air > 0 ? 1 - m.air / 0.42 : 0, hop = Math.sin(k * Math.PI);
      m.model.body.position.y = hop * 1.6; m.model.body.scale.set(1.15 * (1 - hop * 0.15), 1.15 * (1 + hop * 0.3), 1.15 * (1 - hop * 0.15));
    }
    m.pos.x += (vx + m.kx) * dt; m.pos.z += (vz + m.kz) * dt; m.kx *= Math.pow(0.004, dt); m.kz *= Math.pow(0.004, dt);
    world.pushOut(m.pos, m.rad * 0.7);
    m.pos.y = hgt(m.pos.x, m.pos.z);
    if (m.pos.y < sea - 0.2) { burst(m.pos.x, sea, m.pos.z, 6, '#bfeaf2'); killMob(m, false); continue; }
    // 물가에 있으면 안쪽으로 물러난다
    if (m.pos.y < sea + 0.8 && m.air <= 0 && m.state === 'idle') { const dc = Math.hypot(m.pos.x, m.pos.z) || 1; m.pos.x -= m.pos.x / dc * 3 * dt; m.pos.z -= m.pos.z / dc * 3 * dt; }
    g.position.copy(m.pos); g.rotation.y = m.face;
    // 체력 막대
    if (m.hp < m.maxHp) {
      if (!m.bar) { m.bar = document.createElement('div'); m.bar.className = 'bar'; m.bar.innerHTML = '<i></i>'; HPBARS.appendChild(m.bar); }
      const [sx, sy, vis] = toScreen(m.pos.x, m.pos.y + (m.golem ? 6.2 : 2.6), m.pos.z);
      m.bar.style.display = vis ? 'block' : 'none'; m.bar.style.transform = `translate(${sx - 30}px,${sy}px)`; m.bar.firstChild.style.width = Math.max(0, m.hp / m.maxHp * 100) + '%';
    }
  }
}
let mmT = 0, spawnT = 0, nearChest = null;
function update(dt) {
  time += dt;
  const sea = seaAt(time);
  world.water.position.y = sea + Math.sin(time * 0.8) * 0.05; world.seaU.value = sea;
  world.crystal.rotation.y += dt;
  if (P.state !== 'dead') updatePlayer(dt, sea); else { hero.body.rotation.x = -1.5; hero.body.position.y = 0.6; }
  updateMobs(dt, sea);
  // 몬스터 보충: 섬이 줄수록 수를 줄인다
  spawnT -= dt; if (spawnT <= 0) { spawnT = 2.5; const ph = phaseAt(time), target = [70, 55, 32, 8][ph.i]; if (!ph.over && mobs.length < target) spawnMob(time, 38); }
  // 상자
  nearChest = null; let best = 3.2;
  for (let i = chests.length - 1; i >= 0; i--) {
    const c = chests[i]; c.model.beam.rotation.y += dt * 2;
    if (hgt(c.pos.x, c.pos.z) < sea - 0.3) { scene.remove(c.model.g); chests.splice(i, 1); continue; }
    const d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z); if (d < best) { best = d; nearChest = c; }
  }
  const tip = $('tip');
  if (nearChest && P.state !== 'dead') {
    const c = nearChest, cur = P.gear[c.slot], better = !cur || c.val > cur.val, G = GEAR[c.slot];
    const [sx, sy] = toScreen(c.pos.x, c.pos.y + 3.2, c.pos.z);
    tip.style.display = 'flex'; tip.style.transform = `translate(${sx + 24}px,${sy - 40}px)`; tip.style.borderColor = TIER_BORDER[c.tier];
    $('tip-name').textContent = c.name; $('tip-name').style.color = TIER_COL[c.tier];
    $('tip-info').textContent = TIER[c.tier] + ' · ' + G.unit + c.val + (G.pct ? '%' : '');
    $('tip-act').textContent = better ? '줍기' : '열기 (체력 회복)';
    if (once('KeyE')) {
      if (better) { const ratio = P.hp / maxHp(); P.gear[c.slot] = { name: c.name, tier: c.tier, val: c.val }; if (c.slot === 'armor') P.hp = ratio * maxHp(); toast(c.name + ' 착용'); drawGear(); }
      else { P.hp = Math.min(maxHp(), P.hp + 150); toast('체력 회복'); }
      sfx('pickup'); burst(c.pos.x, c.pos.y + 1, c.pos.z, 10, TIER_COL[c.tier]); scene.remove(c.model.g); chests.splice(chests.indexOf(c), 1);
    }
  } else tip.style.display = 'none';
  // 효과
  for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.t -= dt; s.vy -= 30 * dt; s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt; s.m.rotation.x += dt * 9; if (s.t <= 0) { scene.remove(s.m); sparks.splice(i, 1); } }
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const k = r.t / r.dur; r.m.scale.setScalar(0.5 + k * r.r); r.m.material.opacity = 0.9 * (1 - k); if (k >= 1) { scene.remove(r.m); rings.splice(i, 1); } }
  if (time >= END_TIME && !over) die('섬이 모두 잠겼습니다');
  if (P.hp <= 0 && !over) die('쓰러졌습니다');
  // HUD 숫자
  const mh = maxHp(), ph = phaseAt(time);
  $('hp-fill').style.width = Math.max(0, P.hp / mh * 100) + '%'; $('hp-fill').style.background = P.hp / mh < 0.35 ? '#ff6b4a' : P.hp / mh < 0.6 ? '#f2c14e' : '#6fdc7a';
  $('hp-text').textContent = '체력 ' + Math.max(0, Math.round(P.hp)) + ' / ' + mh; $('xp-text').textContent = '경험치 ' + Math.floor(P.xp / xpNeed() * 100) + '%'; $('lv').textContent = 'Lv ' + P.level;
  $('ph-name').textContent = ph.p.name; $('ph-next').textContent = ph.p.next; $('ph-time').textContent = fmt(ph.left);
  $('phase').classList.toggle('danger', ph.i === 3);
  for (let i = 0; i < 4; i++) $('seg' + i).style.width = (i < ph.i ? 100 : i === ph.i ? (ph.over ? 100 : ph.k * 100) : 0) + '%';
  $('kills').textContent = P.kills;
  const cd = (id, v, max) => { const e = $(id); e.style.height = Math.max(0, v / max * 100) + '%'; e.parentElement.classList.toggle('wait', v > 0); };
  cd('cd-q', P.cdQ, 6); cd('cd-dash', P.cdDash, 4); cd('cd-roll', P.cdRoll, 0.85);
  mmT -= dt; if (mmT <= 0) { mmT = 0.4; drawMinimap(sea, time); }
}
const camPos = new THREE.Vector3(0, TOP, 5);
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (running) {
    if (keys.KeyT && DEBUG) dt *= 12; // 시험용: 시간 빨리 감기
    if (freeze > 0) freeze -= dt; else update(dt);
  }
  camPos.lerp(P.pos, 1 - Math.pow(0.0008, dt));
  shake = Math.max(0, shake - dt * 3.2); const sh = shake * shake * 0.9;
  cam.position.set(camPos.x + CAM_OFF.x + (Math.random() - 0.5) * sh, camPos.y + CAM_OFF.y + (Math.random() - 0.5) * sh, camPos.z + CAM_OFF.z);
  cam.lookAt(camPos.x, camPos.y + 0.5, camPos.z);
  sun.position.set(camPos.x - 34, camPos.y + 48, camPos.z - 12); sun.target.position.copy(camPos);
  renderer.render(scene, cam);
}
const DEBUG = new URLSearchParams(location.search).has('debug');
let last = performance.now();
for (let i = 0; i < 70; i++) spawnMob(0, 22);
drawGear(); drawMinimap(0, 0);
$('start-btn').addEventListener('click', () => { $('start').classList.remove('show'); running = true; try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } });
$('retry').addEventListener('click', () => location.reload());
requestAnimationFrame(frame);
window.__game = { P, mobs, chests, get time() { return time; }, set time(v) { time = v; } };
