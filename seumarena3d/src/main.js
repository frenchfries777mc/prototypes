// 화면·입력·HUD·카메라를 묶는다. 판 계산은 sim.js, 큐브 모양은 render/*.
import * as THREE from 'three';
import { EffectComposer, RenderPass, UnrealBloomPass, OutputPass, RoomEnvironment } from 'three';
import { S, MODES, HEROES, ROSTER, startMatch, step, player, dist, clamp, rnd, B } from './sim.js';
import './heroes.js';
import { think, visibleTo, setBotLevel } from './ai.js';
import { MAPS } from './maps.js';
import { buildWorld, LOOK } from './render/world3d.js';
import { makeCharacter, animate, setAlpha, tipWorld, TEAM_COLORS, setCamera } from './render/stick.js';
import { FX } from './render/fx.js';
import { initAudio, sfx, toggleMute } from './audio.js';

const $ = id => document.getElementById(id);
const canvas = $('c');
const params = new URLSearchParams(location.search);
const auto = params.has('auto');      // 시험용: 내 캐릭터도 봇이 움직임

/* ---------- 렌더러 ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, .5, 200); setCamera(camera);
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
  camera.aspect = w / h; camera.fov = w / h < 1 ? 52 : 36; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

/* ---------- 상태 ---------- */
let world = null, fx = new FX(scene, camera), chars = new Map(), mode = 'lobby', paused = false;
let slowmo = 0, fovKick = 0, camPos = new THREE.Vector3(12, 14, 20), camLook = new THREE.Vector3(12, 0, 8);
const LS = k => { try { return localStorage.getItem('sa3d.' + k); } catch (e) { return null; } }, SS = (k, v) => { try { localStorage.setItem('sa3d.' + k, v); } catch (e) { } };
const pick = { hero: LS('hero') && HEROES[LS('hero')] ? LS('hero') : 'sword', mode: LS('mode') || 'team', map: LS('map') ?? '-1', bot: +(LS('bot') ?? 1), lo: {} };
try { pick.lo = JSON.parse(LS('lo') || '{}'); } catch (e) { }
let motes = null;

function setupScene() {
  if (world) world.dispose();
  for (const ch of chars.values()) scene.remove(ch.root); chars.clear();
  world = buildWorld(scene, S.map);
  const L = world.look;
  scene.background = new THREE.Color(L.sky); scene.fog = new THREE.Fog(L.fog, 24, 60);
  hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
  sun.color.set(L.sun[0]); sun.intensity = L.sun[1];
  const W = S.cols, R = S.rows;
  sun.position.set(W / 2 - 8, 22, R / 2 + 10); sun.target.position.set(W / 2, 0, R / 2);
  const sc = sun.shadow.camera; sc.left = -W * .75; sc.right = W * .75; sc.top = R * .9; sc.bottom = -R * .9; sc.near = 1; sc.far = 60; sc.updateProjectionMatrix();
  renderer.toneMappingExposure = L.exposure; bloom.strength = quality === 'high' ? L.bloom : 0; bloom.threshold = L.th ?? .82;
  // 떠다니는 작은 빛 (눈·불티·반딧불)
  if (motes) scene.remove(motes);
  const n = 160, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd(-4, W + 4); pos[i * 3 + 1] = rnd(0, 6); pos[i * 3 + 2] = rnd(-4, R + 4); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  motes = new THREE.Points(geo, new THREE.PointsMaterial({ color: L.mote, size: L.snow ? .09 : .06, transparent: true, opacity: .8, depthWrite: false, blending: L.snow ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false }));
  motes.userData = { snow: !!L.snow, embers: !!L.embers }; scene.add(motes);
  for (const f of S.fighters) addChar(f);
}
function addChar(f) {
  const ch = makeCharacter(f.h, f.team); chars.set(f.id, ch); scene.add(ch.root);
  ch.label = makeLabel(f); return ch;
}
function rebuildChar(f) {       // 듀얼에서 같은 자리 다른 캐릭터 (지금은 쓰지 않지만 영웅이 바뀌면)
  const old = chars.get(f.id); if (old) { scene.remove(old.root); old.label.el.remove(); }
  addChar(f);
}

/* ---------- 머리 위 이름표 ---------- */
function makeLabel(f) {
  const el = document.createElement('div'); el.className = 'lab' + (f.isPlayer ? ' me' : '');
  el.innerHTML = `<div class="say"></div><div class="nm"></div><div class="hpbar ${f.isPlayer ? 'self' : f.team ? 'red' : ''}"><b></b><i></i></div>${f.isPlayer ? '<div class="aw"><i></i></div>' : ''}`;
  el.querySelector('.nm').textContent = f.name; $('labels').appendChild(el);
  return { el, say: el.querySelector('.say'), hp: el.querySelector('.hpbar i'), ghost: el.querySelector('.hpbar b'), aw: el.querySelector('.aw i'), sayT: 0, last: -1 };
}
function say(f, text, t = 1.2) { const ch = chars.get(f.id); if (!ch) return; ch.label.say.textContent = text; ch.label.sayT = t; }

/* ---------- 데미지 숫자 ---------- */
const nums = [];
function num(x, y, z, text, cls) {
  const el = document.createElement('div'); el.className = 'num ' + (cls || ''); el.textContent = text; $('nums').appendChild(el);
  nums.push({ el, p: new THREE.Vector3(x + rnd(-.25, .25), y, z + rnd(-.15, .15)), t: 0, vx: rnd(-.6, .6) });
  if (nums.length > 50) nums.shift().el.remove();
}
const proj = new THREE.Vector3();
function toScreen(v) { proj.copy(v).project(camera); return [(proj.x * .5 + .5) * innerWidth, (-proj.y * .5 + .5) * innerHeight, proj.z < 1]; }

/* ---------- 입력 ---------- */
const keys = {}, mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false };
let touchUI = false;
addEventListener('keydown', e => {
  if (e.target.tagName === 'SELECT') return;
  keys[e.code] = true;
  if (mode !== 'play') return;
  const p = player();
  if (e.code === 'Escape') { setPause(!paused); return; }
  if (e.code === 'KeyM') { const m = toggleMute(); flashSub(m ? '소리 끔' : '소리 켬'); }
  if (!p || e.repeat) return;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyQ') p.input.dash = true;
  if (e.code === 'KeyF' || e.code === 'Digit1') p.input.sk[0] = true;
  if (e.code === 'KeyE' || e.code === 'Digit2') p.input.sk[1] = true;
  if (e.code === 'KeyR' || e.code === 'Space') { p.input.ult = true; e.preventDefault(); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  initAudio();
  if (e.pointerType === 'touch') return;
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (e.button === 0) mouse.down = true;
  if (e.button === 2 && mode === 'play' && player()) player().input.ult = true;
});
addEventListener('pointermove', e => { if (e.pointerType !== 'touch') { mouse.x = e.clientX; mouse.y = e.clientY; } });
addEventListener('pointerup', e => { if (e.pointerType !== 'touch' && e.button === 0) mouse.down = false; });

/* 터치: 왼쪽 반은 이동 스틱, 오른쪽 반은 조준 스틱(떼면 발사, 톡 치면 가까운 적 자동 조준) */
const sticks = {};
function stickEl(id) { return $(id); }
function touchSetup() {
  touchUI = true; document.body.classList.add('touch');
  const btn = (id, fn) => $(id).addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); initAudio(); const p = player(); if (p && mode === 'play') fn(p); });
  btn('tDash', p => p.input.dash = true); btn('tS0', p => p.input.sk[0] = true); btn('tS1', p => p.input.sk[1] = true); btn('tUlt', p => p.input.ult = true);
}
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || mode !== 'play') return;
  if (!touchUI) touchSetup();
  const side = e.clientX < innerWidth / 2 ? 'L' : 'R';
  sticks[side] = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0, t0: performance.now(), moved: false };
  const el = stickEl('stick' + side); el.style.left = (e.clientX - 65) + 'px'; el.style.top = (e.clientY - 65) + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto';
});
addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch') return;
  for (const side of ['L', 'R']) {
    const s = sticks[side]; if (!s || s.id !== e.pointerId) continue;
    let dx = (e.clientX - s.ox) / 55, dy = (e.clientY - s.oy) / 55; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    s.dx = dx; s.dy = dy; if (l > .25) s.moved = true;
    stickEl('stick' + side).querySelector('i').style.transform = `translate(${dx * 40}px,${dy * 40}px)`;
  }
});
addEventListener('pointerup', e => {
  if (e.pointerType !== 'touch') return;
  for (const side of ['L', 'R']) {
    const s = sticks[side]; if (!s || s.id !== e.pointerId) continue;
    if (side === 'R' && mode === 'play' && player()) {
      const p = player();
      if (!s.moved) { const t = nearestEnemy(p, p.h.range + 1); if (t) { p.input.ax = t.x; p.input.ay = t.y; } }
      p.input.firePress = true;
    }
    sticks[side] = null; stickEl('stick' + side).querySelector('i').style.transform = '';
  }
});
function nearestEnemy(p, r) { let b = null, bd = r; for (const e of S.fighters) if (!e.dead && e.team !== p.team && visibleTo(p, e)) { const d = dist(p, e); if (d < bd) { bd = d; b = e; } } return b; }

const ray = new THREE.Raycaster(), aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.55), hitP = new THREE.Vector3(), ndc = new THREE.Vector2();
function readPlayer(p) {
  const inp = p.input;
  let mx = 0, my = 0;
  if (keys.KeyW || keys.ArrowUp) my -= 1; if (keys.KeyS || keys.ArrowDown) my += 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
  if (sticks.L) { mx = sticks.L.dx; my = sticks.L.dy; }
  const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
  inp.mx = mx; inp.my = my;
  if (touchUI) {
    const s = sticks.R;
    if (s && s.moved) { const a = Math.atan2(s.dy, s.dx), k = p.h.id === 'grenade' ? clamp(Math.hypot(s.dx, s.dy), .3, 1) * p.h.range : 6; inp.ax = p.x + Math.cos(a) * k; inp.ay = p.y + Math.sin(a) * k; }
    else if (!s && l > .15 && !inp.firePress) { inp.ax = p.x + mx * 4; inp.ay = p.y + my * 4; }
    inp.fire = !!inp.firePress; inp.firePress = false;
  } else {
    ndc.set(mouse.x / innerWidth * 2 - 1, -(mouse.y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(aimPlane, hitP)) { inp.ax = hitP.x; inp.ay = hitP.z; }
    inp.fire = mouse.down;
  }
}

/* ---------- 조준 표시 ---------- */
const aimMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .16, depthWrite: false, toneMapped: false });
const aimLine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), aimMat); aimLine.rotation.x = -Math.PI / 2; aimLine.renderOrder = 2;
const aimDot = new THREE.Mesh(new THREE.RingGeometry(.5, .62, 32), aimMat.clone()); aimDot.rotation.x = -Math.PI / 2;
const aimWedge = new THREE.Mesh(new THREE.RingGeometry(.35, 1, 24, 1, -1.05, 2.1), aimMat); aimWedge.rotation.x = -Math.PI / 2;
{ const c = document.createElement('canvas'); c.width = 128; c.height = 8; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.15, 'rgba(255,255,255,1)'); gr.addColorStop(.85, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 8); aimMat.map = new THREE.CanvasTexture(c); }
const aimHolder = new THREE.Group(); aimHolder.add(aimLine); aimHolder.add(aimWedge); scene.add(aimHolder); scene.add(aimDot);
function updateAim(p) {
  const show = mode === 'play' && p && !p.dead && !touchUI || (touchUI && sticks.R && sticks.R.moved);
  aimHolder.visible = !!show; aimDot.visible = false;
  if (!show) return;
  aimMat.opacity = mouse.down || (sticks.R && sticks.R.moved) ? .4 : .2;
  aimHolder.position.set(p.x, .04, p.y); aimHolder.rotation.y = -p.aim; aimLine.visible = true; aimWedge.visible = false;
  if (p.h.id === 'grenade') {
    const d = clamp(Math.hypot(p.tx - p.x, p.ty - p.y), .8, p.h.range);
    aimLine.scale.set(d, .08, 1); aimLine.position.set(d / 2, 0, 0);
    aimDot.visible = true; aimDot.position.set(p.x + Math.cos(p.aim) * d, .05, p.y + Math.sin(p.aim) * d); aimDot.scale.setScalar(1.1 / .62 * .62 * (p.aw.t > 0 ? .95 : 1.1)); aimDot.material.opacity = aimMat.opacity * 2;
  } else if (p.h.type === 'melee') {
    aimLine.visible = false; aimWedge.visible = true; aimWedge.scale.setScalar(p.h.range);
  } else {
    aimLine.scale.set(p.h.range, .16, 1); aimLine.position.set(p.h.range / 2, 0, 0);
  }
}

/* ---------- HUD ---------- */
function setupHud() {
  const p = player();
  $('hud').hidden = false; $('lobby').hidden = true; $('result').hidden = true;
  $('modeName').textContent = S.mode.name;
  if (!p) return;
  $('meName').textContent = p.h.name; $('portrait').style.backgroundImage = `url(${portraits[p.hero] || ''})`;
  p.sk.forEach((s, i) => { const el = $('slot' + i); el.querySelector('.ic').textContent = s.icon; el.querySelector('.nm').textContent = s.name; el.title = s.desc; });
  $('slotUlt').querySelector('.ic').textContent = p.h.ult.icon; $('slotUlt').querySelector('.nm').textContent = p.h.ult.name;
  $('slot0').querySelector('.key').textContent = touchUI ? '1' : 'F'; $('slot1').querySelector('.key').textContent = touchUI ? '2' : 'E';
}
const slotState = {};
function setCd(id, left, total) {
  const el = $(id); const p = clamp(left / total, 0, 1) * 100;
  el.querySelector('.cd').style.setProperty('--p', p + '%'); el.querySelector('.cd').textContent = left > 0 ? (left >= 1 ? Math.ceil(left) : left.toFixed(1)) : '';
  const ready = left <= 0; if (ready && slotState[id] === false) { el.classList.remove('ready'); void el.offsetWidth; el.classList.add('ready'); if (id === 'slotUlt') sfx('click'); }
  slotState[id] = ready;
  if (id === 'slotUlt') el.style.boxShadow = ready ? '0 0 22px #ffcf3a' : '';
}
let lastScore = [0, 0];
function updateHud() {
  const p = player();
  const t = Math.max(0, Math.ceil(S.timeLeft)); $('time').textContent = S.mode.time ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : `${S.round}판`;
  $('time').classList.toggle('ot', S.overtime);
  for (const i of [0, 1]) if (S.score[i] !== lastScore[i]) { $('s' + i).textContent = S.score[i]; const el = $('s' + i).parentElement; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  lastScore = S.score.slice();
  if (!p) return;
  $('meHp').style.width = (p.hp / p.mhp * 100) + '%'; $('meHpT').textContent = Math.ceil(p.hp);
  setCd('slotDash', p.dashCd, 1.5); setCd('slot0', p.skCd[0], 5); setCd('slot1', p.skCd[1], 10); setCd('slotUlt', p.ultCd, 45);
  const on = p.aw.t > 0; $('awBar').classList.toggle('on', on);
  $('awFill').style.width = (on ? p.aw.t / 12.5 : p.aw.g / p.h.aw.need) * 100 + '%';
  $('awT').textContent = on ? `각성! ${p.aw.t.toFixed(1)}초` : `각성 ${p.aw.g}/${p.h.aw.need}`;
  $('awBar').title = p.h.aw.desc;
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
  const nm = f => `<span class="${f.team ? 'r' : 'b'}">${f.isPlayer ? '나' : f.name}</span>`;
  el.innerHTML = a ? `${nm(a)}<span class="x">${how || '⚔'}</span>${nm(b)}` : `<span class="x">☠</span>${nm(b)}`;
  $('feed').prepend(el); setTimeout(() => el.remove(), 4200);
  while ($('feed').children.length > 5) $('feed').lastChild.remove();
}

/* ---------- 사건 → 이펙트·소리 ---------- */
const tmpV = new THREE.Vector3();
function nearK(x, y) { const p = player(), c = p && !p.dead ? p : { x: camLook.x, y: camLook.z }; return clamp(1.15 - Math.hypot(x - c.x, y - c.y) / 14, 0, 1); }
function shakeAt(x, y, k) { fx.addShake(k * nearK(x, y)); }
const KIND_COLOR = { slash: '#ffffff', bolt: '#b48cff', orb: '#c9a8ff', arrow: '#ffe7b0', fire: '#ff7a1a', boom: '#ffb347', hook: '#c8ccd8', sticky: '#7cff6a', circle: '#b48cff', spin: '#ffffff', slam: '#ffe7b0', skysword: '#9fc8ff' };
function onEvents() {
  const me = player();
  for (const e of S.ev) {
    switch (e.type) {
      case 'shot': {
        const s = e.s, ch = chars.get(e.f.id), k = nearK(s.x, s.y);
        if (s.kind === 'bolt' || s.kind === 'orb') { sfx('bolt', k); const p = ch ? tipWorld(ch, tmpV) : tmpV.set(s.x, .8, s.y); fx.burst(p.x, p.y, p.z, { n: 4, color: '#c9a8ff', glow: true, speed: 2, up: 1, life: .25, size: .07, g: 0 }); fx.flash(p.x, p.y, p.z, '#a070ff', 3, .12, 4); }
        else if (s.kind === 'arrow' || s.kind === 'firearrow') sfx('arrow', k);
        else if (s.kind === 'hook') sfx('hook', k);
        else if (s.lob || s.kind === 'sticky') sfx('throw', k);
        break;
      }
      case 'shotEnd': {
        const s = e.s;
        if (e.wall) { fx.burst(s.x, .55, s.y, { n: 5, color: S.map.th.wt, speed: 2.5, up: 2, life: .5, size: .07 }); fx.burst(s.x, .55, s.y, { n: 3, color: KIND_COLOR[s.kind] || '#fff', glow: true, speed: 2, up: 1, life: .2, size: .06 }); }
        if (e.fizzle && (s.kind === 'bolt' || s.kind === 'orb')) fx.burst(s.x, .55, s.y, { n: 6, color: '#b48cff', glow: true, speed: 1.5, up: .5, life: .3, size: .06, g: 0 });
        break;
      }
      case 'hit': {
        const f = e.f, col = KIND_COLOR[e.kind] || '#fff', y = .7 + f.z;
        fx.burst(f.x, y, f.y, { n: e.heavy ? 10 : 5, color: TEAM_COLORS[f.team], speed: e.heavy ? 4 : 2.5, up: 2.5, life: .55, size: .09 });
        fx.burst(f.x, y, f.y, { n: e.heavy ? 8 : 4, color: col, glow: true, speed: e.heavy ? 5 : 3, up: 1.5, life: .25, size: .07, g: 0 });
        const mine = me && e.by === me, onMe = me && f === me;
        if (mine || onMe) num(f.x, 1.3 + f.z, f.y, Math.round(e.amt), onMe ? 'me' : e.crit ? 'crit' : (mine && e.heavy) ? 'big' : '');
        if (onMe) { sfx('hitme'); hurtFlash = Math.min(.45, hurtFlash + (e.amt / f.mhp) * 3); fx.addShake(e.heavy ? .35 : .12); }
        else if (mine) { sfx('hit', 1); if (e.heavy && (e.kind === 'slash' || e.kind === 'hook')) S.hitstop = .055; fx.addShake(e.heavy ? .18 : .05); }
        else sfx('hit', nearK(f.x, f.y) * .5);
        break;
      }
      case 'proc': num(e.f.x, 1.7, e.f.y, '기사도!', 'crit'); sfx('crit', nearK(e.f.x, e.f.y)); break;
      case 'heal': if (e.amt > 30 && Math.random() < .5) { fx.burst(e.f.x, .9, e.f.y, { n: 2, color: '#6dff9a', glow: true, speed: .5, up: 1.6, life: .7, size: .09, g: -1 }); } if (e.f === me && e.amt >= 50) num(e.f.x, 1.5, e.f.y, '+' + Math.round(e.amt), 'heal'); break;
      case 'swing': { fx.arc(e.f, e.range, e.half, e.f.aw.t > 0 ? '#ffe17a' : e.color); sfx('slash', nearK(e.f.x, e.f.y)); break; }
      case 'blast': blastFx(e); break;
      case 'quake': {
        fx.ring(e.x, e.y, e.r * 1.3, '#ffffff', .4); fx.burst(e.x, .1, e.y, { n: e.big ? 30 : 16, color: S.map.th.f1, speed: e.big ? 6 : 4, up: 5, life: .9, size: .16 });
        fx.puff(e.x, 0, e.y, { n: e.big ? 10 : 6, color: '#b8b0a0', spread: e.r, life: .9 });
        shakeAt(e.x, e.y, e.big ? .7 : .35); sfx(e.big ? 'bigboom' : 'land', nearK(e.x, e.y));
        break;
      }
      case 'impact': fx.burst(e.x, .7, e.y, { n: 12, color: '#ffffff', glow: true, speed: 6, up: 2, life: .25, size: .08, g: 0 }); shakeAt(e.x, e.y, .25); break;
      case 'dash': { const f = e.f; fx.puff(f.x, 0, f.y, { n: 4, color: '#cfc6b8', life: .5, size: .2, up: .4 }); sfx('dash', nearK(f.x, f.y)); break; }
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
        col.position.set(f.x, 6, f.y); fx.temp(col, .6, { fade: 1 });
        sfx('awaken', nearK(f.x, f.y)); if (f === me) big('각성!', 1, '#ffd34a');
        break;
      }
      case 'kill': {
        const f = e.f, ch = chars.get(f.id);
        // 큐브로 부서짐
        fx.burst(f.x, .6, f.y, { n: 36, color: TEAM_COLORS[f.team], speed: 5, up: 6, life: 1.6, size: .15, drag: .8 });
        fx.burst(f.x, .6, f.y, { n: 10, color: f.h.look.accent, speed: 4, up: 6, life: 1.6, size: .13, drag: .8 });
        fx.burst(f.x, .6, f.y, { n: 16, color: '#ffffff', glow: true, speed: 6, up: 3, life: .4, size: .09, g: 0 });
        fx.ring(f.x, f.y, 2, TEAM_COLORS[f.team], .5); fx.flash(f.x, 1, f.y, TEAM_COLORS[f.team], 8, .4, 6);
        if (ch) ch.root.visible = false;
        feed(e.by, f);
        if (e.by === me) { sfx('kill'); big(me.streak >= 3 ? `${me.streak}연속 처치!` : '처치!', 1, '#ffcf3a'); slowmo = .35; }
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
      const lava = e.kind === 'lava';
      fx.burst(x, .3, y, { n: Math.round(18 + r * 10), color: lava ? '#ff5a10' : '#ffb347', glow: true, speed: 3 + r * 2.5, up: 4, life: .5, size: .16, g: 2 });
      fx.burst(x, .3, y, { n: Math.round(10 + r * 6), color: '#fff2b0', glow: true, speed: 2 + r * 2, up: 3, life: .25, size: .12, g: 0 });
      fx.puff(x, .2, y, { n: Math.round(6 + r * 4), color: lava ? '#3a2420' : '#4a4440', spread: r * .6, life: 1.3, size: .38 });
      fx.burst(x, .1, y, { n: 10, color: S.map.th.f2, speed: 4, up: 5, life: 1, size: .12 });
      fx.ring(x, y, r * 1.15, lava ? '#ff5a10' : '#ffcf8a', .35); fx.flash(x, 1, y, lava ? '#ff5a10' : '#ffb347', 9, .3, 4 + r * 3);
      shakeAt(x, y, .15 + r * .18); sfx(r > 1.3 ? 'bigboom' : 'boom', k);
      break;
    }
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
function updateChars(dt, t) {
  const me = player(), viewTeam = me ? me.team : 0;
  for (const f of S.fighters) {
    let ch = chars.get(f.id); if (!ch) ch = addChar(f);
    if (ch.hero !== f.h) { rebuildChar(f); ch = chars.get(f.id); }
    if (f.dead) { ch.root.visible = false; ch.label.el.style.display = 'none'; continue; }
    ch.root.visible = true;
    animate(ch, f, t, dt, S.t);
    // 덤불: 같은 편은 반투명, 상대는 보이지 않음
    let seen = true; if (f.team !== viewTeam && f.inBush) seen = S.fighters.some(a => a.team === viewTeam && !a.dead && visibleTo(a, f));
    setAlpha(ch, !seen ? 0 : f.inBush ? .45 : 1); ch.root.visible = seen || false;
    // 대쉬 잔상
    if (f.dash && Math.random() < .9) fx.spark(f.x + rnd(-.15, .15), .3 + f.z + rnd(0, .6), f.y + rnd(-.15, .15), 0, .3, 0, f.dash.invuln ? '#ffffff' : TEAM_COLORS[f.team], .3, .12);
    if (f.aw.t > 0 && Math.random() < .5) fx.spark(f.x + rnd(-.35, .35), rnd(.1, 1), f.y + rnd(-.35, .35), 0, rnd(1, 2), 0, '#ffd34a', .6, .07);
    if (f.dots.some(d => d.kind === 'fire') && Math.random() < .5) fx.spark(f.x + rnd(-.2, .2), rnd(.3, 1), f.y + rnd(-.2, .2), 0, 1.5, 0, '#ff7a1a', .4, .09);
    // 이름표
    const L = ch.label;
    if (!seen) { L.el.style.display = 'none'; continue; }
    tmpV.set(f.x, 1.55 + f.z, f.y); const [sx, sy, front] = toScreen(tmpV);
    L.el.style.display = front ? '' : 'none'; L.el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-100%)`;
    const hp = f.hp / f.mhp; if (hp !== L.last) { L.hp.style.width = hp * 100 + '%'; L.ghost.style.width = hp * 100 + '%'; L.last = hp; }
    if (L.aw) L.aw.style.width = (f.aw.t > 0 ? f.aw.t / 12.5 : f.aw.g / f.h.aw.need) * 100 + '%';
    if (L.sayT > 0) { L.sayT -= dt; if (L.sayT <= 0) L.say.textContent = ''; }
  }
}
function updateCamera(dt, t) {
  const me = player();
  let tx, tz, h = 10.8, back = 8.4;
  if (mode === 'play' && me) {
    tx = me.x + clamp(me.tx - me.x, -6, 6) * .12; tz = me.y + clamp(me.ty - me.y, -5, 5) * .12;
    tx = clamp(tx, 5, S.cols - 5); tz = clamp(tz, 3.2, S.rows - 3.2);
    if (touchUI || innerWidth / innerHeight < 1) { h = 13; back = 10; }
    camLook.x += (tx - camLook.x) * Math.min(1, dt * 7); camLook.z += (tz - camLook.z) * Math.min(1, dt * 7); camLook.y = 0;
    camPos.set(camLook.x, h, camLook.z + back);
  } else {      // 로비: 경기장을 천천히 돈다
    const a = t * .08, cx = S.cols / 2, cz = S.rows / 2;
    camLook.set(cx, 0, cz); camPos.set(cx + Math.sin(a) * 15, 13, cz + Math.cos(a) * 15);
  }
  camera.position.copy(camPos);
  const sh = fx.shake * fx.shake * .5;
  if (sh > 0) { camera.position.x += (Math.random() - .5) * sh; camera.position.y += (Math.random() - .5) * sh; camera.position.z += (Math.random() - .5) * sh; }
  camera.lookAt(camLook);
  fovKick = Math.max(0, fovKick - dt * 12);
  const baseF = innerWidth / innerHeight < 1 ? 52 : 36; camera.fov = baseF - fovKick; camera.updateProjectionMatrix();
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
  lastScore = [0, 0]; $('s0').textContent = 0; $('s1').textContent = 0;
  if (opts.player) { mode = 'play'; setupHud(); introCount = S.phaseT; endT = 0; const p = player(); camLook.set(p.x, 0, p.y); if (auto) p.bot = true; }
  else { mode = 'lobby'; $('hud').hidden = true; }
}
function attract() { begin({ mode: 'team', map: Math.floor(Math.random() * MAPS.length), bot: 1 }); }
function showResult() {
  const me = player(), w = S.winner, won = me && w === me.team;
  $('result').hidden = false;
  const h = $('resT'); h.textContent = w < 0 ? '무승부' : won ? '승리!' : '패배'; h.className = w < 0 ? '' : won ? 'win' : 'lose';
  $('resS').textContent = `${S.mode.name} · ${S.map.name} · ${S.score[0]} : ${S.score[1]}`;
  const rows = S.fighters.slice().sort((a, b) => a.team - b.team || b.kills - a.kills);
  $('resTable').innerHTML = '<tr><th>캐릭터</th><th>처치</th><th>쓰러짐</th><th>준 피해</th></tr>' + rows.map(f => `<tr class="${f.team ? 'r' : 'b'}${f.isPlayer ? ' me' : ''}"><td>${f.isPlayer ? '나 · ' : ''}${f.h.name}</td><td>${f.kills}</td><td>${f.deaths}</td><td>${f.dealt.toLocaleString()}</td></tr>`).join('');
  sfx(won ? 'win' : 'lose');
}
function setPause(on) { paused = on; $('pause').hidden = !on; if (on) mouse.down = false; }
$('resume').onclick = () => setPause(false);
$('quit').onclick = () => { setPause(false); toLobby(); };
$('again').onclick = () => { $('result').hidden = true; begin(lastOpts); };
$('toLobby').onclick = () => toLobby();
$('pauseBtn').onclick = () => setPause(true);
function toLobby() { $('result').hidden = true; $('hud').hidden = true; $('lobby').hidden = false; attract(); }

/* ---------- 로비 ---------- */
const portraits = {};
function makePortraits() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(200, 200); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#fff', '#556', 1.6)); const d = new THREE.DirectionalLight('#fff', 2.4); d.position.set(3, 4, 4); sc.add(d);
  sc.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture; sc.environmentIntensity = .3;
  const cam = new THREE.PerspectiveCamera(30, 1, .1, 20); cam.position.set(.35, 1.25, 2.7); cam.lookAt(.12, .62, 0);
  for (const id of ROSTER) {
    const ch = makeCharacter(HEROES[id], 0); ch.ring.visible = false; sc.add(ch.root);
    animate(ch, { x: 0, y: 0, z: 0, aim: .35, moving: 0, swingT: -9, swingKind: '', flash: 0, stun: 0, spawnT: 0, aw: { t: 0 }, dots: [], hero: id, id: 1 }, 0, .016, 0, cam); ch.fig.rotation.x = 0;
    r.render(sc, cam); portraits[id] = r.domElement.toDataURL(); sc.remove(ch.root);
  }
  r.dispose();
}
function buildLobby() {
  const hl = $('heroList'); hl.innerHTML = '';
  for (const id of ROSTER) {
    const h = HEROES[id], el = document.createElement('div'); el.className = 'hero' + (id === pick.hero ? ' on' : '');
    el.innerHTML = `<img src="${portraits[id]}" alt=""><span>${h.name}</span>`;
    el.onclick = () => { pick.hero = id; SS('hero', id); sfx('click'); buildLobby(); };
    hl.appendChild(el);
  }
  const h = HEROES[pick.hero];
  $('heroDetail').innerHTML = `<h2>${h.name}</h2><div class="blurb">${h.blurb}</div>
    <div class="stats"><div>체력 <b>${h.hp.toLocaleString()}</b></div><div>공격 <b>${h.type === 'melee' ? '근접' : '원거리'}</b> · ${h.cd}초마다</div><div>사거리 <b>${h.range}</b>타일</div><div>무기 <b>${h.weapon}</b></div></div>
    <div class="pas"><b>패시브 · ${h.passive.name}</b> — ${h.passive.desc}</div>
    <div class="ul"><b>궁극기 · ${h.ult.name}</b> — ${h.ult.desc} (45초, 처치하면 10초 줄어듦)</div>
    <div class="awk"><b>각성</b> — ${h.aw.desc} (12.5초, 스킬·궁극기 충전 2배)</div>`;
  let lo = pick.lo[pick.hero]; if (!Array.isArray(lo) || lo.length !== 2 || !lo.every(k => h.skills.some(s => s.id === k))) lo = h.loadout.slice();
  pick.lo[pick.hero] = lo;
  const sl = $('skillList'); sl.innerHTML = '';
  for (const s of h.skills) {
    const i = lo.indexOf(s.id), el = document.createElement('div'); el.className = 'sk' + (i >= 0 ? ' on' : '');
    el.innerHTML = `<div class="i">${s.icon}</div><div><div class="t">${s.name}<em>${s.tag}</em></div><div class="d">${s.desc}</div></div><div class="n">${i >= 0 ? (i === 0 ? '1번 · F' : '2번 · E') : ''}</div>`;
    el.onclick = () => {
      const cur = pick.lo[pick.hero]; const k = cur.indexOf(s.id);
      if (k >= 0) { if (cur.length > 1) cur.splice(k, 1); } else { cur.push(s.id); if (cur.length > 2) cur.shift(); }
      if (cur.length < 2) { const other = h.skills.find(x => !cur.includes(x.id)); cur.push(other.id); }
      SS('lo', JSON.stringify(pick.lo)); sfx('click'); buildLobby();
    };
    sl.appendChild(el);
  }
}
function initOptions() {
  $('optMode').innerHTML = Object.values(MODES).map(m => `<option value="${m.id}">${m.name} — ${m.desc}</option>`).join('');
  $('optMode').value = pick.mode;
  $('optMap').innerHTML = '<option value="-1">무작위</option>' + MAPS.map((m, i) => `<option value="${i}">${m.name}</option>`).join('');
  $('optMap').value = pick.map; $('optBot').value = pick.bot; $('optQ').value = quality;
  $('optMode').onchange = e => { pick.mode = e.target.value; SS('mode', pick.mode); };
  $('optMap').onchange = e => { pick.map = e.target.value; SS('map', pick.map); };
  $('optBot').onchange = e => { pick.bot = +e.target.value; SS('bot', pick.bot); };
  $('optQ').onchange = e => { quality = e.target.value; SS('q', quality); applyQuality(); bloom.strength = quality === 'high' ? (world ? world.look.bloom : .6) : 0; };
  $('play').onclick = () => {
    initAudio(); sfx('click');
    const mi = +pick.map;
    begin({ mode: pick.mode, map: mi >= 0 ? mi : Math.floor(Math.random() * MAPS.length), bot: pick.bot, player: { hero: pick.hero, loadout: pick.lo[pick.hero], name: '나' } });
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
    if (mode === 'play' && me && !auto) readPlayer(me);
    simAcc += dt;
    let n = 0;
    while (simAcc >= SIM_DT && n < 4) {
      for (const f of S.fighters) if (f.bot) think(f, SIM_DT);
      step(SIM_DT); onEvents(); simAcc -= SIM_DT; n++;
      if (me && !auto) { me.input.fire = mouse.down && !touchUI; }
    }
    if (n === 4) simAcc = 0;
    // 숫자 세기
    if (mode === 'play' && S.phase === 'intro' && introCount > 0) {
      const before = Math.ceil(introCount); introCount -= dt; const after = Math.ceil(introCount);
      if (after !== before && after > 0) { big(String(after), .6); sfx('count'); }
    }
    if (mode === 'play' && S.phase === 'end') { endT -= dt; if (endT <= 0 && $('result').hidden && endT > -99) { endT = -100; showResult(); } }
    if (mode === 'lobby' && S.phase === 'end' && S.phaseT <= 0) attract();
    if (centerT > 0) { centerT -= dt; if (centerT <= 0) $('center').textContent = ''; }
    updateChars(dt, t);
    fx.sync(dt * scale, t); fx.update(dt * scale);
    world && world.update(t, S.fighters);
    updateMotes(dt, t);
    updateAim(me);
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
makePortraits();
initOptions(); buildLobby();
if ('ontouchstart' in window && matchMedia('(pointer: coarse)').matches) touchSetup();
attract();
$('loading').remove();
requestAnimationFrame(frame);
if (params.has('play')) $('play').click();
window.__S = S;
window.__adv = sec => { for (let i = 0; i < sec * 60; i++) { for (const f of S.fighters) if (f.bot) think(f, SIM_DT); step(SIM_DT); onEvents(); } };      // 시험용: 판을 빨리 감기
