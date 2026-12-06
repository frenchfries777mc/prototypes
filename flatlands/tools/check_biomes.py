#!/usr/bin/env python3
"""바이옴 파라미터 상자의 겹침과 구멍을 찾는다.
  겹침: 서로 다른 바이옴이 같은 조건에서 동시에 거리 0 이면 둘 중 무엇이 뽑힐지 정해지지 않아 얼룩덜룩해진다.
  구멍: 어느 상자에도 들지 않는 값(온도·습도·침식이 ±1 안인데도)이 있으면 경계가 흐릿해진다.
    python3 -I tools/check_biomes.py --vanilla <1.21.1 data 폴더> [--pack datapack-1.21] [--preset flatlands]
"""
import argparse, collections, json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import simulate as S

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--vanilla", required=True); ap.add_argument("--pack", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "datapack-1.21"))
    ap.add_argument("--preset", default="flatlands"); ap.add_argument("--seed", type=int, default=12345)
    a = ap.parse_args(); pack = os.path.abspath(a.pack); w = S.World(a.vanilla, pack, a.seed)
    m, cs = 500, 80; ax = (np.arange(m) - m/2)*cs
    X, Z = np.meshgrid(ax, ax, indexing="ij"); c = {"x": X.ravel(), "z": Z.ravel(), "y": np.zeros(X.size)}
    rt = json.load(open(os.path.join(pack, "data/flatlands/worldgen/noise_settings/overworld.json")))["noise_router"]
    G = lambda r: w.ev(r, c, {})
    vals = {"temperature": w.ev(rt["temperature"], c, {}), "humidity": w.ev(rt["vegetation"], c, {}),
            "continentalness": G(rt["continents"]), "erosion": G(rt["erosion"]), "weirdness": G(rt["ridges"])}
    ent = [e for e in json.load(open(os.path.join(pack, "data/flatlands/worldgen/world_preset", a.preset + ".json")))["dimensions"]["minecraft:overworld"]["generator"]["biome_source"]["biomes"] if e["parameters"]["depth"] == 0.0]
    span = lambda v: (v, v) if not isinstance(v, list) else (v[0], v[1])
    zero = []
    for e in ent:
        ok = np.ones(X.size, bool)
        for k, v in vals.items():
            lo, hi = span(e["parameters"][k]); ok &= (v >= lo) & (v <= hi)
        zero.append(ok)
    zero = np.array(zero); names = [e["biome"].split(":")[1] for e in ent]; pairs = collections.Counter()
    for j in np.where(zero.sum(0) > 1)[0]:
        s = sorted(set(names[i] for i in np.where(zero[:, j])[0]))
        if len(s) > 1: pairs[tuple(s)] += 1
    t = vals["temperature"]; h = vals["humidity"]; e_ = vals["erosion"]
    inside = (np.abs(t) <= 1) & (np.abs(h) <= 1) & (np.abs(e_) <= 1)
    gap = (~zero.any(0)) & inside
    print(f"[{a.preset}] 표본 {X.size}개: 겹침 {sum(pairs.values())/X.size*100:.3f}%  구멍 {gap.mean()*100:.3f}%")
    for p, n in pairs.most_common(5): print("   겹침:", " + ".join(p), f"{n/X.size*100:.3f}%")
    if sum(pairs.values()) or gap.any(): sys.exit(1)

if __name__ == "__main__":
    main()
