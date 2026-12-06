// TIDEFALL: 가라앉는 섬에서 6명이 싸우는 탑다운 액션. 플레이어 1명과 봇 5명, PvP는 처음부터 켜져 있다.
import * as THREE from 'three';
import { R, TOP, PLAT, hgt, PHASES, END_TIME, phaseAt, seaAt, buildWorld } from './world.js';
import { buildSmith, buildThief, buildHunter, buildSlime, buildGolem, buildChest, setFlash } from './models.js';

const $ = (id) => document.getElementById(id);
const DEBUG = new URLSearchParams(location.search).has('debug');

// ---------- 캐릭터
const CLS = {
  smith: { name: '대장장이', role: '묵직한 근접', col: '#3f7df0', hp: 1000, atk: 60, spd: 9.5, rest: 0.55, cdQ: 6, cdR: 4, build: buildSmith, bars: [5, 4, 2, 1],
    keys: [['좌클릭', '망치 3연타'], ['Q', '내려찍기'], ['우클릭', '돌진'], ['Space', '구르기']],
    info: ['망치 3연타: 세 번째가 크게 밀어낸다', '내려찍기: 주변을 모두 때리고 기절시킨다', '돌진: 앞으로 치고 나가며 때린다'] },
  thief: { name: '도굴꾼', role: '빠른 근접', col: '#e0483f', hp: 800, atk: 44, spd: 11.2, rest: 0.4, cdQ: 5, cdR: 3.5, build: buildThief, bars: [3, 3, 5, 2],
    keys: [['좌클릭', '단검 3연격'], ['Q', '표창 던지기'], ['우클릭', '그림자 도약'], ['Space', '구르기']],
    info: ['단검 3연격: 빠르게 벤다', '표창 던지기: 세 갈래로 날아간다', '그림자 도약: 무적 상태로 꿰뚫고 지나간다'] },
  hunter: { name: '사냥꾼', role: '원거리', col: '#9a66ea', hp: 850, atk: 50, spd: 9.8, rest: 0, cdQ: 6, cdR: 4, build: buildHunter, bars: [3, 4, 3, 5],
    keys: [['좌클릭', '활 쏘기'], ['Q', '관통 화살'], ['우클릭', '뒤로 뛰기'], ['Space', '구르기']],
    info: ['활 쏘기: 멀리서 쏜다', '관통 화살: 줄지어 선 적을 모두 꿰뚫는다', '뒤로 뛰기: 무적 상태로 거리를 벌린다'] },
};
const BOT_NAMES = ['모래늑대', '파도잡이', '은빛여우', '돌주먹', '밤까마귀', '소금바람', '달고래', '붉은게', '이끼곰', '번개수달'];
const TIER = ['일반', '희귀', '영웅'], TIER_COL = ['#c9d1d9', '#9ccbff', '#d2b8ff'], TIER_BORDER = ['#8d97a3', '#5aa9ff', '#b98cff'];
const GEAR = {
  weapon: { names: ['무쇠 무기', '강철 무기', '별철 무기'], vals: [15, 35, 60], unit: '공격력 +' },
  armor: { names: ['가죽 갑옷', '강철 갑옷', '별철 갑옷'], vals: [150, 350, 600], unit: '체력 +' },
  trinket: { names: ['바람 부적', '질풍 반지', '폭풍 목걸이'], vals: [5, 10, 16], unit: '이동 속도 +', pct: true },
};

// ---------- 화면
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
function sfx(kind, vol = 1) {
  if (!ac || vol <= 0.02) return;
  const t = ac.currentTime, out = ac.createGain(); out.gain.value = vol; out.connect(ac.destination);
  const tone = (f0, f1, dur, v, type = 'sine') => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur); };
  const noise = (dur, v, freq, q = 1) => { const n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const g = ac.createGain(); g.gain.value = v; s.connect(f); f.connect(g); g.connect(out); s.start(t); };
  if (kind === 'swing') noise(0.14, 0.25, 1400, 0.8);
  else if (kind === 'shoot') { noise(0.09, 0.3, 2400, 1.2); tone(520, 260, 0.08, 0.15, 'triangle'); }
  else if (kind === 'hit') { tone(150, 55, 0.14, 0.7); noise(0.07, 0.5, 2600, 0.7); }
  else if (kind === 'big') { tone(110, 35, 0.3, 0.9); noise(0.16, 0.7, 900, 0.5); tone(700, 240, 0.12, 0.2, 'triangle'); }
  else if (kind === 'hurt') tone(260, 120, 0.18, 0.4, 'square');
  else if (kind === 'roll') noise(0.2, 0.18, 700, 0.6);
  else if (kind === 'pickup') { tone(660, 660, 0.09, 0.3, 'triangle'); setTimeout(() => sfx('pickup2', vol), 90); }
  else if (kind === 'pickup2') tone(990, 990, 0.16, 0.3, 'triangle');
  else if (kind === 'level') tone(520, 1040, 0.35, 0.35, 'triangle');
  else if (kind === 'die') tone(300, 60, 0.3, 0.3, 'sawtooth');
  else if (kind === 'ko') { tone(220, 40, 0.5, 0.6, 'sawtooth'); noise(0.3, 0.5, 500, 0.5); }
  else if (kind === 'win') { tone(523, 523, 0.15, 0.3, 'triangle'); setTimeout(() => sfx('win2'), 150); }
  else if (kind === 'win2') { tone(784, 784, 0.15, 0.3, 'triangle'); setTimeout(() => sfx('level'), 150); }
}

// ---------- 입력
const keys = {}; const mouse = { x: innerWidth / 2, y: innerHeight / 2, l: false, r: false };
addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
$('view').addEventListener('mousedown', (e) => { if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; });
const pressed = {};
const once = (code) => { if (keys[code] && !pressed[code]) { pressed[code] = true; return true; } if (!keys[code]) pressed[code] = false; return false; };

// ---------- 상태
const fighters = [], mobs = [], chests = [], sparks = [], rings = [], shots = [];
let P = null, time = 0, running = false, over = false, won = false, freeze = 0, shake = 0, mode = 'lobby';
const atk = (F) => F.C.atk + (F.level - 1) * 8 + (F.gear.weapon ? F.gear.weapon.val : 0);
const maxHp = (F) => F.C.hp + (F.level - 1) * 80 + (F.gear.armor ? F.gear.armor.val : 0);
const speed = (F) => F.C.spd * (1 + (F.gear.trinket ? F.gear.trinket.val : 0) / 100);
const xpNeed = (F) => 100 + F.level * 90;
const alive = () => fighters.reduce((n, f) => n + (f.dead ? 0 : 1), 0);
// 플레이어에게서 멀수록 작게 들린다
const vol = (x, z) => P ? Math.max(0, 1 - Math.hypot(x - P.pos.x, z - P.pos.z) / 34) : 0;

function swoosh(arm, rad, a0) { const g = new THREE.TorusGeometry(rad, 0.13, 4, 14, 1.5); g.rotateX(Math.PI / 2); g.rotateY(-a0); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#fff7d6', transparent: true, opacity: 0, depthWrite: false })); arm.add(m); return m; }
function makeFighter(cls, name, isPlayer, x, z, demo) {
  const C = CLS[cls], model = C.build(C.col); scene.add(model.g);
  const F = { isFighter: true, demo: !!demo, sq: 0, cls, C, name, isPlayer, model, pos: new THREE.Vector3(x, hgt(x, z), z), rad: 0.9, face: Math.atan2(-x, -z), hp: C.hp, level: 1, xp: 0,
    state: 'idle', t: 0, dur: 0, combo: -1, comboT: 0, hitDone: false, kx: 0, kz: 0, inv: 0, cdQ: 0, cdR: 0, cdRoll: 0, dir: new THREE.Vector3(0, 0, 1), dspd: 0, dmult: 1, dashId: 0,
    gear: { weapon: null, armor: null, trinket: null }, kills: 0, hunts: 0, walk: 0, hurtT: 0, dead: false, deadT: 0, lastHitBy: null, lastHitT: -99, lastHurt: -99,
    in: { mx: 0, mz: 0, face: null, atk: false, q: false, r: false, roll: false, pick: false },
    ai: isPlayer ? null : { think: Math.random() * 0.2, aggro: Math.random(), strafe: 1, strafeT: 0, react: 0, tgt: null, wx: x, wz: z, wT: 0, err: cls === 'hunter' ? 0.16 : 0.1 }, plate: null, swA: null, swB: null };
  if (cls !== 'hunter') { const rad = cls === 'smith' ? 2.15 : 1.7, th = cls === 'smith' ? Math.atan2(2.1, 0.62) : Math.atan2(1.6, 0.56); F.swA = swoosh(model.arm, rad, th - 1.5); F.swB = swoosh(model.arm, rad, th); }
  if (demo) return F;
  if (!isPlayer) { const e = document.createElement('div'); e.className = 'plate'; e.innerHTML = '<b></b><em></em><span><i></i></span>'; e.firstChild.textContent = name; e.querySelector('i').style.background = C.col; $('plates').appendChild(e); F.plate = e; }
  fighters.push(F); return F;
}

// ---------- 효과
const sparkGeo = new THREE.OctahedronGeometry(0.2, 0), sparkMats = {};
function burst(x, y, z, n, col = '#ffd35a') {
  const mat = sparkMats[col] || (sparkMats[col] = new THREE.MeshBasicMaterial({ color: col }));
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(sparkGeo, mat); m.position.set(x, y, z); scene.add(m); const a = Math.random() * 6.283, s = 4 + Math.random() * 7; sparks.push({ m, vx: Math.cos(a) * s, vy: 4 + Math.random() * 7, vz: Math.sin(a) * s, t: 0.35 + Math.random() * 0.25 }); }
}
const ringGeo = new THREE.RingGeometry(0.86, 1, 32);
function ringFx(x, y, z, r, col, dur) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.15, z); scene.add(m); rings.push({ m, r, t: 0, dur }); }
// 잠깐 나타났다 사라지는 효과들. upd(k)는 0에서 1까지 진행도를 받는다.
const fxs = [];
function addFx(m, dur, upd, own) { scene.add(m); fxs.push({ m, t: 0, dur, upd, own }); return m; }
const addMat = (col, op) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
// 베는 궤적: 바라보는 방향으로 펼쳐지는 부채꼴 빛
function slashFx(F, arc, rad, big) {
  arc = Math.min(Math.PI, arc);
  const mk = (r0, r1, col, op, add) => { const g = new THREE.RingGeometry(r0, r1, 36, 1, Math.PI / 2 - arc, arc * 2); g.rotateX(Math.PI / 2); const mat = add ? addMat(col, op) : new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }); const m = new THREE.Mesh(g, mat); m.position.set(F.pos.x, F.pos.y + 1.9, F.pos.z); m.rotation.y = F.face; return m; };
  const a = mk(rad * 0.35, rad, big ? '#ffe9a8' : '#ffffff', 0.7, true), b = mk(rad * 0.9, rad * 1.04, F.C.col, 0.95, false), dur = big ? 0.3 : 0.2;
  addFx(a, dur, (k) => { a.material.opacity = 0.7 * (1 - k) * (1 - k); a.scale.setScalar(0.8 + k * 0.3); }, true);
  addFx(b, dur, (k) => { b.material.opacity = 0.95 * (1 - k); b.scale.setScalar(0.8 + k * 0.3); }, true);
}
const flashGeo = new THREE.SphereGeometry(1, 14, 10), unitBox = new THREE.BoxGeometry(1, 1, 1);
function impactFx(x, y, z, big, col = '#ffffff') { const m = new THREE.Mesh(flashGeo, addMat(col, 0.9)), sc = big ? 2.8 : 1.6; m.position.set(x, y, z); addFx(m, big ? 0.17 : 0.11, (k) => { m.scale.setScalar(sc * (0.35 + k * 0.85)); m.material.opacity = 0.9 * (1 - k); }); }
// 땅에 남는 균열 자국
function crackFx(x, y, z, r) { const g = new THREE.CircleGeometry(r, 9); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#1b1f2a', transparent: true, opacity: 0.4, depthWrite: false })); m.position.set(x, y + 0.14, z); m.rotation.y = Math.random() * 6; addFx(m, 1.8, (k) => { m.material.opacity = 0.4 * (1 - k * k); }, true); }
// 빠르게 움직일 때 남는 잔상
function trailFx(x0, z0, x1, z1, y, col) { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz); if (l < 0.05) return; const m = new THREE.Mesh(unitBox, addMat(col, 0.4)); m.position.set((x0 + x1) / 2, y + 1.6, (z0 + z1) / 2); m.rotation.y = Math.atan2(dx, dz); m.scale.set(1.5, 2.4, l); addFx(m, 0.28, (k) => { m.material.opacity = 0.4 * (1 - k); m.scale.x = 1.5 * (1 - k); }); }
function updateFx(dt) {
  for (let i = fxs.length - 1; i >= 0; i--) { const f = fxs[i]; f.t += dt; const k = f.t / f.dur; if (k >= 1) { scene.remove(f.m); f.m.material.dispose(); if (f.own) f.m.geometry.dispose(); fxs.splice(i, 1); } else f.upd(k); }
  for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.t -= dt; s.vy -= 30 * dt; s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt; s.m.rotation.x += dt * 9; if (s.t <= 0) { scene.remove(s.m); sparks.splice(i, 1); } }
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const k = r.t / r.dur; r.m.scale.setScalar(0.5 + k * r.r); r.m.material.opacity = 0.9 * (1 - k); if (k >= 1) { scene.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); } }
}
let punch = 0; const kick = new THREE.Vector3();
const dmgLayer = $('dmg'), v3 = new THREE.Vector3();
function toScreen(x, y, z) { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight, v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.15]; }
function dmgText(x, y, z, txt, cls) { const [sx, sy, vis] = toScreen(x, y, z); if (!vis) return; const e = document.createElement('div'); e.className = 'num ' + (cls || ''); e.textContent = txt; e.style.left = sx + (Math.random() - 0.5) * 30 + 'px'; e.style.top = sy + 'px'; dmgLayer.appendChild(e); setTimeout(() => e.remove(), 700); }
function toast(txt) { const e = $('toast'); e.textContent = txt; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
function feed(html) { const e = document.createElement('div'); e.innerHTML = html; $('feed').prepend(e); while ($('feed').children.length > 4) $('feed').lastChild.remove(); setTimeout(() => e.classList.add('old'), 6000); }
const tag = (F) => `<b style="color:${F.isPlayer ? '#f4efe4' : F.C.col}">${F.name}</b>`;

// ---------- 발사체
const arrowGeo = new THREE.BoxGeometry(0.14, 0.14, 1.7), bigArrowGeo = new THREE.BoxGeometry(0.3, 0.3, 2.8), starGeo = new THREE.OctahedronGeometry(0.34, 0);
const arrowMat = new THREE.MeshBasicMaterial({ color: '#fff3c4' }), bigMat = new THREE.MeshBasicMaterial({ color: '#d6b3ff' }), starMat = new THREE.MeshBasicMaterial({ color: '#e8edf2' });
function shoot(F, ang, kind) {
  const big = kind === 'pierce', star = kind === 'star';
  const m = new THREE.Mesh(big ? bigArrowGeo : star ? starGeo : arrowGeo, big ? bigMat : star ? starMat : arrowMat);
  if (star) m.scale.y = 0.3;
  const sp = big ? 62 : star ? 40 : 46, dx = Math.sin(ang), dz = Math.cos(ang);
  m.rotation.y = ang; scene.add(m);
  if (!star) { const t = new THREE.Mesh(unitBox, addMat(big ? '#c9a2ff' : '#ffe9a8', 0.55)); t.scale.set(big ? 0.5 : 0.22, big ? 0.5 : 0.22, big ? 9 : 5); t.position.z = big ? -5 : -3; m.add(t); }
  impactFx(F.pos.x + dx * 1.6, F.pos.y + 1.8, F.pos.z + dz * 1.6, big, big ? '#d6b3ff' : '#fff3c4');
  shots.push({ m, owner: F, x: F.pos.x + dx * 1.4, z: F.pos.z + dz * 1.4, vx: dx * sp, vz: dz * sp, life: (big ? 36 : star ? 16 : 27) / sp, dmg: atk(F) * (big ? 2.4 : star ? 0.8 : 1.25), kb: big ? 10 : 3, pierce: big, big, star, seen: new Set() });
}
const probe = new THREE.Vector3();
function updateShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; s.life -= dt; s.x += s.vx * dt; s.z += s.vz * dt;
    const y = hgt(s.x, s.z) + 1.7; s.m.position.set(s.x, y, s.z); if (s.star) s.m.rotation.y += dt * 25;
    let gone = s.life <= 0;
    if (!gone) { probe.set(s.x, 0, s.z); world.pushOut(probe, 0.25); if (Math.abs(probe.x - s.x) + Math.abs(probe.z - s.z) > 0.02) { gone = true; burst(s.x, y, s.z, 3, '#d9c38a'); } }
    if (!gone) for (const list of [fighters, mobs]) for (const T of list) {
      if (T === s.owner || T.dead || s.seen.has(T)) continue;
      const dx = T.pos.x - s.x, dz = T.pos.z - s.z; if (dx * dx + dz * dz > (T.rad + 0.6) * (T.rad + 0.6)) continue;
      const l = Math.hypot(s.vx, s.vz); s.seen.add(T);
      if (hit(T, s.dmg * (0.92 + Math.random() * 0.16), s.kb, s.vx / l, s.vz / l, s.big, s.owner)) { if (s.owner.isPlayer) { freeze = s.big ? 0.08 : 0.03; shake = Math.max(shake, s.big ? 0.7 : 0.25); } sfx(s.big ? 'big' : 'hit', s.owner.isPlayer ? 1 : vol(s.x, s.z) * 0.6); if (!s.pierce) { gone = true; break; } }
    }
    if (gone) { scene.remove(s.m); shots.splice(i, 1); }
  }
}

// ---------- 몬스터와 상자
function dryPoint(minD, maxD, sea, away) {
  for (let i = 0; i < 30; i++) { const a = Math.random() * 6.283, d = minD + Math.sqrt(Math.random()) * (maxD - minD), x = Math.cos(a) * d, z = Math.sin(a) * d; if (hgt(x, z) > sea + 1.2 && (!away || !fighters.some((f) => !f.dead && Math.hypot(x - f.pos.x, z - f.pos.z) < away))) return [x, z]; }
  return null;
}
function spawnMob(t, away) {
  const sea = seaAt(t), pt = dryPoint(PLAT + 4, R - 8, sea, away); if (!pt) return;
  const d = Math.hypot(pt[0], pt[1]), golem = Math.random() < (d < 60 ? 0.32 : 0.14), grow = 1 + t / 330;
  const model = golem ? buildGolem() : buildSlime(Math.random() < 0.25 ? '#f0a04e' : '#4fd0b5'); scene.add(model.g);
  const hp = (golem ? 620 : 150) * grow;
  mobs.push({ isMob: true, golem, model, pos: new THREE.Vector3(pt[0], hgt(pt[0], pt[1]), pt[1]), hp, maxHp: hp, dmg: (golem ? 150 : 30) * (0.8 + grow * 0.2), xp: golem ? 90 : 22, rad: golem ? 1.9 : 1.0, state: 'idle', t: Math.random() * 2, kx: 0, kz: 0, stun: 0, flashT: 0, face: Math.random() * 6.28, air: 0, hx: 0, hz: 0, bar: null, tele: null, aggro: null, dead: false });
}
function spawnChest(x, z, tier) {
  const slots = ['weapon', 'armor', 'trinket'], slot = slots[Math.floor(Math.random() * 3)], c = buildChest(tier);
  c.g.position.set(x, hgt(x, z), z); scene.add(c.g); chests.push({ slot, tier, val: GEAR[slot].vals[tier], name: GEAR[slot].names[tier], pos: c.g.position, model: c });
}
function openChest(F, c) {
  const cur = F.gear[c.slot], better = !cur || c.val > cur.val;
  if (better) { const ratio = F.hp / maxHp(F); F.gear[c.slot] = { name: c.name, tier: c.tier, val: c.val }; if (c.slot === 'armor') F.hp = ratio * maxHp(F); if (F.isPlayer) { toast(c.name + ' 착용'); drawGear(); } }
  else { F.hp = Math.min(maxHp(F), F.hp + 150); if (F.isPlayer) toast('체력 회복'); }
  sfx('pickup', F.isPlayer ? 1 : vol(c.pos.x, c.pos.z) * 0.5); burst(c.pos.x, c.pos.y + 1, c.pos.z, 10, TIER_COL[c.tier]); scene.remove(c.model.g); chests.splice(chests.indexOf(c), 1);
}

// ---------- 피해
function gainXp(F, n) {
  F.xp += n;
  while (F.xp >= xpNeed(F)) { F.xp -= xpNeed(F); F.level++; F.hp = Math.min(maxHp(F), F.hp + maxHp(F) * 0.3); ringFx(F.pos.x, F.pos.y, F.pos.z, 5, '#f2c14e', 0.5); if (F.isPlayer) { toast('레벨 ' + F.level + ' 달성'); sfx('level'); } }
}
// T: 맞는 쪽(캐릭터나 몬스터), src: 때린 쪽. 실제로 맞았으면 true.
function hit(T, dmg, kb, dx, dz, big, src) {
  if (T.dead) return false;
  if (T.isFighter) {
    if (T.inv > 0 || (won && T.isPlayer)) return false;
    if (src && src.isFighter && !src.isPlayer && T.isPlayer) dmg *= 0.85;
    T.hp -= dmg; T.hurtT = 0.14; T.lastHurt = time; setFlash(T.model.flash, true); T.kx += dx * kb * 0.6; T.kz += dz * kb * 0.6;
    if (src && src.isFighter) { T.lastHitBy = src; T.lastHitT = time; }
    if (T.isPlayer) { sfx('hurt'); shake = Math.max(shake, 0.5); dmgText(T.pos.x, T.pos.y + 4.5, T.pos.z, '-' + Math.round(dmg), 'hurt'); $('vignette').classList.remove('on'); void $('vignette').offsetWidth; $('vignette').classList.add('on'); }
    else dmgText(T.pos.x, T.pos.y + 4.5, T.pos.z, Math.round(dmg), src && src.isPlayer ? (big ? 'big' : '') : 'dim');
    burst(T.pos.x, T.pos.y + 2, T.pos.z, big ? 12 : 6, T.C.col); impactFx(T.pos.x, T.pos.y + 2, T.pos.z, big); T.sq = 1;
    if ((src && src.isPlayer) || T.isPlayer) { punch = Math.max(punch, big ? 1 : 0.5); kick.x += dx * (big ? 1.1 : 0.45); kick.z += dz * (big ? 1.1 : 0.45); }
    if (T.hp <= 0) killFighter(T, src);
    return true;
  }
  T.hp -= dmg; T.flashT = 0.1; setFlash(T.model.flash, true);
  const k = T.golem ? 0.35 : 1; T.kx += dx * kb * k; T.kz += dz * kb * k;
  if (src && src.isFighter) T.aggro = src;
  dmgText(T.pos.x, T.pos.y + (T.golem ? 5 : 2.4), T.pos.z, Math.round(dmg), src && src.isPlayer ? (big ? 'big' : '') : 'dim');
  burst(T.pos.x, T.pos.y + (T.golem ? 2.6 : 1), T.pos.z, big ? 14 : 7); impactFx(T.pos.x, T.pos.y + (T.golem ? 2.6 : 1), T.pos.z, big); T.sq = 1;
  if (src && src.isPlayer) { punch = Math.max(punch, big ? 1 : 0.45); kick.x += dx * (big ? 1.1 : 0.4); kick.z += dz * (big ? 1.1 : 0.4); }
  if (T.hp <= 0) killMob(T, src);
  return true;
}
function killMob(m, src) {
  m.dead = true; m.t = 0;
  if (m.tele) { scene.remove(m.tele); m.tele = null; }
  if (m.bar) { m.bar.remove(); m.bar = null; }
  if (!src || !src.isFighter) return;
  src.hunts++; gainXp(src, m.xp); sfx('die', src.isPlayer ? 1 : vol(m.pos.x, m.pos.z) * 0.4);
  burst(m.pos.x, m.pos.y + 1, m.pos.z, 12, m.golem ? '#b3ad9b' : '#8ff0dc');
  if (Math.random() < (m.golem ? 0.65 : 0.13)) { const r = Math.random(), late = time > 300 ? 0.15 : 0; spawnChest(m.pos.x, m.pos.z, r < 0.1 + late ? 2 : r < 0.42 + late ? 1 : 0); }
}
function killFighter(F, src, how) {
  if (F.dead) return;
  F.dead = true; F.hp = 0; F.state = 'dead'; F.deadT = 0; setFlash(F.model.flash, false);
  if (F.plate) { F.plate.remove(); F.plate = null; }
  const killer = src && src.isFighter ? src : (time - F.lastHitT < 6 && F.lastHitBy && !F.lastHitBy.dead ? F.lastHitBy : null);
  burst(F.pos.x, F.pos.y + 2, F.pos.z, 22, F.C.col); ringFx(F.pos.x, F.pos.y, F.pos.z, 6, F.C.col, 0.5);
  sfx('ko', F.isPlayer ? 1 : Math.max(0.25, vol(F.pos.x, F.pos.z)));
  // 가진 장비 가운데 가장 좋은 등급의 상자를 떨어뜨린다
  let best = -1; for (const k in F.gear) if (F.gear[k]) best = Math.max(best, F.gear[k].tier);
  if (hgt(F.pos.x, F.pos.z) > seaAt(time) + 0.3) spawnChest(F.pos.x, F.pos.z, Math.max(0, best));
  if (killer) { killer.kills++; gainXp(killer, 100 + F.level * 20); killer.hp = Math.min(maxHp(killer), killer.hp + maxHp(killer) * 0.25); feed(tag(killer) + ' ▸ ' + tag(F)); if (killer.isPlayer) { toast(F.name + ' 처치'); shake = 1; } }
  else feed(tag(F) + (how === 'sea' ? ' 바다에 휩쓸림' : ' 탈락'));
  const left = alive();
  if (DEBUG) (window.__deaths = window.__deaths || []).push(Math.round(time) + ' ' + F.name + ' L' + F.level + ' <- ' + (src ? (src.isFighter ? src.name : src.golem ? 'golem' : 'slime') : how || '?'));
  if (F.isPlayer) endMatch(left + 1, killer ? killer.name + '에게 쓰러졌습니다' : how === 'sea' ? '바닷물에 휩쓸렸습니다' : '몬스터에게 쓰러졌습니다');
  else if (left === 1 && P && !P.dead) { won = true; endMatch(1, '마지막까지 살아남았습니다'); }
}

// ---------- 기록 (이 기기에만 저장)
const REC_KEY = 'tidefall.records.v1';
function weekKey() { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function loadRec() { try { const r = JSON.parse(localStorage.getItem(REC_KEY)); if (r && typeof r === 'object') return { games: 0, wins: 0, kills: 0, weeks: {}, recent: [], ...r }; } catch (e) { /* 저장소를 못 쓰면 기록 없이 진행 */ } return { games: 0, wins: 0, kills: 0, weeks: {}, recent: [] }; }
function saveRec(rank, score) {
  const r = loadRec(), w = weekKey(); r.games++; if (rank === 1) r.wins++; r.kills += P.kills; r.weeks = { [w]: Math.max(r.weeks[w] || 0, score) };
  r.recent.unshift({ rank, kills: P.kills, cls: P.cls, score }); r.recent.length = Math.min(5, r.recent.length);
  try { localStorage.setItem(REC_KEY, JSON.stringify(r)); } catch (e) { /* 무시 */ }
}
function drawRec() {
  const r = loadRec(), best = r.weeks[weekKey()] || 0;
  $('rec-best').textContent = best; $('rec-wins').textContent = r.wins; $('rec-games').textContent = r.games; $('rec-kills').textContent = r.kills;
  $('rec-list').innerHTML = r.recent.length ? r.recent.map((m) => `<li><b>${m.rank}위</b><span>${CLS[m.cls] ? CLS[m.cls].name : ''}</span><span>처치 ${m.kills}</span><em>${m.score}점</em></li>`).join('') : '<li class="none">아직 기록이 없습니다</li>';
}
const fmt = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
function endMatch(rank, reason) {
  if (over) return; over = true;
  const score = [100, 60, 40, 25, 15, 10][rank - 1] + P.kills * 20 + P.level * 5;
  saveRec(rank, score); if (rank === 1) sfx('win');
  $('end-title').textContent = rank === 1 ? '승리!' : rank + '위'; $('end-title').classList.toggle('win', rank === 1);
  $('end-reason').textContent = reason;
  $('end-stats').innerHTML = `<div><b>${fmt(time)}</b>생존 시간</div><div><b>${P.kills}</b>처치</div><div><b>${P.hunts}</b>사냥</div><div><b>Lv ${P.level}</b>레벨</div><div><b>${score}</b>점수</div>`;
  setTimeout(() => $('end').classList.add('show'), 900);
}

// ---------- 캐릭터 한 틀
function targetsNear(F, fn) { for (const m of mobs) if (!m.dead) fn(m); for (const o of fighters) if (o !== F && !o.dead) fn(o); }
function meleeHit(F, range, arc, mult, kb, big) {
  let any = false;
  targetsNear(F, (T) => {
    const dx = T.pos.x - F.pos.x, dz = T.pos.z - F.pos.z, d = Math.hypot(dx, dz);
    if (d - T.rad > range) return;
    let da = Math.atan2(dx, dz) - F.face; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) > arc && d > T.rad + 0.6) return;
    if (hit(T, atk(F) * mult * (0.92 + Math.random() * 0.16), kb, dx / (d || 1), dz / (d || 1), big, F)) any = true;
  });
  if (any) { if (F.isPlayer) { freeze = big ? 0.15 : 0.07; shake = Math.max(shake, big ? 1.0 : 0.4); } sfx(big ? 'big' : 'hit', F.isPlayer ? 1 : vol(F.pos.x, F.pos.z) * 0.6); }
  return any;
}
function stepFighter(F, dt, sea) {
  const I = F.in, M = F.model, cls = F.cls;
  F.cdQ -= dt; F.cdR -= dt; F.cdRoll -= dt; F.inv -= dt; F.comboT -= dt;
  if (F.hurtT > 0) { F.hurtT -= dt; if (F.hurtT <= 0) setFlash(M.flash, false); }
  if (time - F.lastHurt > 6 && F.hp < maxHp(F)) F.hp = Math.min(maxHp(F), F.hp + maxHp(F) * 0.025 * dt);
  if (I.face !== null && (F.state === 'idle' || ((F.state === 'attack' || F.state === 'pierce') && F.t < 0.08))) F.face = I.face;
  let mx = I.mx, mz = I.mz; const ml = Math.hypot(mx, mz); if (ml) { mx /= ml; mz /= ml; }
  const fx = Math.sin(F.face), fz = Math.cos(F.face), snd = F.isPlayer ? 1 : vol(F.pos.x, F.pos.z) * 0.45;
  let vx = 0, vz = 0, sp = speed(F);
  const depth = sea - hgt(F.pos.x, F.pos.z);
  if (depth > 0.5) sp *= 0.6;
  F.t += dt;
  if (F.state === 'idle') {
    vx = mx * sp; vz = mz * sp;
    if (I.roll && F.cdRoll <= 0) { F.state = 'roll'; F.t = 0; F.dur = 0.36; F.cdRoll = 0.85; F.inv = 0.36; F.dir.set(ml ? mx : fx, 0, ml ? mz : fz); sfx('roll', snd); }
    else if (I.q && F.cdQ <= 0) { if (cls === 'smith' && !F.isPlayer && !F.demo) ringFx(F.pos.x + fx * 2.8, F.pos.y, F.pos.z + fz * 2.8, 6.4, '#ff6b4a', 0.36); F.state = cls === 'smith' ? 'slam' : cls === 'thief' ? 'fan' : 'pierce'; F.t = 0; F.dur = cls === 'smith' ? 0.62 : cls === 'thief' ? 0.3 : 0.6; F.cdQ = F.C.cdQ; F.hitDone = false; sfx('swing', snd); }
    else if (I.r && F.cdR <= 0) {
      F.t = 0; F.cdR = F.C.cdR; F.dashId++;
      if (cls === 'hunter') { F.state = 'leap'; F.dur = 0.28; F.inv = 0.3; F.dir.set(-fx, 0, -fz); }
      else { F.state = 'dash'; F.dur = 0.2; F.dir.set(fx, 0, fz); F.dspd = cls === 'thief' ? 52 : 36; F.dmult = cls === 'thief' ? 1.3 : 1.2; if (cls === 'thief') F.inv = 0.26; }
      sfx('roll', snd);
    }
    else if (I.atk) {
      F.state = 'attack'; F.t = 0; F.hitDone = false;
      if (cls === 'hunter') { F.combo = 0; F.dur = 0.4; }
      else { F.combo = F.comboT > 0 ? (F.combo + 1) % 3 : 0; F.dur = cls === 'smith' ? (F.combo === 2 ? 0.44 : 0.27) : (F.combo === 2 ? 0.32 : 0.19); sfx('swing', snd); }
    }
  } else if (F.state === 'attack') {
    const k = F.t / F.dur;
    if (cls === 'hunter') {
      vx = mx * sp * 0.45; vz = mz * sp * 0.45;
      if (!F.hitDone && k >= 0.35) { F.hitDone = true; shoot(F, F.face, 'arrow'); sfx('shoot', snd); }
    } else {
      const lunge = k < 0.4 ? (cls === 'thief' ? 8 : 6) : 0; vx = mx * sp * 0.3 + fx * lunge; vz = mz * sp * 0.3 + fz * lunge;
      if (!F.hitDone && k >= 0.42) { F.hitDone = true; if (cls === 'smith') { if (F.combo === 2) { slashFx(F, 3.14, 5.4, true); meleeHit(F, 4.6, 4, 1.7, 13, true); } else { slashFx(F, 1.25, 5.1, false); meleeHit(F, 4.3, 1.25, 1, 5, false); } } else if (F.combo === 2) { slashFx(F, 1.5, 4.7, true); meleeHit(F, 3.9, 1.5, 1.6, 9, true); } else { slashFx(F, 1.2, 4.5, false); meleeHit(F, 3.7, 1.2, 1, 3, false); } }
    }
    if (k >= 1) { F.state = 'idle'; F.comboT = 0.45; }
  } else if (F.state === 'roll') { vx = F.dir.x * 21; vz = F.dir.z * 21; if (F.t >= F.dur) F.state = 'idle'; }
  else if (F.state === 'leap') { vx = F.dir.x * 32; vz = F.dir.z * 32; if (F.t >= F.dur) F.state = 'idle'; }
  else if (F.state === 'dash') {
    vx = F.dir.x * F.dspd; vz = F.dir.z * F.dspd;
    targetsNear(F, (T) => { if (T.dashBy === F && T.dashId === F.dashId) return; const dx = T.pos.x - F.pos.x, dz = T.pos.z - F.pos.z; if (Math.hypot(dx, dz) < T.rad + 1.7) { T.dashBy = F; T.dashId = F.dashId; if (hit(T, atk(F) * F.dmult, 11, F.dir.x, F.dir.z, false, F)) { if (F.isPlayer) { freeze = 0.06; shake = Math.max(shake, 0.5); } sfx('hit', snd); } } });
    if (F.t >= F.dur) F.state = 'idle';
  } else if (F.state === 'slam') {
    const k = F.t / F.dur; vx = fx * (k < 0.5 ? 9 : 0); vz = fz * (k < 0.5 ? 9 : 0);
    if (!F.hitDone && k >= 0.55) {
      F.hitDone = true; let any = false;
      targetsNear(F, (T) => { const dx = T.pos.x - F.pos.x, dz = T.pos.z - F.pos.z, d = Math.hypot(dx, dz); if (d - T.rad < 6 && hit(T, atk(F) * 1.9, 9, dx / (d || 1), dz / (d || 1), true, F)) { if (T.isMob) T.stun = 1.1; any = true; } });
      ringFx(F.pos.x, F.pos.y, F.pos.z, 6.2, '#fff7d6', 0.35); ringFx(F.pos.x, F.pos.y, F.pos.z, 3.6, F.C.col, 0.5); crackFx(F.pos.x, F.pos.y, F.pos.z, 5.6); impactFx(F.pos.x, F.pos.y + 0.6, F.pos.z, true, '#fff1b8'); burst(F.pos.x, F.pos.y + 0.4, F.pos.z, 26, '#d9c38a'); burst(F.pos.x, F.pos.y + 0.4, F.pos.z, 10, '#8d97a3');
      if (F.isPlayer) { shake = 1.1; freeze = any ? 0.12 : 0.04; } else shake = Math.max(shake, snd * 0.8);
      sfx('big', snd);
    }
    if (k >= 1) F.state = 'idle';
  } else if (F.state === 'fan') {
    vx = mx * sp * 0.5; vz = mz * sp * 0.5;
    if (!F.hitDone && F.t / F.dur >= 0.35) { F.hitDone = true; for (const a of [-0.22, 0, 0.22]) shoot(F, F.face + a, 'star'); sfx('shoot', snd); }
    if (F.t >= F.dur) F.state = 'idle';
  } else if (F.state === 'pierce') {
    vx = mx * sp * 0.2; vz = mz * sp * 0.2;
    if (!F.hitDone && F.t / F.dur >= 0.7) { F.hitDone = true; shoot(F, F.face, 'pierce'); sfx('shoot', snd); sfx('swing', snd); F.kx -= fx * 6; F.kz -= fz * 6; if (F.isPlayer) shake = Math.max(shake, 0.45); }
    if (F.t >= F.dur) F.state = 'idle';
  }
  const ox = F.pos.x, oz = F.pos.z;
  F.pos.x += (vx + F.kx) * dt; F.pos.z += (vz + F.kz) * dt; F.kx *= Math.pow(0.002, dt); F.kz *= Math.pow(0.002, dt);
  world.pushOut(F.pos, 0.9);
  if (F.state === 'dash' || F.state === 'leap') trailFx(ox, oz, F.pos.x, F.pos.z, F.pos.y, F.C.col);
  const dd = Math.hypot(F.pos.x, F.pos.z); if (dd > R + 14) { F.pos.x *= (R + 14) / dd; F.pos.z *= (R + 14) / dd; }
  F.pos.y = Math.max(hgt(F.pos.x, F.pos.z), sea - 1.7);
  // 바닷물 피해
  const wet = depth > 0.5; if (F.isPlayer) $('seawarn').classList.toggle('show', wet && !won);
  if (wet && !(won && F.isPlayer)) { F.hp -= (40 + depth * 25) * dt; F.lastHurt = time; if (F.hp <= 0) { killFighter(F, null, 'sea'); return; } }
  // 자세
  const g = M.g; g.position.copy(F.pos); g.rotation.y = F.face;
  const moving = (vx * vx + vz * vz) > 4 && F.state === 'idle'; F.walk += dt * (moving ? 13 : 0);
  M.legL.rotation.x = moving ? Math.sin(F.walk) * 0.8 : 0; M.legR.rotation.x = moving ? -Math.sin(F.walk) * 0.8 : 0;
  if (F.sq > 0) F.sq = Math.max(0, F.sq - dt * 7); { const q = (F.sq || 0) * 0.16; M.body.scale.set(1.75 * (1 + q), 1.75 * (1 - q), 1.75 * (1 + q)); }
  M.body.position.y = moving ? Math.abs(Math.sin(F.walk)) * 0.18 : 0; M.body.rotation.x = 0; M.torso.rotation.set(0, 0, 0); M.arm.rotation.set(0, F.C.rest, 0);
  if (F.swA) { F.swA.material.opacity = 0; F.swB.material.opacity = 0; }
  if (F.state === 'attack') {
    const k = Math.min(1, F.t / F.dur), e = 1 - Math.pow(1 - k, 2.2), fade = Math.sin(Math.min(1, k * 1.15) * Math.PI);
    if (cls === 'hunter') { M.arm.rotation.x = k < 0.35 ? -0.25 * (k / 0.35) : -0.25 * (1 - k); M.torso.rotation.x = -0.08; }
    else {
      if (F.combo === 0) { M.arm.rotation.y = 1.6 - e * 3.2; F.swA.material.opacity = fade; }
      else if (F.combo === 1) { M.arm.rotation.y = -1.6 + e * 3.2; F.swB.material.opacity = fade; }
      else { M.arm.rotation.y = 1.6 - e * 6.6; F.swA.material.opacity = fade; M.body.position.y = Math.sin(k * Math.PI) * 0.5; }
      M.torso.rotation.x = k < 0.25 ? -0.18 : 0.22; M.torso.rotation.y = (F.combo === 1 ? -1 : 1) * (0.5 - e) * 0.7;
    }
  } else if (F.state === 'roll') { M.body.rotation.x = (F.t / F.dur) * 6.283; M.body.position.y = 1.2 * Math.sin((F.t / F.dur) * Math.PI) + 0.6; g.rotation.y = Math.atan2(F.dir.x, F.dir.z); }
  else if (F.state === 'leap') { M.body.rotation.x = -(F.t / F.dur) * 6.283; M.body.position.y = 1.6 * Math.sin((F.t / F.dur) * Math.PI) + 0.6; }
  else if (F.state === 'dash') { M.torso.rotation.x = 0.45; M.arm.rotation.y = -0.3; }
  else if (F.state === 'slam') { const k = F.t / F.dur; M.body.position.y = k < 0.55 ? Math.sin(k / 0.55 * Math.PI) * 3.2 : 0; M.arm.rotation.set(k < 0.55 ? -1.9 * Math.min(1, k / 0.3) : 0.4, 0, 0); }
  else if (F.state === 'fan') { M.arm.rotation.y = 1.2 - (F.t / F.dur) * 2.4; }
  else if (F.state === 'pierce') { const k = F.t / F.dur; M.torso.rotation.x = k < 0.7 ? -0.2 : 0.15; M.arm.rotation.x = k < 0.7 ? -0.3 : 0.2; }
}

// ---------- 봇
const THINK = 0.15;
function botThink(F, sea, ph) {
  const I = F.in, A = F.ai; I.mx = I.mz = 0; I.atk = I.q = I.r = I.roll = I.pick = false;
  const px = F.pos.x, pz = F.pos.z, h = hgt(px, pz), dc = Math.hypot(px, pz) || 1, cx = -px / dc, cz = -pz / dc;
  // 지금 수위와 이번 단계가 끝날 때의 수위 사이를 기준으로, 그보다 낮은 땅에서는 안쪽으로 옮긴다
  const needH = Math.min(8.8, sea + 1.2 + Math.max(0, ph.p.to - sea) * 0.5), hpR = F.hp / maxHp(F);
  let E = null, ed = 1e9;
  for (const o of fighters) if (o !== F && !o.dead) { const d = Math.hypot(o.pos.x - px, o.pos.z - pz); if (d < ed) { ed = d; E = o; } }
  const recent = F.lastHitBy && !F.lastHitBy.dead && time - F.lastHitT < (ph.i === 0 ? 3 : 6);
  if (recent) { E = F.lastHitBy; ed = Math.hypot(E.pos.x - px, E.pos.z - pz); }
  // 체력이 많이 깎이면 물러나 회복하고, 충분히 찰 때까지는 싸움을 피한다
  if (hpR < 0.45) A.rest = true; else if (hpR > 0.85) A.rest = false;
  const rest = A.rest && ph.i < 3;
  let goal = null, T = null, mx = 0, mz = 0, inFight = false;
  if (h < sea + 0.6) goal = 'safe';
  else if (E && ed < 24) {
    const eR = E.hp / maxHp(E);
    if ((rest || hpR < 0.28) && eR > hpR + 0.1 && ph.i < 3 && ed < 18) goal = 'flee';
    else if (recent || ph.i >= 3 || (ph.i === 2 && ed < 18) || (ph.i === 1 && ed < 12 && A.aggro > 0.6) || (ed < 8 && A.aggro > 0.92) || (eR < 0.35 && ed < 14 && hpR > 0.5 && (ph.i >= 2 || A.aggro > 0.6))) { goal = 'fight'; T = E; }
  }
  // 약할 때는 몬스터에게서 물러난다: 체력이 낮을 때의 모든 몬스터, 레벨이 낮을 때의 골렘
  if (!goal || goal === 'fight' && T && T.isMob) {
    let wx = 0, wz = 0;
    for (const m of mobs) { if (m.dead) continue; const dx = px - m.pos.x, dz = pz - m.pos.z, d = Math.hypot(dx, dz); if ((rest && d < 11) || (m.golem && F.level < 3 && d < 10)) { wx += dx / (d * d + 1); wz += dz / (d * d + 1); } }
    if (wx || wz) { const l = Math.hypot(wx, wz); const cb = h < needH + 1.5 ? 0.5 : 0; mx = wx / l + cx * cb; mz = wz / l + cz * cb; goal = 'avoid'; I.roll = hpR < 0.3; }
  }
  if (!goal && h < needH) goal = 'safe';
  if (!goal) { let best = 30; for (const c of chests) { const d = Math.hypot(c.pos.x - px, c.pos.z - pz); if (d < best && hgt(c.pos.x, c.pos.z) > sea + 0.8) { best = d; T = c; goal = 'chest'; } } }
  if (!goal) { let best = 45; for (const m of mobs) { if (rest || m.dead || (m.golem && F.level < 3) || m.pos.y < needH - 0.5) continue; const d = Math.hypot(m.pos.x - px, m.pos.z - pz) + (m.aggro === F ? -10 : 0); if (d < best) { best = d; T = m; goal = 'fight'; } } }
  if (!goal) goal = 'wander';
  if (goal === 'avoid') { /* 방향은 위에서 정했다 */ }
  else if (goal === 'safe') { mx = cx; mz = cz; if (E && ed < 3.6) { I.face = Math.atan2(E.pos.x - px, E.pos.z - pz); I.atk = true; inFight = true; } }
  else if (goal === 'flee') { const ex = (E.pos.x - px) / (ed || 1), ez = (E.pos.z - pz) / (ed || 1); const cb = h < needH + 1.5 ? 0.5 : 0; mx = -ex + cx * cb; mz = -ez + cz * cb; I.roll = ed < 6; }
  else if (goal === 'chest') { const dx = T.pos.x - px, dz = T.pos.z - pz, d = Math.hypot(dx, dz) || 1; mx = dx / d; mz = dz / d; if (d < 2.4) I.pick = true; }
  else if (goal === 'wander') {
    A.wT -= THINK;
    if (A.wT <= 0 || Math.hypot(A.wx - px, A.wz - pz) < 3) { A.wT = 7; for (let i = 0; i < 12; i++) { const a = Math.atan2(pz, px) + (Math.random() - 0.5) * 2.4, d = Math.min(R - 12, Math.max(PLAT, dc + (Math.random() - 0.5) * 40 + (ph.i === 0 ? 0 : -8))), x = Math.cos(a) * d, z = Math.sin(a) * d; if (hgt(x, z) > needH + 0.4) { A.wx = x; A.wz = z; break; } A.wx = 0; A.wz = 0; } }
    const dx = A.wx - px, dz = A.wz - pz, d = Math.hypot(dx, dz) || 1; mx = dx / d; mz = dz / d;
  } else {
    inFight = true;
    const dx = T.pos.x - px, dz = T.pos.z - pz, dd = Math.hypot(dx, dz) || 1, nx = dx / dd, nz = dz / dd, d = dd - T.rad;
    A.strafeT -= THINK; if (A.strafeT <= 0) { A.strafeT = 1 + Math.random() * 1.5; A.strafe = Math.random() < 0.5 ? -1 : 1; }
    const sx = -nz * A.strafe, sz = nx * A.strafe;
    I.face = Math.atan2(dx, dz) + (Math.random() - 0.5) * A.err * 2;
    if (A.tgt !== T) { A.tgt = T; A.react = 0.2 + Math.random() * 0.3; } A.react -= THINK; const ready = A.react <= 0;
    const windup = T.isMob && T.golem && T.state === 'wind';
    if (F.cls === 'hunter') {
      if (d < 5.5 && F.cdR <= 0 && ready) I.r = true;
      if (d < 8 || (windup && d < 7)) { mx = -nx + sx * 0.4; mz = -nz + sz * 0.4; } else if (d > 15) { mx = nx; mz = nz; } else { mx = sx; mz = sz; }
      if (ready && d < 20) I.atk = true;
      if (ready && d < 24 && F.cdQ <= 0 && (T.isFighter || T.golem)) I.q = true;
    } else if (windup && d < 6.5) { mx = -nx; mz = -nz; I.roll = true; }
    else {
      if (d > 2.4) { mx = nx; mz = nz; if (d > 7 && d < 13 && F.cdR <= 0 && T.isFighter) I.r = true; } else { mx = sx * 0.6; mz = sz * 0.6; }
      if (ready && d < 3.3) I.atk = true;
      if (ready && F.cdQ <= 0 && (F.cls === 'smith' ? d < 4.5 : d < 12 && d > 3) && (T.isFighter || T.golem || F.cls === 'thief')) I.q = true;
      if (T.isFighter && (T.state === 'attack' || T.state === 'slam') && d < 5 && Math.random() < 0.12) { I.roll = true; mx = sx; mz = sz; }
    }
  }
  // 물 쪽으로 걸어 들어가지 않는다
  if (mx || mz) { const l = Math.hypot(mx, mz), qx = px + mx / l * 4, qz = pz + mz / l * 4, qh = hgt(qx, qz); if (qh < sea + 0.7 && qh < h) { mx = cx; mz = cz; } }
  I.mx = mx; I.mz = mz; if (!inFight && (mx || mz)) I.face = Math.atan2(mx, mz);
}

// ---------- 몬스터 한 틀
const HPBARS = $('bars');
function updateMobs(dt, sea) {
  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i], g = m.model.g;
    if (m.dead) { m.t += dt; g.scale.setScalar(Math.max(0.01, 1 - m.t * 4)); if (m.t > 0.25) { scene.remove(g); mobs.splice(i, 1); } continue; }
    if (m.flashT > 0) { m.flashT -= dt; if (m.flashT <= 0) setFlash(m.model.flash, false); }
    // 가장 가까운 캐릭터를 노린다. 자기를 때린 캐릭터가 가까이 있으면 그쪽이 먼저다.
    let T = null, d = 1e9;
    for (const f of fighters) { if (f.dead) continue; const dd = Math.hypot(f.pos.x - m.pos.x, f.pos.z - m.pos.z) - (m.aggro === f ? 6 : 0); if (dd < d) { d = dd; T = f; } }
    let dx = 0, dz = 0; if (T) { dx = T.pos.x - m.pos.x; dz = T.pos.z - m.pos.z; d = Math.hypot(dx, dz); }
    const nx = dx / (d || 1), nz = dz / (d || 1);
    let vx = 0, vz = 0; m.t -= dt; m.stun -= dt;
    if (m.stun > 0) { /* 기절 */ }
    else if (m.golem) {
      if (m.state === 'idle') {
        if (T && d < 20) { m.face = Math.atan2(dx, dz); if (d > 4.2) { vx = nx * 3.1; vz = nz * 3.1; } else { m.state = 'wind'; m.t = 0.85; m.tele = new THREE.Mesh(new THREE.RingGeometry(0.2, 4.8, 28), new THREE.MeshBasicMaterial({ color: '#ff6b4a', transparent: true, opacity: 0.35, depthWrite: false })); m.tele.rotation.x = -Math.PI / 2; m.tele.position.set(m.pos.x, m.pos.y + 0.12, m.pos.z); scene.add(m.tele); } }
        m.model.arms.rotation.x = 0;
      } else if (m.state === 'wind') {
        m.model.arms.rotation.x = -2.4 * Math.min(1, (0.85 - m.t) / 0.5);
        if (m.t <= 0) {
          m.state = 'rec'; m.t = 1.0; m.model.arms.rotation.x = 0.5; scene.remove(m.tele); m.tele = null; ringFx(m.pos.x, m.pos.y, m.pos.z, 4.8, '#ff6b4a', 0.3); burst(m.pos.x + Math.sin(m.face) * 2, m.pos.y + 0.3, m.pos.z + Math.cos(m.face) * 2, 8, '#d9c38a');
          for (const f of fighters) { if (f.dead) continue; const fx = f.pos.x - m.pos.x, fz = f.pos.z - m.pos.z, fd = Math.hypot(fx, fz); if (fd < 5.2) hit(f, m.dmg, 16, fx / (fd || 1), fz / (fd || 1), true, m); }
          const v = vol(m.pos.x, m.pos.z); shake = Math.max(shake, v * 0.6); sfx('big', v);
        }
      } else if (m.state === 'rec') { if (m.t <= 0) m.state = 'idle'; }
    } else {
      // 슬라임: 통통 뛰어 다가와 몸으로 부딪친다
      if (m.air > 0) { m.air -= dt; vx = m.hx; vz = m.hz; if (m.air <= 0 && T && d < 2.3) hit(T, m.dmg, 9, nx, nz, false, m); }
      else if (m.t <= 0) {
        m.t = 0.75 + Math.random() * 0.5; m.air = 0.42;
        if (T && d < (m.aggro === T ? 18 : 11)) { m.face = Math.atan2(dx, dz); const s = Math.min(9, d / 0.42); m.hx = nx * s; m.hz = nz * s; }
        else { const a = Math.random() * 6.283; m.face = a; m.hx = Math.sin(a) * 3; m.hz = Math.cos(a) * 3; }
      }
      const k = m.air > 0 ? 1 - m.air / 0.42 : 0, hop = Math.sin(k * Math.PI);
      m.model.body.position.y = hop * 1.6; m.model.body.scale.set(1.15 * (1 - hop * 0.15), 1.15 * (1 + hop * 0.3), 1.15 * (1 - hop * 0.15));
    }
    m.pos.x += (vx + m.kx) * dt; m.pos.z += (vz + m.kz) * dt; m.kx *= Math.pow(0.004, dt); m.kz *= Math.pow(0.004, dt);
    world.pushOut(m.pos, m.rad * 0.7);
    m.pos.y = hgt(m.pos.x, m.pos.z);
    if (m.pos.y < sea - 0.2) { burst(m.pos.x, sea, m.pos.z, 6, '#bfeaf2'); killMob(m, null); continue; }
    if (m.pos.y < sea + 0.8 && m.air <= 0 && m.state === 'idle') { const dc = Math.hypot(m.pos.x, m.pos.z) || 1; m.pos.x -= m.pos.x / dc * 3 * dt; m.pos.z -= m.pos.z / dc * 3 * dt; }
    g.position.copy(m.pos); g.rotation.y = m.face;
    if (m.sq > 0) { m.sq = Math.max(0, m.sq - dt * 6); const q = m.sq * 0.25; g.scale.set(1 + q, 1 - q, 1 + q); }
    if (m.hp < m.maxHp) {
      if (!m.bar) { m.bar = document.createElement('div'); m.bar.className = 'bar'; m.bar.innerHTML = '<i></i>'; HPBARS.appendChild(m.bar); }
      const [sx, sy, vis] = toScreen(m.pos.x, m.pos.y + (m.golem ? 6.2 : 2.6), m.pos.z);
      m.bar.style.display = vis ? 'block' : 'none'; if (vis) { m.bar.style.transform = `translate(${sx - 30}px,${sy}px)`; m.bar.firstChild.style.width = Math.max(0, m.hp / m.maxHp * 100) + '%'; }
    }
  }
}

// ---------- HUD
function drawGear() {
  for (const slot of ['weapon', 'armor', 'trinket']) {
    const el = $('g-' + slot), it = P.gear[slot];
    el.style.borderColor = it ? TIER_BORDER[it.tier] : '#8d97a3'; el.style.borderStyle = it ? 'solid' : 'dashed';
    el.querySelector('b').textContent = it ? it.name : '비어 있음'; el.querySelector('b').style.color = it ? TIER_COL[it.tier] : '#c9d1d9';
  }
}
const MM = 90, mmH = new Float32Array(MM * MM), mmSpan = (R + 12) * 2, mmCtx = $('minimap').getContext('2d'), mmImg = mmCtx.createImageData(MM, MM);
for (let j = 0; j < MM; j++) for (let i = 0; i < MM; i++) mmH[j * MM + i] = hgt((i / (MM - 1) - 0.5) * mmSpan, (j / (MM - 1) - 0.5) * mmSpan);
const mmBuf = document.createElement('canvas'); mmBuf.width = mmBuf.height = MM; const mmBufCtx = mmBuf.getContext('2d');
function drawMinimap(sea) {
  const d = mmImg.data;
  for (let k = 0; k < MM * MM; k++) { const h = mmH[k], c = h > sea + 0.1 ? [127, 176, 105] : h > sea - 0.1 ? [232, 246, 244] : h > sea - 1.6 ? [72, 160, 190] : [31, 111, 139]; d[k * 4] = c[0]; d[k * 4 + 1] = c[1]; d[k * 4 + 2] = c[2]; d[k * 4 + 3] = 255; }
  mmBufCtx.putImageData(mmImg, 0, 0); mmCtx.imageSmoothingEnabled = false; mmCtx.drawImage(mmBuf, 0, 0, 180, 180);
  const sc = 180 / mmSpan, cx = 90, ph = phaseAt(time);
  if (ph.p.to > sea + 0.05) { const t = Math.pow(ph.p.to / TOP, 1 / 1.3), rr = (PLAT + (1 - t) * (R - PLAT)) * sc; mmCtx.strokeStyle = '#eaffff'; mmCtx.lineWidth = 1.5; mmCtx.setLineDash([5, 4]); mmCtx.beginPath(); mmCtx.arc(cx, cx, rr, 0, 6.283); mmCtx.stroke(); mmCtx.setLineDash([]); }
  mmCtx.fillStyle = '#f2c14e'; for (const c of chests) mmCtx.fillRect(cx + c.pos.x * sc - 2.5, cx + c.pos.z * sc - 2.5, 5, 5);
  mmCtx.strokeStyle = '#12181f'; mmCtx.lineWidth = 2;
  // 다른 참가자는 가까이 있을 때만 보인다
  for (const f of fighters) { if (f.dead || (!f.isPlayer && Math.hypot(f.pos.x - P.pos.x, f.pos.z - P.pos.z) > 48)) continue; mmCtx.fillStyle = f.isPlayer ? '#fff' : f.C.col; mmCtx.beginPath(); mmCtx.arc(cx + f.pos.x * sc, cx + f.pos.z * sc, f.isPlayer ? 4.5 : 4, 0, 6.283); mmCtx.fill(); mmCtx.stroke(); }
}
function updatePlates() {
  for (const f of fighters) {
    if (!f.plate) continue;
    const [sx, sy, vis] = toScreen(f.pos.x, f.pos.y + 5.6, f.pos.z);
    f.plate.style.display = vis ? 'block' : 'none'; if (!vis) continue;
    f.plate.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-100%)`;
    f.plate.children[1].textContent = 'Lv ' + f.level; f.plate.querySelector('i').style.width = Math.max(0, f.hp / maxHp(f) * 100) + '%';
  }
}

// ---------- 한 틀
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), aim = new THREE.Vector3();
let mmT = 0, spawnT = 0, ind = null; const hold = { q: false, r: false }, buf = { q: 0, r: 0 };
// 조준 미리보기: 기본 공격 범위는 늘 옅게, 기술은 누르고 있는 동안 진하게 보인다
function buildInd(F) {
  const grp = new THREE.Group(); grp.rotation.order = 'YXZ'; scene.add(grp);
  const mat = (op) => new THREE.MeshBasicMaterial({ color: F.C.col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
  const sector = (r, arc) => { const g = new THREE.RingGeometry(1, r, 36, 1, Math.PI / 2 - arc, arc * 2); g.rotateX(Math.PI / 2); return g; };
  const rect = (w, len, z0, rot = 0) => { const g = new THREE.PlaneGeometry(w, len); g.rotateX(-Math.PI / 2); g.translate(0, 0, z0 + len / 2); g.rotateY(rot); return g; };
  const mk = (geos, op) => { const o = new THREE.Group(); for (const g of geos) o.add(new THREE.Mesh(g, mat(op))); grp.add(o); return o; };
  const cls = F.cls, circ = new THREE.CircleGeometry(6.9, 40); circ.rotateX(-Math.PI / 2); circ.translate(0, 0, 2.8);
  const a = mk(cls === 'smith' ? [sector(5.2, 1.25)] : cls === 'thief' ? [sector(4.6, 1.2)] : [rect(0.45, 26, 1.4)], 0.16);
  const q = mk(cls === 'smith' ? [circ] : cls === 'thief' ? [-0.22, 0, 0.22].map((r) => rect(0.7, 16, 1.4, r)) : [rect(1.3, 35, 1.4)], 0.38);
  const r = mk(cls === 'smith' ? [rect(2.8, 8.9, 0)] : cls === 'thief' ? [rect(2.8, 12.1, 0)] : [rect(1.8, 9, 0, Math.PI)], 0.38);
  return { grp, a, q, r };
}
function showInd(face, which) {
  if (!ind) ind = buildInd(P);
  const g = ind.grp, fx = Math.sin(face), fz = Math.cos(face), L = 6, back = which === 'r' && P.cls === 'hunter' ? -1 : 1;
  g.visible = !over; g.position.set(P.pos.x, P.pos.y + 0.3, P.pos.z); g.rotation.y = face;
  // 비탈에서는 땅의 기울기에 맞춰 눕힌다
  g.rotation.x = -Math.atan2(hgt(P.pos.x + fx * L * back, P.pos.z + fz * L * back) - hgt(P.pos.x, P.pos.z), L) * back;
  ind.a.visible = which === 'a'; ind.q.visible = which === 'q'; ind.r.visible = which === 'r';
}
function update(dt) {
  time += dt;
  const sea = seaAt(time), ph = phaseAt(time);
  world.water.position.y = sea + Math.sin(time * 0.8) * 0.05; world.seaU.value = sea; world.crystal.rotation.y += dt;
  // 플레이어 입력
  if (!P.dead) {
    const I = P.in; I.mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); I.mz = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);
    ndc.set(mouse.x / innerWidth * 2 - 1, -(mouse.y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); plane.constant = -P.pos.y;
    I.face = null; if (ray.ray.intersectPlane(plane, aim)) { const ax = aim.x - P.pos.x, az = aim.z - P.pos.z; if (ax * ax + az * az > 0.3) I.face = Math.atan2(ax, az); }
    const qd = !!keys.KeyQ, rd = mouse.r;
    if (!qd && hold.q) buf.q = 0.3; if (!rd && hold.r) buf.r = 0.3; hold.q = qd; hold.r = rd; buf.q -= dt; buf.r -= dt;
    I.atk = mouse.l && !qd && !rd; I.q = buf.q > 0; I.r = buf.r > 0; I.roll = !!keys.Space;
    if (I.q && P.cdQ <= 0 && P.state === 'idle') buf.q = 0; if (I.r && P.cdR <= 0 && P.state === 'idle') buf.r = 0;
    showInd(I.face === null ? P.face : I.face, qd && P.cdQ <= 0 ? 'q' : rd && P.cdR <= 0 ? 'r' : 'a');
  } else if (ind) ind.grp.visible = false;
  for (const F of fighters) {
    if (F.dead) { F.deadT += dt; const M = F.model; M.body.rotation.x = -1.5 * Math.min(1, F.deadT * 5); M.body.position.y = 0.6; if (F.deadT > 1.4) M.g.scale.setScalar(Math.max(0.001, 1 - (F.deadT - 1.4) * 3)); if (F.deadT > 1.75) M.g.visible = false; continue; }
    if (F.ai) { F.ai.think -= dt; if (F.ai.think <= 0) { F.ai.think = THINK; botThink(F, sea, ph); } }
    stepFighter(F, dt, sea);
  }
  updateMobs(dt, sea); updateShots(dt);
  spawnT -= dt; if (spawnT <= 0) { spawnT = 0.9; const target = [80, 60, 34, 8][ph.i]; if (!ph.over && mobs.length < target) spawnMob(time, 30); }
  // 상자
  let near = null, best = 3.2;
  for (let i = chests.length - 1; i >= 0; i--) {
    const c = chests[i]; c.model.beam.rotation.y += dt * 2;
    if (hgt(c.pos.x, c.pos.z) < sea - 0.3) { scene.remove(c.model.g); chests.splice(i, 1); continue; }
    const d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z); if (d < best) { best = d; near = c; }
    for (const F of fighters) if (F.ai && !F.dead && F.in.pick && Math.hypot(c.pos.x - F.pos.x, c.pos.z - F.pos.z) < 2.8) { openChest(F, c); if (near === c) near = null; break; }
  }
  const tip = $('tip');
  if (near && !P.dead && chests.includes(near)) {
    const c = near, cur = P.gear[c.slot], better = !cur || c.val > cur.val, G = GEAR[c.slot], [sx, sy] = toScreen(c.pos.x, c.pos.y + 3.2, c.pos.z);
    tip.style.display = 'flex'; tip.style.transform = `translate(${sx + 24}px,${sy - 40}px)`; tip.style.borderColor = TIER_BORDER[c.tier];
    $('tip-name').textContent = c.name; $('tip-name').style.color = TIER_COL[c.tier];
    $('tip-info').textContent = TIER[c.tier] + ' · ' + G.unit + c.val + (G.pct ? '%' : ''); $('tip-act').textContent = better ? '줍기' : '열기 (체력 회복)';
    if (once('KeyE')) openChest(P, c);
  } else tip.style.display = 'none';
  // 효과
  updateFx(dt);
  // HUD
  const mh = maxHp(P);
  $('hp-fill').style.width = Math.max(0, P.hp / mh * 100) + '%'; $('hp-fill').style.background = P.hp / mh < 0.35 ? '#ff6b4a' : P.hp / mh < 0.6 ? '#f2c14e' : '#6fdc7a';
  $('hp-text').textContent = '체력 ' + Math.max(0, Math.round(P.hp)) + ' / ' + mh; $('xp-text').textContent = '경험치 ' + Math.floor(P.xp / xpNeed(P) * 100) + '%'; $('lv').textContent = 'Lv ' + P.level;
  $('ph-name').textContent = ph.p.name; $('ph-next').textContent = ph.p.next; $('ph-time').textContent = fmt(ph.left); $('phase').classList.toggle('danger', ph.i === 3);
  for (let i = 0; i < 4; i++) $('seg' + i).style.width = (i < ph.i ? 100 : i === ph.i ? (ph.over ? 100 : ph.k * 100) : 0) + '%';
  $('kills').textContent = P.kills; $('alive').textContent = alive() + ' / ' + fighters.length;
  const cd = (id, v, max) => { const e = $(id); e.style.height = Math.max(0, v / max * 100) + '%'; e.parentElement.classList.toggle('wait', v > 0); };
  cd('cd-q', P.cdQ, P.C.cdQ); cd('cd-dash', P.cdR, P.C.cdR); cd('cd-roll', P.cdRoll, 0.85);
  mmT -= dt; if (mmT <= 0) { mmT = 0.3; drawMinimap(sea); }
}

// ---------- 로비와 캐릭터 선택
const preview = {}; let picked = 'smith';
let demoT = 0;
{ let i = 0; for (const k in CLS) { const F = makeFighter(k, '', false, (i - 1) * 5.5, 13, true); F.home = (i - 1) * 5.5; F.face = 0; F.model.g.visible = false; preview[k] = F; i++; } }
function showScreen(name) {
  mode = name; document.body.className = name;
  for (const k in preview) preview[k].model.g.visible = name === 'select';
  if (name === 'lobby') drawRec();
  if (name === 'select') drawSelect();
}
function drawSelect() {
  $('cards').innerHTML = Object.keys(CLS).map((k) => { const C = CLS[k]; return `<button class="ccard${k === picked ? ' on' : ''}" data-k="${k}" style="--c:${C.col}"><b>${C.name}</b><span>${C.role}</span></button>`; }).join('');
  const C = CLS[picked], labels = ['체력', '공격', '속도', '사거리'];
  $('sel-name').textContent = C.name; $('sel-name').style.color = C.col; $('sel-role').textContent = C.role;
  $('sel-bars').innerHTML = labels.map((l, i) => `<div><span>${l}</span><p>${[1, 2, 3, 4, 5].map((n) => `<i${n <= C.bars[i] ? ' class="f"' : ''}></i>`).join('')}</p></div>`).join('');
  $('sel-info').innerHTML = C.info.map((t, i) => `<li><kbd>${C.keys[i][0]}</kbd>${t}</li>`).join('');
}
$('cards').addEventListener('click', (e) => { const b = e.target.closest('.ccard'); if (b) { picked = b.dataset.k; demoT = 0; drawSelect(); } });
function startMatch(cls) {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; }
  for (const k in preview) scene.remove(preview[k].model.g);
  for (const sh of shots) scene.remove(sh.m); shots.length = 0;
  const a0 = Math.random() * 6.283, names = BOT_NAMES.slice().sort(() => Math.random() - 0.5), kinds = ['smith', 'thief', 'hunter', 'smith', 'thief', 'hunter'].sort(() => Math.random() - 0.5);
  for (let i = 0; i < 6; i++) { const a = a0 + i * 6.283 / 6, d = 88, x = Math.cos(a) * d, z = Math.sin(a) * d; if (i === 0) P = makeFighter(cls, '나', true, x, z); else makeFighter(kinds[i], names[i], false, x, z); }
  for (let i = 0; i < 80; i++) spawnMob(0, 14);
  $('me-name').textContent = P.C.name; $('me-name').style.color = P.C.col;
  $('bar').innerHTML = P.C.keys.map((k, i) => `<div class="slot"><kbd>${k[0]}</kbd><span>${k[1]}</span>${i ? `<i id="cd-${['', 'q', 'dash', 'roll'][i]}"></i>` : ''}</div>`).join('');
  camPos.copy(P.pos); drawGear(); showScreen('game'); running = true; toast('바다가 차오르기 전에 장비를 모으세요');
}
$('to-select').addEventListener('click', () => showScreen('select'));
$('to-lobby').addEventListener('click', () => showScreen('lobby'));
$('go').addEventListener('click', () => startMatch(picked));
$('retry').addEventListener('click', () => { try { sessionStorage.setItem('tidefall.quick', P.cls); } catch (e) { /* 무시 */ } location.reload(); });
$('back').addEventListener('click', () => location.reload());

const camPos = new THREE.Vector3(0, TOP, 5);
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (mode === 'game') {
    if (running) { if (freeze > 0) freeze -= dt; else update(dt); if (DEBUG && (keys.KeyT || window.__fast)) for (let i = 0; i < (window.__fast || 12); i++) update(0.04); } // 시험용 빨리 감기
    camPos.lerp(P.pos, 1 - Math.pow(0.0008, dt));
    shake = Math.max(0, shake - dt * 3.2); const sh = shake * shake * 0.9;
    cam.position.set(camPos.x + CAM_OFF.x + (Math.random() - 0.5) * sh, camPos.y + CAM_OFF.y + (Math.random() - 0.5) * sh, camPos.z + CAM_OFF.z);
    cam.position.x += kick.x; cam.position.z += kick.z; kick.multiplyScalar(Math.pow(0.0005, dt)); punch = Math.max(0, punch - dt * 5);
    cam.lookAt(camPos.x + kick.x, camPos.y + 0.5, camPos.z + kick.z); cam.fov = 30 - punch * 1.8; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    updatePlates();
    sun.position.set(camPos.x - 34, camPos.y + 48, camPos.z - 12); sun.target.position.copy(camPos);
  } else {
    world.crystal.rotation.y += dt;
    if (mode === 'lobby') { const a = now * 0.00006; cam.position.set(Math.sin(a) * 62, TOP + 30, Math.cos(a) * 62); cam.lookAt(0, TOP - 2, 0); }
    else {
      cam.position.set(0, TOP + 19, 43); cam.lookAt(0, TOP - 2.6, 14.5);
      // 시연 순서: 기본 공격 → Q → 우클릭, 끝나면 제자리로
      demoT += dt; if (demoT > 6.2) demoT = 0;
      for (const k in preview) {
        const F = preview[k], I = F.in, on = k === picked; I.atk = I.q = I.r = false; I.face = 0;
        if (on) { I.atk = demoT > 0.4 && demoT < 1.8; I.q = demoT > 2.5 && demoT < 2.6; I.r = demoT > 4.1 && demoT < 4.2; }
        if (!on || demoT < 0.05 || demoT > 5.6) { F.pos.x = F.home; F.pos.z = 13; F.face = 0; F.kx = F.kz = 0; if (demoT < 0.05) { F.cdQ = F.cdR = 0; F.state = 'idle'; } }
        stepFighter(F, dt, -9); F.model.g.scale.setScalar(on ? 1.12 : 0.88);
      }
      const C = CLS[picked], di = demoT < 2.3 ? 0 : demoT < 3.9 ? 1 : 2;
      if ($('demo').dataset.i !== picked + di) { $('demo').dataset.i = picked + di; $('demo').innerHTML = `<kbd>${C.keys[di][0]}</kbd>${C.keys[di][1]}`; }
      updateShots(dt); updateFx(dt);
    }
    sun.position.set(-34, TOP + 48, -12); sun.target.position.set(0, TOP, 0);
  }
  renderer.render(scene, cam);
}
let quick = null; try { quick = sessionStorage.getItem('tidefall.quick'); sessionStorage.removeItem('tidefall.quick'); } catch (e) { /* 무시 */ }
if (quick && CLS[quick]) { picked = quick; startMatch(quick); } else showScreen('lobby');
requestAnimationFrame(frame);
if (DEBUG) window.__game = { get P() { return P; }, fighters, mobs, chests, shots, get time() { return time; }, set time(v) { time = v; }, get over() { return over; }, startMatch };
