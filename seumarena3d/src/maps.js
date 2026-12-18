// SeumClash 전용 아주 큰 맵 5개. 맵마다 정해진 씨앗(seed)으로 설계 규칙에 따라 왼쪽 절반을 그리고,
// 오른쪽은 거울처럼 뒤집어 붙여서 두 팀이 똑같은 조건에서 싸운다. 같은 씨앗이면 항상 같은 맵이 나온다.
// 타일: # 벽, . 바닥, g 덤불, w 물(용암 맵은 용암), i 얼음, p 속도 패드, h 치유 패드, v 용암 분출구
// art: 벽 그림(원작 벽 텍스처 묶음), look: 하늘·빛·주변 소품

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* 왼쪽 절반(HW x H)에 그리는 도구 */
function half(W, H, seed) {
  const HW = W / 2, g = Array.from({ length: H }, () => Array(HW).fill('.')), R = rng(seed);
  const inb = (x, y) => x >= 0 && y >= 0 && x < HW && y < H;
  const T = {
    W, H, HW, g, R,
    ri: (a, b) => a + Math.floor(R() * (b - a + 1)),
    set(x, y, t) { if (inb(x, y)) g[y][x] = t; },
    get: (x, y) => inb(x, y) ? g[y][x] : '#',
    rect(x, y, w, h, t) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) T.set(i, j, t); },
    box(x, y, w, h, doors = []) {      // 속이 빈 건물: 벽 테두리 + 문
      for (let i = x; i < x + w; i++) { T.set(i, y, '#'); T.set(i, y + h - 1, '#'); }
      for (let j = y; j < y + h; j++) { T.set(x, j, '#'); T.set(x + w - 1, j, '#'); }
      for (const [dx, dy, len, vert] of doors) for (let k = 0; k < len; k++) T.set(x + dx + (vert ? 0 : k), y + dy + (vert ? k : 0), '.');
    },
    blob(cx, cy, rx, ry, t, rough = .25, only) {      // 둥글둥글한 덩어리 (호수·덤불숲)
      for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++) for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2, n = 1 + (R() - .5) * rough * 2;
        if (d <= n && (!only || only.includes(T.get(x, y)))) T.set(x, y, t);
      }
    },
    scatter(n, fn) { for (let k = 0; k < n; k++) fn(T.ri(2, HW - 2), T.ri(2, H - 3)); },
  };
  return T;
}
/* 마무리: 테두리 벽, 출발 지점 비우기, 못 가는 구석 막기, 거울 붙이기 */
function finish(T, o = {}) {
  const { g, HW, H, W } = T, mid = Math.floor(H / 2);
  T.rect(1, mid - 7, 7, 15, '.');      // 출발 자리
  if (o.spawnRing) o.spawnRing(T, mid);
  for (let x = 0; x < HW; x++) { g[0][x] = '#'; g[H - 1][x] = '#'; }
  for (let y = 0; y < H; y++) g[y][0] = '#';
  const full = g.map(r => r.concat(r.slice().reverse()));
  // 출발 자리에서 걸어서 갈 수 없는 칸은 벽으로 (갇힌 곳 없게)
  const seen = Array.from({ length: H }, () => Array(W).fill(false)), q = [[3, mid]]; seen[mid][3] = true;
  const walk = t => t !== '#' && t !== 'w';
  for (let k = 0; k < q.length; k++) { const [x, y] = q[k]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[ny][nx] || !walk(full[ny][nx])) continue; seen[ny][nx] = true; q.push([nx, ny]); } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (walk(full[y][x]) && !seen[y][x]) full[y][x] = '#';
  return full.map(r => r.join(''));
}

/* ---------- 1. 네온 대도시: 바둑판 길, 들어갈 수 있는 건물, 공원, 가운데 광장 ---------- */
function city() {
  const T = half(132, 84, 1201), { HW, H } = T;
  const xs = [], ys = [];
  for (let x = 9; x < HW - 6; x += T.ri(15, 18)) xs.push(x);
  for (let y = 4; y < H - 8; y += T.ri(13, 15)) ys.push(y);
  for (const bx of xs) for (const by of ys) {
    const w = T.ri(9, 12), h = T.ri(8, 10), kind = T.R();
    if (bx + w >= HW - 3 || by + h >= H - 3) continue;
    if (kind < .2) {      // 공원: 덤불 + 분수
      T.blob(bx + w / 2, by + h / 2, w / 2, h / 2, 'g', .3);
      T.rect(bx + Math.floor(w / 2) - 1, by + Math.floor(h / 2) - 1, 3, 2, 'w');
    } else if (kind < .75) {      // 들어갈 수 있는 건물: 문 2~3개, 안에 기둥
      T.box(bx, by, w, h, [[Math.floor(w / 2) - 1, 0, 2], [0, Math.floor(h / 2) - 1, 2, 1], [w - 1, T.ri(2, h - 4), 2, 1], [T.ri(2, w - 4), h - 1, 2]]);
      if (T.R() < .6) T.rect(bx + 3, by + 3, 2, 2, '#');
      if (T.R() < .5) T.set(bx + w - 3, by + h - 3, 'h');
    } else {      // 꽉 찬 빌딩 + 둘레 가로수 덤불
      T.rect(bx + 1, by + 1, w - 2, h - 2, '#');
      for (let i = bx + 1; i < bx + w - 1; i += 3) T.set(i, by + h, 'g');
    }
  }
  // 큰길(가로) 가운데 줄에 속도 발판, 길가 엄폐물
  for (const by of ys) T.set(T.ri(12, HW - 12), by - 2, 'p');
  T.scatter(40, (x, y) => { if (T.get(x, y) === '.' && T.get(x + 1, y) === '.') { T.set(x, y, '#'); if (T.R() < .5) T.set(x + 1, y, '#'); } });
  // 가운데 큰길: 가판대·바리케이드 엄폐물 (텅 빈 사격장이 되지 않게)
  for (let y = 5; y < H - 6; y += 8) {
    if (Math.abs(y - H / 2) < 11) continue;
    const x = T.ri(HW - 16, HW - 9);
    if (T.R() < .5) { T.rect(x, y, 3, 1, '#'); T.set(x, y + 1, '#'); } else { T.rect(x, y, 2, 2, '#'); T.set(x + 3, y + 1, 'g'); T.set(x + 4, y + 1, 'g'); }
    if (T.R() < .6) T.rect(HW - 3, y + 3, 2, 1, '#');
  }
  // 가운데 광장
  T.rect(HW - 12, H / 2 - 8, 12, 16, '.'); T.rect(HW - 4, H / 2 - 2, 4, 4, 'w');
  T.set(HW - 7, H / 2 - 5, 'h'); T.set(HW - 7, H / 2 + 4, 'h');
  T.rect(HW - 10, H / 2 - 8, 2, 2, '#'); T.rect(HW - 10, H / 2 + 6, 2, 2, '#');
  return finish(T);
}

/* ---------- 2. 붉은 협곡: 구불구불한 절벽 길, 오아시스, 바위 ---------- */
function canyon() {
  const T = half(140, 88, 2207), { HW, H, g } = T;
  // 큰 바위 덩어리 여러 개 → 그 사이가 협곡 길
  for (let k = 0; k < 26; k++) T.blob(T.ri(8, HW - 4), T.ri(4, H - 5), T.ri(3, 8), T.ri(2, 6), '#', .35);
  // 꼭 지나가야 하는 넓은 길 세 갈래 (위·가운데·아래)
  for (const yy of [Math.floor(H * .2), Math.floor(H / 2), Math.floor(H * .8)]) {
    let y = yy;
    for (let x = 1; x < HW; x++) { y += T.ri(-1, 1); y = Math.max(4, Math.min(H - 5, y)); T.rect(x, y - 2, 1, 5, '.'); }
  }
  // 오아시스와 덤불
  for (let k = 0; k < 4; k++) { const x = T.ri(14, HW - 10), y = T.ri(8, H - 9); T.blob(x, y, T.ri(3, 5), T.ri(2, 4), 'w', .3, '.'); T.blob(x, y, 7, 5, 'g', .5, '.'); }
  for (let k = 0; k < 14; k++) T.blob(T.ri(6, HW - 3), T.ri(3, H - 4), T.ri(1, 3), T.ri(1, 2), 'g', .4, '.');
  // 바위 부스러기 엄폐물, 발판
  T.scatter(60, (x, y) => { if (g[y][x] === '.') T.set(x, y, '#'); });
  for (let k = 0; k < 6; k++) { const x = T.ri(10, HW - 4), y = T.ri(4, H - 5); if (g[y][x] === '.') T.set(x, y, k % 2 ? 'p' : 'h'); }
  return finish(T);
}

/* ---------- 3. 큰 강 숲: 가운데 강, 다리 4개, 빽빽한 숲, 폐허 ---------- */
function river() {
  const T = half(136, 84, 3301), { HW, H, g } = T;
  // 숲(덤불) 여러 덩어리
  for (let k = 0; k < 30; k++) T.blob(T.ri(8, HW - 8), T.ri(4, H - 5), T.ri(3, 7), T.ri(2, 5), 'g', .45);
  // 나무 줄기(2x2 벽)
  T.scatter(70, (x, y) => { if (g[y][x] === 'g' || T.R() < .3) T.rect(x, y, 2, 2, '#'); });
  // 폐허: 무너진 벽
  for (let k = 0; k < 6; k++) { const x = T.ri(14, HW - 18), y = T.ri(6, H - 14), w = T.ri(7, 10), h = T.ri(6, 8); T.box(x, y, w, h, [[2, 0, 3], [0, 2, 3, 1], [w - 1, 1, 3, 1], [1, h - 1, 4]]); }
  // 강: 가운데(거울 이음매)를 따라 세로로 흐름, 다리 4개
  for (let y = 1; y < H - 1; y++) { const wv = 4 + Math.round(Math.sin(y * .15) * 1.5); for (let x = HW - wv; x < HW; x++) g[y][x] = 'w'; for (let x = HW - wv - 2; x < HW - wv; x++) if (g[y][x] === '#') g[y][x] = '.'; }
  for (const by of [Math.floor(H * .14), Math.floor(H * .38), Math.floor(H * .62), Math.floor(H * .86)]) T.rect(HW - 9, by - 1, 9, 3, '.');
  T.set(HW - 8, Math.floor(H / 2), 'h');
  // 개울 옆 얕은 웅덩이
  for (let k = 0; k < 3; k++) T.blob(T.ri(12, HW - 16), T.ri(6, H - 7), T.ri(2, 3), T.ri(1, 2), 'w', .3, '.g');
  return finish(T);
}

/* ---------- 4. 설원 기지: 얼어붙은 호수(얼음), 담장 기지, 상자 엄폐물 ---------- */
function snow() {
  const T = half(136, 88, 4409), { HW, H, g } = T;
  T.blob(HW - 6, H / 2, 16, 14, 'i', .2);      // 가운데 얼어붙은 큰 호수
  T.blob(HW - 2, H / 2, 6, 5, 'w', .2);      // 얼음 가운데 깨진 구멍
  for (let k = 0; k < 4; k++) T.blob(T.ri(10, HW - 20), T.ri(6, H - 7), T.ri(3, 6), T.ri(2, 4), 'i', .3, '.');
  // 우리 팀 앞마당 기지 + 전초 기지 3개
  T.box(10, Math.floor(H / 2) - 12, 18, 24, [[0, 10, 4, 1], [17, 4, 3, 1], [17, 17, 3, 1], [8, 0, 3], [8, 23, 3]]);
  T.rect(15, Math.floor(H / 2) - 2, 3, 4, '#');
  for (const [x, y] of [[34, 8], [38, H - 22], [52, Math.floor(H / 2) - 26]]) { T.box(x, y, 12, 12, [[5, 0, 2], [0, 5, 2, 1], [11, 5, 2, 1], [5, 11, 2]]); T.set(x + 6, y + 6, 'h'); }
  // 상자 더미
  T.scatter(70, (x, y) => { if (g[y][x] === '.') { T.set(x, y, '#'); if (T.R() < .4) T.set(x, y + 1, '#'); } });
  // 침엽수 덤불
  for (let k = 0; k < 16; k++) T.blob(T.ri(4, HW - 18), T.ri(3, H - 4), T.ri(1, 3), T.ri(1, 3), 'g', .4, '.');
  for (let k = 0; k < 4; k++) { const x = T.ri(20, HW - 22), y = T.ri(4, H - 5); if (g[y][x] === '.') T.set(x, y, 'p'); }
  return finish(T);
}

/* ---------- 5. 화산 섬: 용암 강, 분출구, 검은 바위 ---------- */
function volcano() {
  const T = half(128, 88, 5503), { HW, H, g } = T;
  for (let k = 0; k < 18; k++) T.blob(T.ri(10, HW - 4), T.ri(4, H - 5), T.ri(2, 6), T.ri(2, 5), '#', .4);
  // 용암 웅덩이·용암 강
  for (let k = 0; k < 7; k++) T.blob(T.ri(14, HW - 6), T.ri(5, H - 6), T.ri(2, 5), T.ri(2, 4), 'w', .35, '.');
  for (let y = 1; y < H - 1; y++) { const x0 = HW - 3 + Math.round(Math.sin(y * .2) * 1); for (let x = x0; x < HW; x++) g[y][x] = 'w'; }
  for (const by of [Math.floor(H * .2), Math.floor(H / 2), Math.floor(H * .8)]) T.rect(HW - 6, by - 2, 6, 4, '.');
  // 분출구, 덤불(마른 풀), 패드
  for (let k = 0; k < 14; k++) { const x = T.ri(14, HW - 6), y = T.ri(4, H - 5); if (g[y][x] === '.') T.rect(x, y, 2, 1, 'v'); }
  for (let k = 0; k < 10; k++) T.blob(T.ri(8, HW - 6), T.ri(3, H - 4), T.ri(1, 3), T.ri(1, 2), 'g', .4, '.');
  T.scatter(50, (x, y) => { if (g[y][x] === '.') T.set(x, y, '#'); });
  for (let k = 0; k < 4; k++) { const x = T.ri(16, HW - 8), y = T.ri(4, H - 5); if (g[y][x] === '.') T.set(x, y, 'h'); }
  return finish(T);
}

export const MAPS = [
  { id: 'mega_city', name: '네온 대도시', desc: '바둑판처럼 뻗은 큰길과 들어갈 수 있는 건물, 공원이 있는 도시', art: 'flag_city', look: 'neon',
    th: { f1: '#2a2f3e', f2: '#30364a', wt: '#5a6380', ws: '#3a4058', b1: '#2f8f6a', b2: '#45b088', wa: '#3a6fd4', wa2: '#6a9ae8' }, grid: city() },
  { id: 'red_canyon', name: '붉은 협곡', desc: '세 갈래 협곡 길 사이로 바위와 오아시스가 흩어진 사막', art: 'flag_desert', look: 'desert',
    th: { f1: '#d9b47e', f2: '#e0bd88', wt: '#9a5f3a', ws: '#6a3f25', b1: '#4f8f3a', b2: '#6fb555', wa: '#2f8fc4', wa2: '#63b8e0' }, grid: canyon() },
  { id: 'river_forest', name: '큰 강 숲', desc: '가운데 강을 다리 네 개로 건너는 빽빽한 숲과 폐허', art: 'flag_forest', look: 'forest',
    th: { f1: '#9cc27a', f2: '#a6ca84', wt: '#5b4630', ws: '#3d2f20', b1: '#2f7a3a', b2: '#45984f', wa: '#3a8fc4', wa2: '#63b8e0' }, grid: river() },
  { id: 'snow_base', name: '설원 기지', desc: '얼어붙은 호수 둘레에 기지와 전초 기지가 있는 설원', art: 'big_snow', look: 'lake',
    th: { f1: '#dfe9f2', f2: '#e8f0f7', wt: '#5c6f86', ws: '#3c4c61', b1: '#2f6f5c', b2: '#46957d', wa: '#2f6fb3', wa2: '#5c9bd6' }, grid: snow() },
  { id: 'volcano', name: '화산 섬', desc: '용암 강과 분출구가 있는 검은 바위 섬', art: 'big_crater', look: 'forge', env: { vents: 1 },
    th: { f1: '#33292b', f2: '#3b2f31', wt: '#8a6f66', ws: '#57433d', b1: '#5a4a3a', b2: '#7a6450', wa: '#e2551a', wa2: '#ffb347' }, grid: volcano() },
];
