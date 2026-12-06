#!/usr/bin/env python3
"""실제로 생성된 월드(region/*.mca)를 읽어서 지형을 분석한다. 게임·서버를 실행하지 않고 파일만 읽는다.

높이맵(Heightmaps)은 풀·꽃은 못 잡고 나뭇잎은 바닥으로 세어서 지형 분석에 쓰면 틀린다. 그래서 블록을 직접 읽어
  지면 = 맨 위의 흙·돌·모래 같은 "땅" 블록(나무·풀·건물·물 제외),
  물   = 지면 위에 물 블록이 있는 열
로 구한다.

  - 지면 높이 분포, 평지 출렁임(전체 / 32블록 안의 국소 표준편차)
  - 물이 있는 면적, 강바닥 높이, 물 깊이, 물 덩어리 수(강이 이어진 정도)
  - 지표 바이옴 비율
  - 용암 블록이 있는 높이대, 지하 동굴 공간이 남아 있는 비율

    python3 -I tools/check_world.py <월드 폴더(level.dat 이 있는 곳)>

서버를 종료했거나 `save-all flush` 한 뒤에 돌려야 한다.
"""
import glob, gzip, os, struct, sys, zlib
from collections import Counter, deque
import numpy as np

MIN_Y = -64
AIR, WATER, LAVA, GROUND, OTHER = 0, 1, 2, 3, 4
GROUND_NAMES = {"stone", "granite", "diorite", "andesite", "tuff", "deepslate", "dirt", "grass_block", "coarse_dirt", "podzol", "rooted_dirt",
                "mud", "clay", "sand", "red_sand", "gravel", "sandstone", "red_sandstone", "snow_block", "ice", "packed_ice", "blue_ice", "calcite",
                "dripstone_block", "moss_block", "mycelium", "bedrock", "terracotta", "suspicious_sand", "suspicious_gravel", "smooth_basalt", "basalt"}


def block_cat(name):
    n = name.split(":")[-1]
    if n in ("air", "cave_air", "void_air"): return AIR
    if n == "water": return WATER
    if n == "lava": return LAVA
    if n in GROUND_NAMES or n.endswith("_ore") or n.endswith("_terracotta"): return GROUND
    return OTHER


def read_nbt(b):
    pos = [0]
    def rd(fmt):
        s = struct.calcsize(fmt); v = struct.unpack_from(fmt, b, pos[0]); pos[0] += s; return v if len(v) > 1 else v[0]
    def string():
        n = rd(">H"); s = b[pos[0]:pos[0]+n].decode("utf-8", "replace"); pos[0] += n; return s
    def payload(t):
        if t == 1: return rd(">b")
        if t == 2: return rd(">h")
        if t == 3: return rd(">i")
        if t == 4: return rd(">q")
        if t == 5: return rd(">f")
        if t == 6: return rd(">d")
        if t == 7: n = rd(">i"); v = b[pos[0]:pos[0]+n]; pos[0] += n; return v
        if t == 8: return string()
        if t == 9:
            it = rd(">b"); n = rd(">i"); return [payload(it) for _ in range(n)]
        if t == 10:
            d = {}
            while True:
                tt = rd(">b")
                if tt == 0: return d
                k = string(); d[k] = payload(tt)
        if t == 11: n = rd(">i"); v = struct.unpack_from(f">{n}i", b, pos[0]); pos[0] += 4*n; return list(v)
        if t == 12: n = rd(">i"); v = struct.unpack_from(f">{n}q", b, pos[0]); pos[0] += 8*n; return list(v)
        raise ValueError(f"알 수 없는 NBT 태그 {t}")
    t = rd(">b"); string(); return payload(t)


def unpack(longs, bits, count):
    """1.16+ 방식: 항목이 long 경계를 넘지 않는다."""
    per = 64 // bits; a = np.array(longs, dtype=np.int64).view(np.uint64)
    i = np.arange(count); sh = ((i % per)*bits).astype(np.uint64)
    return ((a[i // per] >> sh) & np.uint64((1 << bits) - 1)).astype(np.int64)


def chunks(world):
    for f in sorted(glob.glob(os.path.join(world, "region", "r.*.*.mca"))):
        rx, rz = map(int, os.path.basename(f).split(".")[1:3])
        data = open(f, "rb").read()
        for i in range(1024):
            off = int.from_bytes(data[i*4:i*4+3], "big"); cnt = data[i*4+3]
            if off == 0 or cnt == 0: continue
            ln = int.from_bytes(data[off*4096:off*4096+4], "big"); comp = data[off*4096+4]
            raw = data[off*4096+5:off*4096+4+ln]
            yield rx*32 + i % 32, rz*32 + i // 32, read_nbt(zlib.decompress(raw) if comp == 2 else gzip.decompress(raw))


def columns(world):
    """완전히 생성된 청크마다 (cx, cz, 지면 y[16×16], 물 맨 위 y[16×16], 바이옴[4×4], 용암 섹션 높이대 Counter, 공기 섹션 수 Counter) 를 낸다."""
    for cx, cz, nbt in chunks(world):
        if nbt.get("Status") != "minecraft:full": continue
        secs = sorted(nbt.get("sections", []), key=lambda s: -s["Y"])
        ground = np.full((16, 16), -999); water = np.full((16, 16), -999); lava_b = Counter(); air_b = Counter(); tot_b = Counter()
        cats_by_y = {}
        for s in secs:
            bs = s.get("block_states")
            if not bs: continue
            pal = bs["palette"]; cat = np.array([block_cat(p["Name"]) for p in pal])
            idx = np.zeros(4096, np.int64) if len(pal) == 1 else unpack(bs["data"], max(4, (len(pal) - 1).bit_length()), 4096)
            c = cat[idx].reshape(16, 16, 16)                        # [y][z][x]
            y0 = s["Y"]*16; cats_by_y[s["Y"]] = c
            if (c == LAVA).any():
                lava_b["y<-54" if y0 < -54 else "y -54~-1" if y0 < 0 else "y 0~47" if y0 < 48 else "y≥48(지표 근처)"] += 1
            if 0 <= y0 < 48:
                tot_b["y 0~47"] += 1
                if (c == AIR).any(): air_b["y 0~47"] += 1
            for kind, arr in ((GROUND, ground), (WATER, water)):
                m = (c == kind)
                if not m.any(): continue
                top = 15 - np.argmax(m[::-1], axis=0)               # 각 (z,x)에서 이 섹션의 가장 높은 해당 블록
                has = m.any(axis=0); cand = np.where(has, y0 + top, -999)
                np.copyto(arr, np.maximum(arr, cand))
        # 바이옴: 지면 높이의 섹션에서 4×4 칸마다
        bsecs = {s["Y"]: s for s in nbt.get("sections", [])}
        bm = np.empty((4, 4), object)
        for qz in range(4):
            for qx in range(4):
                y = int(max(ground[qz*4+2, qx*4+2], 0)); s = bsecs.get(y // 16); name = "?"
                if s and "biomes" in s:
                    pal = s["biomes"]["palette"]
                    if len(pal) == 1: name = pal[0]
                    else:
                        bits = max(1, (len(pal) - 1).bit_length()); ii = unpack(s["biomes"]["data"], bits, 64)
                        name = pal[ii[(((y % 16)//4)*4 + qz)*4 + qx]]
                bm[qz, qx] = name
        yield cx, cz, ground, water, bm, lava_b, air_b, tot_b


def main():
    if len(sys.argv) != 2: raise SystemExit(__doc__)
    G, Wt, BM = {}, {}, {}; lava = Counter(); air = Counter(); tot = Counter()
    for cx, cz, g, w, bm, lb, ab, tb in columns(sys.argv[1]):
        G[(cx, cz)] = g; Wt[(cx, cz)] = w; BM[(cx, cz)] = bm; lava += lb; air += ab; tot += tb
    if not G: raise SystemExit("완전히 생성된 청크가 없습니다(서버를 종료하거나 save-all 한 뒤 다시 실행).")
    xs = [k[0] for k in G]; zs = [k[1] for k in G]; x0, z0 = min(xs), min(zs); W = (max(xs) - x0 + 1)*16; H = (max(zs) - z0 + 1)*16
    F = np.full((H, W), np.nan); WT = np.full((H, W), np.nan); Bm = np.empty((H//4, W//4), object)
    for (cx, cz), g in G.items():
        zi, xi = (cz - z0)*16, (cx - x0)*16
        F[zi:zi+16, xi:xi+16] = g; WT[zi:zi+16, xi:xi+16] = Wt[(cx, cz)]
        Bm[(cz-z0)*4:(cz-z0)*4+4, (cx-x0)*4:(cx-x0)*4+4] = BM[(cx, cz)]
    valid = ~np.isnan(F)
    water = valid & (WT > F); land = valid & ~water
    print(f"완전히 생성된 청크 {len(G)}개 ({W}×{H}블록 범위, 유효 열 {valid.sum()}개)")
    h = F[land]
    print(f"\n[지면 높이] 육지 열 {land.sum()/valid.sum()*100:.1f}%  /  물 밑 열 {water.sum()/valid.sum()*100:.1f}%")
    q = np.percentile(h, [1, 5, 25, 50, 75, 95, 99])
    print(f"  육지 y: 평균 {h.mean():.1f}  표준편차 {h.std():.2f}  최소 {h.min():.0f}  최대 {h.max():.0f}")
    print("  육지 y 백분위 1/5/25/50/75/95/99%: " + " ".join(f"{v:.0f}" for v in q))
    flat = land & (F <= np.nanmedian(F[land]) + 6) & (F >= np.nanmedian(F[land]) - 6)
    if flat.sum() > 1000:
        b = 32; loc = []
        for i in range(0, H - b + 1, b):
            for j in range(0, W - b + 1, b):
                m = flat[i:i+b, j:j+b]
                if m.all(): blk = F[i:i+b, j:j+b]; loc.append((blk - blk.mean()).ravel())
        print(f"  중앙값±6 안의 땅: 평균 {F[flat].mean():.1f}  전체 표준편차 {F[flat].std():.2f}" + (f"  국소(32블록) 표준편차 {np.concatenate(loc).std():.2f} ({len(loc)}창)" if loc else ""))
    if water.any():
        depth = (WT - F)[water]; bed = F[water]
        print(f"\n[물] 면적 {water.sum()/valid.sum()*100:.1f}%  강바닥(지면) y 평균 {bed.mean():.1f} (최소 {bed.min():.0f}, 최대 {bed.max():.0f})  물 깊이 평균 {depth.mean():.1f} 최대 {depth.max():.0f}")
        lab = np.zeros(water.shape, np.int32); sizes = []; k = 0
        for i in range(H):
            for j in range(W):
                if water[i, j] and not lab[i, j]:
                    k += 1; q_ = deque([(i, j)]); lab[i, j] = k; cnt = 0
                    while q_:
                        a, c = q_.popleft(); cnt += 1
                        for da in (-1, 0, 1):
                            for dc in (-1, 0, 1):
                                x, y = a + da, c + dc
                                if 0 <= x < H and 0 <= y < W and water[x, y] and not lab[x, y]: lab[x, y] = k; q_.append((x, y))
                    sizes.append(cnt)
        sizes.sort(reverse=True); tt = sum(sizes)
        print(f"  물 덩어리 {len(sizes)}개, 가장 큰 덩어리가 물의 {sizes[0]/tt*100:.0f}%, 큰 덩어리(≥2000열)가 차지하는 물 {sum(s for s in sizes if s >= 2000)/tt*100:.0f}%, 100열 미만 조각 {sum(1 for s in sizes if s < 100)}개 (탐사 범위 가장자리에서 잘린 강 포함)")
    cnt = Counter(v.split(":")[-1] for v in Bm.ravel() if v is not None); tb = sum(cnt.values())
    print("\n[지표 바이옴] " + ", ".join(f"{k} {v/tb*100:.1f}%" for k, v in cnt.most_common(12)))
    print("\n[용암] 용암 블록이 든 섹션을 높이대별로: " + (", ".join(f"{k} {v}개" for k, v in sorted(lava.items())) or "없음") + "   (y 0 이상이 없으면 지상·얕은 지하 용암 없음)")
    for k in tot: print(f"[지하 공간] {k}: 공기가 든 섹션 {air[k]}/{tot[k]}개 ({air[k]/max(tot[k],1)*100:.0f}%)  (동굴이 남아 있는지 보는 지표)")


if __name__ == "__main__":
    main()
