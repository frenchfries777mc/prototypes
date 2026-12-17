// 맵 문자열을 큐브 세계로: 바닥 타일, 벽, 덤불, 물·용암, 패드, 그리고 경기장 밖 소품(건물·나무).
import * as THREE from 'three';
import { WALL_PNG } from './wallart.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/* 맵마다 하늘·빛·소품 */
export const LOOK = {
  roof:   { sky: '#1a1838', fog: '#1d1a40', hemi: ['#8f88ff', '#2a1f3a', .9], sun: ['#ffe2b8', 2.2], exposure: 1.05, bloom: .75, props: 'city', mote: '#ffe08a', night: 1 },
  lake:   { sky: '#8fb6d4', fog: '#a4c6de', hemi: ['#dfefff', '#5f7f9c', .9], sun: ['#fff6e8', 2.0], exposure: .78, bloom: .3, th: .97, props: 'pines', mote: '#ffffff', snow: 1 },
  forge:  { sky: '#1b1413', fog: '#24160f', hemi: ['#ffb08a', '#2a1410', .7], sun: ['#ffb27a', 1.6], exposure: 1.1, bloom: .9, props: 'factory', mote: '#ff8a3a', embers: 1 },
  forest: { sky: '#8fc6a0', fog: '#a3d0ad', hemi: ['#fff6d8', '#2f5d3a', 1.1], sun: ['#fff1cc', 2.4], exposure: .92, bloom: .4, th: .92, props: 'trees', mote: '#f6ff9a' },
  desert: { sky: '#f0c890', fog: '#e8c79a', hemi: ['#fff2dc', '#8a6a44', 1.1], sun: ['#fff0d0', 2.6], exposure: .9, bloom: .35, th: .95, props: 'trees', mote: '#fff2c0' },
  neon:   { sky: '#0d0820', fog: '#140b2c', hemi: ['#7c5cff', '#160c2a', .8], sun: ['#c8b8ff', 1.6], exposure: 1.1, bloom: 1.0, props: 'neon', mote: '#ff5ce1', night: 1 },
};

const LOOK_OF = { flag_desert: 'desert', flag_forest: 'forest', flag_city: 'neon', flag_lava: 'forge', flag_castle: 'forest', flag_canal: 'forest', big_island: 'desert', big_temple: 'desert', big_snow: 'lake', big_crater: 'forge' };
export const lookOf = map => LOOK[map.id] || LOOK[LOOK_OF[map.id]] || LOOK.forest;
/* 옆면 UV 를 높이만큼 늘려 벽돌이 늘어나지 않게 */
function wallGeo(h) {
  const g = new THREE.BoxGeometry(1, h, 1), uv = g.attributes.uv;
  for (let face = 0; face < 6; face++) { if (face === 2 || face === 3) continue; for (let k = 0; k < 4; k++) { const i = face * 4 + k; uv.setY(i, uv.getY(i) * h); } }
  return g;
}
function inst(geo, mat, list, shadow = true, receive = true) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((o, i) => {
    e.set(o.rx || 0, o.ry || 0, o.rz || 0); q.setFromEuler(e);
    M.compose(new THREE.Vector3(o.x, o.y, o.z), q, new THREE.Vector3(o.sx, o.sy, o.sz)); m.setMatrixAt(i, M);
    if (o.c) m.setColorAt(i, o.c);
  });
  m.count = list.length; m.castShadow = shadow; m.receiveShadow = receive;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  return m;
}
const C = c => new THREE.Color(c);
/* 픽셀 무늬 (회색조): 인스턴스 색과 곱해져 맵마다 다른 색이 된다 */
function pixTex(draw, n = 32) {
  const cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d');
  const px = (x, y, v) => { g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 1, 1); };
  draw(px, n);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const TEX = {};
const brickTex = () => TEX.brick ||= pixTex((px, n) => {      // 벽 옆면: 원작처럼 거의 단색, 한 칸마다 얇은 테두리만
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const e = Math.min(x, y, n - 1 - x, n - 1 - y);
    px(x, y, e === 0 ? 200 : y < 2 ? 246 : 236);
  }
});
const slabTex = () => TEX.slab ||= pixTex((px, n) => {        // 벽 윗면: 단색 + 가장자리
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const e = Math.min(x, y, n - 1 - x, n - 1 - y); px(x, y, e === 0 ? 205 : 245); }
});
const floorTex = () => TEX.floor ||= pixTex((px, n) => {      // 바닥 타일: 가장자리 홈 + 잔무늬
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const e = Math.min(x, y, n - 1 - x, n - 1 - y);
    let v = 245;
    if (e === 0) v = 222;
    px(x, y, v);
  }
});
/* 원작 SeumArena 지도 그림(arena-src/mapart.js)에서 그대로 떼어 온 벽 그림: 윗면 판석(_top)과 앞면 널빤지(_front) */
const ORIG = {};
function origTex(id, part) {
  const key = id + part; if (ORIG[key]) return ORIG[key];
  const t = new THREE.TextureLoader().load(WALL_PNG[`${id}_${part}`]);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return ORIG[key] = t;
}
/* 벽 옆면 = 원작에서 벽 한 칸이 보이는 모습 그대로: 위에 판석(윗면 그림)을 칸 수만큼 쌓고, 맨 아래에 널빤지 앞면 */
const PANEL = 1, STRIP = 42 / 64;      // 원작 비율: 한 칸 64px, 앞면 42px
const wallH = border => (border ? 3 : 2) * PANEL + STRIP;
function sideTex(id, n, crackAt) {
  const key = id + n + ':' + crackAt; if (ORIG[key]) return ORIG[key];
  const W = 128, P = 128, F = 84, cv = document.createElement('canvas'); cv.width = W; cv.height = n * P + F;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const load = part => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = WALL_PNG[`${id}_${part}`]; });
  Promise.all([load('top'), load('crack'), load('front')]).then(([top, crack, front]) => {
    const g = cv.getContext('2d');
    for (let i = 0; i < n; i++) { const im = i === crackAt && crack ? crack : top; if (im) g.drawImage(im, 0, i * P, W, P); }
    if (front) g.drawImage(front, 0, n * P, W, F);
    t.needsUpdate = true;
  });
  return ORIG[key] = t;
}
const WALL_ART = ['flag_desert', 'flag_forest', 'flag_city', 'flag_lava', 'flag_castle', 'flag_canal', 'big_island', 'big_temple', 'big_snow', 'big_crater'];
const jit = (c, a, b, k) => C(c).offsetHSL(0, 0, (hash(a, b) - .5) * k);

export function buildWorld(scene, map) {
  const g = new THREE.Group(); scene.add(g);
  const grid = map.grid, R = grid.length, W = grid[0].length, th = map.th, look = lookOf(map);
  const anim = [], art = WALL_ART.includes(map.id);
  const wallsC = [], wallsB = [], floor = [], ice = [], walls = [], caps = [], bush = [], water = [], bed = [], pads = [], deco = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < W; c++) {
    const t = grid[r][c], x = c + .5, z = r + .5, mc = Math.min(c, W - 1 - c);      // mc: 거울 대칭 무늬
    const checker = (c + r) % 2 ? th.f1 : th.f2;
    if (t === '#') {
      const border = c === 0 || r === 0 || c === W - 1 || r === R - 1;
      const h = art ? wallH(border) : border ? 3 : 2.2, cr = art && !border && hash(mc + 11, r + 3) < .3;
      (border ? wallsB : cr ? wallsC : walls).push({ x, y: h / 2, z, sx: 1, sy: 1, sz: 1, c: art ? C('#ffffff') : jit(th.ws, mc, r, .06) });
      caps.push({ x, y: h + .04, z, sx: art ? 1 : 1.02, sy: .08, sz: art ? 1 : 1.02, c: art ? C('#ffffff') : jit(th.wt, mc + 7, r, .08) });
      if (false) caps.push({ x: x + (hash(mc, r + 2) - .5) * .5, y: h + .2, z: z + (hash(mc + 2, r) - .5) * .5, sx: .3, sy: .14, sz: .3, c: jit(th.wt, mc, r + 5, .12) });
      continue;
    }
    if (t === 'w') {
      bed.push({ x, y: -.45, z, sx: 1, sy: .3, sz: 1, c: C(th.wa).multiplyScalar(.45) });
      water.push({ x, y: -.12, z, sx: 1, sy: .06, sz: 1, c: jit((c + r) % 2 ? th.wa : th.wa2, c, r, .05), ph: hash(c, r) * 6 });
      continue;
    }
    const fy = (hash(mc, r) - .5) * .04;
    if (t === 'i') ice.push({ x, y: -.15 + fy, z, sx: 1, sy: .3, sz: 1, c: jit('#b9dcf0', mc, r, .05) });
    else floor.push({ x, y: -.15 + fy, z, sx: 1, sy: .3, sz: 1, c: jit(checker, mc, r, .03) });
    if (t === 'g') {
      const n = 6 + Math.floor(hash(mc, r + 1) * 3);
      for (let k = 0; k < n; k++) {
        const h = .6 + hash(mc + k, r) * .7, s = .3 + hash(mc, r + k) * .22;
        const bx = x + (hash(mc + k * 3, r + 1) - .5) * .6 * (c < W / 2 ? 1 : -1), bz = z + (hash(mc + 1, r + k * 3) - .5) * .6;
        bush.push({ x: bx, y: h / 2, z: bz, sx: s, sy: h, sz: s, ry: hash(mc, r * k) * 1.5, c: jit(k % 2 ? th.b1 : th.b2, mc + k, r, .1), ph: hash(c, r + k) * 6, h, c0: c, r0: r });
      }
    }
    if (t === 'h') pads.push({ kind: 'h', x, z });
    if (t === 'p') pads.push({ kind: 'p', x, z, dir: c < W / 2 ? 1 : -1 });
    if (t === 'v') pads.push({ kind: 'v', x, z });
  }
  const stdM = o => new THREE.MeshStandardMaterial(Object.assign({ color: '#fff', roughness: .85 }, o));
  g.add(inst(BOX, stdM({ map: floorTex() }), floor, false, true));
  if (ice.length) g.add(inst(BOX, stdM({ roughness: .08, metalness: .1 }), ice, false, true));
  if (art) {      // 옆면은 원작 벽 앞면(널빤지)을 벽 높이에 맞춰 세우고, 윗면은 원작 판석
    const top = stdM({ roughness: .85, map: origTex(map.id, 'top') }), side = (n, c) => stdM({ roughness: .9, map: sideTex(map.id, n, c) });
    g.add(inst(new THREE.BoxGeometry(1, wallH(false), 1), side(2, -1), walls, true, true));
    if (wallsC.length) g.add(inst(new THREE.BoxGeometry(1, wallH(false), 1), side(2, 0), wallsC, true, true));
    g.add(inst(new THREE.BoxGeometry(1, wallH(true), 1), side(3, -1), wallsB, true, true));
    g.add(inst(BOX, top, caps, true, true));
  } else {
    g.add(inst(wallGeo(2.2), stdM({ roughness: .8, map: brickTex() }), walls, true, true));
    g.add(inst(wallGeo(3), stdM({ roughness: .8, map: brickTex() }), wallsB, true, true));
    g.add(inst(BOX, stdM({ roughness: .7, map: slabTex() }), caps, true, true));
  }
  if (bed.length) g.add(inst(BOX, stdM({ roughness: 1 }), bed, false, true));
  // 물 / 용암
  const lava = map.id === 'forge';
  let waterMesh = null;
  if (water.length) {
    waterMesh = inst(BOX, stdM(lava ? { emissive: '#ff4a08', emissiveIntensity: .7, roughness: .6 } : { transparent: true, opacity: .82, roughness: .05, metalness: .2 }), water, false, true);
    g.add(waterMesh);
    anim.push(t => {
      const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      water.forEach((o, i) => { s.set(1, .06, 1); M.compose(new THREE.Vector3(o.x, -.13 + Math.sin(t * 1.6 + o.ph + o.x * .5) * .035, o.z), q, s); waterMesh.setMatrixAt(i, M); });
      waterMesh.instanceMatrix.needsUpdate = true;
      if (lava) waterMesh.material.emissiveIntensity = .6 + Math.sin(t * 2) * .15;
    });
  }
  // 덤불 (흔들림)
  let bushMesh = null;
  if (bush.length) {
    bushMesh = inst(BOX, stdM({ roughness: .9 }), bush, true, true); g.add(bushMesh);
  }
  // 패드
  const padMats = {
    h: stdM({ color: '#5dff8a', emissive: '#2cff6a', emissiveIntensity: 1.2 }),
    p: stdM({ color: '#7fe9ff', emissive: '#29d4ff', emissiveIntensity: 1.2 }),
    v: stdM({ color: '#ff8a3a', emissive: '#ff4a00', emissiveIntensity: 1.5 }),
  };
  const padObjs = [];
  for (const p of pads) {
    const pg = new THREE.Group(); pg.position.set(p.x, .01, p.z); g.add(pg);
    const base = new THREE.Mesh(BOX, stdM({ color: '#22262e', roughness: .5 })); base.scale.set(.9, .05, .9); base.receiveShadow = true; pg.add(base);
    const add = (sx, sz, x, z, ry = 0) => { const m = new THREE.Mesh(BOX, padMats[p.kind]); m.scale.set(sx, .06, sz); m.position.set(x, .04, z); m.rotation.y = ry; pg.add(m); return m; };
    if (p.kind === 'h') { add(.56, .16, 0, 0); add(.16, .56, 0, 0); }
    if (p.kind === 'p') { for (const k of [-.18, .14]) { add(.3, .08, k * p.dir, -.1, -.7 * p.dir); add(.3, .08, k * p.dir, .1, .7 * p.dir); } }
    if (p.kind === 'v') { for (let i = 0; i < 4; i++) add(.5, .06, (hash(i, p.x) - .5) * .4, (hash(p.z, i) - .5) * .5, hash(i, i + p.x) * 3); }
    padObjs.push(pg);
  }
  anim.push(t => {
    padMats.h.emissiveIntensity = 1 + Math.sin(t * 3) * .5; padMats.p.emissiveIntensity = 1 + Math.sin(t * 6) * .5; padMats.v.emissiveIntensity = 1.2 + Math.sin(t * 4.3) * .6;
  });
  // 경기장 밖 땅 + 소품
  const groundC = C(th.f1).lerp(C(look.fog), .35).multiplyScalar(.75);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), stdM({ color: groundC, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(W / 2, -.31, R / 2); ground.receiveShadow = true; g.add(ground);
  buildProps(g, look, W, R, th);
  return {
    group: g, look,
    update(t, fighters, eye) {
      for (const a of anim) a(t);
      if (bushMesh) {     // 덤불 흔들기: 안에 누가 있으면 크게
        const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
        bush.forEach((o, i) => {
          let k = .04;
          for (const f of fighters) if (!f.dead && Math.floor(f.x) === o.c0 && Math.floor(f.y) === o.r0) k = .1 + Math.min(1, f.moving) * .12;
          o.k = (o.k ?? k) + (k - (o.k ?? k)) * .1;
          const near = eye ? Math.hypot(o.x - eye.x, o.z - eye.z) : 9, k2 = near < 1.6 ? Math.max(.12, (near - .5) / 1.1) : 1;      // 1인칭: 내가 들어간 덤불은 낮아져서 앞이 보이게
          e.set(Math.sin(t * 2.4 + o.ph) * o.k, o.ry, Math.cos(t * 2.1 + o.ph) * o.k); q.setFromEuler(e); s.set(o.sx, o.sy * k2, o.sz); p.set(o.x, o.y * k2, o.z);
          M.compose(p, q, s); bushMesh.setMatrixAt(i, M);
        });
        bushMesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() { scene.remove(g); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); },
  };
}

function buildProps(g, look, W, R, th) {
  const solid = [], glowL = [], spots = [];
  // 경기장 둘레 바깥 고리 모양 자리
  for (let i = 0; i < 260; i++) {
    const x = -10 + hash(i, 1) * (W + 20), z = -8 + hash(i, 2) * (R + 16);
    if (x > -1.2 && x < W + 1.2 && z > -1.2 && z < R + 1.2) continue;
    spots.push({ x, z, k: hash(i, 3), i });
  }
  const city = look.props === 'city' || look.props === 'neon';
  for (const p of spots) {
    if (city) {
      const w = .8 + p.k * 1.6, d = .8 + hash(p.i, 5) * 1.6, h = 1 + hash(p.i, 6) ** 2 * 7;
      solid.push({ x: p.x, y: h / 2 - .3, z: p.z, sx: w, sy: h, sz: d, c: C(look.props === 'neon' ? '#241a44' : '#2c2a52').offsetHSL(0, 0, (p.k - .5) * .06) });
      for (let y = .4; y < h - .4; y += .55) for (const side of [-1, 1]) if (hash(p.i, y * 10 + side) > .45)
        glowL.push({ x: p.x + (side * w / 2) * (hash(p.i, 9) > .5 ? 1 : 0), y: y - .3, z: p.z + (side * d / 2) * (hash(p.i, 9) > .5 ? 0 : 1) + .001, sx: hash(p.i, 9) > .5 ? .05 : w * .5, sy: .22, sz: hash(p.i, 9) > .5 ? d * .5 : .05, c: C(look.props === 'neon' ? (hash(p.i, y) > .5 ? '#ff4fd8' : '#3ff0ff') : '#ffd27a') });
    } else if (look.props === 'factory') {
      const h = .8 + p.k * 3;
      solid.push({ x: p.x, y: h / 2 - .3, z: p.z, sx: .9, sy: h, sz: .9, c: C('#3a3436').offsetHSL(0, 0, (p.k - .5) * .1) });
      if (hash(p.i, 7) > .6) glowL.push({ x: p.x, y: h - .25, z: p.z, sx: .95, sy: .1, sz: .95, c: C('#ff6a1a') });
    } else {
      // 나무 / 눈 덮인 소나무
      const h = 1 + p.k * 1.6, snow = look.props === 'pines';
      solid.push({ x: p.x, y: h * .3 - .3, z: p.z, sx: .22, sy: h * .6, sz: .22, c: C('#6b4423') });
      const leaf = snow ? '#2f6f5c' : (hash(p.i, 4) > .5 ? th.b1 : th.b2);
      for (let k = 0; k < 3; k++) {
        const s = (snow ? 1.1 - k * .3 : .9 + hash(p.i, k) * .4) * (.8 + p.k * .5);
        solid.push({ x: p.x, y: h * .45 + k * (snow ? .42 : .35), z: p.z, sx: s, sy: snow ? .38 : .55, sz: s, ry: k * .4, c: C(leaf).offsetHSL(0, 0, (hash(p.i, k + 4) - .5) * .1) });
        if (snow) solid.push({ x: p.x, y: h * .45 + k * .42 + .2, z: p.z, sx: s * .8, sy: .06, sz: s * .8, ry: k * .4, c: C('#f2f8ff') });
      }
    }
  }
  if (solid.length) g.add(inst(BOX, new THREE.MeshStandardMaterial({ roughness: .85 }), solid, true, true));
  if (glowL.length) g.add(inst(BOX, new THREE.MeshBasicMaterial({ toneMapped: false }), glowL, false, false));
}
