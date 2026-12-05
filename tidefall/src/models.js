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
  g.traverse((m) => { if (m.isMesh && m.material.isMeshStandardMaterial) set.add(m.material); });
  return [...set].map((mat) => ({ mat, e: mat.emissive.clone(), i: mat.emissiveIntensity }));
}
export function setFlash(list, on) {
  for (const f of list) { if (on) { f.mat.emissive.set('#ffffff'); f.mat.emissiveIntensity = 0.9; } else { f.mat.emissive.copy(f.e); f.mat.emissiveIntensity = f.i; } }
}

// 대장장이. 앞은 +z. 반환: 모델과 움직일 부위들.
export function buildSmith(col = '#3f7df0') {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.scale.setScalar(1.75);
  const C = (c) => new THREE.Color(c);
  const mb = M(col), dark = M(C(col).multiplyScalar(0.55)), lite = M(C(col).lerp(C('#ffffff'), 0.35)), skin = M('#ffd2a6'), lea = M('#6b4526'), metal = M('#dfe5ec', { metalness: 0.5, roughness: 0.35 }), ink = M('#1b1f2a');
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 24), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; body.add(ring);
  const legL = new THREE.Group(), legR = new THREE.Group(); legL.position.set(-0.24, 0.62, 0); legR.position.set(0.24, 0.62, 0); body.add(legL, legR);
  for (const l of [legL, legR]) { part(l, new THREE.BoxGeometry(0.34, 0.3, 0.52), lea, 0, -0.47, 0.05); part(l, new THREE.BoxGeometry(0.3, 0.36, 0.32), dark, 0, -0.16, 0); }
  const torso = new THREE.Group(); body.add(torso);
  part(torso, new THREE.CylinderGeometry(0.5, 0.64, 0.8, 7), mb, 0, 1.0, 0);
  part(torso, new THREE.CylinderGeometry(0.66, 0.66, 0.14, 7), lea, 0, 0.72, 0);
  part(torso, new THREE.BoxGeometry(0.78, 0.78, 0.1), lea, 0, 0.98, 0.6);
  part(torso, new THREE.IcosahedronGeometry(0.36, 0), metal, -0.72, 1.42, 0);
  part(torso, new THREE.IcosahedronGeometry(0.36, 0), metal, 0.72, 1.42, 0);
  part(torso, new THREE.BoxGeometry(0.24, 0.6, 0.26), mb, -0.74, 1.02, 0.2, -0.6);
  part(torso, new THREE.IcosahedronGeometry(0.22, 0), skin, -0.76, 0.8, 0.48);
  const head = new THREE.Group(); head.position.set(0, 1.95, 0.05); head.rotation.x = -0.62; torso.add(head);
  part(head, new THREE.IcosahedronGeometry(0.66, 1), skin, 0, 0, 0);
  part(head, new THREE.BoxGeometry(0.13, 0.24, 0.08), ink, -0.24, 0.06, 0.6);
  part(head, new THREE.BoxGeometry(0.13, 0.24, 0.08), ink, 0.24, 0.06, 0.6);
  part(head, new THREE.SphereGeometry(0.7, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.42), M('#4a3426'), 0, 0.05, -0.12, -0.35);
  part(head, new THREE.BoxGeometry(1.36, 0.16, 0.3), lite, 0, 0.32, 0.42);
  part(head, new THREE.BoxGeometry(0.7, 0.4, 0.3), M('#e0823f'), 0, -0.38, 0.44);
  // 무기 팔: 몸통 가운데를 축으로 수평으로 휘두른다
  const arm = new THREE.Group(); arm.position.set(0, 1.05, 0); torso.add(arm);
  part(arm, new THREE.BoxGeometry(0.24, 0.26, 0.7), mb, 0.62, 0.05, 0.42);
  part(arm, new THREE.IcosahedronGeometry(0.22, 0), skin, 0.62, 0, 0.82);
  const w = new THREE.Group(); w.position.set(0.62, 0, 0.82); w.rotation.x = Math.PI / 2; arm.add(w);
  part(w, new THREE.CylinderGeometry(0.08, 0.08, 1.5, 5), lea, 0, 0.55, 0);
  part(w, new THREE.BoxGeometry(1.15, 0.72, 0.72), M('#eef2f6', { metalness: 0.15, roughness: 0.5 }), 0, 1.3, 0);
  const band = part(w, new THREE.BoxGeometry(1.2, 0.16, 0.78), M('#6fc0ff', { emissive: '#2a8fff', emissiveIntensity: 1.6 }), 0, 1.3, 0);
  outline(g);
  return { g, body, torso, head, legL, legR, arm, ring, band, flash: flashList(g) };
}

// 도굴꾼과 사냥꾼이 함께 쓰는 뼈대. 대장장이와 같은 부위 이름을 돌려준다.
function heroBase(col, hair) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.scale.setScalar(1.75);
  const C = (c) => new THREE.Color(c);
  const mats = { mb: M(col), dark: M(C(col).multiplyScalar(0.55)), lite: M(C(col).lerp(C('#ffffff'), 0.35)), skin: M('#ffd2a6'), lea: M('#6b4526'), metal: M('#dfe5ec', { metalness: 0.5, roughness: 0.35 }), ink: M('#1b1f2a') };
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 24), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; body.add(ring);
  const legL = new THREE.Group(), legR = new THREE.Group(); legL.position.set(-0.22, 0.62, 0); legR.position.set(0.22, 0.62, 0); body.add(legL, legR);
  for (const l of [legL, legR]) { part(l, new THREE.BoxGeometry(0.3, 0.3, 0.48), mats.lea, 0, -0.47, 0.05); part(l, new THREE.BoxGeometry(0.27, 0.36, 0.3), mats.dark, 0, -0.16, 0); }
  const torso = new THREE.Group(); body.add(torso);
  part(torso, new THREE.CylinderGeometry(0.42, 0.56, 0.8, 7), mats.mb, 0, 1.0, 0);
  part(torso, new THREE.CylinderGeometry(0.58, 0.58, 0.13, 7), mats.lea, 0, 0.72, 0);
  part(torso, new THREE.BoxGeometry(0.22, 0.56, 0.24), mats.mb, -0.62, 1.02, 0.18, -0.6);
  part(torso, new THREE.IcosahedronGeometry(0.2, 0), mats.skin, -0.64, 0.82, 0.44);
  const head = new THREE.Group(); head.position.set(0, 1.9, 0.05); head.rotation.x = -0.62; torso.add(head);
  part(head, new THREE.IcosahedronGeometry(0.64, 1), mats.skin, 0, 0, 0);
  part(head, new THREE.BoxGeometry(0.13, 0.24, 0.08), mats.ink, -0.24, 0.06, 0.58);
  part(head, new THREE.BoxGeometry(0.13, 0.24, 0.08), mats.ink, 0.24, 0.06, 0.58);
  if (hair) part(head, new THREE.SphereGeometry(0.68, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.42), M(hair), 0, 0.05, -0.12, -0.35);
  const arm = new THREE.Group(); arm.position.set(0, 1.05, 0); torso.add(arm);
  part(arm, new THREE.BoxGeometry(0.22, 0.24, 0.66), mats.mb, 0.56, 0.05, 0.4);
  part(arm, new THREE.IcosahedronGeometry(0.2, 0), mats.skin, 0.56, 0, 0.78);
  return { g, body, torso, head, legL, legR, arm, ring, mats };
}

// 도굴꾼: 두건과 목도리, 단검 두 자루
export function buildThief(col = '#e0483f') {
  const h = heroBase(col, null), { mats } = h;
  part(h.head, new THREE.SphereGeometry(0.72, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.dark, 0, 0.04, -0.1, -0.3);
  part(h.head, new THREE.ConeGeometry(0.3, 0.6, 5), mats.dark, 0, 0.5, -0.5, -1.1);
  part(h.head, new THREE.BoxGeometry(0.98, 0.3, 0.3), mats.mb, 0, -0.32, 0.42);
  part(h.torso, new THREE.CylinderGeometry(0.5, 0.56, 0.24, 7), mats.lite, 0, 1.44, 0);
  part(h.torso, new THREE.BoxGeometry(0.22, 0.7, 0.1), mats.lite, 0.2, 1.1, -0.52, 0.3);
  const blade = M('#eef2f6', { metalness: 0.6, roughness: 0.3 });
  const w = new THREE.Group(); w.position.set(0.56, 0, 0.78); w.rotation.x = Math.PI / 2; h.arm.add(w);
  part(w, new THREE.CylinderGeometry(0.07, 0.07, 0.3, 5), mats.lea, 0, 0.1, 0);
  part(w, new THREE.BoxGeometry(0.4, 0.08, 0.14), mats.metal, 0, 0.26, 0);
  part(w, new THREE.ConeGeometry(0.15, 1.0, 4), blade, 0, 0.8, 0);
  // 왼손 단검은 몸에 붙어 있다
  const w2 = new THREE.Group(); w2.position.set(-0.64, 0.82, 0.44); w2.rotation.set(Math.PI / 2, 0, 0.5); h.torso.add(w2);
  part(w2, new THREE.CylinderGeometry(0.07, 0.07, 0.3, 5), mats.lea, 0, 0.1, 0);
  part(w2, new THREE.ConeGeometry(0.14, 0.85, 4), blade, 0, 0.7, 0);
  outline(h.g);
  return { ...h, flash: flashList(h.g) };
}

// 사냥꾼: 깃털 모자와 화살통, 활
export function buildHunter(col = '#9a66ea') {
  const h = heroBase(col, '#c9843b'), { mats } = h;
  part(h.head, new THREE.CylinderGeometry(0.92, 0.92, 0.1, 8), mats.dark, 0, 0.42, -0.1, -0.2);
  part(h.head, new THREE.ConeGeometry(0.52, 0.7, 6), mats.mb, 0, 0.78, -0.2, -0.3);
  part(h.head, new THREE.BoxGeometry(0.1, 0.7, 0.24), M('#f2c14e'), 0.46, 0.86, -0.3, -0.5, 0, -0.3);
  part(h.torso, new THREE.CylinderGeometry(0.2, 0.2, 0.9, 6), mats.lea, -0.2, 1.2, -0.5, 0, 0, 0.5);
  part(h.torso, new THREE.BoxGeometry(0.3, 0.14, 0.14), M('#f4efe4'), -0.42, 1.62, -0.5, 0, 0, 0.5);
  part(h.torso, new THREE.BoxGeometry(0.16, 1.2, 0.08), mats.lea, 0, 1.05, 0.5, 0, 0, 0.7);
  const bow = new THREE.Group(); bow.position.set(0.56, 0.05, 0.95); h.arm.add(bow);
  const arc = part(bow, new THREE.TorusGeometry(0.85, 0.07, 4, 8, Math.PI), M('#8a5a2b'), 0, 0, -0.1, 0, 0, 0); arc.rotation.set(0, Math.PI / 2, Math.PI / 2);
  part(bow, new THREE.CylinderGeometry(0.02, 0.02, 1.7, 3), M('#f4efe4'), 0, 0, -0.1);
  outline(h.g);
  return { ...h, flash: flashList(h.g) };
}

export function buildSlime(color = '#4fd0b5') {
  const g = new THREE.Group(), b = new THREE.Group(); g.add(b); b.scale.setScalar(1.15);
  const m = part(b, new THREE.SphereGeometry(0.95, 8, 6), new THREE.MeshStandardMaterial({ color, flatShading: true, transparent: true, opacity: 0.92, roughness: 0.25 }), 0, 0.62, 0);
  m.scale.y = 0.74;
  const o = new THREE.Mesh(m.geometry, INK); o.scale.setScalar(1.09); m.add(o);
  const wm = new THREE.MeshBasicMaterial({ color: '#ffffff' }), bm = new THREE.MeshBasicMaterial({ color: '#1b1f2a' });
  for (const sx of [-0.32, 0.32]) { part(b, new THREE.SphereGeometry(0.2, 6, 5), wm, sx, 0.98, 0.62).castShadow = false; part(b, new THREE.SphereGeometry(0.1, 5, 4), bm, sx, 1.03, 0.78).castShadow = false; }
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
