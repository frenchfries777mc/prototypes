using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Threading.Tasks;
using Supplyline.Sim;

// 무인 시뮬레이션: 봇 대 봇으로 여러 판을 돌려 판 길이와 승패 분포를 잰다.
// 사용법: dotnet run -c Release -- [판 수=8] [첫 시드=1] [--trace]
//         dotnet run -c Release -- 8 100 --player [분=10]   (사람 자리에서 처음 몇 분을 잰다)
// 주의: 아래 90분 상한은 측정을 끝내기 위한 실행기의 안전장치일 뿐, 게임 규칙에는 제한시간이 없다.
static class Program
{
    sealed class Result
    {
        public uint Seed; public int Winner; public string Cause; public float Minutes; public double WallMs;
        public int[] Tickets = new int[2], Deaths = new int[2], Evac = new int[2];
        public float[] Delivered = new float[2], T2 = new float[2], T3 = new float[2], HqHp = new float[2];
        public int Craters, BridgesDown; public int[] Owned = new int[2];
    }

    static bool skirmish;
    static Result Run(uint seed, bool trace)
    {
        var sw = Stopwatch.StartNew();
        var sim = new Simulation(seed, skirmish ? SimConfig.SquadSkirmish() : null);
        float cap = 90 * 60, nextTrace = 0;
        while (sim.Winner < 0 && sim.Time < cap)
        {
            sim.Tick();
            if (trace && sim.Time >= nextTrace)
            {
                nextTrace += skirmish ? 60 : 120;
                Console.WriteLine(Describe(sim));
                if (Environment.GetEnvironmentVariable("SL_DEBUG") == "1") Console.Write(Debug(sim));
            }
        }
        var r = new Result { Seed = seed, Winner = sim.Winner, Cause = sim.Winner < 0 ? "unfinished" : sim.WinCause, Minutes = sim.Time / 60f, WallMs = sw.Elapsed.TotalMilliseconds };
        for (int t = 0; t < 2; t++)
        {
            var tm = sim.Teams[t];
            r.Tickets[t] = tm.Tickets; r.Deaths[t] = tm.Deaths; r.Evac[t] = tm.Evacuated; r.Delivered[t] = tm.CratesDelivered;
            r.T2[t] = tm.Tech2Time / 60f; r.T3[t] = tm.Tech3Time / 60f;
            r.HqHp[t] = sim.Sectors[Simulation.HqSector(t)].HqHp;
            r.Owned[t] = sim.Sectors.Count(s => s.Owner == t);
        }
        r.Craters = sim.Terrain.CraterCount; r.BridgesDown = sim.Terrain.Bridges.Count(b => !b.Alive);
        return r;
    }

    static string Describe(Simulation sim)
    {
        var rows = new string[3];
        for (int r = 0; r < 3; r++)
        {
            var cs = new char[5];
            for (int c = 0; c < 5; c++) { int o = sim.Sectors[MapData.Sector(c, r)].Owner; cs[c] = o == 0 ? 'A' : o == 1 ? 'B' : '.'; }
            rows[r] = new string(cs);
        }
        string T(int t)
        {
            var tm = sim.Teams[t];
            int alive = sim.Units.Count(u => u.Team == t && u.State == UState.Alive);
            float stock = sim.Sectors.Where(s => s.Owner == t && !s.IsHq).Sum(s => s.Stock);
            return $"tk{tm.Tickets,4} alive{alive,4} dead{tm.Deaths,5} evac{tm.Evacuated,4} tech{tm.Tech} hq{sim.Sectors[Simulation.HqSector(t)].HqHp,5:0} hqStock{sim.Sectors[Simulation.HqSector(t)].Stock,5:0} fob{stock,5:0}";
        }
        return $"{sim.Time / 60f,5:0.0}m {rows[0]}|{rows[1]}|{rows[2]}  A[{T(0)}]  B[{T(1)}]";
    }

    static string Debug(Simulation sim)
    {
        var sb = new System.Text.StringBuilder();
        for (int t = 0; t < 2; t++)
            foreach (Role role in Enum.GetValues(typeof(Role)))
            {
                var us = sim.Units.Where(u => u.Team == t && u.Role == role && u.State == UState.Alive).ToList();
                if (us.Count == 0) continue;
                sb.Append($"   T{t} {role,-8} n{us.Count,3} stuck{us.Count(u => u.Stuck),3} tgt{us.Count(u => u.Target >= 0),3} noAmmo{us.Count(u => u.Ammo <= 0 && (role==Role.Rifle||role==Role.Mg||role==Role.Mortar||role==Role.Siege)),3} atk{us.Count(u => u.Attack),3} x[");
                foreach (var g in us.GroupBy(u => (int)(u.Pos.X / 200)).OrderBy(g => g.Key)) sb.Append($"{g.Key * 200}:{g.Count()} ");
                sb.Append("] lanes[" + string.Join(",", Enumerable.Range(0,3).Select(l => us.Count(u => u.Lane == l))) + "]\n");
            }
        foreach (var u in sim.Units.Where(u => u.State == UState.Alive && u.Stuck && (u.Role == Role.Mortar || u.Role == Role.Siege)).Take(6))
            sb.Append($"      #{u.Id} T{u.Team} {u.Role} lane{u.Lane} pos({u.Pos.X:0},{u.Pos.Y:0}) mat {(Mat)sim.Terrain.Material[sim.Terrain.IndexAt(u.Pos)]} goal({u.Goal.X:0},{u.Goal.Y:0}) mat {(Mat)sim.Terrain.Material[sim.Terrain.IndexAt(u.Goal)]} d{Vec2.Dist(u.Pos,u.Goal):0} ammo{u.Ammo}\n");
        return sb.ToString();
    }

    static void Main(string[] args)
    {
        var pos = args.Where(a => !a.StartsWith("--")).ToArray();
        int count = pos.Length > 0 ? int.Parse(pos[0]) : 8;
        uint first = pos.Length > 1 ? uint.Parse(pos[1]) : 1;
        bool trace = args.Contains("--trace");
        skirmish = args.Contains("--skirmish");
        if (args.Contains("--player"))
        {
            PlayerProbe.Report(first, count, pos.Length > 2 ? float.Parse(pos[2]) : 10f, args.Contains("--squad"), args.Contains("--skirmish"));
            return;
        }
        var results = new Result[count];
        if (trace) for (int i = 0; i < count; i++) results[i] = Run(first + (uint)i, true);
        else Parallel.For(0, count, i => results[i] = Run(first + (uint)i, false));

        Console.WriteLine("seed  win cause       min   tickets     deaths      evac     crates(k)   tech2      tech3      hqHp        own   craters brDown  wall(s)");
        foreach (var r in results)
            Console.WriteLine($"{r.Seed,4}  {(r.Winner < 0 ? "-" : r.Winner == 0 ? "A" : "B"),3} {r.Cause,-10} {r.Minutes,5:0.0}  {r.Tickets[0],4}/{r.Tickets[1],-4}  {r.Deaths[0],4}/{r.Deaths[1],-4}  {r.Evac[0],3}/{r.Evac[1],-3}  {r.Delivered[0] / 1000,4:0.0}/{r.Delivered[1] / 1000,-4:0.0}  {r.T2[0],4:0.0}/{r.T2[1],-4:0.0}  {r.T3[0],4:0.0}/{r.T3[1],-4:0.0}  {r.HqHp[0],4:0}/{r.HqHp[1],-4:0}  {r.Owned[0],2}/{r.Owned[1],-2}  {r.Craters,6} {r.BridgesDown,5}  {r.WallMs / 1000,6:0.0}");

        var done = results.Where(r => r.Winner >= 0).Select(r => r.Minutes).OrderBy(m => m).ToList();
        if (done.Count > 0)
        {
            int inBand = skirmish ? done.Count(m => m >= 8 && m <= 15.01f) : done.Count(m => m >= 20 && m <= 40);
            Console.WriteLine($"\n끝난 판 {done.Count}/{count} · 최단 {done[0]:0.0}분 · 중앙값 {done[done.Count / 2]:0.0}분 · 최장 {done[done.Count - 1]:0.0}분 · {(skirmish ? "8~15분" : "20~40분")} 구간 {inBand}/{count} ({100.0 * inBand / count:0}%)");
            Console.WriteLine($"승리: A {results.Count(r => r.Winner == 0)} · B {results.Count(r => r.Winner == 1)} · 본영 파괴 {results.Count(r => r.Cause == "hq")} · 병력 소진 {results.Count(r => r.Cause == "attrition")} · 깃발 {results.Count(r => r.Cause == "flags")} · 시간 {results.Count(r => r.Cause == "time")} · 증원권 {results.Count(r => r.Cause == "tickets")}");
        }
        else Console.WriteLine("\n끝난 판이 없다.");
    }
}
