// 화면·입력·HUD·카메라를 묶는다. 판 계산은 sim.js, 큐브 모양은 render/*.
import * as THREE from 'three';
import { EffectComposer, RenderPass, UnrealBloomPass, OutputPass, RoomEnvironment } from 'three';
import { S, MODES, HEROES, ROSTER, startMatch, step, player, dist, clamp, rnd, B, losClear, wallAt } from './sim.js';
const NOGUN = { rec: .5, reload: 1, spread: 0, scope: false, mag: 0, kick: 0 };      // 냉병기용 빈 총 정보
import { CATS, TIERS, SLOTS, slotOf } from './heroes.js';
import { gunSvg as rawGunSvg, gunInner, skinSvg, SKINS } from './guns2d.js';
import * as GA from './gacha.js';
import { COS, COSM, hatSvg, cosIcon } from './cosmetics.js';
import * as PG from './progress.js';
import { think, visibleTo, setBotLevel } from './ai.js';
import { MAPS } from './maps.js';
import { buildWorld, LOOK } from './render/world3d.js';
import { makeCharacter, animate, setAlpha, tipWorld, TEAM_COLORS, setCamera, setTilt } from './render/stick.js';
import { FX } from './render/fx.js';
import { initAudio, sfx, toggleMute } from './audio.js';

const $ = id => document.getElementById(id);
const gunSvg = (w, W, H, sk = PG.skinOf(w.id)) => sk ? skinSvg(rawGunSvg(w, W, H), sk) : rawGunSvg(w, W, H);
const canvas = $('c');
const params = new URLSearchParams(location.search);
const auto = params.has('auto');      // 시험용: 내 캐릭터도 봇이 움직임

/* ---------- 렌더러 ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, 1, .05, 260); setCamera(camera);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .35;
const hemi = new THREE.HemisphereLight('#fff', '#444', 1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff', 2.5); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 3;
scene.add(sun); scene.add(sun.target);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .6, .45, .82); composer.addPass(bloom);
composer.addPass(new OutputPass());
let quality = (() => { try { return localStorage.getItem('sa3d.q'); } catch (e) { return null; } })() || (matchMedia('(pointer: coarse)').matches ? 'low' : 'high');
function applyQuality() {
  const dpr = Math.min(devicePixelRatio || 1, quality === 'high' ? 2 : 1.25);
  renderer.setPixelRatio(dpr); renderer.shadowMap.enabled = true;
  sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

/* ---------- 상태 ---------- */
let world = null, fx = new FX(scene, camera), chars = new Map(), mode = 'lobby', paused = false;
let slowmo = 0, fovKick = 0, camPos = new THREE.Vector3(12, 14, 20), camLook = new THREE.Vector3(12, 0, 8);
const LS = k => { try { return localStorage.getItem('sa3d.' + k); } catch (e) { return null; } }, SS = (k, v) => { try { localStorage.setItem('sa3d.' + k, v); } catch (e) { } };
const pick = { hero: LS('hero') && HEROES[LS('hero')] && PG.isOpen(LS('hero')) ? LS('hero') : 'k7', mode: LS('mode') || 'team', map: (+LS('map') >= 0 && +LS('map') < MAPS.length) ? LS('map') : '-1', bot: 1, lo: {} };
try { pick.lo = JSON.parse(LS('lo') || '{}'); } catch (e) { }
/* 장착: [일반, 특수, 냉병기] */
pick.kit = (() => { let k = []; try { k = JSON.parse(LS('kit') || '[]'); } catch (e) { } if (!k[0] && LS('hero')) k[0] = LS('hero'); return k; })();
function fixKit() { SLOTS.forEach((sl, i) => { const id = pick.kit[i]; if (!id || !HEROES[id] || !PG.isOpen(id) || slotOf(HEROES[id]) !== i) pick.kit[i] = sl.def; }); pick.hero = pick.kit[0]; }
fixKit();
let motes = null;

function setupScene() {
  if (world) world.dispose();
  for (const ch of chars.values()) scene.remove(ch.root); chars.clear();
  world = buildWorld(scene, S.map);
  const L = world.look;
  { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    const top = new THREE.Color(L.sky).lerp(new THREE.Color(L.night ? '#05030c' : '#3f7fd0'), .45), hz = new THREE.Color(L.fog);
    gr.addColorStop(0, '#' + top.getHexString()); gr.addColorStop(.55, '#' + new THREE.Color(L.sky).getHexString()); gr.addColorStop(1, '#' + hz.getHexString());
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; scene.background = tx; }
  scene.fog = new THREE.Fog(L.fog, 16, 62);
  hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
  sun.color.set(L.sun[0]); sun.intensity = L.sun[1];
  const W = S.cols, R = S.rows;
  const sc = sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 70; sc.updateProjectionMatrix();
  renderer.toneMappingExposure = L.exposure; bloom.strength = quality === 'high' ? L.bloom : 0; bloom.threshold = L.th ?? .82;
  // 떠다니는 작은 빛 (눈·불티·반딧불)
  if (motes) scene.remove(motes);
  const n = 700, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd(-4, W + 4); pos[i * 3 + 1] = rnd(0, 7); pos[i * 3 + 2] = rnd(-4, R + 4); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  motes = new THREE.Points(geo, new THREE.PointsMaterial({ color: L.mote, size: L.snow ? .07 : .05, transparent: true, opacity: .8, depthWrite: false, blending: L.snow ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false }));
  motes.userData = { snow: !!L.snow, embers: !!L.embers }; scene.add(motes);
  for (const f of S.fighters) addChar(f);
  setupMinimap();
}
function addChar(f) {
  if (f.cos === undefined) f.cos = f.isPlayer ? PG.cosOn() : (Math.random() < .3 ? 'none' : COS[1 + Math.floor(Math.random() * (COS.length - 1))].id);
  const ch = makeCharacter(f.h, f.team, f.cos); chars.set(f.id, ch); scene.add(ch.root);
  ch.label = makeLabel(f); return ch;
}
function rebuildChar(f) {       // 듀얼에서 같은 자리 다른 캐릭터 (지금은 쓰지 않지만 영웅이 바뀌면)
  const old = chars.get(f.id); if (old) scene.remove(old.root);
  const ch = makeCharacter(f.h, f.team, f.cos); chars.set(f.id, ch); scene.add(ch.root);
  if (old) { ch.label = old.label; ch.phase = old.phase; ch.face = old.face; } else ch.label = makeLabel(f);
}

/* ---------- 머리 위 이름표 ---------- */
function makeLabel(f) {
  const el = document.createElement('div'); el.className = 'lab' + (f.isPlayer ? ' me' : '');
  el.innerHTML = `<div class="say"></div><div class="nm"></div><div class="hpbar ${f.isPlayer ? 'self' : f.team ? 'red' : ''}"><b></b><i></i></div>${f.isPlayer ? '<div class="aw"><i></i></div>' : ''}`;
  el.querySelector('.nm').textContent = f.name; $('labels').appendChild(el);
  return { el, say: el.querySelector('.say'), hp: el.querySelector('.hpbar i'), ghost: el.querySelector('.hpbar b'), aw: el.querySelector('.aw i'), sayT: 0, last: -1 };
}
function say(f, text, t = 1.2) { const ch = chars.get(f.id); if (!ch) return; ch.label.say.textContent = text; ch.label.sayT = t; }

/* ---------- 타격감 도우미 ---------- */
const MUZ_COL = { coil: '#7ff0e0', laser: '#d6a8ff', flame: '#ff8a2a' };
let xhPop = 0, xhGap = -1;
// 처치: 스틱맨 막대(팔·다리·몸)와 머리, 총이 맞은 방향으로 날아가며 흩어진다
function ragdoll(f, dir, head) {
  const tc = new THREE.Color(TEAM_COLORS[f.team]), ux = Math.cos(dir), uz = Math.sin(dir), z0 = f.z || 0;
  const piece = (y, sx, sy, sz, c, sp, up) => fx.lit.add({ x: f.x + rnd(-.08, .08), y: y + z0, z: f.y + rnd(-.08, .08), vx: ux * sp + rnd(-1.2, 1.2), vy: up, vz: uz * sp + rnd(-1.2, 1.2),
    life: rnd(1.6, 2.2), L: 2, s: .1, sx, sy, sz, c, g: 14, drag: .7, spin: rnd(-14, 14), rx: rnd(0, 6), ry: rnd(0, 6), shrink: true });
  piece(.22, .85, 4.2, .85, tc, rnd(2.5, 4), rnd(2, 4)); piece(.22, .85, 4.2, .85, tc, rnd(2.5, 4), rnd(2, 4));      // 다리
  piece(.6, .9, 3.4, .9, tc, rnd(3, 4.5), rnd(3, 4.5));      // 몸
  piece(.62, .85, 3.4, .85, tc, rnd(3, 5), rnd(3, 5));      // 팔
  piece(.95, 3, 3, .6, tc, head ? rnd(5, 7) : rnd(3, 4.5), head ? rnd(6, 8) : rnd(3.5, 5));      // 머리
  piece(.65, 5, .8, .6, new THREE.Color('#3a3f4a'), rnd(1.5, 3), rnd(2.5, 4));      // 총
}
// 벽 탄흔: 총알이 들어온 벽면을 찾아 그 높이에 붙인다
function bulletHole(s) {
  const dx = Math.cos(s.ang), dz = Math.sin(s.ang);
  let px = s.x, pz = s.y; for (let i = 0; i < 12 && wallAt(px, pz); i++) { px -= dx * .03; pz -= dz * .03; }
  const wc = Math.floor(s.x), wr = Math.floor(s.y), pc = Math.floor(px), pr = Math.floor(pz);
  let x, z, nx = 0, nz = 0;
  if (pc !== wc) { x = dx > 0 ? wc : wc + 1; nx = dx > 0 ? -1 : 1; z = pz + (x - px) / dx * dz; }
  else if (pr !== wr) { z = dz > 0 ? wr : wr + 1; nz = dz > 0 ? -1 : 1; x = px + (z - pz) / dz * dx; }
  else return;
  const h = s.h0 + s.slope * s.trav; if (h < .04 || h > 2.6) return;
  fx.decal(x, h, z, nx, nz);
  fx.burst(x + nx * .05, h, z + nz * .05, { n: 4, color: S.map.th.wt, speed: 1.5, up: 1.5, life: .4, size: .04, dir: Math.atan2(nz, nx), cone: .9 });
}
function updateCrosshair(p, dt) {
  xhPop *= Math.exp(-dt * 9);
  let g = 5;
  if (p && !p.dead && p.h.gun) { const gun = p.h.gun; g += Math.min(14, gun.spread * (1 + Math.min(1, p.moving || 0) * (gun.moveSpread ?? .6)) * (p.ads ? gun.adsK ?? .45 : 1) * 160); }
  g = Math.round((g + xhPop) * 2) / 2;
  if (g !== xhGap) { xhGap = g; $('xh').style.setProperty('--g', g + 'px'); }
}

/* ---------- 데미지 숫자 ---------- */
const nums = [];
function num(x, y, z, text, cls) {
  const el = document.createElement('div'); el.className = 'num ' + (cls || ''); el.textContent = text; $('nums').appendChild(el);
  nums.push({ el, p: new THREE.Vector3(x + rnd(-.25, .25), y, z + rnd(-.15, .15)), t: 0, vx: rnd(-.6, .6) });
  if (nums.length > 50) nums.shift().el.remove();
}
const proj = new THREE.Vector3();
function toScreen(v) { proj.copy(v).project(camera); return [(proj.x * .5 + .5) * innerWidth, (-proj.y * .5 + .5) * innerHeight, proj.z < 1]; }

/* ---------- 입력 (1인칭) ---------- */
const keys = {}, mouse = { down: false, ads: false };
let touchUI = false, yaw = 0, pitch = -.08, locked = false, wantLock = false;
const OPT = { sens: clamp(+(LS('sens') ?? 1) || 1, .4, 2.2), assist: LS('assist') !== '0', auto: LS('auto') !== '0' };
const SENS = () => OPT.sens * .0022;
const EYE = .98;
addEventListener('keydown', e => {
  if (e.target.tagName === 'SELECT') return;
  keys[e.code] = true;
  if (mode !== 'play') return;
  const p = player();
  if (e.code === 'KeyM') { const m = toggleMute(); flashSub(m ? '소리 끔' : '소리 켬'); }
  if (!p || e.repeat || paused) return;
  if (e.code === 'Space') { p.input.jump = true; e.preventDefault(); }
  if (e.code === 'KeyR') p.input.reload = true;
  const dg = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code];
  if (dg !== undefined) p.input.swap = dg;
  if (e.code === 'KeyQ') p.input.swap = p.lastWs;
});
addEventListener('wheel', e => { if (mode !== 'play') return; const p = player(); if (!p || p.dead || Math.abs(e.deltaY) < 4) return; p.input.swap = (p.ws + (e.deltaY > 0 ? 1 : 2)) % 3; }, { passive: true });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; mouse.ads = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
function lock() { if (touchUI || locked) return; try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } }
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
});
canvas.addEventListener('pointerdown', e => {
  initAudio();
  if (e.pointerType === 'touch') return;
  if (mode === 'play' && !locked) lock();
  if (e.button === 0) mouse.down = true;
  if (e.button === 2) mouse.ads = true;
});
// 이미 한 버튼을 누른 상태에서 다른 버튼을 누르면 브라우저가 pointerdown 대신 pointermove만 보냄 → 눌린 버튼(buttons)으로 직접 맞춤
// mousedown/mouseup은 버튼마다 따로 옴 (우클릭 조준 중 좌클릭 발사)
addEventListener('mousedown', e => { if (mode !== 'play') return; if (e.button === 0) mouse.down = true; if (e.button === 2) mouse.ads = true; });
addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; if (e.button === 2) mouse.ads = false; });
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch' || mode !== 'play' || paused) return;
  if (!locked && !mouse.down) return;      // 잠금이 안 되는 곳: 누른 채 끌어서 둘러보기
  look(e.movementX || 0, e.movementY || 0, SENS());
});
addEventListener('pointerup', e => { if (e.pointerType !== 'touch' && e.button === 0) mouse.down = false; if (e.pointerType !== 'touch' && e.button === 2) mouse.ads = false; });
function look(dx, dy, k) { k *= camera.fov / 74; yaw += dx * k; pitch = clamp(pitch - dy * k, -1.25, .9); }

/* 버튼: 마우스든 손가락이든 누르는 순간 발동 */
let touchFire = false, wantFire = false, runToggle = false;
const press = el => { el.classList.add('press'); clearTimeout(el._pt); el._pt = setTimeout(() => el.classList.remove('press'), 130); };
const ACT = { slotSwap: p => { p.input.swap = (p.ws + 1) % 3; }, slotDash: () => { runToggle = !runToggle; $('slotDash').classList.toggle('on', runToggle); }, slotReload: p => p.input.reload = true, slotJump: p => p.input.jump = true };
for (const id in ACT) $(id).addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation(); initAudio(); press($(id));
  const p = player(); if (p && mode === 'play' && !paused) ACT[id](p);
});

/* 터치: 왼쪽 아무 데나 누르면 그 자리에 이동 스틱, 오른쪽은 끌어서 둘러보기, 공격 버튼은 누른 채 끌면 쏘면서 둘러보기 */
const sticks = {};
const LOOK_K = () => .0056 * OPT.sens;
function touchSetup() {
  if (touchUI) return;
  touchUI = true; document.body.classList.add('touch');
  if (!$('lobby').hidden) lobbyMenu();
}
$('slotFire').addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation(); initAudio();
  touchFire = true; $('slotFire').classList.add('press'); sticks.F = { id: e.pointerId, lx: e.clientX, ly: e.clientY };
});
function stickHome() { const el = $('stickL'); el.style.left = el.style.top = el.style.bottom = ''; el.classList.remove('on'); el.querySelector('i').style.transform = ''; }
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || mode !== 'play') return;
  if (!touchUI) touchSetup();
  initAudio();
  if (e.clientX < innerWidth * .42 && !sticks.L) {
    const R = 75, x = clamp(e.clientX, R + 8, innerWidth * .42), y = clamp(e.clientY, R + 60, innerHeight - R - 8);
    sticks.L = { id: e.pointerId, ox: x, oy: y, dx: 0, dy: 0 };
    const el = $('stickL'); el.style.left = (x - R) + 'px'; el.style.top = (y - R) + 'px'; el.style.bottom = 'auto'; el.classList.add('on');
    stickMove(e);
  } else if (!sticks.R) { sticks.R = { id: e.pointerId, lx: e.clientX, ly: e.clientY }; }
});
function stickMove(e) {
  const L = sticks.L; let dx = (e.clientX - L.ox) / 60, dy = (e.clientY - L.oy) / 60; const l = Math.hypot(dx, dy);
  if (l > 1) { dx /= l; dy /= l; } if (l < .12) { dx = dy = 0; }      // 가운데 조금은 멈춤
  L.dx = dx; L.dy = dy; $('stickL').querySelector('i').style.transform = `translate(${dx * 46}px,${dy * 46}px)`;
}
addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch') return;
  if (sticks.L && sticks.L.id === e.pointerId) return stickMove(e);
  for (const k of ['R', 'F']) { const s = sticks[k]; if (s && s.id === e.pointerId) { look(e.clientX - s.lx, e.clientY - s.ly, LOOK_K()); s.lx = e.clientX; s.ly = e.clientY; } }
});
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => {
  if (e.pointerType !== 'touch') return;
  if (sticks.L && sticks.L.id === e.pointerId) { sticks.L = null; stickHome(); }
  if (sticks.R && sticks.R.id === e.pointerId) sticks.R = null;
  if (sticks.F && sticks.F.id === e.pointerId) { sticks.F = null; touchFire = false; $('slotFire').classList.remove('press'); }
});

/* 조준 보조 (터치): 조준선 근처의 보이는 적 쪽으로 시선을 살짝 끌어 주고, 자동 공격이면 겨눠졌을 때 쏜다 */
let assistT = null;
function updateAssist(p, dt) {
  assistT = null;
  if (!touchUI || !p || p.dead || mode !== 'play' || S.phase !== 'play') { $('xh').classList.remove('on'); return; }
  const lob = p.h.id === 'grenade', reach = lob ? p.h.range : Math.max(p.h.range, 6) + 2;
  let best = null, bs = 1e9;
  for (const f of S.fighters) {
    if (f.dead || f.team === p.team) continue;
    const d = Math.hypot(f.x - p.x, f.y - p.y); if (d > reach + .5) continue;
    if (f.inBush && !S.fighters.some(a => a.team === p.team && !a.dead && visibleTo(a, f))) continue;
    if (!lob && !losClear(p.x, p.y, f.x, f.y)) continue;
    let da = Math.atan2(f.y - p.y, f.x - p.x) - yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
    const cone = Math.max(.1, Math.atan2(.55, d)); if (Math.abs(da) > cone * 3) continue;
    const sc = Math.abs(da) * 4 + d * .04; if (sc < bs) { bs = sc; best = { f, d, da, cone }; }
  }
  assistT = best;
  if (best && OPT.assist) {
    yaw += best.da * Math.min(1, dt * (touchFire || sticks.L ? 6 : 3));
    if (lob) pitch += (pitchFor(p, best.d) - pitch) * Math.min(1, dt * 4);
  }
  $('xh').classList.toggle('on', !!(best && Math.abs(best.da) < best.cone * 1.2));
}
function pitchFor(p, d) { let lo = -1.25, hi = .9; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (aimDistance(p, m) < d) lo = m; else hi = m; } return (lo + hi) / 2; }
function autoFire(p) {
  if (!touchUI || !OPT.auto || !assistT || p.dead) return false;
  const t = assistT;
  if (p.h.id === 'grenade') return Math.abs(aimDistance(p) - t.d) < 1.1 && Math.abs(t.da) < .25;
  return t.d <= p.h.range + .35 && Math.abs(t.da) < t.cone * 1.2;
}

/* 보는 방향 → 판 계산의 조준점. 아래를 볼수록 가까운 땅을 짚는다 (던지기·내려찍기·화살비 거리) */
/* 위아래 각도 → 거리: 고개를 들수록 멀리, 숙일수록 가까이 (폭발광은 사거리 안에서 전부 쓰게) */
function aimDistance(p = player(), pt = pitch) {
  const max = p && p.h.lob ? p.h.rng : 10, k = clamp((pt + .8) / (.8 + .3), 0, 1);
  return .9 + (max - .9) * k * k * .35 + (max - .9) * k * .65;
}
function readPlayer(p) {
  const inp = p.input;
  let f = 0, s = 0;
  if (keys.KeyW || keys.ArrowUp) f += 1; if (keys.KeyS || keys.ArrowDown) f -= 1;
  if (keys.KeyA || keys.ArrowLeft) s -= 1; if (keys.KeyD || keys.ArrowRight) s += 1;
  if (sticks.L) { f = -sticks.L.dy; s = sticks.L.dx; }
  const cf = Math.cos(yaw), sf = Math.sin(yaw);
  let mx = cf * f - sf * s, my = sf * f + cf * s; const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
  inp.mx = mx; inp.my = my;
  const d = aimDistance(); inp.ax = p.x + cf * d; inp.ay = p.y + sf * d;
  inp.fire = wantFire = mouse.down || touchFire || autoFire(p);
  inp.ads = mouse.ads && !p.dead;
  p.slope = Math.tan(pitch);
  inp.sprint = !!(keys.ShiftLeft || keys.ShiftRight || runToggle);
}

/* ---------- 조준 표시: 폭발광은 떨어질 자리 원 ---------- */
const aimDot = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .5, depthWrite: false, toneMapped: false }));
aimDot.rotation.x = -Math.PI / 2; aimDot.renderOrder = 3; scene.add(aimDot);
const ARC_N = 22, arcPts = new THREE.InstancedMesh(new THREE.BoxGeometry(.05, .05, .05), new THREE.MeshBasicMaterial({ color: '#ffe36a', toneMapped: false, transparent: true, opacity: .85 }), ARC_N);
arcPts.frustumCulled = false; scene.add(arcPts); const arcM = new THREE.Matrix4();
function updateAim(p) {
  aimDot.visible = false; arcPts.visible = false;
  if (mode !== 'play' || !p || p.dead || !p.h.lob) return;
  // 폭발광: 보는 방향·각도대로 떨어질 자리 원 + 날아갈 포물선
  const d = clamp(aimDistance(p), 2, p.h.rng), a = yaw, tx = p.x + Math.cos(a) * d, ty = p.y + Math.sin(a) * d;
  const ready = p.atkCd <= 0;
  aimDot.visible = true; aimDot.position.set(tx, .05, ty); aimDot.scale.setScalar(p.h.id === 'pop' ? 1.4 : 1.6);
  aimDot.material.color.set(ready ? '#ffe36a' : '#ffffff'); aimDot.material.opacity = ready ? .85 : .35;
  // 손(오른쪽 아래)에서 출발하는 점선 포물선: 가까운 점은 작게, 너무 가까운 점은 생략
  arcPts.visible = true; const h = 1.3 + d * .2, rx = -Math.sin(a) * .28, ry = Math.cos(a) * .28;
  const sx = p.x + Math.cos(a) * .3 + rx, sy = p.y + Math.sin(a) * .3 + ry, sz = .75 + p.z, t0 = (S.t * 1.2) % (1 / ARC_N);
  const ex = camera.position.x, ey = camera.position.y, ez = camera.position.z;
  for (let i = 0; i < ARC_N; i++) {
    const k = i / ARC_N + t0, px = sx + (tx - sx) * k, pz = sy + (ty - sy) * k, py = sz + (.05 - sz) * k + Math.sin(k * Math.PI) * h;
    const dist = Math.hypot(px - ex, py - ey, pz - ez), sc = dist < .9 ? 0 : clamp((dist - .9) * .9, .25, 1.6) * (1 + .35 * Math.sin(k * 30 - S.t * 8));
    arcM.makeScale(sc, sc, sc).setPosition(px, py, pz); arcPts.setMatrixAt(i, arcM);
  }
  arcPts.instanceMatrix.needsUpdate = true; arcPts.material.opacity = ready ? .9 : .3;
}

/* ---------- 1인칭 손과 무기 ---------- */
const vm = new THREE.Group(); vm.scale.setScalar(.72); camera.add(vm); scene.add(camera);
let vmHero = null; const vmParts = {}; const UPV = new THREE.Vector3(0, 1, 0);
function buildViewModel(p) {
  vm.clear(); vmHero = p.hero;
  const B = new THREE.BoxGeometry(1, 1, 1); let nOrd = 0;
  const SK3 = { gold: ['#5a3f0a', '#d4a520', '#f2cf5a'], neon: ['#141a2a', '#ff4fd8', '#7ff0ff'], camo: ['#2f3a22', '#5b6b3a', '#8a7a4a'], lava: ['#1c1210', '#ff5a1a', '#ffc23a'], frost: ['#3a5068', '#9fc4e0', '#e8f6ff'], candy: ['#7a2a5a', '#ff8ac8', '#8af0d0'] }[PG.skinOf(p.hero)];
  const skC = c => !SK3 || !/^#/.test(c) ? c : ({ '#16181c': SK3[0], '#2a2e35': SK3[0], '#3d434d': SK3[1], '#5a626f': SK3[2] })[c.toLowerCase()] || (/^#(8a5a2b|a88a5c|5e6b3a|b06a2b|2f3a2f|4a4f5a)/i.test(c) ? SK3[1] : c);
  const M = (c, o = {}) => new THREE.MeshLambertMaterial(Object.assign({ color: skC(c), emissive: skC(c), emissiveIntensity: .35, transparent: true, depthTest: false, depthWrite: false }, o));      // 빛을 받아 면마다 밝기가 달라 모양이 보임
  const box = (parent, m, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) => { const b = new THREE.Mesh(B, m); b.scale.set(sx, sy, sz); b.position.set(x, y, z); b.rotation.set(rx, ry, rz); b.renderOrder = 1000; nOrd++; parent.add(b); return b; };      // 같은 순서값이면 먼 부품부터 그려짐
  const tc = TEAM_COLORS[p.team], skin = M(tc);
  const hand = new THREE.Group(); vm.add(hand); vmParts.hand = hand;
  hand.position.set(.15, -.16, -.52); vmParts.home = hand.position.clone();
  const SC = .5, w = new THREE.Group(); hand.add(w); vmParts.w = w; w.scale.setScalar(SC);
  const A = p.h.art || {}, mdl = p.h.model;
  const dk = M('#2a2e35'), md = M(A.rc || (mdl === 'laser' ? '#d9dde6' : mdl === 'rpg' ? '#4c5a3a' : mdl === 'flame' ? '#5a2a2a' : mdl === 'coil' ? '#2f3a46' : '#3d434d')), lt = M('#5a626f'), blk = M('#16181c');
  const wood = M(A.wood || '#8a5a2b'), stockM = M(A.wood || A.sc || '#2a2e35'), handM = M(A.wood && (A.hand === 'wood' || A.hand === 'pumpw') ? A.wood : A.hc || '#2a2e35');
  let tipZ = -.5, mag = null, sightY = .07;
  const magBox = (y, z) => A.mag === 'drum' ? box(w, dk, .05, .16, .16, 0, y - .04, z) : A.mag === 'box' ? box(w, dk, .07, .12, .14, 0, y, z) : A.mag === 'short' ? box(w, dk, .045, .08, .07, 0, y + .03, z) : box(w, dk, .05, .17, .08, 0, y, z, A.mag === 'curved' ? .25 : 0, 0, 0);
  const optic = (z, y = .07) => {
    if (A.opt === 'dot') { box(w, blk, .04, .04, .07, 0, y, z); box(w, M('#ff4d4d', { emissiveIntensity: 1.2 }), .012, .012, .005, 0, y + .005, z + .036); }
    else if (A.opt === 'holo') { box(w, blk, .05, .05, .07, 0, y + .005, z); box(w, M('#3fe0c5', { opacity: .5, emissiveIntensity: 1 }), .036, .03, .004, 0, y + .01, z + .03); }
    else if (A.opt === 'carry') box(w, blk, .03, .05, .26, 0, y, z);
    else box(w, blk, .025, .045, .05, 0, y, z);
  };
  if (mdl === 'pistol') {
    box(w, M(A.slc || '#3d434d'), .06, .07, A.rev ? .2 : .3, 0, 0, -.12); box(w, M(A.fc || '#2a2e35'), .055, .15, .07, 0, -.1, .02, -.25, 0, 0);
    if (A.rev) box(w, lt, .07, .07, .08, 0, -.01, -.05); if (A.supp) box(w, blk, .05, .05, .2, 0, 0, -.36); if (A.ext) mag = box(w, dk, .045, .12, .05, 0, -.22, .05);
    if (A.dot) optic(-.06, .055); tipZ = A.supp ? -.46 : -.28; sightY = .05;
    if (A.special === 'akimbo') { const g2 = M('#c9a04a'); box(w, g2, .06, .07, .3, -.62, -.02, -.12); box(w, M('#2a2e35'), .055, .15, .07, -.62, -.12, .02, -.25, 0, 0); }
  } else if (['knife', 'machete', 'katana', 'axe', 'hammer', 'baton'].includes(mdl)) {      // 냉병기: 손잡이를 쥐고 날이 앞(-z)으로
    const steel = M('#dfe6f0', { emissiveIntensity: .6 }), grip = M(mdl === 'katana' ? '#1d1d24' : mdl === 'axe' ? '#8a3a2a' : '#2b2f36');
    if (mdl === 'knife') { box(w, grip, .05, .06, .2, 0, 0, .02); box(w, dk, .03, .1, .03, 0, 0, -.09); box(w, steel, .018, .07, .38, 0, .01, -.29); tipZ = -.48; }
    else if (mdl === 'machete') { box(w, grip, .05, .06, .2, 0, 0, .02); box(w, dk, .03, .1, .03, 0, 0, -.09); box(w, steel, .018, .12, .62, 0, .025, -.42); tipZ = -.72; }
    else if (mdl === 'katana') { box(w, grip, .05, .05, .32, 0, 0, .06); box(w, M('#c9a04a'), .12, .12, .02, 0, 0, -.11); box(w, steel, .016, .055, 1.05, 0, .03, -.64, .05, 0, 0); box(w, M('#b03030'), .052, .02, .3, 0, -.02, .06); tipZ = -1.15; }
    else if (mdl === 'axe') { box(w, grip, .05, .05, .9, 0, 0, -.25); box(w, M('#c03030'), .03, .32, .2, 0, .1, -.64); box(w, steel, .032, .34, .04, 0, .1, -.75); tipZ = -.8; }
    else if (mdl === 'hammer') { box(w, M('#3a3f48'), .055, .055, .9, 0, 0, -.25); box(w, M('#4a505c'), .22, .24, .36, 0, .04, -.72); box(w, M('#ffd54a', { emissiveIntensity: .8 }), .23, .08, .18, 0, .04, -.72); tipZ = -.9; }
    else { box(w, grip, .05, .06, .24, 0, 0, .02); box(w, M('#2a3340'), .05, .05, .55, 0, 0, -.38); const g2 = M('#3fe0c5', { emissiveIntensity: 1.5 }); for (let i = 0; i < 3; i++) box(w, g2, .06, .06, .02, 0, 0, -.2 - i * .14); box(w, g2, .07, .07, .07, 0, 0, -.68); tipZ = -.7; }
    sightY = .05;
  } else if (mdl === 'rpg') {
    box(w, md, .13, .13, 1.1, 0, .02, -.2); box(w, M('#c9a04a'), .1, .1, .16, 0, .02, -.83); box(w, M('#8a8f6a'), .07, .07, .1, 0, .02, -.95);
    box(w, blk, .03, .1, .05, 0, -.09, .02, -.3, 0, 0); box(w, blk, .03, .1, .05, 0, -.09, -.18, -.3, 0, 0); box(w, blk, .04, .05, .1, .07, .1, -.05); tipZ = -1; sightY = .12;
  } else if (mdl === 'crossbow') {
    box(w, wood, .07, .09, .5, 0, 0, -.05); box(w, lt, .5, .03, .04, 0, .01, -.4); box(w, M('#e9e2cc'), .44, .008, .008, 0, .01, -.3);
    box(w, M('#c9a04a'), .015, .015, .4, 0, .05, -.35); box(w, blk, .03, .1, .05, 0, -.09, .04, -.3, 0, 0); optic(-.05); tipZ = -.6;
  } else if (mdl === 'gl') {
    box(w, md, .07, .09, .3, 0, 0, .05); box(w, dk, .16, .16, .16, 0, -.01, -.15); box(w, M('#4c5a3a'), .1, .1, .34, 0, .01, -.4);
    box(w, blk, .03, .1, .05, 0, -.09, .06, -.3, 0, 0); box(w, stockM, .06, .1, .2, 0, -.03, .28); tipZ = -.6; sightY = .09;
  } else if (mdl === 'flame') {
    box(w, md, .08, .1, .36, 0, 0, -.05); box(w, dk, .04, .04, .3, 0, .01, -.38); box(w, blk, .07, .07, .06, 0, .01, -.56);
    mag = box(w, M(A.tank || '#c0303a'), .1, .1, .26, 0, -.11, -.08); box(w, blk, .03, .1, .05, 0, -.09, .08, -.3, 0, 0); tipZ = -.6;
  } else if (mdl === 'coil' || mdl === 'laser') {
    box(w, md, .08, .1, .42, 0, 0, -.08); box(w, blk, .03, .03, .34, 0, .01, -.42);
    const g = M(mdl === 'coil' ? '#3fe0c5' : '#b77cff', { emissiveIntensity: 1.4 });
    if (mdl === 'coil') for (let i = 0; i < 4; i++) box(w, g, .1, .1, .02, 0, .01, -.32 - i * .06); else box(w, g, .02, .03, .3, .045, 0, -.1);
    box(w, blk, .03, .1, .05, 0, -.09, .04, -.3, 0, 0); box(w, stockM, .06, .1, .2, 0, -.03, .22); optic(-.04); tipZ = -.62;
  } else if (mdl === 'smg') {
    box(w, md, .065, .09, .3, 0, 0, -.08); box(w, handM, .06, .07, .1, 0, -.005, -.27); box(w, blk, .03, .03, .12, 0, .01, -.36);
    mag = magBox(-.15, -.1); box(w, blk, .03, .1, .05, 0, -.09, .04, -.3, 0, 0); if (A.stock !== 'wire') box(w, stockM, .05, .08, .16, 0, -.02, .16); else box(w, lt, .02, .02, .2, 0, .02, .16);
    if (A.mz === 'supp') box(w, blk, .05, .05, .2, 0, .01, -.5); optic(-.02, .065); tipZ = A.mz === 'supp' ? -.6 : -.42; sightY = .065;
  } else if (mdl === 'shotgun') {
    box(w, md, .075, .1, .3, 0, 0, -.02); box(w, blk, .045, .045, .62, 0, .025, -.45); box(w, dk, .04, .04, .5, 0, A.twin ? .07 : -.025, -.4);
    mag = A.mag === 'box' ? magBox(-.12, -.08) : box(w, handM, .075, .065, .16, 0, -.03, -.42); box(w, stockM, .065, .11, .24, 0, -.04, .22, .12, 0, 0); box(w, blk, .03, .1, .05, 0, -.09, .06, -.3, 0, 0);
    if (A.opt === 'dot' || A.opt === 'holo') optic(-.05); tipZ = -.76; sightY = .06;
  } else if (mdl === 'sniper') {
    box(w, md, .065, .09, .36, 0, 0, -.05); box(w, handM, .06, .07, .2, 0, -.005, -.3); box(w, blk, .032, .032, .6, 0, .015, -.5); box(w, dk, .045, .045, .1, 0, .015, -.82);
    box(w, blk, .05, .05, .26, 0, .09, -.06); box(w, lt, .056, .056, .03, 0, .09, -.2); box(w, lt, .056, .056, .03, 0, .09, .08);
    mag = magBox(-.08, -.05); box(w, stockM, .07, .12, .26, 0, -.03, .24); box(w, lt, .015, .015, .07, .05, .03, .06, 0, 0, 1.1);
    if (A.stripe) box(w, M(A.stripe, { emissiveIntensity: 1 }), .068, .01, .3, 0, -.03, -.05); tipZ = -.88; sightY = .09;
  } else {      // 돌격소총·기관총
    const lmg = mdl === 'lmg';
    box(w, md, lmg ? .08 : .07, lmg ? .12 : .1, .42, 0, 0, -.1); box(w, handM, .065, lmg ? .09 : .075, .22, 0, -.005, -.4); box(w, blk, lmg ? .04 : .03, lmg ? .04 : .03, .22, 0, .01, -.6);
    mag = magBox(-.12, -.12); if (A.stock !== 'none') box(w, stockM, .06, .1, .2, 0, -.03, .2); box(w, blk, .03, .11, .05, 0, -.09, .02, -.3, 0, 0);
    if (A.mz === 'supp') box(w, blk, .05, .05, .22, 0, .01, -.78); if (A.mz === 'brake') box(w, dk, .05, .05, .06, 0, .01, -.72);
    if (A.opt === 'scope') { box(w, blk, .05, .05, .22, 0, .09, -.08); box(w, lt, .056, .056, .03, 0, .09, -.2); } else optic(-.04);
    if (A.handle) box(w, blk, .03, .06, .12, 0, .08, -.2); if (A.vgrip) box(w, blk, .03, .1, .04, 0, -.08, -.4);
    if (A.stripe) box(w, M(A.stripe, { emissiveIntensity: 1 }), .072, .01, .3, 0, -.04, -.1);
    tipZ = A.mz === 'supp' ? -.9 : -.72;
  }
  // 스틱맨 팔: 화면 아래 바깥(어깨)에서 총 쥔 손까지 팀 색 막대로 이어짐
  const armM = new THREE.MeshBasicMaterial({ color: tc, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const ball = new THREE.SphereGeometry(1, 14, 10), stick = new THREE.CylinderGeometry(1, 1, 1, 10);
  vmParts.arms = [[new THREE.Vector3(0, -.11, .04), new THREE.Vector3(.34, -.62, -.05)], [new THREE.Vector3(0, -.05, -.33), new THREE.Vector3(-.16, -.66, -.12)]].map(([grip, sh]) => {
    const a = new THREE.Mesh(stick, armM); a.renderOrder = 999; vm.add(a);
    const hb = new THREE.Mesh(ball, armM); hb.renderOrder = 999; hb.scale.setScalar(.028); vm.add(hb);
    return { a, hb, grip, sh };
  });
  vmParts.mag = mag; vmParts.magY = mag ? mag.position.y : 0; vmParts.tipZ = tipZ * SC; vmParts.sightY = sightY * SC;
}
let vmRun = 0, vmAds = 0, vmRec = 0, vmPhase = 0, vmLastSwing = -9, camKick = 0, camRoll = 0, vmSide = 1, vmFrom = 1, vmLastT = -9, trailDir = 1;
/* 카메라 앞에 그리는 휘두르기 잔상 (부채꼴 띠) */
const trailMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const trail = new THREE.Mesh(new THREE.RingGeometry(.42, .62, 40, 1, 0, 2.6), trailMat); trail.renderOrder = 999; camera.add(trail);
let trailT = 0, trailSpin = 0;
const flashMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false });
const muzzle = new THREE.Mesh(new THREE.CircleGeometry(.09, 6), flashMat); muzzle.renderOrder = 1001; camera.add(muzzle);
let muzzleT = 0;
function vmFire(p, k) {
  if (k === 'slash' || k === 'spin') {
    // 기사 연속 베기: 오른쪽→왼쪽, 다음은 왼쪽→오른쪽 (1.2초 쉬면 다시 오른쪽에서 시작)
    if (k === 'slash') { if (S.t - vmLastT > 1.2) vmSide = 1; vmFrom = vmSide; vmSide = -vmSide; vmLastT = S.t; }
    trailT = .16; trailSpin = k === 'spin' ? 1 : 0; trailMat.color.set(p.aw.t > 0 ? '#ffd34a' : '#dfe9ff');
    trailDir = vmFrom; trail.position.set(0, -.04, -.7); trail.scale.set(vmFrom, 1, 1); trail.rotation.set(0, 0, k === 'spin' ? 0 : vmFrom > 0 ? -.5 : .5);
    camRoll = k === 'spin' ? 0 : .05 * vmFrom; camKick = .015;
  } else if (k === 'cast') { muzzleT = .1; flashMat.color.set('#ff5a6a'); muzzle.position.set(.13, .1, -.75); camKick = .012; }
  else if (k === 'draw') { muzzleT = .06; flashMat.color.set('#fff2c0'); muzzle.position.set(-.06, -.12, -.8); camKick = .03; }
  else if (k === 'throw') { camKick = -.01; camRoll = -.03; }
  else if (k === 'gun') {
    const g = p.h.gun || NOGUN, big = g.rec >= 1.2, mdl = p.h.model;
    vmRec = g.rec; muzzleT = big ? .09 : .05; flashMat.color.set(p.hero === 'freeze' ? '#bfe8ff' : p.hero === 'blood' ? '#ff3048' : p.hero === 'gravity' ? '#9c7bff' : mdl === 'coil' ? '#7ff0e0' : mdl === 'laser' ? '#d6a8ff' : mdl === 'flame' ? '#ff8a2a' : '#ffd27a'); if (p.h.quiet) muzzleT = .02;
    const H = vmParts.home; muzzle.position.set(H.x * (1 - vmAds), H.y + .02 + (-vmParts.sightY - .035 - H.y) * vmAds, H.z + vmParts.tipZ);
    camKick = (big ? .05 : .016) * (p.ads ? .7 : 1); camRoll += (Math.random() - .5) * .02 * g.rec; pitch = clamp(pitch + g.kick * (p.ads ? .6 : 1), -1.25, .9);
    if (big) { fx.addShake(.05 * g.rec); fovKick = Math.max(fovKick, 1.5 * g.rec); }
    xhPop = Math.min(14, xhPop + 1.5 + g.rec * 2);
  }
}
function updateViewModel(p, dt) {
  vm.visible = mode === 'play' && p && !p.dead;
  trail.visible = muzzle.visible = vm.visible;
  if (!vm.visible) return;
  if (vmHero !== p.hero) buildViewModel(p);
  if (p.swingT !== vmLastSwing) { vmLastSwing = p.swingT; vmFire(p, p.swingKind); }
  const h = vmParts.hand, home = vmParts.home, w = vmParts.w, mv = Math.min(1, p.moving || 0);
  vmPhase += dt * 9 * mv;
  h.position.set(home.x + Math.cos(vmPhase) * .02 * mv, home.y + Math.abs(Math.sin(vmPhase)) * .025 * mv, home.z);
  h.rotation.set(0, 0, 0); h.scale.setScalar(1);
  const ts = S.t - p.swingT, k = p.swingKind, ease = t => 1 - (1 - t) ** 3, back = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  // 총: 쏘면 뒤로 튀고(반동), 재장전하면 총을 기울이고 탄창을 뺐다 끼움, 조준하면 가운데로
  const g = p.h.gun || NOGUN, rt = p.reloadT > 0 ? 1 - p.reloadT / g.reload : -1;
  vmAds += ((p.ads && rt < 0 ? 1 : 0) - vmAds) * Math.min(1, dt * 14);
  h.position.x += (0 - home.x) * vmAds; h.position.y += (-vmParts.sightY - .035 - home.y) * vmAds; h.position.z += .08 * vmAds;
  h.position.z += .1 * vmRec; h.position.y -= .012 * vmRec; h.rotation.x = .2 * vmRec; vmRec *= Math.exp(-dt * (g.scope ? 7 : 16));
  if (rt >= 0) {
    const k = Math.sin(Math.min(1, rt * 1.15) * Math.PI);
    h.rotation.x -= .45 * k; h.rotation.z = .5 * k; h.position.y -= .06 * k;
    if (vmParts.mag) { const out = rt < .5 ? clamp(rt / .25, 0, 1) : clamp((.8 - rt) / .25, 0, 1); vmParts.mag.position.y = vmParts.magY - .3 * out; vmParts.mag.visible = !(rt > .35 && rt < .55); }
  } else if (vmParts.mag) { vmParts.mag.position.y = vmParts.magY; vmParts.mag.visible = true; }
  if (k === 'throw' && ts >= 0 && ts < .45) { const q = Math.sin(ts / .45 * Math.PI); h.position.y -= .25 * q; h.rotation.x -= .6 * q; }
  vm.visible = vm.visible && !(g.scope && vmAds > .8);
  if (k === 'slash' && ts >= 0 && ts < .3) { const q = ts / .3, sw = Math.sin(q * Math.PI); h.rotation.y += vmFrom * (1.1 - 2.2 * ease(q)); h.rotation.x -= .7 * sw; h.rotation.z += .4 * sw * vmFrom; h.position.x -= .1 * sw * vmFrom; h.position.z -= .12 * sw; }
  { const ds = S.t - p.swapT; if (ds >= 0 && ds < .3) { const q = 1 - ease(ds / .3); h.position.y -= .32 * q; h.rotation.x -= .8 * q; } }
  if (p.dash) h.position.y -= .07;
  vmRun += ((p.sprint ? 1 : 0) - vmRun) * Math.min(1, dt * 10);      // 달리면 총을 내리고 비스듬히
  if (vmRun > .01) { h.position.y -= .09 * vmRun; h.position.x -= .04 * vmRun; h.rotation.y += .6 * vmRun; h.rotation.x -= .25 * vmRun; h.position.y += Math.sin(vmPhase * 1.3) * .015 * vmRun; }
  if (vmParts.arms) {
    h.updateMatrix(); w.updateMatrix();
    for (const A of vmParts.arms) {
      const q = A.grip.clone().applyMatrix4(w.matrix).applyMatrix4(h.matrix), d = q.clone().sub(A.sh), L = d.length();
      A.hb.position.copy(q); A.a.position.copy(A.sh).addScaledVector(d, .5);
      A.a.quaternion.setFromUnitVectors(UPV, d.divideScalar(L)); A.a.scale.set(.018, L, .018);
    }
  }
  // 잔상·총구 빛
  trailT -= dt; muzzleT -= dt;
  trailMat.opacity = Math.max(0, trailT / .16) * .45;
  if (trailT > 0) { if (trailSpin) trail.rotation.z += dt * 30; else trail.rotation.z += dt * 10 * trailDir; trail.scale.setScalar(1 + (.16 - trailT) * 1.5); }
  flashMat.opacity = Math.max(0, muzzleT / .1); muzzle.scale.setScalar(1 + (.1 - muzzleT) * 8); muzzle.rotation.z += dt * 20;
  camKick *= Math.exp(-dt * 14); camRoll *= Math.exp(-dt * 10);
}

/* ---------- 조준점·피격 방향·미니맵 ---------- */
function hitMarker(cls) { const el = $('xh'); el.className = ''; void el.offsetWidth; el.className = cls; }
function dmgDir(by) {
  const me = player(); if (!me || !by || by === me) return;
  const a = Math.atan2(by.y - me.y, by.x - me.x) - yaw;      // 0 = 정면
  const el = document.createElement('div'); el.style.transform = `rotate(${a * 180 / Math.PI}deg)`; $('dmgdir').appendChild(el); setTimeout(() => el.remove(), 1000);
}
let miniBase = null;
function setupMinimap() {
  const W = S.cols, R = S.rows, k = Math.floor(200 / Math.max(W, R)) || 2, c = $('mini'); c.width = W * k; c.height = R * k; c.style.height = (200 * R / W) + 'px'; c.dataset.k = k;
  const g = c.getContext('2d'), th = S.map.th;
  const col = { '#': th.wt, 'g': th.b1, 'w': th.wa, 'i': '#cfe6f5', 'h': '#5dff8a', 'p': '#7fe9ff', 'v': '#ff6a1a' };
  for (let r = 0; r < R; r++) for (let x = 0; x < W; x++) { g.fillStyle = col[S.grid[r][x]] || ((x + r) % 2 ? th.f1 : th.f2); g.fillRect(x * k, r * k, k, k); }
  miniBase = g.getImageData(0, 0, c.width, c.height);
}
function updateMinimap() {
  const me = player(); if (!me || mode !== 'play' || !miniBase) return;
  const c = $('mini'), g = c.getContext('2d'), k = +c.dataset.k; g.putImageData(miniBase, 0, 0);
  for (const f of S.fighters) {
    if (f.dead || f === me) continue;
    const ally = f.team === me.team;
    if (!ally && !(S.fighters.some(a => a.team === me.team && !a.dead && visibleTo(a, f) && dist(a, f) < 12 && losClear(a.x, a.y, f.x, f.y)))) continue;
    g.fillStyle = ally ? '#4d9dff' : '#ff4d4d'; g.strokeStyle = '#000'; g.lineWidth = 1;
    g.beginPath(); g.arc(f.x * k, f.y * k, k * 1.1, 0, 7); g.fill(); g.stroke();
  }
  // 나: 노란 화살표 + 보는 방향
  g.save(); g.translate(me.x * k, me.y * k); g.rotate(yaw);
  g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, k * 12, -.65, .65); g.fill();
  g.fillStyle = '#ffe36a'; g.strokeStyle = '#000'; g.beginPath(); g.moveTo(k * 2, 0); g.lineTo(-k * 1.3, -k * 1.3); g.lineTo(-k * .6, 0); g.lineTo(-k * 1.3, k * 1.3); g.closePath(); g.fill(); g.stroke();
  g.restore();
  document.body.classList.toggle('unlocked', !locked && !touchUI && !paused && S.phase !== 'end' && !auto);
}

/* ---------- HUD ---------- */
function setupHud() {
  const p = player();
  $('hud').hidden = false; $('lobby').hidden = true; $('result').hidden = true;

  if (!p) return;
  $('meName').textContent = p.h.name; $('portrait').innerHTML = gunSvg(p.h, 64, 30); kitHud(p);
  for (const k in slotState) delete slotState[k];
}
const slotState = {};
/* 무기 칸 표시 (1 일반 · 2 특수 · 3 냉병기) */
function kitHud(p) {
  $('kit').innerHTML = p.kit.map((id, i) => `<div class="ks${i === p.ws ? ' on' : ''}"><i>${i + 1}</i>${gunSvg(HEROES[id], 74, 30)}</div>`).join('');
  $('meName').textContent = p.h.name; $('portrait').innerHTML = gunSvg(p.h, 64, 30);
  $('slotSwap').querySelector('.sv').innerHTML = gunSvg(HEROES[p.kit[(p.ws + 1) % 3]], 52, 22);
}
function setCd(id, left, total) {
  const el = $(id); const p = clamp(left / total, 0, 1) * 100;
  el.querySelector('.cd').style.setProperty('--p', p + '%'); el.querySelector('.cd').textContent = left > 0 ? (left >= 1 ? Math.ceil(left) : left.toFixed(1)) : '';
  const ready = left <= 0; if (ready && slotState[id] === false) { el.classList.remove('ready'); void el.offsetWidth; el.classList.add('ready'); if (id === 'slotUlt') sfx('click'); }
  if (slotState[id] !== ready) el.classList.toggle('cool', !ready);
  slotState[id] = ready;
  if (id === 'slotUlt') el.style.setProperty('--q', (100 - p) + '%');
}
let lastScore = [0, 0];
function updateHud() {
  const p = player();
  const t = Math.max(0, Math.ceil(S.timeLeft)); $('time').textContent = S.mode.time ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : `${S.round}판`;
  $('time').classList.toggle('ot', S.overtime);
  for (const i of [0, 1]) if (S.score[i] !== lastScore[i]) { $('s' + i).textContent = S.score[i]; const el = $('s' + i); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  lastScore = S.score.slice();
  if (!p) return;
  $('meHp').style.width = (p.hp / p.mhp * 100) + '%'; $('meHpT').textContent = Math.ceil(p.hp);
  { const g = p.h.gun || NOGUN, inf = B(p, 'rapid') || !p.h.gun, el = $('ammo'); el.classList.toggle('melee', !p.h.gun);
    $('ammoN').textContent = !p.h.gun ? '' : inf ? '∞' : p.ammo; $('ammoM').textContent = p.h.gun ? '/ ' + g.mag : '';
    $('ammoR').textContent = p.reloadT > 0 ? (g.heat ? '과열 · 식는 중' : '재장전 중') : (!touchUI && p.ammo <= g.mag * .25 && !inf ? 'R 재장전' : '');
    el.classList.toggle('low', !inf && p.ammo <= g.mag * .25); el.classList.toggle('rel', p.reloadT > 0);
    setCd('slotReload', p.reloadT, g.reload); }
  // 아플 때 화면 가장자리 붉게
  const low = p.dead ? 0 : 1 - p.hp / p.mhp;
  $('vignette').style.boxShadow = `inset 0 0 ${120 + low * 120}px ${low > .6 ? 30 + Math.sin(performance.now() / 150) * 10 : 0}px rgba(255,0,0,${Math.max(0, low - .4) * .9 + hurtFlash})`;
  hurtFlash = Math.max(0, hurtFlash - .03);
  if (p.dead && S.mode.respawn && S.phase === 'play') $('sub').textContent = `${Math.ceil(p.respawnT)}초 뒤 부활`;
  else if ($('sub').dataset.lock !== '1') $('sub').textContent = '';
}
let hurtFlash = 0, centerT = 0;
function big(text, t = 1.2, color = '#fff') { const el = $('center'); el.textContent = text; el.style.color = color; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); centerT = t; }
function flashSub(text, t = 1.2) { const el = $('sub'); el.textContent = text; el.dataset.lock = '1'; clearTimeout(flashSub.h); flashSub.h = setTimeout(() => { el.dataset.lock = ''; el.textContent = ''; }, t * 1000); }
function feed(a, b, how) {
  const el = document.createElement('div');
  const nm = f => `<span class="${f.team ? 'r' : 'b'}">${f.isPlayer ? esc(myName()) : f.name}</span>`;
  el.innerHTML = a ? `${nm(a)}<span class="x">${how || '⚔'}</span>${nm(b)}` : `<span class="x">☠</span>${nm(b)}`;
  $('feed').prepend(el); setTimeout(() => el.remove(), 4200);
  while ($('feed').children.length > 5) $('feed').lastChild.remove();
}

/* ---------- 사건 → 이펙트·소리 ---------- */
const tmpV = new THREE.Vector3();
function nearK(x, y) { const p = player(), c = p && !p.dead ? p : { x: camLook.x, y: camLook.z }; return clamp(1.15 - Math.hypot(x - c.x, y - c.y) / 14, 0, 1); }
function shakeAt(x, y, k) { fx.addShake(k * nearK(x, y)); }
const KIND_COLOR = { ice: '#9fdcff', nail: '#e0e4ec', shock: '#3fe0c5', bloodarrow: '#ff3048', grav: '#b49cff', disc: '#ff8a2a', seek: '#ff9a4a', bullet: '#ffe2a0', pierce: '#9fe8ff', slash: '#ffffff', bolt: '#b48cff', orb: '#c9a8ff', arrow: '#ffe7b0', fire: '#ff7a1a', boom: '#ffb347', hook: '#c8ccd8', sticky: '#7cff6a', circle: '#b48cff', spin: '#ffffff', slam: '#ffe7b0', skysword: '#9fc8ff' };
function onEvents() {
  const me = player();
  for (const e of S.ev) {
    switch (e.type) {
      case 'shot': {
        const s = e.s, ch = e.f === me && fps() ? null : chars.get(e.f.id), k = nearK(s.x, s.y);
        if (s.kind === 'bolt' || s.kind === 'orb') { sfx('bolt', k); const p = ch ? tipWorld(ch, tmpV) : tmpV.set(s.x, .8, s.y); fx.burst(p.x, p.y, p.z, { n: 4, color: '#c9a8ff', glow: true, speed: 2, up: 1, life: .25, size: .07, g: 0 }); fx.flash(p.x, p.y, p.z, '#a070ff', 3, .12, 4); }
        else if (s.kind === 'arrow' || s.kind === 'firearrow') sfx('arrow', k);
        else if (s.kind === 'hook') sfx('hook', k);
        else if (s.lob || s.kind === 'sticky') sfx('throw', k);
        break;
      }
      case 'gun': {
        const f = e.f, k = f === me ? 1 : nearK(f.x, f.y);
        { const m = f.h.model, own = { disc: 'disc', gravity: 'grav', seeker: 'seek', freeze: 'frost', nail: 'nail', shock: 'shock', blood: 'arrow' }[f.hero]; if (own) sfx(own, k); else sfx(f.h.quiet ? 'quiet' : { rifle: 'rifle', smg: 'smg', shotgun: 'shotgun', sniper: 'sniper', lmg: 'lmg', pistol: 'pistol', crossbow: 'arrow', gl: 'gl', coil: 'zap', flame: 'flame', rpg: 'rocket', laser: 'laser' }[m] || 'rifle', k); }
        if (f === me && fps() && !f.h.quiet) {      // 총구 섬광: 주변 벽·바닥이 잠깐 밝아짐
          const g = f.h.gun || NOGUN, cp = camera.position; fx.flash(cp.x + Math.cos(yaw) * .9, cp.y - .1, cp.z + Math.sin(yaw) * .9, MUZ_COL[f.h.model] || '#ffc860', 1.6 + (g.rec || 1) * .8, .05, 4.5);
          sfx('thump', .6 + Math.min(.6, (g.rec || 1) * .3));
        }
        if (!(f === me && fps()) && !f.h.quiet) { const ch = chars.get(f.id); if (ch) { const q = tipWorld(ch, tmpV); fx.flash(q.x, q.y, q.z, MUZ_COL[f.h.model] || '#ffc860', 2.2, .06, 3.5); fx.burst(q.x, q.y, q.z, { n: 2, color: '#ffd27a', glow: true, speed: 1.5, up: .3, life: .08, size: .06, g: 0 }); } }
        break;
      }
      case 'reload': if (e.f === me) sfx('reload'); break;
      case 'reloaded': if (e.f === me) sfx('reloaded'); break;
      case 'shotEnd': {
        const s = e.s;
        if (e.wall && s.h0 !== undefined) bulletHole(s);
        if (e.wall && (s.kind === 'bullet' || s.kind === 'pierce')) { fx.burst(s.x, s.hy || .8, s.y, { n: 3, color: S.map.th.wt, speed: 2, up: 1.5, life: .35, size: .05 }); fx.burst(s.x, s.hy || .8, s.y, { n: 2, color: '#ffe2a0', glow: true, speed: 2.5, up: .5, life: .1, size: .04, g: 0 }); }
        else if (e.wall) { fx.burst(s.x, .55, s.y, { n: 5, color: S.map.th.wt, speed: 2.5, up: 2, life: .5, size: .07 }); fx.burst(s.x, .55, s.y, { n: 3, color: KIND_COLOR[s.kind] || '#fff', glow: true, speed: 2, up: 1, life: .2, size: .06 }); }
        if (e.fizzle && (s.kind === 'bolt' || s.kind === 'orb')) fx.burst(s.x, .55, s.y, { n: 6, color: '#b48cff', glow: true, speed: 1.5, up: .5, life: .3, size: .06, g: 0 });
        break;
      }
      case 'hit': {
        const f = e.f, col = KIND_COLOR[e.kind] || '#fff', y = (e.head ? .95 : .55) + f.z;
        const hd = e.dir ?? (e.by ? Math.atan2(f.y - e.by.y, f.x - e.by.x) : Math.random() * 6.28);
        { const ch = chars.get(f.id); if (ch && f !== me) { ch.flinch = Math.min(1, (ch.flinch || 0) * .5 + (e.heavy || e.head ? 1 : .7)); ch.flinchA = hd; ch.flinchHead = e.head ? 1 : 0; } }
        if (f === me && fps()) { sfx('hitme'); hurtFlash = Math.min(.5, hurtFlash + (e.amt / f.mhp) * 3); fx.addShake(e.heavy ? .3 : .1); dmgDir(e.by); break; }
        const mine = me && e.by === me, onMe = me && f === me;
        if (mine) { hitMarker(e.head ? 'hit head' : e.heavy ? 'hit heavy' : 'hit'); xhPop = Math.min(14, xhPop + (e.head ? 7 : 3.5)); }
        // 피격 파편: 총알이 지나간 쪽으로 팀 색 조각과 불꽃이 튄다
        const big2 = e.heavy || e.head, bx = f.x - Math.cos(hd) * .15, bz = f.y - Math.sin(hd) * .15;
        fx.burst(bx, y, bz, { n: big2 ? 14 : 7, color: TEAM_COLORS[f.team], speed: big2 ? 5.5 : 3.5, up: 2.2, life: .6, size: .08, dir: hd, cone: .75, near: 1 });
        fx.burst(bx, y, bz, { n: big2 ? 10 : 5, color: '#fff1c4', glow: true, speed: big2 ? 9 : 6, up: 1, life: .12, size: .05, g: 0, dir: hd, cone: .5, near: 1 });
        fx.burst(bx, y, bz, { n: 3, color: col, glow: true, speed: 2, up: 1, life: .2, size: .07, g: 0, near: 1 });
        if (e.head) { fx.burst(f.x, y + .1, f.y, { n: 12, color: '#ffd54a', glow: true, speed: 4, up: 3, life: .35, size: .07, g: 6, near: 1 }); fx.flash(f.x, y, f.y, '#ffd54a', 3, .12, 3); }
        if (mine || onMe) num(f.x, 1.3 + f.z, f.y, Math.round(e.amt), onMe ? 'me' : e.head ? 'head' : e.crit ? 'crit' : (mine && e.heavy) ? 'big' : '');
        if (onMe) { sfx('hitme'); hurtFlash = Math.min(.45, hurtFlash + (e.amt / f.mhp) * 3); fx.addShake(e.heavy ? .35 : .12); }
        else if (mine) { sfx(e.head ? 'head' : 'hit2', 1); if (e.heavy && (e.kind === 'slash' || e.kind === 'hook')) S.hitstop = .055; fx.addShake(e.heavy ? .18 : .05); }
        else sfx('hit', nearK(f.x, f.y) * .5);
        break;
      }
      case 'proc': num(e.f.x, 1.7, e.f.y, '기사도!', 'crit'); sfx('crit', nearK(e.f.x, e.f.y)); break;
      case 'heal': if (e.amt > 30 && Math.random() < .5) { fx.burst(e.f.x, .9, e.f.y, { n: 2, color: '#6dff9a', glow: true, speed: .5, up: 1.6, life: .7, size: .09, g: -1 }); } if (e.f === me && e.amt >= 50) num(e.f.x, 1.5, e.f.y, '+' + Math.round(e.amt), 'heal'); break;
      case 'swing': { const f = e.f; if (!(f === me && fps())) fx.arc(f, e.range, e.half, e.color); sfx('slash', nearK(f.x, f.y)); if (f === me && e.n) fx.addShake(.08); break; }
      case 'swap': if (e.f === me) { kitHud(me); sfx('reloaded', .7); } break;
      case 'blast': blastFx(e); break;
      case 'shockCone': { const f = e.f; fx.arc(f, e.range, e.half, '#3fe0c5'); const a = f.aim; for (let i = 0; i < 18; i++) { const b = a + rnd(-e.half, e.half), sp = rnd(5, 11); fx.spark(f.x + Math.cos(b) * .6, .7 + f.z, f.y + Math.sin(b) * .6, Math.cos(b) * sp, rnd(-.3, .6), Math.sin(b) * sp, Math.random() < .5 ? '#3fe0c5' : '#e8fffb', .35, .09); } if (f === me) { fovKick = Math.max(fovKick, 4); fx.addShake(.25); } break; }
      case 'freeze': { const f = e.f; fx.burst(f.x, .7, f.y, { n: 22, color: '#bfe8ff', glow: true, speed: 3, up: 2.5, life: .6, size: .1 }); fx.ring(f.x, f.y, .9, '#9fdcff', .4); sfx('freeze', nearK(f.x, f.y)); if (e.f !== me) num(f.x, 1.6, f.y, '얼음!', 'ice'); else flashSub('얼어붙었어요!', 1); break; }
      case 'pin': fx.burst(e.f.x, .1, e.f.y, { n: 6, color: '#e0e4ec', speed: 2, up: 1.5, life: .3, size: .05 }); break;
      case 'bloodCost': { const f = e.f; if (f === me) { hurtFlash = Math.max(hurtFlash, .14); sfx('blood', 1); } else fx.burst(f.x, .9, f.y, { n: 5, color: '#ff2040', glow: true, speed: 1.2, up: 1, life: .4, size: .06 }); break; }
      case 'bloodBack': { const f = e.f; fx.burst(f.x, .9, f.y, { n: 10, color: '#ff4060', glow: true, speed: .8, up: 1.8, life: .6, size: .08, g: -1 }); if (f === me) { num(f.x, 1.5, f.y, '+' + Math.round(e.amt), 'heal blood'); sfx('bloodback', 1); } break; }
      case 'ricochet': fx.burst(e.x, .85, e.y, { n: 5, color: '#ffd54a', glow: true, speed: 3, up: 1, life: .15, size: .05, g: 0 }); sfx('ric', nearK(e.x, e.y) * .7); break;
      case 'zap': fx.zap(e.x1, e.y1, e.x2, e.y2); sfx('zap', nearK(e.x2, e.y2) * .7); break;
      case 'quake': {
        fx.ring(e.x, e.y, e.r * 1.3, '#ffffff', .4); fx.burst(e.x, .1, e.y, { n: e.big ? 30 : 16, color: S.map.th.f1, speed: e.big ? 6 : 4, up: 5, life: .9, size: .16 });
        fx.puff(e.x, 0, e.y, { n: e.big ? 10 : 6, color: '#b8b0a0', spread: e.r, life: .9 });
        shakeAt(e.x, e.y, e.big ? .7 : .35); sfx(e.big ? 'bigboom' : 'land', nearK(e.x, e.y));
        break;
      }
      case 'impact': fx.burst(e.x, .7, e.y, { n: 12, color: '#ffffff', glow: true, speed: 6, up: 2, life: .25, size: .08, g: 0 }); shakeAt(e.x, e.y, .25); break;
      case 'dash': { const f = e.f; if (f === me && fps()) { sfx('dash'); break; } fx.puff(f.x, 0, f.y, { n: 4, color: '#cfc6b8', life: .5, size: .2, up: .4 }); sfx('dash', nearK(f.x, f.y)); break; }
      case 'skill': {
        const f = e.f;
        if (e.s.id === 'slam' || e.s.id === 'jump') sfx('jump', nearK(f.x, f.y));
        if (e.s.id === 'shock') sfx('shock', nearK(f.x, f.y));
        if (e.s.id === 'rush') sfx('dash', nearK(f.x, f.y));
        if (f !== me) say(f, e.s.name, .9);
        break;
      }
      case 'ult': {
        const f = e.f; say(f, e.u.name + '!', 1.4);
        fx.ring(f.x, f.y, 2.2, '#ffcf3a', .5); fx.burst(f.x, .5, f.y, { n: 18, color: '#ffcf3a', glow: true, speed: 4, up: 3, life: .5, size: .08, g: 2 });
        sfx(f.hero === 'sword' ? 'sword' : 'ult', nearK(f.x, f.y));
        if (f === me) { fovKick = 4; fx.addShake(.15); }
        break;
      }
      case 'stun': sfx('stun', nearK(e.f.x, e.f.y) * .7); break;
      case 'awaken': {
        const f = e.f; say(f, '각성!', 1.6);
        fx.ring(f.x, f.y, 3, '#ffd34a', .7); fx.burst(f.x, .2, f.y, { n: 40, color: '#ffd34a', glow: true, speed: 3, up: 7, life: 1, size: .1, g: 3 });
        fx.flash(f.x, 2, f.y, '#ffd34a', 10, .6, 8);
        const col = new THREE.Mesh(new THREE.BoxGeometry(1.2, 12, 1.2), new THREE.MeshBasicMaterial({ color: '#ffd34a', transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        col.position.set(f.x, 6, f.y); if (!(f === me && fps())) fx.temp(col, .6, { fade: 1 });
        sfx('awaken', nearK(f.x, f.y)); if (f === me) big('각성!', 1, '#ffd34a');
        break;
      }
      case 'kill': {
        const f = e.f, ch = chars.get(f.id);
        // 큐브로 부서짐
        fx.burst(f.x, .6, f.y, { n: 18, color: TEAM_COLORS[f.team], speed: 5, up: 5, life: 1.4, size: .12, drag: .8, near: 1 });
        ragdoll(f, e.dir ?? (e.by ? Math.atan2(f.y - e.by.y, f.x - e.by.x) : Math.random() * 6.28), e.head);
        fx.burst(f.x, .6, f.y, { n: 16, color: '#ffffff', glow: true, speed: 6, up: 3, life: .4, size: .09, g: 0 });
        fx.ring(f.x, f.y, 2, TEAM_COLORS[f.team], .5); fx.flash(f.x, 1, f.y, TEAM_COLORS[f.team], 8, .4, 6);
        if (ch) ch.root.visible = false;
        feed(e.by, f);
        if (e.by === me && me.h.cat === 'sr' && e.hitAmt >= 80) snipes++;
        if (e.by === me && e.head) heads++;
        if (e.by === me) { hitMarker(e.head ? 'kill head' : 'kill'); xhPop = 14; sfx(e.head ? 'headkill' : 'kill2'); big(me.streak >= 3 ? `${me.streak}연속 처치!` : e.head ? '헤드샷!' : '처치!', 1, e.head ? '#ffd54a' : '#ffcf3a'); slowmo = .35; fx.addShake(.12); fovKick = Math.max(fovKick, 2.5); }
        else if (f === me) { sfx('die'); big('쓰러졌어요', 1.2, '#ff7272'); slowmo = .5; }
        else sfx('hit', nearK(f.x, f.y));
        shakeAt(f.x, f.y, .3);
        break;
      }
      case 'respawn': {
        const f = e.f, ch = chars.get(f.id); if (ch) ch.root.visible = true;
        const col = new THREE.Mesh(new THREE.BoxGeometry(.9, 10, .9), new THREE.MeshBasicMaterial({ color: TEAM_COLORS[f.team], transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        col.position.set(f.x, 5, f.y); fx.temp(col, .5, { fade: 1 }); fx.ring(f.x, f.y, 1.4, TEAM_COLORS[f.team], .5);
        break;
      }
      case 'strike': if (e.s.kind === 'vent') sfx('warn', nearK(e.s.x, e.s.y)); break;
      case 'rainArrow': {
        fx.lit.add({ x: e.x, y: 3.2, z: e.y, vx: 0, vy: -22, vz: 0, life: .14, L: .14, s: 1, sx: .05, sy: .55, sz: .05, c: new THREE.Color('#8a5a2b'), g: 0, drag: 0, spin: 0, rx: 0, ry: 0, bounce: false, shrink: false });
        fx.burst(e.x, .05, e.y, { n: 3, color: S.map.th.f1, speed: 1.2, up: 2, life: .4, size: .07 });
        if (Math.random() < .4) sfx('arrow', nearK(e.x, e.y) * .5);
        break;
      }
      case 'zone': if (e.z.kind === 'fire') sfx('fire', nearK(e.z.x, e.z.y)); if (e.z.kind === 'circle') sfx('ult', nearK(e.z.x, e.z.y) * .5); break;
      case 'go': big('싸워라!', .8, '#ffcf3a'); sfx('go'); break;
      case 'overtime': big('연장전!', 1.2, '#ffb02e'); flashSub('먼저 처치하는 팀이 이겨요', 2.5); break;
      case 'roundEnd': { const w = e.w; big(w < 0 ? '무승부' : (me && w === me.team ? '판 승리!' : '판 패배'), 1.6, w === (me ? me.team : 0) ? '#ffcf3a' : '#ff7272'); break; }
      case 'round': for (const f of S.fighters) { const ch = chars.get(f.id); if (ch) ch.root.visible = true; } introCount = 1.6; break;
      case 'end': endT = 2.2; break;
    }
  }
}
function blastFx(e) {
  const { x, y, r } = e, k = nearK(x, y);
  switch (e.kind) {
    case 'boom': case 'lava': {
      if (fps() && Math.hypot(x - camera.position.x, y - camera.position.z) < 2.5) hurtFlash = Math.max(hurtFlash, .25);
      const lava = e.kind === 'lava';
      fx.burst(x, .3, y, { n: Math.round(18 + r * 10), color: lava ? '#ff5a10' : '#ffb347', glow: true, speed: 3 + r * 2.5, up: 4, life: .5, size: .16, g: 2 });
      fx.burst(x, .3, y, { n: Math.round(10 + r * 6), color: '#fff2b0', glow: true, speed: 2 + r * 2, up: 3, life: .25, size: .12, g: 0 });
      fx.puff(x, .2, y, { n: Math.round(6 + r * 4), color: lava ? '#3a2420' : '#4a4440', spread: r * .6, life: 1.3, size: .38 });
      fx.burst(x, .1, y, { n: 10, color: S.map.th.f2, speed: 4, up: 5, life: 1, size: .12 });
      fx.ring(x, y, r * 1.15, lava ? '#ff5a10' : '#ffcf8a', .35); fx.flash(x, 1, y, lava ? '#ff5a10' : '#ffb347', 9, .3, 4 + r * 3);
      shakeAt(x, y, .15 + r * .18); sfx(r > 1.3 ? 'bigboom' : 'boom', k);
      break;
    }
    case 'grav': {
      fx.burst(x, .7, y, { n: 30, color: '#9c7bff', glow: true, speed: 6, up: 3, life: .5, size: .12, g: 0 }); fx.burst(x, .7, y, { n: 14, color: '#ffffff', glow: true, speed: 3, up: 2, life: .3, size: .1, g: 0 });
      fx.ring(x, y, r * 1.1, '#b49cff', .4); fx.ring(x, y, r * .6, '#ffffff', .25); fx.flash(x, 1, y, '#8a6bff', 9, .3, 6); shakeAt(x, y, .3); sfx('bigboom', k * .8); sfx('grav', k);
      break;
    }
    case 'slamfx': fx.ring(x, y, r, '#ffd54a', .3); fx.burst(x, .15, y, { n: 16, color: S.map.th.f2, speed: 4, up: 4, life: .7, size: .12 }); shakeAt(x, y, .25); sfx('boom', k * .6); break;
    case 'skysword': {
      fx.burst(x, .2, y, { n: 40, color: '#cfe3ff', glow: true, speed: 7, up: 5, life: .6, size: .14, g: 3 });
      fx.burst(x, .1, y, { n: 26, color: S.map.th.f1, speed: 6, up: 7, life: 1.2, size: .18 });
      fx.ring(x, y, r * 1.4, '#9fc8ff', .5); fx.ring(x, y, r * .8, '#ffffff', .3); fx.flash(x, 2, y, '#9fc8ff', 16, .5, 10);
      fx.addShake(.6 * k + .1); sfx('bigboom', k);
      break;
    }
    case 'shock': fx.ring(x, y, r, '#c9a8ff', .35); fx.ring(x, y, r * .7, '#ffffff', .25); fx.burst(x, .5, y, { n: 20, color: '#b48cff', glow: true, speed: 7, up: 1, life: .3, size: .09, g: 0 }); shakeAt(x, y, .2); break;
    case 'spin': if (Math.random() < .6) fx.ring(x, y, r, '#ffffff', .18, { opacity: .5, y: .45 }); sfx('slash', k * .6); break;
    case 'slam': break;
    case 'puff': fx.puff(x, .1, y, { n: 8, color: '#5a5048', life: .8, size: .3 }); fx.burst(x, .2, y, { n: 10, color: '#ffb347', glow: true, speed: 3, up: 1, life: .3, size: .1 }); sfx('boom', k * .5); break;
    case 'glass': fx.burst(x, .3, y, { n: 12, color: '#7fe0a0', speed: 3, up: 3, life: .6, size: .07 }); break;
  }
}

/* ---------- 캐릭터·카메라 갱신 ---------- */
let clockT = 0;
const fps = () => mode === 'play' && player() && !player().dead;
function updateChars(dt, t) {
  const me = player(), viewTeam = me ? me.team : 0, eye = camera.position;
  setTilt(fps() ? 0 : -.42);
  for (const f of S.fighters) {
    let ch = chars.get(f.id); if (!ch) ch = addChar(f);
    if (ch.hero !== f.h) { rebuildChar(f); ch = chars.get(f.id); }
    if (f.dead) { ch.root.visible = false; ch.label.el.style.display = 'none'; continue; }
    animate(ch, f, t, dt, S.t);
    // 덤불: 같은 편은 반투명, 상대는 보이지 않음
    let seen = true; if (f.team !== viewTeam && f.inBush) seen = S.fighters.some(a => a.team === viewTeam && !a.dead && visibleTo(a, f));
    const self = f === me && fps();
    // 1인칭: 바로 앞에 붙은 캐릭터는 시야를 가리지 않게 옅게
    const near = fps() && !self ? Math.round(clamp((Math.hypot(f.x - eye.x, f.y - eye.z) - .5) / 1.3, .12, 1) * 20) / 20 : 1;
    setAlpha(ch, !seen ? 0 : (f.inBush ? .45 : 1) * near); ch.root.visible = seen && !self;
    if (!self) {
      if (f.dash && Math.random() < .9) fx.spark(f.x + rnd(-.15, .15), .3 + f.z + rnd(0, .6), f.y + rnd(-.15, .15), 0, .3, 0, f.dash.invuln ? '#ffffff' : TEAM_COLORS[f.team], .3, .12);
      if (f.aw.t > 0 && Math.random() < .5) fx.spark(f.x + rnd(-.35, .35), rnd(.1, 1), f.y + rnd(-.35, .35), 0, rnd(1, 2), 0, '#ffd34a', .6, .07);
      if (f.iceT > S.t && Math.random() < .8) fx.spark(f.x + rnd(-.3, .3), rnd(.1, 1.2), f.y + rnd(-.3, .3), 0, .2, 0, Math.random() < .5 ? '#bfe8ff' : '#ffffff', .4, .1);
      if (f.dots.some(d => d.kind === 'fire') && Math.random() < .5) fx.spark(f.x + rnd(-.2, .2), rnd(.3, 1), f.y + rnd(-.2, .2), 0, 1.5, 0, '#ff7a1a', .4, .09);
    }
    // 이름표: 벽 뒤나 너무 멀면 숨김
    const L = ch.label;
    const far = Math.hypot(f.x - eye.x, f.y - eye.z);
    const hide = !seen || self || (fps() && (far > 22 || (f.team !== viewTeam && !losClear(eye.x, eye.z, f.x, f.y))));
    if (hide) { L.el.style.display = 'none'; continue; }
    tmpV.set(f.x, 1.4 + f.z, f.y); const [sx, sy, front] = toScreen(tmpV);
    L.el.style.display = front ? '' : 'none'; L.el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-100%) scale(${fps() ? clamp(5 / Math.max(far, 1), .55, 1.15).toFixed(2) : 1})`;
    const hp = f.hp / f.mhp; if (hp !== L.last) { L.hp.style.width = hp * 100 + '%'; L.ghost.style.width = hp * 100 + '%'; L.last = hp; }
    if (L.aw) L.aw.style.width = (f.aw.t > 0 ? f.aw.t / 12.5 : f.aw.g / f.h.aw.need) * 100 + '%';
    if (L.sayT > 0) { L.sayT -= dt; if (L.sayT <= 0) L.say.textContent = ''; }
  }
}
const fwd = new THREE.Vector3();
function updateCamera(dt, t) {
  const me = player();
  let fov = 74;
  if (mode === 'play' && me && !me.dead) {
    // 1인칭: 눈높이에서 보는 방향으로
    const bob = Math.abs(Math.sin(vmPhase)) * .035 * Math.min(1, me.moving || 0);
    camPos.set(me.x, EYE + me.z + bob, me.y);
    camera.position.copy(camPos);
    fwd.set(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
    camLook.copy(camPos).add(fwd);
    if (me.ads && me.reloadT <= 0 && me.h.gun) fov = me.h.gun.scope ? 22 : 54;
    if (me.dash) fov += 8;
    if (me.sprint) fov += 7;
    if (B(me, 'haste')) fov += 5;
  } else if (mode === 'play' && me) {
    // 쓰러지면 위에서 내려다봄
    camLook.lerp(tmpV.set(me.x, 0, me.y), Math.min(1, dt * 3));
    camPos.lerp(tmpV.set(me.x, 9, me.y + 5), Math.min(1, dt * 2)); camera.position.copy(camPos); fov = 60;
  } else {      // 로비: 경기장을 천천히 돈다
    const a = t * .06, cx = S.cols / 2, cz = S.rows / 2, r = Math.max(S.cols, S.rows) * .42;
    camLook.set(cx, 0, cz); camPos.set(cx + Math.sin(a) * r, r * .65, cz + Math.cos(a) * r); camera.position.copy(camPos); fov = 50;
  }
  const sh = fx.shake * fx.shake * (fps() ? .25 : .5);
  if (sh > 0) { camera.position.x += (Math.random() - .5) * sh; camera.position.y += (Math.random() - .5) * sh * .6; camera.position.z += (Math.random() - .5) * sh; }
  camera.lookAt(camLook);
  if (fps()) { camera.rotateX(camKick); camera.rotateZ(camRoll); }
  document.body.classList.toggle('scoped', mode === 'play' && !!me && !me.dead && !!me.h.gun?.scope && me.ads && me.reloadT <= 0 && fps());
  fovKick = Math.max(0, fovKick - dt * 12);
  const target = fov - fovKick; camera.fov += (target - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix();
  // 그림자는 내 주변만 (큰 맵에서도 선명하게)
  const c = fps() ? camPos : camLook;
  sun.position.set(c.x - 10, 24, c.z + 12); sun.target.position.set(c.x, 0, c.z);
}
function updateMotes(dt, t) {
  if (!motes) return; const p = motes.geometry.attributes.position, a = p.array, snow = motes.userData.snow, emb = motes.userData.embers;
  for (let i = 0; i < a.length; i += 3) {
    if (snow) { a[i + 1] -= dt * .8; a[i] += Math.sin(t + i) * dt * .3; if (a[i + 1] < 0) a[i + 1] = 6; }
    else if (emb) { a[i + 1] += dt * .7; a[i] += Math.sin(t * 2 + i) * dt * .2; if (a[i + 1] > 6) a[i + 1] = 0; }
    else { a[i + 1] += Math.sin(t * .7 + i) * dt * .15; a[i] += Math.cos(t * .5 + i) * dt * .1; }
  }
  p.needsUpdate = true;
}

/* ---------- 경기 흐름 ---------- */
let introCount = 0, endT = 0, lastOpts = null;
function begin(opts) {
  lastOpts = opts;
  setBotLevel(opts.bot ?? 1);
  startMatch(opts);
  for (const n of nums) n.el.remove(); nums.length = 0; $('labels').innerHTML = ''; $('feed').innerHTML = '';
  setupScene();
  snipes = 0; heads = 0; resHold = 0; fx.clearDecals(); lastScore = [0, 0]; $('s0').textContent = 0; $('s1').textContent = 0;
  if (opts.player) { mode = 'play'; setupHud(); introCount = S.phaseT; endT = 0; const p = player(); camLook.set(p.x, 0, p.y); yaw = p.team === 0 ? 0 : Math.PI; pitch = -.08; vmHero = null; if (auto) p.bot = true; lock(); }
  else { mode = 'lobby'; $('hud').hidden = true; }
}
// 로비·모드·버튼 없이 켜자마자 5대5 경기, 끝나면 결과를 잠깐 보여주고 다른 맵으로 다음 경기
function attract() { begin({ mode: 'team', map: Math.floor(Math.random() * MAPS.length), bot: 1 }); }
function showResult() {
  const me = player(), w = S.winner, won = me && w === me.team;
  $('result').hidden = false;
  const h = $('resT'); h.textContent = w < 0 ? '무승부' : won ? '승리!' : '패배'; h.className = w < 0 ? '' : won ? 'win' : 'lose';
  $('resS').textContent = `${S.map.name} · ${S.score[0]} : ${S.score[1]}`;
  const rows = S.fighters.slice().sort((a, b) => a.team - b.team || b.kills - a.kills);
  $('resTable').innerHTML = '<tr><th>무기</th><th>처치</th><th>쓰러짐</th><th>준 피해</th></tr>' + rows.map(f => `<tr class="${f.team ? 'r' : 'b'}${f.isPlayer ? ' me' : ''}"><td>${f.isPlayer ? esc(myName()) + ' · ' : ''}${HEROES[f.kit[0]].name}</td><td>${f.kills}</td><td>${f.deaths}</td><td>${f.dealt.toLocaleString()}</td></tr>`).join('');
  sfx(won ? 'win' : 'lose');
  // 경험치·해금
  if (me) {
    me.teamBest = Math.max(...S.fighters.filter(f => f.team === me.team).map(f => f.kills));
    const r = PG.award(me, w, snipes, heads), A = r.after, B0 = r.before;
    const up = A.lv > B0.lv;
    $('resXp').innerHTML = r.items.map(([t, v]) => `<div class="xpl"><span>${t}</span><b>+${v}</b></div>`).join('') +
      `<div class="xpl"><span>모두</span><b>+${r.gained} 경험치</b></div><div class="xpl tk"><span>보급권</span><b>+${r.tickets}장</b></div>` + (up ? `<div class="up">레벨 업! ${B0.lv} → ${A.lv}</div>` : '') +
      `<div class="lv"><span>LV ${A.lv}</span><div class="bar"><i id="resLvBar" style="width:${up ? 0 : B0.cur / B0.next * 100}%"></i></div><small>${A.cur.toLocaleString()} / ${A.next.toLocaleString()}</small></div>` +
      r.got.map(id => { const x = HEROES[id]; return `<div class="unl">${gunSvg(x, 150, 60)}<div><small>새 무기 해금!</small><b>${x.name}</b></div></div>`; }).join('');
    requestAnimationFrame(() => requestAnimationFrame(() => { const b = $('resLvBar'); if (b) b.style.width = (A.cur / A.next * 100) + '%'; }));
    resHold = r.got.length ? 4 : 0;
  }
}
let snipes = 0, heads = 0, resHold = 0;
// 일시정지 창(감도·경기 나가기)은 없앰: 경기가 끝나면 결과 화면에서 로비로
function toLobby() { $('result').hidden = true; $('hud').hidden = true; $('lobby').hidden = false; openScreen(null); lobbyMenu(); attract(); }

/* ---------- 로비 ---------- */
const HAT = { ar: 'helmet', smg: 'cap', sg: 'beret', sr: 'hood', lmg: 'helmet', pistol: 'cap', sp: 'goggles' };
const tierOf = w => `<span style="color:${TIERS[w.tier]}">${w.tier}</span> · ${CATS.find(c => c.id === w.cat).name}`;
/* 고른 무기를 든 스틱맨 (SVG). 총 그림의 손잡이가 손에 오게 맞춘다 */
function heroSvg(w, hatId = PG.cosOn()) {
  const a = w.art, tc = '#5aa9ff';
  let gx, gy, W;
  if (a.special) { gx = 92; gy = 76; W = 276; } else if (a.pistol) { gx = 104; gy = 84; W = 160; }
  else { const r0 = a.r0 ?? 70, h = a.rh ?? 20; gx = r0 + (a.gx ?? 10) + 4; gy = 46 + h + 8; W = r0 + (a.rl ?? 70) + (a.hl ?? 60) + (a.bl ?? 40) + 20; }
  const sc = a.pistol ? .95 : Math.min(1.05, 330 / W);
  const hx = 262, hy = 250, fx = hx + Math.cos(-.14) * 110 * sc * (a.pistol ? .4 : 1), fy = hy - 26 * sc;
  const hat = { helmet: '<path d="M146 92a54 54 0 0 1 108 0z" fill="#5e6b3a"/><rect x="140" y="86" width="120" height="10" rx="5" fill="#4c5730"/>',
    cap: '<path d="M150 82a50 46 0 0 1 100 0z" fill="#2b2f38"/><rect x="200" y="76" width="74" height="12" rx="6" fill="#2b2f38"/>',
    beret: '<path d="M148 76c10 -30 90 -34 110 -6c-30 -6 -80 -2 -110 6z" fill="#8a1f2a"/>',
    hood: '<path d="M142 104a58 62 0 0 1 116 0v-6a58 66 0 0 0 -116 0z" fill="#4c5a3a"/><path d="M146 100c0 -48 108 -48 108 0" fill="none" stroke="#3a4630" stroke-width="10"/>',
    goggles: '<circle cx="222" cy="86" r="17" fill="#26262c"/><circle cx="222" cy="86" r="11" fill="#8fe4ff"/><rect x="150" y="80" width="60" height="9" rx="4" fill="#26262c"/>' }[''] || hatSvg(hatId);
  return `<ellipse cx="200" cy="440" rx="150" ry="14" fill="#3fe0c5" opacity=".2"/>
<g stroke="${tc}" stroke-width="22" stroke-linecap="round" fill="none"><line x1="200" y1="150" x2="200" y2="300"/><line x1="200" y1="300" x2="140" y2="430"/><line x1="200" y1="300" x2="262" y2="430"/>
<line x1="200" y1="190" x2="${hx}" y2="${hy}"/></g>
<circle cx="200" cy="96" r="52" fill="${tc}"/>${hat}
<g transform="translate(${hx} ${hy}) rotate(-8) scale(${sc.toFixed(3)}) translate(${-gx} ${-gy})">${PG.skinOf(w.id) ? skinSvg(gunInner(w), PG.skinOf(w.id)) : gunInner(w)}</g>
<line x1="200" y1="190" x2="${fx.toFixed(0)}" y2="${fy.toFixed(0)}" stroke="${tc}" stroke-width="22" stroke-linecap="round"/>`;
}
function mapThumb(m) {
  const g0 = m.grid, R = g0.length, W = g0[0].length, k = 3, c = document.createElement('canvas'); c.width = W * k; c.height = R * k; const g = c.getContext('2d'), th = m.th;
  const col = { '#': th.wt, 'g': th.b1, 'w': th.wa, 'i': '#cfe6f5', 'h': '#5dff8a', 'p': '#7fe9ff', 'v': '#ff6a1a' };
  for (let r = 0; r < R; r++) for (let x = 0; x < W; x++) { g.fillStyle = col[g0[r][x]] || ((x + r) % 2 ? th.f1 : th.f2); g.fillRect(x * k, r * k, k, k); }
  return c.toDataURL();
}
const thumbs = {};
function lobbyMenu() {
  fixKit();
  const mi = +pick.map, w = HEROES[pick.hero];
  $('lbTier').innerHTML = tierOf(w); $('lbName').textContent = w.name; $('lbSub').textContent = w.blurb;
  $('heroSvg').innerHTML = heroSvg(w);
  $('lbLv').innerHTML = `LV <span>${PG.level().lv}</span>`; $('lbProfN').textContent = ACC.nick || '프로필';
  $('lbMap').textContent = mi >= 0 ? MAPS[mi].name : '무작위';
  $('lbWc').textContent = `${PG.openCount()} / ${ROSTER.length}`;
  $('lbKit').innerHTML = pick.kit.slice(1).map((id, i) => `<div><small>${SLOTS[i + 1].name}</small><b>${HEROES[id].name}</b></div>`).join(''); $('wNew').hidden = !PG.anyNew();
  $('lbCos').textContent = COSM[PG.cosOn()].name;
  $('lbTk').innerHTML = `보급권 <span>${PG.progress.tickets}</span>`;
}
function openScreen(id) { for (const x of ['mapScreen']) $(x).hidden = x !== id; $('lobby').classList.toggle('sub', !!id); if (id) sfx('click'); }
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => { openScreen(null); lobbyMenu(); };
for (const x of ['mapScreen']) $(x).addEventListener('pointerdown', e => { if (e.target === $(x)) { openScreen(null); lobbyMenu(); } });
function buildMapList() {
  const opts = [{ i: -1, name: '무작위', desc: '경기마다 큰 맵 하나를 골라요' }].concat(MAPS.map((m, i) => ({ i, name: m.name, desc: m.desc, m })));
  $('mapList').innerHTML = opts.map(o => `<button class="mapc${+pick.map === o.i ? ' on' : ''}" data-i="${o.i}">${o.m ? `<img src="${thumbs[o.i] ||= mapThumb(o.m)}" alt="">` : '<div class="rnd">?</div>'}<b>${o.name}</b><small>${o.m ? `${o.m.grid[0].length}×${o.m.grid.length}` : ''}</small></button>`).join('');
  for (const el of $('mapList').children) el.onclick = () => { pick.map = el.dataset.i; SS('map', pick.map); sfx('click'); buildMapList(); };
}
/* ---------- 무기 선택 화면 ---------- */
const ws = { cat: 'all', sel: null, slot: 0 };
const LOCK = '<svg class="lk" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
function statRows(w) {
  const g = w.gun || NOGUN, st = (l, v, t) => `<div class="lbSt"><span>${l}</span><div class="bar"><i style="width:${Math.round(clamp(v, .06, 1) * 100)}%"></i></div><b>${t}</b></div>`;
  if (!w.gun) return st('피해', w.dmg / 150, w.dmg) + st('공격 속도', w.rof / 3, w.rof + '/s') + st('거리', w.rng / 2.5, w.rng + '칸') + st('이동', (w.spd - .6) / .6, Math.round(w.spd * 100) + '%');
  return st('피해', w.dmg / 140, w.dmg) + st('연사', w.rof / 16, w.rof + '/s') + st('사거리', w.rng / 20, w.rng) + st('탄창', w.mag / 100, w.mag) + st('재장전', 1 - g.reload / 4, g.reload + '초') + st('이동', (w.spd - .6) / .6, Math.round(w.spd * 100) + '%');
}
function buildWeapons() {
  const SL = SLOTS[ws.slot], list = ROSTER.map(id => HEROES[id]).filter(w => SL.cats.includes(w.cat));
  $('wsSlots').innerHTML = SLOTS.map((x, i) => `<button class="${i === ws.slot ? 'on' : ''}" data-i="${i}"><small>${i + 1} · ${x.name}</small><b>${HEROES[pick.kit[i]].name}</b></button>`).join('');
  for (const el of $('wsSlots').children) el.onclick = () => { ws.slot = +el.dataset.i; ws.cat = 'all'; ws.sel = pick.kit[ws.slot]; sfx('click'); buildWeapons(); };
  const cats = SL.cats.length > 1 ? [{ id: 'all', name: '전체' }].concat(CATS.filter(c => SL.cats.includes(c.id))) : CATS.filter(c => SL.cats.includes(c.id)).map(c => ({ id: 'all', name: c.name }));
  const rail = $('wsCats'); rail.innerHTML = '<div class="k">ARMORY</div>' + cats.map(c => `<button class="wsCat${ws.cat === c.id ? ' on' : ''}" data-c="${c.id}"><span>${c.name}</span><span>${c.id === 'all' ? list.length : list.filter(w => w.cat === c.id).length}</span></button>`).join('');
  for (const el of rail.querySelectorAll('.wsCat')) el.onclick = () => { ws.cat = el.dataset.c; sfx('click'); buildWeapons(); };
  const shown = list.filter(w => ws.cat === 'all' || w.cat === ws.cat);
  $('wsCount').textContent = `${shown.length}개 무기 · ${shown.filter(w => PG.isOpen(w.id)).length}개 열림`;
  $('wsGrid').innerHTML = shown.map(w => { const open = PG.isOpen(w.id);
    return `<button class="wc${w.id === ws.sel ? ' on' : ''}${open ? '' : ' lock'}" data-id="${w.id}"><i style="background:${TIERS[w.tier]}"></i>${gunSvg(w, 140, 62)}<span class="nm">${w.name}</span><span class="tr" style="color:${TIERS[w.tier]}">${w.tier}</span>${open ? '' : LOCK}${PG.isNew(w.id) ? '<i class="newb nw">NEW</i>' : ''}</button>`; }).join('');
  for (const el of $('wsGrid').children) el.onclick = () => { ws.sel = el.dataset.id; if (PG.isOpen(ws.sel)) PG.markSeen(ws.sel); sfx('click'); buildWeapons(); };
  const w = HEROES[ws.sel], open = PG.isOpen(w.id);
  $('wsTier').innerHTML = tierOf(w); $('wsName').textContent = w.name; $('wsBlurb').textContent = w.blurb;
  $('wsArt').innerHTML = gunSvg(w, 360, 140); $('wsStats').innerHTML = statRows(w);
  { const can = open && GA.skinable().includes(w.id), cur = PG.skinOf(w.id);
    $('wsSkins').hidden = !can;
    if (can) { $('wsSkins').innerHTML = `<span class="lb">스킨</span><button class="sk0${cur ? '' : ' on'}" data-s="">기본</button>` + Object.keys(SKINS).map(k => { const has = PG.hasSkin(w.id, k); return `<button class="${cur === k ? 'on' : ''}${has ? '' : ' no'}" data-s="${k}" title="${SKINS[k].name}${has ? '' : ' · 보급에서 나와요'}" style="--c:${SKINS[k].map['#858ea0']};--c2:${SKINS[k].map['#626a79']}"></button>`; }).join('');
      for (const b of $('wsSkins').querySelectorAll('button')) b.onclick = () => { const k = b.dataset.s; if (k && !PG.hasSkin(w.id, k)) { flashMsg('wsSkins', `${SKINS[k].name} 스킨은 보급에서 나와요`); return; } PG.setSkin(w.id, k || null); sfx('click'); buildWeapons(); }; } }
  $('wsLock').innerHTML = open ? '' : w.un.gacha ? `<div class="cnd gacha"><div class="row"><span>보급에서만 나와요</span><b style="color:${TIERS['전설']}">전설</b></div><button id="wsToGacha">보급 가기 &rsaquo;</button></div>` : PG.conds(w).map(c => `<div class="cnd${c.v >= c.n ? ' ok' : ''}"><div class="row"><span>${c.txt}</span><b>${Math.min(c.v, c.n).toLocaleString()} / ${c.n.toLocaleString()}</b></div><div class="bar"><i style="width:${Math.min(100, c.v / c.n * 100)}%"></i></div></div>`).join('');
  if ($('wsToGacha')) $('wsToGacha').onclick = () => { $('wpnScreen').hidden = true; openGacha('leg'); };
  $('wsPick').disabled = !open; $('wsPick').textContent = open ? (w.id === pick.kit[ws.slot] ? '장착한 무기' : `${SLOTS[ws.slot].name}로 장착`) : '잠겨 있어요';
}
/* ---------- 계정: Frenchfries777 로그인 (사이트에서만. claude.ai 미리보기에서는 바깥 스크립트가 막혀 게스트) ---------- */
const ACC = { nick: '', uid: null, on: false };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const myName = () => ACC.nick || '나';
const SITE = 'https://frenchfries777.com/games/prototypes/seumclash/';
function accSync() {
  const A = window.FFAuth; let u = null; try { u = A && A.user && A.user(); } catch (e) { }
  ACC.on = !!A; ACC.uid = u ? u.id : null;
  ACC.nick = u ? (String((A.nickname && A.nickname()) || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || '플레이어') : '';
  if (!$('lobby').hidden) lobbyMenu(); if (!$('profScreen').hidden) buildProfile();
}
function accButton() {
  const A = window.FFAuth;
  if (ACC.uid) { try { A.openProfile(ACC.uid, { game: 'seumclash' }); } catch (e) { } }
  else if (A && A.openLogin) { try { A.openLogin(); } catch (e) { } }
}
if (window.FFAuth) { try { ACC.on = true; FFAuth.ready.then(accSync, () => { }); FFAuth.onChange(accSync); if (FFAuth.onNick) FFAuth.onNick(accSync); } catch (e) { } }

/* ---------- 프로필 화면 ---------- */
function buildProfile() {
  $('pfName').textContent = ACC.nick || '게스트';
  $('pfAccT').textContent = ACC.uid ? 'Frenchfries777 계정으로 로그인했어요 · 기록이 계정에 저장돼요' : ACC.on ? '로그인하면 기록이 계정에 저장되고 닉네임이 붙어요' : '로그인은 frenchfries777.com 게임 페이지에서 할 수 있어요';
  $('pfAcc').hidden = !ACC.on; $('pfAcc').textContent = ACC.uid ? '내 계정' : '로그인'; $('pfSite').hidden = ACC.on;
  const P = PG.progress, L = PG.level(), tot = Object.values(P.kills).reduce((a, b) => a + b, 0);
  $('pfLvN').textContent = L.lv; $('pfBar').style.width = (L.cur / L.next * 100) + '%';
  $('pfNext').textContent = `${(L.next - L.cur).toLocaleString()} 경험치`; $('pfTot').textContent = `${L.cur.toLocaleString()} / ${L.next.toLocaleString()} · 누적 ${P.xp.toLocaleString()}`;
  const card = (l, v, s = '') => `<div class="pfc"><span>${l}</span><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`;
  $('pfStats').innerHTML = card('경기', P.matches.toLocaleString()) + card('승리', P.wins.toLocaleString(), P.matches ? `승률 ${Math.round(P.wins / P.matches * 100)}%` : '')
    + card('처치', tot.toLocaleString(), `K/D ${(tot / Math.max(1, P.deaths)).toFixed(2)}`) + card('헤드샷 처치', P.heads.toLocaleString())
    + card('준 피해', P.dealt.toLocaleString()) + card('열린 무기', `${PG.openCount()} / ${ROSTER.length}`);
  $('pfCats').innerHTML = CATS.filter(c => c.id !== 'sp').concat(CATS.filter(c => c.id === 'sp')).map(c => `<div class="pfr"><span>${c.name}</span><b>${(P.kills[c.id] || 0).toLocaleString()}<small>처치</small></b><b>${P.best[c.id] || 0}<small>한 판 최다</small></b></div>`).join('');
  const locked = ROSTER.map(id => HEROES[id]).filter(w => !PG.isOpen(w.id) && !w.un.gacha).map(w => ({ w, c: PG.conds(w) }))
    .map(o => ({ ...o, k: o.c.reduce((a, c) => a + Math.min(1, c.v / c.n), 0) / Math.max(1, o.c.length) })).sort((a, b) => b.k - a.k || (a.w.un.lv || 0) - (b.w.un.lv || 0)).slice(0, 3);
  $('pfNextW').innerHTML = locked.length ? locked.map(({ w, c }) => `<div class="pfw"><div class="top">${gunSvg(w, 120, 52)}<div><div class="tr" style="color:${TIERS[w.tier]}">${w.tier} · ${CATS.find(x => x.id === w.cat).name}</div><b>${w.name}</b></div></div>${c.map(x => `<div class="cnd${x.v >= x.n ? ' ok' : ''}"><div class="row"><span>${x.txt}</span><b>${Math.min(x.v, x.n).toLocaleString()} / ${x.n.toLocaleString()}</b></div><div class="bar"><i style="width:${Math.min(100, x.v / x.n * 100)}%"></i></div></div>`).join('')}</div>`).join('') : '<div class="pfDone">모든 무기를 열었어요</div>';
}
/* ---------- 보급(뽑기) ---------- */
const ga = { b: 'leg', n: 10, tm: 0 };
const TC = t => TIERS[t] || '#9aa3b5';
function flashMsg(id, text) { const el = $(id); let m = el.querySelector('.msg'); if (!m) { m = document.createElement('div'); m.className = 'msg'; el.appendChild(m); } m.textContent = text; clearTimeout(m.h); m.h = setTimeout(() => m.remove(), 1800); }
function openGacha(b = 'leg') { ga.b = b; buildGacha(); $('gaScreen').hidden = false; sfx('click'); }
function buildGacha() {
  const P = PG.progress, F = GA.featured(), fw = HEROES[F.id], b = GA.BANNERS[ga.b], L = GA.legends();
  $('gaTk').textContent = P.tickets; $('gaSh').textContent = P.shards;
  const tabs = [['leg', '전설 무기 보급', `${fw.name} 확률 UP · ${F.left}일 남음`, '#c6b2ff'], ['skin', '스킨 · 치장 보급', '스킨 6종 · 스틱맨 모자 11종', '#ffd54a'], ['std', '상시 보급', '모든 무기와 스킨', '#9aa3b5']];
  const exOwned = PG.isOpen(F.id), exOk = P.shards >= GA.EXCHANGE && !exOwned;
  $('gaTabs').innerHTML = tabs.map(([k, t, s, c]) => `<button class="gaTab${ga.b === k ? ' on' : ''}" data-b="${k}"><b>${t}</b><span style="color:${c}">${s}</span></button>`).join('')
    + `<p class="gaNote">보급권은 경기를 하면 쌓여요<br>(경기 1판 1장 · 레벨이 오르면 5장)</p>`
    + `<button id="gaEx"${exOk ? '' : ' disabled'}><span>조각 ${GA.EXCHANGE} → ${fw.name}</span><small>${exOwned ? '이미 가지고 있어요' : `조각 ${P.shards} / ${GA.EXCHANGE}`}</small></button>`;
  for (const el of $('gaTabs').querySelectorAll('.gaTab')) el.onclick = () => { ga.b = el.dataset.b; sfx('click'); buildGacha(); };
  $('gaEx').onclick = () => { const id = GA.exchange(); if (!id) return; sfx('legend'); showPulls([{ type: 'w', id, tier: '전설', isNew: true }], 0); };
  const mini = (svg, name, c) => `<div class="gaMini"><i style="background:${c}"></i>${svg}<span>${name}</span></div>`;
  let k, name, desc, art, minis, label;
  if (ga.b === 'skin') {
    k = `SKIN · COSMETIC`; name = '스킨 · 치장 보급'; desc = '무기 스킨과 스틱맨 모자가 나와요. 영웅은 황금 · 용암 스킨과 왕관 · 천사 링 · 악마 뿔 · 고깔 · 마법사 모자'; art = skinSvg(rawGunSvg(HEROES.tiger, 560, 224), 'gold');
    label = '나오는 것'; minis = ['lava', 'neon'].map((s, i) => mini(skinSvg(rawGunSvg(HEROES[['k7', 'vulcan'][i]], 120, 50), s), SKINS[s].name + ' 스킨', TC(GA.SKIN_TIER[s]))).join('') + ['crown', 'halo'].map(c => mini(cosIcon(c, 50), COSM[c].name, TC(COSM[c].tier))).join('');
  } else if (ga.b === 'std') {
    k = 'STANDARD'; name = '상시 보급'; desc = '모든 무기와 스킨이 나와요. 전설은 아홉 개 가운데 하나'; art = rawGunSvg(HEROES[L[(L.indexOf(F.id) + 3) % L.length]], 560, 224);
    label = '나오는 것'; minis = [['blood', '전설'], ['railgun', '영웅'], ['phantom', '희귀']].map(([id, t]) => mini(rawGunSvg(HEROES[id], 120, 50), HEROES[id].name, TC(t))).join('');
  } else {
    k = `LEGENDARY · 확률 UP · ${F.left}일 남음`; name = fw.name; desc = fw.blurb; art = rawGunSvg(fw, 560, 224);
    label = '함께 나오는 전설'; const i0 = L.indexOf(F.id); minis = [1, 2, 3].map(d => HEROES[L[(i0 + d) % L.length]]).map(w => mini(rawGunSvg(w, 120, 50), w.name, TC('전설'))).join('');
  }
  $('gaK').textContent = k; $('gaName').textContent = name; $('gaDesc').textContent = desc; $('gaSvg').innerHTML = art;
  $('gaMinis').innerHTML = `<span class="lb">${label}</span>` + minis;
  $('gaScreen').dataset.b = ga.b;
  const pk = b.pity, pv = P.pity[pk] || 0, pm = GA.PITY[pk], top = b.rates[0][0];
  $('gaPity').innerHTML = `<div class="row"><span>${ga.b === 'skin' ? '영웅 스킨' : '전설'} 확정까지</span><b style="color:${TC(top)}">${pv} / ${pm}</b></div><div class="bar"><i style="width:${pv / pm * 100}%;background:${TC(top)}"></i></div>`;
  $('gaRates').innerHTML = `<span>확률</span><em>${b.rates.map(([t, p]) => `${t} <b style="color:${t === '고급' ? '#c9d0dc' : TC(t)}">${Math.round(p * 100)}%</b>`).join(' · ')}</em>`;
  $('ga1').disabled = P.tickets < 1; $('ga10').disabled = P.tickets < 10;
  $('gaMsg').textContent = P.tickets < 10 ? (P.tickets < 1 ? '보급권이 없어요. 경기를 하면 쌓여요' : `보급권 ${P.tickets}장 · 10회는 10장이 있어야 해요`) : '';
}
function doPull(n) {
  const r = GA.pull(ga.b, n);
  if (!r) { sfx('click'); buildGacha(); return; }
  ga.n = n; showPulls(r, n);
}
function showPulls(r, n) {
  const P = PG.progress, b = GA.BANNERS[ga.b];
  const best = ['전설', '영웅', '희귀', '고급'].find(t => r.some(x => x.tier === t)), dup = r.filter(x => !x.isNew), sh = dup.reduce((a, x) => a + (x.shards || 0), 0);
  $('grT').textContent = n ? `${n}회 보급 결과` : '조각 교환';
  $('grSum').textContent = best === '전설' || best === '영웅' ? `${best} ${r.filter(x => x.tier === best).length}개!` : ''; $('grSum').style.color = TC(best);
  $('grInfo').textContent = (dup.length ? `중복 ${dup.length}개 → 조각 +${sh} · ` : '') + `${ga.b === 'skin' ? '영웅 스킨' : '전설'} 확정까지 ${P.pity[b.pity] || 0} / ${GA.PITY[b.pity]}`;
  $('grGrid').className = r.length > 1 ? '' : 'one';
  $('grGrid').innerHTML = r.map((x, i) => {
    const w = HEROES[x.id], svg = x.type === 'c' ? cosIcon(x.id, 92) : x.type === 's' ? skinSvg(rawGunSvg(w, 200, 80), x.skin) : rawGunSvg(w, 200, 80), hi = x.tier === '전설' || x.tier === '영웅';
    const nm = x.type === 'c' ? `${COSM[x.id].name}` : x.type === 's' ? `${w.name} · ${SKINS[x.skin].name} 스킨` : w.name;
    return `<div class="gc${hi ? ' hi' : ''}${x.tier === '전설' ? ' leg' : ''}" style="--c:${TC(x.tier)};--d:${(i * .16).toFixed(2)}s"><i class="bar"></i><span class="t">${x.tier}${x.type === 's' ? ' · 스킨' : x.type === 'c' ? ' · 치장' : ''}</span><div class="a">${svg}</div><b>${nm}</b><span class="tag${x.isNew ? ' new' : ''}">${x.isNew ? 'NEW' : '중복 · 조각 +' + x.shards}</span></div>`;
  }).join('');
  clearTimeout(ga.tm); let i = 0;
  const tick = () => { if (i >= r.length) return; const x = r[i++]; sfx(x.tier === '전설' ? 'legend' : x.tier === '영웅' ? 'gacha2' : 'gacha'); ga.tm = setTimeout(tick, 160); }; tick();
  $('grAgain').hidden = !n; $('grAgain').disabled = P.tickets < n; $('grAgain').innerHTML = `다시 ${n}회 <span>보급권 ${n}</span>`;
  $('gaRes').hidden = false; buildGacha();
}
/* ---------- 치장품 ---------- */
let cosSel = null;
function buildCos() {
  const on = PG.cosOn(); cosSel ??= on; const c = COSM[cosSel], has = PG.hasCos(cosSel);
  $('csHero').innerHTML = heroSvg(HEROES[pick.kit[0]], cosSel);
  $('csName').textContent = c.name; $('csTier').innerHTML = `<span style="color:${TC(c.tier)}">${c.tier}</span> · 모자`;
  $('csGrid').innerHTML = COS.map(x => { const h = PG.hasCos(x.id); return `<button class="cc${x.id === cosSel ? ' on' : ''}${h ? '' : ' lock'}${x.id === on ? ' wear' : ''}" data-id="${x.id}" style="--c:${TC(x.tier)}"><i></i>${cosIcon(x.id, 64)}<b>${x.name}</b><small>${x.id === on ? '쓰는 중' : h ? x.tier : '보급에서 나와요'}</small></button>`; }).join('');
  for (const el of $('csGrid').children) el.onclick = () => { cosSel = el.dataset.id; sfx('click'); buildCos(); };
  $('csWear').disabled = !has || cosSel === on; $('csWear').textContent = !has ? '아직 없어요' : cosSel === on ? '쓰고 있어요' : '이걸로 쓰기';
  $('csGa').hidden = has;
}
function openCos() { cosSel = null; buildCos(); $('cosScreen').hidden = false; sfx('click'); }
function openProfile() { buildProfile(); $('profScreen').hidden = false; sfx('click'); }
function openWeapons() { ws.slot = ws.slot || 0; ws.sel = pick.kit[ws.slot]; ws.cat = 'all'; buildWeapons(); $('wpnScreen').hidden = false; sfx('click'); }
function closeWeapons() { $('wpnScreen').hidden = true; lobbyMenu(); }
function initOptions() {
  $('goMap').onclick = () => { buildMapList(); openScreen('mapScreen'); };
  $('goWpn').onclick = openWeapons;
  $('goProf').onclick = openProfile;
  $('goGacha').onclick = () => openGacha(ga.b);
  $('goCos').onclick = openCos;
  $('csBack').onclick = () => { sfx('click'); $('cosScreen').hidden = true; lobbyMenu(); };
  $('csWear').onclick = () => { PG.setCos(cosSel); const me = player(); sfx('click'); buildCos(); };
  $('csGa').onclick = () => { $('cosScreen').hidden = true; openGacha('skin'); };
  $('gaBack').onclick = () => { sfx('click'); $('gaScreen').hidden = true; lobbyMenu(); };
  $('ga1').onclick = () => doPull(1); $('ga10').onclick = () => doPull(10);
  $('grOk').onclick = () => { sfx('click'); $('gaRes').hidden = true; clearTimeout(ga.tm); buildGacha(); };
  $('grAgain').onclick = () => { $('gaRes').hidden = true; doPull(ga.n); };
  $('pfAcc').onclick = () => { sfx('click'); accButton(); };
  $('pfBack').onclick = () => { sfx('click'); $('profScreen').hidden = true; lobbyMenu(); };
  $('wsBack').onclick = () => { sfx('click'); closeWeapons(); };
  $('wsPick').onclick = () => { if (!PG.isOpen(ws.sel)) return; pick.kit[ws.slot] = ws.sel; SS('kit', JSON.stringify(pick.kit)); SS('hero', pick.kit[0]); fixKit(); PG.markSeen(ws.sel); sfx('click'); buildWeapons(); };
  lobbyMenu();
  $('play').onclick = () => {
    initAudio(); sfx('click');
    const mi = +pick.map;
    begin({ mode: 'team', map: mi >= 0 ? mi : Math.floor(Math.random() * MAPS.length), bot: pick.bot, player: { hero: pick.kit[0], kit: pick.kit.slice(), name: myName() } });
  };
}

/* ---------- 반복 ---------- */
let prev = performance.now(), simAcc = 0, fpsT = 0, frames = 0;
const SIM_DT = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(.05, (now - prev) / 1000); prev = now;
  const t = now / 1000;
  if (!paused) {
    // 처치 순간 느리게
    let scale = 1; if (slowmo > 0) { slowmo -= dt; scale = .3; }
    S.timeScale = scale;
    const me = player();
    if (mode === 'play' && me && !auto) { updateAssist(me, dt); readPlayer(me); }
    if (auto && me) { yaw = me.aim; }
    simAcc += dt;
    let n = 0;
    while (simAcc >= SIM_DT && n < 4) {
      for (const f of S.fighters) if (f.bot) think(f, SIM_DT);
      step(SIM_DT); onEvents(); simAcc -= SIM_DT; n++;
      if (me && !auto) me.input.fire = wantFire;
    }
    if (n === 4) simAcc = 0;
    // 숫자 세기
    if (mode === 'play' && S.phase === 'intro' && introCount > 0) {
      const before = Math.ceil(introCount); introCount -= dt; const after = Math.ceil(introCount);
      if (after !== before && after > 0) { big(String(after), .6); sfx('count'); }
    }
    if (mode === 'play' && S.phase === 'end') { endT -= dt; if (endT <= 0 && $('result').hidden && endT > -99) { endT = -100; showResult(); } if (endT < -100 - 7 - resHold) toLobby(); }
    if (mode === 'lobby' && S.phase === 'end' && S.phaseT <= 0) attract();
    if (centerT > 0) { centerT -= dt; if (centerT <= 0) $('center').textContent = ''; }
    updateChars(dt, t);
    fx.k = fps() ? .6 : 1; fx.eye = fps() ? camera.position : null;
    fx.sync(dt * scale, t); fx.update(dt * scale);
    world && world.update(t, S.fighters, fps() ? camera.position : null);
    updateMotes(dt, t);
    updateAim(me); updateViewModel(me, dt); updateCrosshair(me, dt); updateMinimap();
    if (mode === 'play') updateHud();
    for (let i = nums.length - 1; i >= 0; i--) {
      const q = nums[i]; q.t += dt; q.p.y += dt * (1.6 - q.t * 2); q.p.x += q.vx * dt;
      const [sx, sy] = toScreen(q.p); q.el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-50%) scale(${q.t < .1 ? 1 + (.1 - q.t) * 8 : 1})`; q.el.style.opacity = Math.min(1, 2.2 - q.t * 2.4);
      if (q.t > .9) { q.el.remove(); nums.splice(i, 1); }
    }
  }
  updateCamera(dt, t);
  if (quality === 'high' || bloom.strength > 0) composer.render(); else renderer.render(scene, camera);
  frames++; fpsT += dt; if (fpsT > 1) { if (params.has('fps')) document.title = `${frames} fps`; window.__fps = frames; frames = 0; fpsT = 0; }
}

/* ---------- 시작 ---------- */
applyQuality();
initOptions();
if ('ontouchstart' in window && matchMedia('(pointer: coarse)').matches) touchSetup();
attract();
$('loading').remove();
requestAnimationFrame(frame);
window.__S = S; window.__M = mouse; window.__W = () => world; window.__pitch = v => { pitch = v; }; window.__yaw = v => { yaw = v; };
window.__adv = sec => { for (let i = 0; i < sec * 60; i++) { for (const f of S.fighters) if (f.bot) think(f, SIM_DT); step(SIM_DT); onEvents(); } };      // 시험용: 판을 빨리 감기
