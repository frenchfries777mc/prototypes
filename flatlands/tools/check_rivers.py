#!/usr/bin/env python3
"""강이 이어져 있는지 확인한다: 밀도 함수로 강 주변의 지표를 직접 계산해서 물이 있는 열을 찾고,
  - 강 중심선 열 중 물이 있는 비율
  - 물 덩어리(8방향 연결) 개수와, 가장 큰 덩어리가 전체 물에서 차지하는 비율
을 출력한다. 강이 토막토막 끊기면 덩어리가 수백 개로 늘고 가장 큰 덩어리의 비율이 떨어진다.

    python3 -I tools/check_rivers.py --vanilla <1.21.1 data 폴더> [--pack datapack-1.21] [--seed 12345]
"""
import argparse, os, sys
from collections import deque
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import simulate as S

def components(m):
    n = m.shape[0]; lab = np.zeros(m.shape, np.int32); sizes = []; k = 0
    for i in range(n):
        for j in range(n):
            if m[i, j] and not lab[i, j]:
                k += 1; q = deque([(i, j)]); lab[i, j] = k; cnt = 0
                while q:
                    a, b = q.popleft(); cnt += 1
                    for da in (-1, 0, 1):
                        for db in (-1, 0, 1):
                            x, y = a + da, b + db
                            if 0 <= x < n and 0 <= y < n and m[x, y] and not lab[x, y]: lab[x, y] = k; q.append((x, y))
                sizes.append(cnt)
    return sorted(sizes, reverse=True)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--vanilla", required=True); ap.add_argument("--pack", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "datapack-1.21"))
    ap.add_argument("--seed", type=int, default=12345); ap.add_argument("--size", type=int, default=3072, help="한 변 길이(블록)"); ap.add_argument("--step", type=int, default=4)
    a = ap.parse_args()
    if a.step % 4: raise SystemExit("--step 은 셀 너비(4)의 배수여야 합니다")
    n = a.size // a.step; ax = (np.arange(n) - n/2)*a.step          # 셀 꼭짓점(4의 배수) 위의 열
    X, Z = np.meshgrid(ax, ax, indexing="ij"); X = X.ravel(); Z = Z.ravel()
    w = S.World(a.vanilla, os.path.abspath(a.pack), a.seed)
    D = w.ev("flatlands:river_distance", {"x": X, "z": Z, "y": np.zeros(X.size)}, {})
    idx = np.where(D < 0.12)[0]                         # 강 주변 열만 정밀 평가
    cc = {"x": X[idx], "z": Z[idx], "y": np.zeros(idx.size)}; top = np.full(idx.size, 53.0)
    # 마인크래프트처럼 밀도를 8블록 간격 꼭짓점(y=48,56,64,72,80)에서만 구하고 셀 안은 선형 보간한다
    yc = [48, 56, 64, 72, 80]; corner = []
    for y in yc:
        cc["y"] = np.full(idx.size, float(y)); corner.append(w.ev("flatlands:sloped_cheese", cc, {}))
    for y in range(54, 72):
        j = (y - yc[0]) // 8; t = (y - yc[j]) / 8.0
        top = np.where((1 - t)*corner[j] + t*corner[j + 1] > 0, float(y), top)
    wet = np.zeros(X.size, bool); wet[idx] = top <= 61          # 해수면 63 → 지표 61 이하면 위에 물
    cen = D < 0.008
    sz = components(wet.reshape(n, n)); tot = sum(sz)
    print(f"중심선 열 {cen.sum()}개 중 물이 있는 비율 {wet[cen].mean()*100:.1f}%")
    print(f"물 덩어리 {len(sz)}개, 가장 큰 덩어리가 전체 물의 {sz[0]/tot*100:.0f}%, 큰 덩어리(≥2000셀)가 차지하는 물 {sum(s for s in sz if s >= 2000)/tot*100:.0f}%, 40셀 미만 조각 {sum(1 for s in sz if s < 40)}개")

if __name__ == "__main__":
    main()
