using System;
using System.Linq;
using Supplyline.Sim;

// 사람 자리에서 본 한 판: 화면과 같은 방식으로 청군 소총수 한 명을 넘겨받아
// "처음 하는 사람"처럼 움직이게 하고, 처음 몇 분 동안 무엇을 겪는지 잰다.
// 사용법: dotnet run -c Release -- 8 100 --player [분=10]
static class PlayerProbe
{
    public sealed class Stats
    {
        public float FirstSeen = -1, FirstShot = -1, FirstHit = -1, FirstDown = -1;
        public int HurtBlast, HurtShot, Shots, Hits, Downs, Kills, TimesDowned;
        public float SecondsNoEnemy, SecondsDownedOrDead, SecondsWalking;
        public int Winner = -1; public float EndMinutes; public float Total, Start, SquadSum; public int SquadSamples;
    }

    public static Stats Run(uint seed, float minutes, float aimError = 1.5f, bool squad = false, bool skirmish = false)
    {
        var sim = new Simulation(seed, skirmish ? SimConfig.SquadSkirmish() : null);
        var rnd = new Random((int)seed);
        // 화면과 같은 흐름: 첫 교전까지 미리 돌리고, 가운데 전선에서 적에게 가장 가까운 아군으로 난입한다
        sim.RunUntilContact();
        float start = sim.Time, downSince = -1;
        int me = sim.PickBody(0, 1);
        sim.Possess(me);
        if (squad) sim.FormSquad(me);
        var st = new Stats();
        const float vision = 90f;
        while (sim.Time - start < minutes * 60 && sim.Winner < 0)
        {
            var u = sim.Units[me];
            // 쓰러지거나 죽으면 3초 뒤 가까운 아군으로 옮겨 탄다
            if (u.State != UState.Alive)
            {
                if (downSince < 0) downSince = sim.Time;
                if (sim.Time - downSince >= 3f)
                {
                    int next = sim.PickBody(0, u.Lane, u.Pos, me);
                    if (next >= 0)
                    {
                        // 분대가 있으면 분대원 가운데 가장 가까운 몸으로 옮겨 탄다
                        if (squad) { int bm = -1; float bdm = float.MaxValue; foreach (var id in sim.Squad) { float dd = Vec2.DistSq(sim.Units[id].Pos, u.Pos); if (dd < bdm) { bdm = dd; bm = id; } } if (bm >= 0) next = bm; }
                        sim.Release(me); me = next; sim.Possess(me); if (squad) sim.FormSquad(me); u = sim.Units[me]; downSince = -1;
                    }
                }
            }
            else downSince = -1;
            var input = new PlayerInput();
            bool seeing = false;
            if (u.State == UState.Alive)
            {
                // 보이는 적 가운데 가장 가까운 적
                int best = -1; float bd = float.MaxValue;
                for (int i = sim.Cfg.UnitsPerTeam; i < sim.Units.Length; i++)
                {
                    var e = sim.Units[i];
                    if (e.State != UState.Alive) continue;
                    float d = Vec2.Dist(e.Pos, u.Pos);
                    float reach = sim.Time - e.LastFired < 1.5f ? vision * 1.5f : vision;
                    if (d > reach || d >= bd || !sim.Terrain.Los(u.Pos, e.Pos)) continue;
                    bd = d; best = i;
                }
                if (best >= 0)
                {
                    seeing = true;
                    if (st.FirstSeen < 0) st.FirstSeen = sim.Time - start;
                    var e = sim.Units[best];
                    // 사람 손의 조준 오차
                    input.Aim = e.Pos + new Vec2((float)Gauss(rnd) * aimError, (float)Gauss(rnd) * aimError);
                    input.Fire = true;
                    // 쏘는 동안에는 대개 멈춰 서고, 많이 다치면 잠깐 물러선다
                    if (u.Hp < 45) input.Move = Toward(sim, u, 1f) * -1f;
                    else if (bd > 70 && rnd.NextDouble() < 0.3) input.Move = Toward(sim, u, 0.6f);
                }
                else
                {
                    input.Move = Toward(sim, u, 1f);
                    input.Aim = u.Pos + input.Move * 20f;
                    st.SecondsWalking += sim.Cfg.Dt;
                }
            }
            else
            {
                st.SecondsDownedOrDead += sim.Cfg.Dt;
                if (st.FirstDown < 0) st.FirstDown = sim.Time - start;
            }
            if (!seeing) st.SecondsNoEnemy += sim.Cfg.Dt;
            if (squad)
            {
                st.SquadSum += sim.Squad.Count; st.SquadSamples++;
                // 사람이 하듯: 목표 깃발이 아직 남의 것이면 분대를 깃발로 보내고(G), 뺏으면 다시 따라오게 한다(H)
                int tgt = sim.Teams[0].Target[1];
                bool ours = sim.Sectors[tgt].Owner == 0;
                if (!ours && sim.SquadMode == SquadMode.Follow && Vec2.Dist(u.Pos, sim.Point(tgt)) < 260) sim.OrderSquad(SquadMode.Move, sim.Point(tgt));
                else if (sim.SquadMode == SquadMode.Move && (ours || sim.SquadPoint.X != sim.Point(tgt).X)) sim.OrderSquad(SquadMode.Follow, u.Pos);
            }
            sim.SetInput(me, input);
            var before = sim.Units[me].State;
            sim.Tick();
            if (before == UState.Alive && sim.Units[me].State != UState.Alive) st.TimesDowned++;
            foreach (var ev in sim.Events)
            {
                if (ev.Kind == EventKind.Shot && ev.Team == 0 && Vec2.DistSq(ev.A, sim.Units[me].Pos) < 1f && sim.Units[me].Controlled)
                {
                    st.Shots++;
                    if (st.FirstShot < 0) st.FirstShot = sim.Time - start;
                    if (ev.Hit) { st.Hits++; if (st.FirstHit < 0) st.FirstHit = sim.Time - start; }
                }
            }
            if (sim.Events.Any(ev => ev.Kind == EventKind.PlayerKill)) st.Kills++;
            if (sim.Events.Any(ev => ev.Kind == EventKind.PlayerDown)) st.Downs++;
            foreach (var ev in sim.Events) if (ev.Kind == EventKind.PlayerHurt) { if (Vec2.DistSq(ev.A, ev.B) < 0.01f) st.HurtBlast++; else st.HurtShot++; }
        }
        st.Total = sim.Time - start; st.Winner = sim.Winner; st.EndMinutes = sim.Time / 60f;
        st.Start = start;
        return st;
    }

    static Vec2 Toward(Simulation sim, Unit u, float scale)
    {
        int target = sim.Teams[0].Target[u.Lane];
        var f = sim.Nav.Field(target, Nav.Inf, sim.Time);
        Vec2 wp;
        if (!sim.Nav.NextWaypoint(f, Nav.Inf, u.Pos, out wp)) wp = sim.Point(target);
        return (wp - u.Pos).Normalized * scale;
    }

    static double Gauss(Random r) { return Math.Sqrt(-2 * Math.Log(1 - r.NextDouble())) * Math.Cos(2 * Math.PI * r.NextDouble()); }

    public static void Report(uint first, int count, float minutes, bool squad = false, bool skirmish = false)
    {
        var all = Enumerable.Range(0, count).AsParallel().Select(i => (seed: first + (uint)i, s: Run(first + (uint)i, minutes, 1.5f, squad, skirmish))).OrderBy(x => x.seed).ToList();
        Console.WriteLine($"사람 자리 측정: 청군 소총수 1명, 넘겨받은 뒤 {minutes}분 (난입 전 미리 돌린 시간 중앙값 {all.Select(x => x.s.Start).OrderBy(x => x).ElementAt(all.Count / 2):0}초)");
        Console.WriteLine("seed  첫발견  첫사격  첫명중  쓰러짐  사격  명중  쓰러뜨림  사살  적없음%  걷기%  쓰러짐·전사%");
        foreach (var (seed, s) in all)
            Console.WriteLine($"{seed,4}  {T(s.FirstSeen)}  {T(s.FirstShot)}  {T(s.FirstHit)}  {s.TimesDowned,5}  {s.Shots,4}  {s.Hits,4}  {s.Downs,7}  {s.Kills,4}  {100 * s.SecondsNoEnemy / s.Total,6:0}  {100 * s.SecondsWalking / s.Total,5:0}  {100 * s.SecondsDownedOrDead / s.Total,8:0}   피격 총{s.HurtShot} 폭발·불{s.HurtBlast}");
        double Med(Func<Stats, float> f) { var v = all.Select(x => f(x.s)).OrderBy(x => x).ToList(); return v[v.Count / 2]; }
        Console.WriteLine($"\n중앙값: 첫 발견 {Med(s => s.FirstSeen < 0 ? 9999 : s.FirstSeen):0}초 · 첫 명중 {Med(s => s.FirstHit < 0 ? 9999 : s.FirstHit):0}초 · 적을 못 본 시간 {Med(s => 100 * s.SecondsNoEnemy / s.Total):0}% · 쓰러지거나 죽어 있던 시간 {Med(s => 100 * s.SecondsDownedOrDead / s.Total):0}% · 명중률 {Med(s => s.Shots == 0 ? 0 : 100f * s.Hits / s.Shots):0}% · 쓰러뜨림+사살 {Med(s => s.Downs + s.Kills):0} · 쓰러진 횟수 {Med(s => s.TimesDowned):0}" + $" · 청군(사람 쪽) 승 {all.Count(x => x.s.Winner == 0)}/{all.Count} · 판 길이 중앙값 {Med(s => s.EndMinutes):0.0}분" + (squad ? $" · 곁에 있던 분대원 평균 {Med(s => s.SquadSamples == 0 ? 0 : s.SquadSum / s.SquadSamples):0.0}명" : ""));
    }

    static string T(float t) { return t < 0 ? "   -  " : $"{(int)t / 60,2}:{(int)t % 60:00} "; }
}
