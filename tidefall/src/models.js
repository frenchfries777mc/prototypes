// 캐릭터와 몬스터 모델. 전부 코드로 만든 로우폴리 도형이고, 검은 외곽선은 뒤집은 껍데기로 그린다.
import * as THREE from 'three';

const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.85, ...o });
const INK = new THREE.MeshBasicMaterial({ color: '#1b1f2a', side: THREE.BackSide });

function part(par, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; par.add(m); return m;
}
export function outline(g, k = 1.13) {
  const ms = [];
  g.traverse((m) => { if (m.isMesh && !m.material.isMeshBasicMaterial) ms.push(m); });
  for (const m of ms) { const o = new THREE.Mesh(m.geometry, INK); o.scale.setScalar(k); m.add(o); }
}
// 맞았을 때 하얗게 번쩍이게 할 재질 목록을 모은다
function flashList(g) {
  const set = new Set();
  g.traverse((m) => { if (m.isMesh && (m.material.isMeshStandardMaterial || m.material.isMeshToonMaterial)) set.add(m.material); });
  return [...set].map((mat) => ({ mat, e: mat.emissive.clone(), i: mat.emissiveIntensity }));
}
export function setFlash(list, on) {
  for (const f of list) { if (on) { f.mat.emissive.set('#ffffff'); f.mat.emissiveIntensity = 0.9; } else { f.mat.emissive.copy(f.e); f.mat.emissiveIntensity = f.i; } }
}

// 캐릭터는 매끈한 곡면에 만화풍 명암을 쓴다. 앞은 +z. 반환: 모델과 움직일 부위들.
const T = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, ...o });
const EYE = new THREE.MeshBasicMaterial({ color: '#1b1f2a' }), BLUSH = new THREE.MeshBasicMaterial({ color: '#ff9d8a' });
function heroBase(col, hair) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.scale.setScalar(1.75);
  const C = (c) => new THREE.Color(c);
  const mats = { mb: T(col), dark: T(C(col).multiplyScalar(0.55)), lite: T(C(col).lerp(C('#ffffff'), 0.4)), skin: T('#ffd9b0'), lea: T('#6b4526'), metal: new THREE.MeshStandardMaterial({ color: '#e6ebf1', metalness: 0.45, roughness: 0.35 }) };
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; body.add(ring);
  const legL = new THREE.Group(), legR = new THREE.Group(); legL.position.set(-0.23, 0.62, 0); legR.position.set(0.23, 0.62, 0); body.add(legL, legR);
  for (const l of [legL, legR]) { part(l, new THREE.CapsuleGeometry(0.15, 0.2, 4, 12), mats.dark, 0, -0.2, 0); const b = part(l, new THREE.SphereGeometry(0.21, 14, 10), mats.lea, 0, -0.46, 0.07); b.scale.set(1, 0.72, 1.4); }
  const torso = new THREE.Group(); body.add(torso);
  part(torso, new THREE.CapsuleGeometry(0.45, 0.4, 6, 20), mats.mb, 0, 1.02, 0);
  part(torso, new THREE.CylinderGeometry(0.5, 0.52, 0.13, 20), mats.lea, 0, 0.76, 0);
  part(torso, new THREE.CapsuleGeometry(0.12, 0.3, 4, 12), mats.mb, -0.6, 1.06, 0.12, -0.5);
  part(torso, new THREE.SphereGeometry(0.17, 14, 10), mats.skin, -0.62, 0.84, 0.32);
  const head = new THREE.Group(); head.position.set(0, 1.94, 0.05); head.rotation.x = -0.62; torso.add(head);
  part(head, new THREE.SphereGeometry(0.64, 28, 20), mats.skin, 0, 0, 0);
  for (const sx of [-1, 1]) {
    part(head, new THREE.CapsuleGeometry(0.065, 0.13, 4, 10), EYE, sx * 0.23, 0.05, 0.585).castShadow = false;
    const b = part(head, new THREE.SphereGeometry(0.11, 10, 8), BLUSH, sx * 0.42, -0.14, 0.46); b.scale.z = 0.3; b.castShadow = false;
  }
  if (hair) part(head, new THREE.SphereGeometry(0.685, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), T(hair), 0, 0.03, -0.1, -0.35);
  // 무기 팔: 몸통 가운데를 축으로 수평으로 휘두른다
  const arm = new THREE.Group(); arm.position.set(0, 1.05, 0); torso.add(arm);
  part(arm, new THREE.CapsuleGeometry(0.12, 0.34, 4, 12), mats.mb, 0.56, 0.05, 0.42, Math.PI / 2);
  part(arm, new THREE.SphereGeometry(0.18, 14, 10), mats.skin, 0.56, 0, 0.78);
  return { g, body, torso, head, legL, legR, arm, ring, mats };
}

// 대장장이: 머리띠와 수염, 어깨 보호대, 큰 망치
export function buildSmith(col = '#3f7df0') {
  const h = heroBase(col, '#4a3426'), { mats } = h;
  part(h.head, new THREE.TorusGeometry(0.635, 0.075, 8, 28), mats.lite, 0, 0.3, 0, Math.PI / 2);
  const beard = part(h.head, new THREE.SphereGeometry(0.36, 16, 12), T('#e0823f'), 0, -0.36, 0.4); beard.scale.set(1.15, 0.8, 0.7);
  for (const sx of [-1, 1]) part(h.torso, new THREE.SphereGeometry(0.3, 16, 12), mats.metal, sx * 0.62, 1.42, 0);
  const ap = part(h.torso, new THREE.CapsuleGeometry(0.3, 0.2, 4, 12), mats.lea, 0, 0.98, 0.3); ap.scale.z = 0.55;
  const w = new THREE.Group(); w.position.set(0.56, 0, 0.78); w.rotation.x = Math.PI / 2; h.arm.add(w);
  part(w, new THREE.CylinderGeometry(0.075, 0.075, 1.5, 10), mats.lea, 0, 0.55, 0);
  part(w, new THREE.BoxGeometry(1.15, 0.72, 0.72), new THREE.MeshStandardMaterial({ color: '#eef2f6', metalness: 0.2, roughness: 0.45 }), 0, 1.3, 0);
  const band = part(w, new THREE.BoxGeometry(1.2, 0.16, 0.78), new THREE.MeshStandardMaterial({ color: '#6fc0ff', emissive: '#2a8fff', emissiveIntensity: 1.6 }), 0, 1.3, 0);
  outline(h.g, 1.1);
  return { ...h, band, flash: flashList(h.g) };
}

// 도굴꾼: 두건과 복면, 목도리, 단검 두 자루
export function buildThief(col = '#e0483f') {
  const h = heroBase(col, null), { mats } = h;
  part(h.head, new THREE.SphereGeometry(0.7, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), mats.dark, 0, 0.03, -0.08, -0.32);
  part(h.head, new THREE.ConeGeometry(0.26, 0.6, 14), mats.dark, 0, 0.5, -0.52, -1.1);
  const mask = part(h.head, new THREE.SphereGeometry(0.52, 18, 12), mats.mb, 0, -0.3, 0.2); mask.scale.set(1.08, 0.5, 0.95);
  part(h.torso, new THREE.TorusGeometry(0.4, 0.14, 10, 22), mats.lite, 0, 1.46, 0, Math.PI / 2);
  part(h.torso, new THREE.CapsuleGeometry(0.1, 0.5, 4, 10), mats.lite, 0.22, 1.12, -0.5, 0.3);
  const blade = new THREE.MeshStandardMaterial({ color: '#eef2f6', metalness: 0.6, roughness: 0.3 });
  const w = new THREE.Group(); w.position.set(0.56, 0, 0.78); w.rotation.x = Math.PI / 2; h.arm.add(w);
  part(w, new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10), mats.lea, 0, 0.1, 0);
  part(w, new THREE.CylinderGeometry(0.2, 0.2, 0.07, 12), mats.metal, 0, 0.27, 0);
  part(w, new THREE.ConeGeometry(0.15, 1.0, 4), blade, 0, 0.8, 0);
  const w2 = new THREE.Group(); w2.position.set(-0.62, 0.84, 0.32); w2.rotation.set(Math.PI / 2, 0, 0.5); h.torso.add(w2);
  part(w2, new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10), mats.lea, 0, 0.1, 0);
  part(w2, new THREE.ConeGeometry(0.14, 0.85, 4), blade, 0, 0.7, 0);
  outline(h.g, 1.1);
  return { ...h, flash: flashList(h.g) };
}

// 사냥꾼: 깃털 모자와 화살통, 활
export function buildHunter(col = '#9a66ea') {
  const h = heroBase(col, '#c9843b'), { mats } = h;
  part(h.head, new THREE.CylinderGeometry(0.92, 0.92, 0.08, 28), mats.dark, 0, 0.42, -0.1, -0.2);
  part(h.head, new THREE.ConeGeometry(0.52, 0.72, 20), mats.mb, 0, 0.78, -0.2, -0.3);
  part(h.head, new THREE.CapsuleGeometry(0.07, 0.5, 4, 8), T('#f2c14e'), 0.46, 0.86, -0.3, -0.5, 0, -0.3);
  part(h.torso, new THREE.CylinderGeometry(0.19, 0.19, 0.9, 14), mats.lea, -0.2, 1.2, -0.5, 0, 0, 0.5);
  part(h.torso, new THREE.CapsuleGeometry(0.07, 0.16, 4, 8), T('#f4efe4'), -0.42, 1.64, -0.5, 0, 0, 0.5);
  const bow = new THREE.Group(); bow.position.set(0.56, 0.05, 0.95); bow.rotation.z = 0.5; h.arm.add(bow);
  part(bow, new THREE.TorusGeometry(0.85, 0.06, 8, 20, Math.PI), T('#8a5a2b'), 0, 0, -0.1, 0, Math.PI / 2, Math.PI / 2);
  part(bow, new THREE.CylinderGeometry(0.015, 0.015, 1.7, 4), EYE, 0, 0, -0.1).castShadow = false;
  outline(h.g, 1.1);
  return { ...h, flash: flashList(h.g) };
}

export function buildSlime(color = '#4fd0b5') {
  const g = new THREE.Group(), b = new THREE.Group(); g.add(b); b.scale.setScalar(1.15);
  const m = part(b, new THREE.SphereGeometry(0.95, 24, 16), new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.92, roughness: 0.2 }), 0, 0.62, 0);
  m.scale.y = 0.74;
  const o = new THREE.Mesh(m.geometry, INK); o.scale.setScalar(1.09); m.add(o);
  const wm = new THREE.MeshBasicMaterial({ color: '#ffffff' }), bm = new THREE.MeshBasicMaterial({ color: '#1b1f2a' });
  for (const sx of [-0.32, 0.32]) { part(b, new THREE.SphereGeometry(0.2, 12, 10), wm, sx, 0.98, 0.62).castShadow = false; part(b, new THREE.SphereGeometry(0.1, 10, 8), bm, sx, 1.03, 0.78).castShadow = false; }
  return { g, body: b, flash: flashList(g) };
}

export function buildGolem() {
  const g = new THREE.Group(), b = new THREE.Group(); g.add(b); b.scale.setScalar(1.3);
  const s = M('#b3ad9b'), sd = M('#857e6c'), moss = M('#6f9f58'), glow = new THREE.MeshBasicMaterial({ color: '#8ff6ff' });
  part(b, new THREE.BoxGeometry(0.85, 0.7, 1.0), sd, -0.65, 0.35, 0); part(b, new THREE.BoxGeometry(0.85, 0.7, 1.0), sd, 0.65, 0.35, 0);
  const bd = part(b, new THREE.DodecahedronGeometry(1.35, 0), s, 0, 1.8, 0); bd.scale.set(1.2, 1, 0.95);
  part(b, new THREE.OctahedronGeometry(0.42, 0), glow, 0, 1.9, 1.12); part(b, new THREE.BoxGeometry(1.2, 0.2, 0.3), sd, 0, 1.15, 1.0);
  const hd = new THREE.Group(); hd.position.set(0, 3.15, 0.3); hd.rotation.x = -0.55; b.add(hd);
  part(hd, new THREE.BoxGeometry(1.45, 1.1, 1.2), s, 0, 0, 0);
  part(hd, new THREE.BoxGeometry(0.34, 0.26, 0.1), glow, -0.36, 0.02, 0.62); part(hd, new THREE.BoxGeometry(0.34, 0.26, 0.1), glow, 0.36, 0.02, 0.62);
  part(hd, new THREE.BoxGeometry(1.5, 0.24, 0.3), sd, 0, 0.34, 0.56); part(hd, new THREE.BoxGeometry(1.0, 0.26, 0.3), sd, 0, -0.42, 0.52);
  part(hd, new THREE.BoxGeometry(1.55, 0.22, 1.3), moss, 0, 0.64, 0);
  part(b, new THREE.DodecahedronGeometry(0.68, 0), sd, -1.7, 2.5, 0); part(b, new THREE.DodecahedronGeometry(0.68, 0), sd, 1.7, 2.5, 0);
  part(b, new THREE.BoxGeometry(0.9, 0.18, 0.9), moss, 1.7, 3.05, 0);
  // 두 팔은 어깨를 축으로 들어 올렸다 내려찍는다
  const arms = new THREE.Group(); arms.position.set(0, 2.5, 0); b.add(arms);
  for (const sx of [-1, 1]) { part(arms, new THREE.BoxGeometry(0.6, 1.3, 0.6), s, sx * 1.85, -0.95, 0.2); part(arms, new THREE.IcosahedronGeometry(0.7, 0), sd, sx * 1.9, -1.75, 0.45); }
  outline(g, 1.1);
  return { g, body: b, arms, flash: flashList(g) };
}

const TIER_COL = ['#c9d1d9', '#5aa9ff', '#b98cff'];
export function buildChest(tier) {
  const g = new THREE.Group();
  part(g, new THREE.BoxGeometry(1.5, 0.8, 1.0), M('#8a5a2b'), 0, 0.4, 0);
  part(g, new THREE.BoxGeometry(1.56, 0.3, 1.06), M('#a66f38'), 0, 0.95, 0);
  part(g, new THREE.BoxGeometry(0.3, 1.14, 1.1), M('#f2c14e', { metalness: 0.7, roughness: 0.3 }), 0, 0.55, 0);
  outline(g, 1.1);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.25, 9, 8, 1, true), new THREE.MeshBasicMaterial({ color: TIER_COL[tier], transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 5; g.add(beam);
  return { g, beam };
}
