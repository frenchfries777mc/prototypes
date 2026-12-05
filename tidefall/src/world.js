// 섬 지형, 바다, 소품. 높이 함수 hgt(x,z) 하나가 지형·이동·잠김 판정의 기준이다.
import * as THREE from 'three';

export const R = 120;      // 섬 반지름
export const TOP = 9;      // 가운데 신전 바닥 높이
export const PLAT = 9;     // 신전 바닥 반지름

let seed = 11;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export const vn = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return hash(xi, yi) * (1 - u) * (1 - v) + hash(xi + 1, yi) * u * (1 - v) + hash(xi, yi + 1) * (1 - u) * v + hash(xi + 1, yi + 1) * u * v;
};
export const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 가운데가 높고 바깥이 낮은 완만한 원뿔이라, 수위가 오르면 섬이 바깥부터 줄어든다.
export function hgt(x, z) {
  const d = Math.hypot(x, z);
  if (d <= PLAT) return TOP;
  if (d >= R) return -0.3 - (d - R) * 0.3;
  const t = 1 - (d - PLAT) / (R - PLAT);
  const n = (vn(x * 0.06 + 40, z * 0.06 + 40) - 0.5) * 1.6 + (vn(x * 0.2, z * 0.2) - 0.5) * 0.5;
  return TOP * Math.pow(t, 1.3) + n * ss(PLAT, PLAT + 8, d) * ss(0, 0.15, t) - 0.3 * (1 - ss(0, 0.1, t));
}

// 한 판의 수위 일정(초). 1단계는 그대로, 이후 단계마다 차오른다.
export const PHASES = [
  { name: '1단계 · 파밍', until: 240, from: 0, to: 0, next: '바다가 차오르기까지' },
  { name: '2단계 · 밀물', until: 420, from: 0, to: 3.5, next: '다음 단계까지' },
  { name: '3단계 · 압박', until: 570, from: 3.5, to: 6.5, next: '다음 단계까지' },
  { name: '4단계 · 결전', until: 660, from: 6.5, to: 8.6, next: '섬이 모두 잠기기까지' },
];
export const END_TIME = 690; // 결전 뒤 30초 동안 신전까지 잠긴다
export function phaseAt(t) {
  let start = 0;
  for (let i = 0; i < PHASES.length; i++) {
    const p = PHASES[i];
    if (t < p.until) return { i, p, k: (t - start) / (p.until - start), left: p.until - t };
    start = p.until;
  }
  return { i: 3, p: PHASES[3], k: 1, left: Math.max(0, END_TIME - t), over: true };
}
export function seaAt(t) {
  const ph = phaseAt(t);
  if (ph.over) return 8.6 + Math.min(1, (t - 660) / 30) * 1.6;
  return ph.p.from + (ph.p.to - ph.p.from) * ph.k;
}

const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.85, ...o });

export function buildWorld(scene) {
  const solids = [];   // 통과 못 하는 원기둥들 {x,z,r}
  const seaU = { value: 0 };

  // 지형
  {
    const g = new THREE.PlaneGeometry(330, 330, 180, 180).toNonIndexed();
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, jt = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = p.getX(i).toFixed(2) + ',' + p.getZ(i).toFixed(2);
      if (!jt.has(k)) jt.set(k, [(rnd() - 0.5) * 1.1, (rnd() - 0.5) * 1.1]);
      const j = jt.get(k);
      p.setX(i, p.getX(i) + j[0]); p.setZ(i, p.getZ(i) + j[1]);
    }
    for (let i = 0; i < p.count; i++) p.setY(i, hgt(p.getX(i), p.getZ(i)));
    const col = new Float32Array(p.count * 3), c = new THREE.Color(), c2 = new THREE.Color();
    for (let i = 0; i < p.count; i += 3) {
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, x = p.getX(i), z = p.getZ(i), j = rnd();
      const d = Math.hypot(x, z);
      if (y < -0.3) c.set('#b9a56c').multiplyScalar(0.85 + j * 0.15);
      else if (y < 0.5) c.set('#e2cf96').multiplyScalar(0.92 + j * 0.1);
      else if (d < PLAT + 1.5) c.set('#b9b3a4').multiplyScalar(0.9 + j * 0.12);
      else c.set(j < 0.5 ? '#7db463' : '#8fc470').lerp(c2.set('#5f9d50'), vn(x * 0.08, z * 0.08) * 0.8);
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r; col[(i + k) * 3 + 1] = c.g; col[(i + k) * 3 + 2] = c.b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
    // 수위 근처에 흰 물거품 띠와 젖은 모래 띠를 그린다(수위가 올라도 따라온다).
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uSea = seaU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWY=(modelMatrix*vec4(transformed,1.0)).y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWY;uniform float uSea;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat dw=vWY-uSea;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.84,0.76,0.52),smoothstep(0.7,0.2,dw)*step(0.0,dw)*0.85);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.96,0.98,0.94),smoothstep(0.16,0.0,abs(dw)));');
    };
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m);
  }

  // 바다
  const water = (() => {
    const g = new THREE.PlaneGeometry(520, 520, 64, 64).toNonIndexed();
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, m0 = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = p.getX(i).toFixed(1) + ',' + p.getZ(i).toFixed(1);
      if (!m0.has(k)) m0.set(k, (rnd() - 0.5) * 0.3);
      p.setY(i, m0.get(k));
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#2f9fc0', transparent: true, opacity: 0.76, roughness: 0.12, metalness: 0.25, flatShading: true }));
    m.receiveShadow = true; scene.add(m); return m;
  })();

  // 소품은 한 종류씩 묶어서 그린다(그리는 횟수를 줄인다).
  const dummy = new THREE.Object3D();
  function inst(geo, mat, list) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0); dummy.scale.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    });
    im.castShadow = true; im.receiveShadow = true; scene.add(im); return im;
  }
  const free = (x, z, r) => solids.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + r + 1.2);

  // 유적 기둥: 무리 지어 세운다
  const shafts = [], bases = [], caps = [], stubs = [];
  for (let c = 0; c < 26; c++) {
    const a = rnd() * 6.283, d = 18 + rnd() * (R - 26), cx = Math.cos(a) * d, cz = Math.sin(a) * d, n = 3 + Math.floor(rnd() * 4), rot = rnd() * 3;
    for (let i = 0; i < n; i++) {
      const x = cx + Math.cos(rot) * (i - n / 2) * 3.6 + (rnd() - 0.5), z = cz + Math.sin(rot) * (i - n / 2) * 3.6 + (rnd() - 0.5);
      if (!free(x, z, 0.8)) continue;
      const y = hgt(x, z) - 0.2, broken = rnd() < 0.35, h = broken ? 1 + rnd() * 1.2 : 3.4 + rnd() * 0.8;
      bases.push({ x, y: y + 0.25, z });
      (broken ? stubs : shafts).push({ x, y: y + 0.5 + h / 2, z, sy: h, rz: broken ? 0.06 : 0 });
      if (!broken) caps.push({ x, y: y + 0.5 + h + 0.22, z });
      solids.push({ x, z, r: 0.8 });
    }
  }
  // 신전: 바닥과 둘레 기둥, 가운데 수정
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * 6.283 + 0.31, x = Math.cos(a) * (PLAT - 1.2), z = Math.sin(a) * (PLAT - 1.2), broken = i % 3 === 1, h = broken ? 1.3 : 3.8;
    bases.push({ x, y: TOP + 0.3, z });
    (broken ? stubs : shafts).push({ x, y: TOP + 0.55 + h / 2, z, sy: h });
    if (!broken) caps.push({ x, y: TOP + 0.55 + h + 0.22, z });
    solids.push({ x, z, r: 0.8 });
  }
  const stone = M('#cfc8b6'), stoneD = M('#a8a08d');
  inst(new THREE.CylinderGeometry(0.5, 0.58, 1, 7), stone, shafts);
  inst(new THREE.CylinderGeometry(0.5, 0.58, 1, 7), stone, stubs);
  inst(new THREE.BoxGeometry(1.5, 0.5, 1.5), stoneD, bases);
  inst(new THREE.BoxGeometry(1.5, 0.45, 1.5), stone, caps);
  {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(PLAT + 0.6, PLAT + 1.2, 0.5, 14), stoneD); fl.position.y = TOP - 0.2; fl.receiveShadow = true; scene.add(fl);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 1.8), stoneD); ped.position.set(0, TOP + 0.5, -4.5); ped.castShadow = true; scene.add(ped);
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), new THREE.MeshStandardMaterial({ color: '#9ff6ff', emissive: '#3fd8f0', emissiveIntensity: 2, flatShading: true }));
    cr.position.set(0, TOP + 2.4, -4.5); cr.scale.y = 1.6; scene.add(cr);
    const pl = new THREE.PointLight('#6fe8ff', 60, 16); pl.position.set(0, TOP + 2.4, -4); scene.add(pl);
    solids.push({ x: 0, z: -4.5, r: 1.3 });
    world_crystal = cr;
  }

  // 나무와 바위
  const trunks = [], can1 = [], can2 = [], can3 = [], rocks = [];
  for (let i = 0; i < 230; i++) {
    const a = rnd() * 6.283, d = 14 + Math.sqrt(rnd()) * (R - 20), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!free(x, z, 0.7)) continue;
    const y = hgt(x, z), s = 0.9 + rnd() * 0.5;
    trunks.push({ x, y: y + 0.9 * s, z, s });
    can1.push({ x: x + (rnd() - 0.5) * 0.6, y: y + 2.1 * s, z: z + (rnd() - 0.5) * 0.6, s: s * 1.25, rx: rnd() * 3, ry: rnd() * 3 });
    can2.push({ x: x + (rnd() - 0.5) * 0.6, y: y + 2.85 * s, z: z + (rnd() - 0.5) * 0.6, s: s, rx: rnd() * 3, ry: rnd() * 3 });
    can3.push({ x: x + (rnd() - 0.5) * 0.6, y: y + 3.6 * s, z: z + (rnd() - 0.5) * 0.6, s: s * 0.75, rx: rnd() * 3, ry: rnd() * 3 });
    solids.push({ x, z, r: 0.55 });
  }
  for (let i = 0; i < 90; i++) {
    const a = rnd() * 6.283, d = 12 + Math.sqrt(rnd()) * (R - 14), x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.7 + rnd() * 0.8;
    if (!free(x, z, s)) continue;
    rocks.push({ x, y: hgt(x, z) + 0.3 * s, z, sx: 0.9 * s, sy: 0.63 * s, sz: 0.9 * s, rx: rnd(), ry: rnd() * 3, rz: rnd() });
    solids.push({ x, z, r: 0.85 * s });
  }
  inst(new THREE.CylinderGeometry(0.22, 0.34, 1.8, 5), M('#7a5230'), trunks);
  inst(new THREE.IcosahedronGeometry(1, 0), M('#3f8f55'), can1);
  inst(new THREE.IcosahedronGeometry(1, 0), M('#2f7a48'), can2);
  inst(new THREE.IcosahedronGeometry(1, 0), M('#57a765'), can3);
  inst(new THREE.DodecahedronGeometry(1, 0), M('#8f97a1'), rocks);

  // 충돌 검사용 격자
  const CELL = 8, grid = new Map();
  for (const s of solids) {
    const k = Math.floor(s.x / CELL) + ',' + Math.floor(s.z / CELL);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(s);
  }
  // 원(반지름 r)을 소품 밖으로 밀어낸다
  function pushOut(pos, r) {
    const gx = Math.floor(pos.x / CELL), gz = Math.floor(pos.z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const list = grid.get((gx + i) + ',' + (gz + j)); if (!list) continue;
      for (const s of list) {
        const dx = pos.x - s.x, dz = pos.z - s.z, d = Math.hypot(dx, dz), m = s.r + r;
        if (d < m && d > 0.0001) { pos.x = s.x + dx / d * m; pos.z = s.z + dz / d * m; }
      }
    }
  }
  return { water, seaU, pushOut, crystal: world_crystal };
}
let world_crystal = null;
