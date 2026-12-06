#!/usr/bin/env python3
"""정적 검증: 데이터 팩이 가리키는 모든 ID(밀도 함수·노이즈·바이옴·노이즈 설정)가 실제로 존재하는지,
밀도 함수 참조에 순환이 없는지, 바이옴 목록의 형식이 맞는지 확인한다. (게임을 실행하지는 않는다.)

    python3 tools/validate.py --target 26.3|1.21 --vanilla /path/to/extracted
"""
import argparse, glob, json, os, sys

NON_REF_KEYS = {"type", "axis", "noise", "metric", "biome"}
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--vanilla", required=True); ap.add_argument("--target", choices=["26.3","1.21","1.21-bop"], required=True); ap.add_argument("--pack"); ap.add_argument("--mod-data", help="1.21-bop: 풀어 둔 Biomes O' Plenty jar 폴더(data/biomesoplenty/...)")
    a = ap.parse_args(); pack = os.path.abspath(a.pack or os.path.join(ROOT, f"datapack-{a.target}"))
    errors = []

    def path_of(rid, kind):
        ns, p = rid.split(":", 1)
        base = pack if ns == "flatlands" else os.path.join(a.vanilla)
        return os.path.join(base, "data", ns, "worldgen", kind, p + ".json")

    def exists(rid, kind):
        if rid.startswith("biomesoplenty:"):
            if not a.mod_data: errors.append("biomesoplenty 바이옴을 확인하려면 --mod-data 가 필요함"); return True
            return os.path.exists(os.path.join(a.mod_data, "data/biomesoplenty/worldgen", kind, rid.split(":", 1)[1] + ".json"))
        return os.path.exists(path_of(rid, kind))

    # 1) 모든 JSON 이 파싱되는가
    for f in glob.glob(os.path.join(pack, "**", "*.json"), recursive=True) + [os.path.join(pack, "pack.mcmeta")]:
        try: json.load(open(f))
        except Exception as e: errors.append(f"JSON 파싱 실패 {f}: {e}")

    # 2) 밀도 함수 참조 + 노이즈 참조 + 순환
    graph = {}
    def refs(node, out, noises):
        if isinstance(node, str): out.add(node)
        elif isinstance(node, list):
            for v in node: refs(v, out, noises)
        elif isinstance(node, dict):
            for k, v in node.items():
                if k == "noise" and isinstance(v, str): noises.add(v)
                elif k in NON_REF_KEYS: continue
                else: refs(v, out, noises)
    for f in sorted(glob.glob(os.path.join(pack, "data/flatlands/worldgen/density_function/*.json"))):
        rid = "flatlands:" + os.path.basename(f)[:-5]
        r, n = set(), set(); refs(json.load(open(f)), r, n); graph[rid] = r
        for x in r:
            if not exists(x, "density_function"): errors.append(f"{rid}: 없는 밀도 함수 참조 {x}")
        for x in n:
            if not exists(x, "noise"): errors.append(f"{rid}: 없는 노이즈 {x}")
    state = {}
    def dfs(n, stack):
        if state.get(n) == 2 or not n.startswith("flatlands:"): return
        if state.get(n) == 1: errors.append("순환 참조: " + " → ".join(stack + [n])); return
        state[n] = 1
        for m in graph.get(n, ()): dfs(m, stack + [n])
        state[n] = 2
    for n in graph: dfs(n, [])

    # 3) 노이즈 설정
    ns = json.load(open(os.path.join(pack, "data/flatlands/worldgen/noise_settings/overworld.json")))
    r, n = set(), set(); refs({k: v for k, v in ns.items() if k not in ("material_rule", "default_block", "default_fluid")}, r, n)
    for x in r:
        if ":" in x and not x.startswith("minecraft:overworld/caves") and (x.startswith("flatlands:") or x.startswith("minecraft:overworld/") or x.startswith("minecraft:shift")):
            if not exists(x, "density_function"): errors.append(f"noise_settings: 없는 함수 {x}")
    for k, v in ns["noise_router"].items():
        if isinstance(v, str) and not exists(v, "density_function"): errors.append(f"noise_router.{k}: 없는 함수 {v}")
    if a.target == "26.3":
        if not exists(ns["material_rule"], "material_rule"): errors.append("material_rule 없음: " + ns["material_rule"])
        for k in ns["spawn_target"][0]:
            if not exists(k, "density_function"): errors.append(f"spawn_target 키 없음: {k}")
    else:
        need = {"continentalness", "depth", "erosion", "humidity", "offset", "temperature", "weirdness"}
        for pt in ns["spawn_target"]:
            if set(pt) != need: errors.append(f"spawn_target 키가 이상함: {sorted(pt)}")
        for k in ("surface_rule", "final_density" if False else "noise_router", "noise"):
            if k not in ns: errors.append(f"noise_settings 에 {k} 없음")
        left = json.dumps(ns["noise_router"])
        for bad in ("overworld/offset", "overworld/factor", "overworld/depth", "overworld/sloped_cheese", "overworld/jaggedness", "overworld/ridges\""):
            if f"minecraft:{bad}" in left: errors.append(f"1.21 라우터에 바닐라 지형 함수 참조가 남아 있음: {bad}")

    # 4) 월드 프리셋 / 바이옴
    for f in sorted(glob.glob(os.path.join(pack, "data/flatlands/worldgen/world_preset/*.json"))):
        d = json.load(open(f)); name = os.path.basename(f)
        g = d["dimensions"]["minecraft:overworld"]["generator"]
        if not exists(g["settings"], "noise_settings"): errors.append(f"{name}: 없는 noise_settings {g['settings']}")
        used = set()
        for e in g["biome_source"]["biomes"]:
            if not exists(e["biome"], "biome"): errors.append(f"{name}: 없는 바이옴 {e['biome']}")
            used.add(e["biome"])
            p = e["parameters"]
            if set(p) != {"temperature", "humidity", "continentalness", "erosion", "depth", "weirdness", "offset"}: errors.append(f"{name}: 파라미터 키가 이상함 {sorted(p)}")
            for k, v in p.items():
                vs = v if isinstance(v, list) else [v, v]
                if len(vs) != 2 or vs[0] > vs[1] or not all(-2.0 <= t <= 2.0 for t in vs): errors.append(f"{name}: {e['biome']} {k}={v}")
        print(f"{name}: 바이옴 {len(used)}종 {sorted(b.split(':')[1] for b in used)}")
    for f in ("lake_lava_surface", "lake_lava_underground", "spring_lava", "spring_lava_frozen"):
        pth = os.path.join(pack, "data/minecraft/worldgen/placed_feature", f + ".json")
        if not os.path.exists(pth): errors.append(f"{f} 덮어쓰기 파일이 없음"); continue
        if json.load(open(pth))["placement"] != [{"type": "minecraft:count", "count": 0}]: errors.append(f"{f} 배치가 0개가 아님")
    else: print("용암호수·용암 샘 제거(placed_feature 배치 0개) 확인됨")
    # 지표 안전 동굴: 입구 항 제거, 카버는 지하에 가둠(y 상한 ≤ 40) 또는 확률 0
    fdj = json.dumps(json.load(open(os.path.join(pack, "data/flatlands/worldgen/noise_settings/overworld.json")))["noise_router"]["final_density"])
    if "caves/entrances" in fdj: errors.append("final_density 에 동굴 입구 항이 남아 있음")
    for c in ("cave", "cave_extra_underground", "canyon"):
        pth = os.path.join(pack, "data/minecraft/worldgen/configured_carver", c + ".json")
        if not os.path.exists(pth): errors.append(f"카버 {c} 덮어쓰기 파일이 없음"); continue
        cf = json.load(open(pth))["config"]
        if cf["probability"] != 0.0 and cf["y"]["max_inclusive"].get("absolute", 999) > 40: errors.append(f"카버 {c} 가 지표까지 닿을 수 있음: {cf['y']}")
    else: print("동굴 입구 제거·카버 지하 고정 확인됨")
    # 셀 보간 보정표(surface_input): 보정을 통과한 높이를 밀도 보간 모델에 넣으면 원래 높이가 나와야 한다
    try:
        fn = json.load(open(os.path.join(pack, "data/flatlands/worldgen/density_function/surface_input.json")))
        pts = fn["argument"]["argument"]["spline"]["points"] if "argument" in fn else fn["spline"]["points"]
        xs = [q["location"] for q in pts]; ys = [q["value"] for q in pts]; ds = [q["derivative"] for q in pts]
        def g(x):
            i = max(min(sum(1 for u in xs if u <= x) - 1, len(xs) - 2), 0); h = xs[i+1] - xs[i]; u = (x - xs[i]) / h
            return (2*u**3 - 3*u**2 + 1)*ys[i] + (u**3 - 2*u**2 + u)*h*ds[i] + (-2*u**3 + 3*u**2)*ys[i+1] + (u**3 - u**2)*h*ds[i+1]
        def real(S):                                    # 8블록 셀 선형 보간, 표면 아래 기울기 4배
            Y0 = 8*int((S + 64)//8) - 64
            d0 = 4*(S - Y0) if Y0 < S else 0.0; d1 = (S - Y0 - 8)
            return Y0 + 8*d0/(d0 - d1) if d0 > 0 >= d1 else Y0
        worst = max(abs(real(g(y/10.0)) - y/10.0) for y in range(520, 1400, 3))
        print(f"셀 보간 보정표: 보정 후 실제 표면 오차 최대 {worst:.3f}블록")
        if worst > 0.05: errors.append(f"셀 보간 보정표 오차가 큼: {worst:.3f}")
    except FileNotFoundError:
        errors.append("surface_input.json 이 없음(셀 보간 보정 누락)")
    tag = json.load(open(os.path.join(pack, "data/minecraft/tags/worldgen/world_preset/normal.json")))
    for v in tag["values"]:
        if not exists(v, "world_preset"): errors.append(f"world_preset 태그가 없는 프리셋을 가리킴: {v}")
    if a.target == "1.21-bop":
        tb = json.load(open(os.path.join(pack, "data/terrablender/tags/dimension_type/overworld_regions.json")))
        if tb != {"replace": True, "values": []}: errors.append(f"terrablender overworld_regions 태그가 비어 있지 않음: {tb}")
        else: print("terrablender overworld_regions 태그: replace=true, values=[] (지역 주입 끔)")
    mc = json.load(open(os.path.join(pack, "pack.mcmeta")))["pack"]
    print("pack.mcmeta:", mc)

    if errors:
        print("\n".join("✗ " + e for e in errors)); sys.exit(1)
    print(f"✓ 밀도 함수 {len(graph)}개, 참조·노이즈·바이옴·프리셋 모두 확인됨. 순환 없음.")

if __name__ == "__main__":
    main()
