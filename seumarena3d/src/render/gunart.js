// 무기 그림(guns2d.js 의 SVG)을 그대로 픽셀로 찍어서
//  - 1인칭 손에 든 무기: 픽셀 하나 = 작은 큐브 하나 (옆모습이 그림과 똑같은 큐브 총)
//  - 다른 스틱맨이 든 무기: 그림을 그대로 붙인 판
// 으로 쓴다. 그림이 바뀌면 3D 도 같이 바뀌어서 둘이 어긋나지 않는다.
import * as THREE from 'three';
import { gunInner, skinSvg } from '../guns2d.js';

const VB = [-12, 0, 360, 132];      // 모든 무기 그림이 들어가는 SVG 좌표 범위
const RES = .62;      // SVG 1 단위당 픽셀 (큐브 하나 ≈ 1.6 단위)
const MELEE = ['knife', 'machete', 'katana', 'axe', 'hammer', 'baton'];

/* 무기를 쥐는 자리 (SVG 좌표): [뒷손 x, y, 앞손 x, y] */
const GRIP = {
  crossbow: [90, 78, 170, 62], blood: [90, 78, 170, 62], gl: [88, 82, 196, 76], pop: [88, 82, 196, 76],
  coil: [88, 82, 170, 64], flame: [88, 80, 130, 82], rpg: [97, 80, 136, 78], laser: [94, 82, 190, 64],
  disc: [90, 84, 180, 64], freeze: [86, 82, 190, 62], pinball: [91, 82, 150, 62], seeker: [88, 84, 190, 66],
  gravity: [90, 86, 180, 70], nail: [60, 90, 130, 86], shock: [86, 88, 170, 72], akimbo: [116, 62, 112, 66],
  knife: [74, 56, 92, 56], machete: [50, 60, 66, 60], katana: [40, 62, 62, 62], baton: [66, 56, 86, 56],
  axe: [40, 58, 110, 58], hammer: [44, 58, 120, 58],
};
function gripOf(a) {
  if (a.special) return GRIP[a.special] || [90, 82, 170, 64];
  if (a.pistol) return a.rev ? [100, 78, 96, 84] : [104, 82, 100, 88];
  const y = 46, h = a.rh ?? 20, r0 = a.r0 ?? 70, r1 = r0 + (a.rl ?? 70), gx = r0 + (a.gx ?? 10);
  return [gx + 5, y + h + 12, r1 + (a.hl ?? 60) * .5, y + h + 2];
}
export const isMelee = w => MELEE.includes(w.art && w.art.special);

/* SVG → 캔버스 (비동기, 무기·스킨마다 한 번) */
const cache = new Map();
export function gunPixels(w, skin) {
  const key = w.id + '|' + (skin || '');
  if (cache.has(key)) return cache.get(key);
  let inner = gunInner(w); if (skin) inner = skinSvg(inner, skin);
  const W = Math.round(VB[2] * RES), H = Math.round(VB[3] * RES);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${VB.join(' ')}" shape-rendering="crispEdges">${inner}</svg>`;
  const img = new Image();
  const pr = new Promise(res => {
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H);
      let data = null; try { data = g.getImageData(0, 0, W, H).data; } catch (e) { }
      res({ canvas: c, data, W, H });
    };
    img.onerror = () => res(null);
  });
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  cache.set(key, pr); return pr;
}

/* 뷰모델: 세계보다 항상 앞에 그리되 자기 부품끼리는 깊이로 가린다 */
export function frontMat(m) {
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  gl_Position.z = mix(-gl_Position.w, gl_Position.z, .04);'); };
  m.customProgramCacheKey = () => 'vmfront';
  return m;
}

/* 픽셀 → 큐브 메시. 반환: { mesh, grip, fore, tip, sight } (모두 무기 좌표: -z 가 총구 쪽, 뒷손 = 원점 근처) */
export function voxelGun(px, w, k) {
  const { data, W, H } = px, a = w.art || {}, melee = isMelee(w);
  const A = i => data[i * 4 + 3] > 110;
  const cap = melee ? 6 : a.pistol ? 11 : 13, low = melee ? 3 : 4;
  // 두께: 그 픽셀이 속한 가로·세로 덩어리 중 짧은 쪽 (총열은 가늘게, 몸통은 두껍게)
  const vr = new Float32Array(W * H), hr = new Float32Array(W * H);
  for (let x = 0; x < W; x++) for (let y = 0; y < H;) { if (!A(y * W + x)) { y++; continue; } let e = y; while (e < H && A(e * W + x)) e++; for (let q = y; q < e; q++) vr[q * W + x] = e - y; y = e; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W;) { if (!A(y * W + x)) { x++; continue; } let e = x; while (e < W && A(y * W + e)) e++; for (let q = x; q < e; q++) hr[y * W + q] = e - x; x = e; }
  const T = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) if (A(i)) T[i] = Math.max(low, Math.min(cap, Math.min(vr[i], hr[i]) / RES));
  // 두께를 이웃과 살짝 섞어서 계단이 덜 지게
  const T2 = T.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!T[i]) continue; let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const t = T[yy * W + xx]; if (t) { s += t; n++; } } T2[i] = Math.min(T[i], s / n + .5); }
  const [gx, gy, fx, fy] = gripOf(a), u = 1 / RES;
  const sx = i => VB[0] + i * u, sy = j => VB[1] + j * u;
  const X = t => t * k, Z = s => -(s - gx) * k, Y = s => -(s - gy) * k;
  const pos = [], col = [], c = new THREE.Color(), shade = (r, g, b, m) => { c.setRGB(Math.min(1, r * m), Math.min(1, g * m), Math.min(1, b * m), THREE.SRGBColorSpace); const L = .2126 * c.r + .7152 * c.g + .0722 * c.b, q = L > .6 ? .6 / L : 1; return [c.r * q, c.g * q, c.b * q]; };      // 하얀 부품이 번쩍이지 않게
  const quad = (p, cc) => { pos.push(...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]); for (let q = 0; q < 6; q++) col.push(...cc); };
  const th = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : T2[y * W + x];
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W;) {
      const id = j * W + i; if (!T2[id]) { i++; continue; }
      const r = data[id * 4], g = data[id * 4 + 1], b = data[id * 4 + 2], t = T2[id];
      let e = i + 1; while (e < W && T2[j * W + e] === t && data[(j * W + e) * 4] === r && data[(j * W + e) * 4 + 1] === g && data[(j * W + e) * 4 + 2] === b) e++;
      const z0 = Z(sx(i)), z1 = Z(sx(e)), y0 = Y(sy(j)), y1 = Y(sy(j + 1)), xl = X(-t / 2), xr = X(t / 2);
      const cr = r / 255, cg = g / 255, cb = b / 255;
      quad([[xl, y1, z0], [xl, y1, z1], [xl, y0, z1], [xl, y0, z0]], shade(cr, cg, cb, 1));      // 왼쪽 옆면 (보이는 면 = 그림)
      quad([[xr, y1, z1], [xr, y1, z0], [xr, y0, z0], [xr, y0, z1]], shade(cr, cg, cb, .78));
      for (let q = i; q < e; q++) {
        const qz0 = Z(sx(q)), qz1 = Z(sx(q + 1));
        if (th(q, j - 1) < t) quad([[xl, y0, qz0], [xl, y0, qz1], [xr, y0, qz1], [xr, y0, qz0]], shade(cr, cg, cb, 1.22));      // 윗면
        if (th(q, j + 1) < t) quad([[xl, y1, qz1], [xl, y1, qz0], [xr, y1, qz0], [xr, y1, qz1]], shade(cr, cg, cb, .55));      // 아랫면
      }
      if (th(i - 1, j) < t) quad([[xl, y0, z0], [xr, y0, z0], [xr, y1, z0], [xl, y1, z0]], shade(cr, cg, cb, .86));      // 뒷면 (손 쪽)
      if (th(e, j) < t) quad([[xr, y0, z1], [xl, y0, z1], [xl, y1, z1], [xr, y1, z1]], shade(cr, cg, cb, .7));      // 앞면 (총구 쪽)
      i = e;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, frontMat(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })));
  mesh.frustumCulled = false;
  // 총구 = 가장 오른쪽 픽셀 열, 조준선 = 손잡이 위 구간에서 가장 높은 픽셀
  let tx = 0, tyS = 0, tyN = 0, top = H;
  for (let x = W - 1; x >= 0 && !tyN; x--) for (let y = 0; y < H; y++) if (T2[y * W + x]) { tx = x; tyS += y; tyN++; }
  const c0 = Math.max(0, Math.floor((gx - 14 - VB[0]) * RES)), c1 = Math.min(W, Math.ceil((gx + 150 - VB[0]) * RES));
  for (let x = c0; x < c1; x++) for (let y = 0; y < top; y++) if (T2[y * W + x]) { top = y; break; }
  return {
    mesh, grip: new THREE.Vector3(0, 0, 0), fore: new THREE.Vector3(0, Y(fy), Z(fx)),
    tipZ: Z(sx(tx + 1)), tipY: Y(sy(tyS / tyN + .5)), sightY: Y(sy(top)),
  };
}

/* 스틱맨 손의 무기 판 텍스처 (그림 그대로) */
const texCache = new Map();
export function gunTexture(w, skin) {
  const key = w.id + '|' + (skin || '');
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = Math.round(VB[2] * RES); c.height = Math.round(VB[3] * RES);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const [gx, gy] = gripOf(w.art || {});
  const info = { tex, gx: (gx - VB[0]) / VB[2], gy: (gy - VB[1]) / VB[3], aspect: VB[2] / VB[3], vb: VB };
  gunPixels(w, skin).then(px => { if (!px) return; c.getContext('2d').drawImage(px.canvas, 0, 0); tex.needsUpdate = true; });
  texCache.set(key, info); return info;
}
