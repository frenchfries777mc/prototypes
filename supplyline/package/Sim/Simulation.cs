using System;
using System.Collections.Generic;

namespace Supplyline.Sim
{
    /// <summary>
    /// 한 판의 전부. 엔진과 무관하게 돌아가며, 화면(Unity)은 이 상태를 읽어 그리기만 한다.
    /// 같은 코드가 화면 없는 무인 시뮬레이션으로도 돌아 수치 조정에 쓰인다.
    /// </summary>
    public sealed partial class Simulation
    {
        public readonly SimConfig Cfg;
        public readonly MapData Map;
        public readonly Terrain Terrain;
        public readonly Nav Nav;
        public readonly Unit[] Units;
        public readonly SectorState[] Sectors = new SectorState[MapData.SectorCount];
        public readonly TeamState[] Teams = { new TeamState(), new TeamState() };
        public readonly List<SimEvent> Events = new List<SimEvent>();

        public float Time;
        public Season Season;
        public int Winner = -1;
        public string WinCause = "";

        readonly Rng rng;
        readonly List<Shell> shells = new List<Shell>();
        const float HashCell = 40f;
        readonly int gw, gh;
        readonly List<int>[][] grid = new List<int>[2][];
        float nextStaff, nextCapture, nextSecond, nextHqFire, nextFire;
        int tick;

        public static int Dir(int team) { return team == 0 ? 1 : -1; }
        public static int HqSector(int team) { return team == 0 ? MapData.Hq0 : MapData.Hq1; }
        public static int HomeCol(int team) { return team == 0 ? 0 : MapData.Cols - 1; }
        public Vec2 Point(int sector) { return Map.Points[sector]; }

        public Simulation(uint seed, SimConfig cfg = null)
        {
            Cfg = cfg ?? new SimConfig();
            rng = new Rng(seed);
            Map = MapGen.Generate(seed);
            Terrain = Map.Terrain;
            // 판마다 계절 하나: 같은 지형이라도 다른 전략을 요구한다
            Season = (Season)(Cfg.Season >= 0 ? Cfg.Season : (int)((seed * 2654435761u) >> 30));
            Terrain.WindX = (seed & 1) == 0 ? 1 : -1; Terrain.WindY = (seed & 2) == 0 ? 0 : ((seed & 4) == 0 ? 1 : -1);
            if (Terrain.WindY != 0 && (seed & 8) == 0) Terrain.WindX = 0;
            switch (Season)
            {
                case Season.Dry: Terrain.IgniteChance = 0.5f; Terrain.SpreadGrass = 0.075f; Terrain.SpreadForest = 0.04f; break;
                case Season.Rain: Terrain.IgniteChance = 0.05f; Terrain.SpreadGrass = 0.01f; Terrain.SpreadForest = 0.007f; Terrain.WearScale = 0.5f; break;
                case Season.Frost: Terrain.IgniteChance = 0.1f; Terrain.SpreadGrass = 0.015f; Terrain.SpreadForest = 0.01f; Terrain.Freeze(); break;
                case Season.Fog: Cfg.RifleRange *= 0.6f; Cfg.MgRange *= 0.6f; break;
            }
            Nav = new Nav(Terrain, Map.Points);
            gw = (int)(MapData.SizeX / HashCell) + 1; gh = (int)(MapData.SizeY / HashCell) + 1;
            for (int t = 0; t < 2; t++)
            {
                grid[t] = new List<int>[gw * gh];
                for (int i = 0; i < grid[t].Length; i++) grid[t][i] = new List<int>();
            }

            for (int s = 0; s < MapData.SectorCount; s++)
            {
                int c = MapData.ColOf(s);
                var ss = new SectorState { Index = s };
                ss.Owner = c <= 1 ? 0 : (c >= 3 ? 1 : -1);
                if (Cfg.Skirmish) ss.Owner = s == MapData.Hq0 ? 0 : (s == MapData.Hq1 ? 1 : -1);   // 본영만 쥐고 시작한다
                ss.Capture = ss.Owner == 0 ? 1 : (ss.Owner == 1 ? -1 : 0);
                ss.IsHq = s == MapData.Hq0 || s == MapData.Hq1;
                ss.HqHp = ss.IsHq ? Cfg.HqHp : 0;
                ss.Stock = ss.IsHq ? Cfg.HqStartStock : (ss.Owner >= 0 ? Cfg.FobStartStock : 0);
                if (c == 2) { ss.Reserve = Cfg.CenterReserve; ss.Rate = Cfg.CenterRate; }
                else { ss.Reserve = (c == 0 || c == 4) ? Cfg.HomeReserve0 : Cfg.HomeReserve1; ss.Rate = Cfg.HomeRate; }
                Sectors[s] = ss;
            }

            for (int t = 0; t < 2; t++)
            {
                Teams[t].Tickets = Cfg.StartTickets;
                Teams[t].Materials = Cfg.StartMaterials;
                UpdateFront(t);
                UpdateDesired(t);
            }

            int n = Cfg.UnitsPerTeam;
            Units = new Unit[n * 2];
            for (int i = 0; i < Units.Length; i++)
                Units[i] = new Unit { Id = i, Team = i < n ? 0 : 1, State = UState.Dead, RespawnAt = float.PositiveInfinity };
            // 번갈아 편성해야 양 진영의 난수 소비가 공평하다
            for (int k = 0; k < n; k++)
                for (int t = 0; t < 2; t++)
                {
                    var u = Units[t * n + k];
                    float a = rng.Range(0, 6.2832f), r = MathF.Sqrt(rng.Float());
                    u.Jitter = new Vec2(MathF.Cos(a) * r, MathF.Sin(a) * r);
                    AssignRoleAndLane(u);
                    int home = u.Lane == 1 ? HqSector(t) : MapData.Sector(HomeCol(t), u.Lane);
                    Place(u, home);
                    u.NextThink = rng.Range(0, 0.5f);
                }
        }

        // ───────── 사람 조종 ─────────
        /// <summary>봇의 몸을 넘겨받는다(난입). 놓으면 다시 봇이 이어받는다.</summary>
        public void Possess(int unitId) { Units[unitId].Controlled = true; }
        public void Release(int unitId) { DropCarried(Units[unitId]); Units[unitId].Controlled = false; Units[unitId].Prone = false; Units[unitId].Input = default; }
        public void SetInput(int unitId, PlayerInput input) { Units[unitId].Input = input; }

        /// <summary>
        /// 봇끼리 첫 교전이 벌어질 때까지 판을 미리 돌린다. 사람은 이미 싸움이 붙은 전장에 난입한다
        /// (본영에서 전선까지 2분 넘게 걷기만 하는 시작을 없앤다).
        /// </summary>
        public void RunUntilContact(float maxSeconds = 240f, int shots = 60)
        {
            int seen = 0;
            while (Time < maxSeconds && Winner < 0 && seen < shots)
            {
                Tick();
                for (int i = 0; i < Events.Count; i++) if (Events[i].Kind == EventKind.Shot) seen++;
            }
            Events.Clear();
        }

        /// <summary>
        /// 넘겨받을 아군 병사를 고른다. near 를 주면 그 자리에서 가까운 병사, 없으면 그 전선에서 적에게 가장 가까운 병사.
        /// 사람이 쓰러지면 70초를 기다리는 대신 가까운 아군으로 옮겨 탄다(쓰러진 몸은 봇이 되어 위생병을 기다린다).
        /// </summary>
        public int PickBody(int team, int lane, Vec2? near = null, int exclude = -1)
        {
            int n = Cfg.UnitsPerTeam, best = -1; float bd = float.MaxValue;
            Vec2 front = Point(Teams[team].Target[lane]);
            for (int pass = 0; pass < 2 && best < 0; pass++)
                for (int i = team * n; i < (team + 1) * n; i++)
                {
                    var u = Units[i];
                    if (i == exclude || u.State != UState.Alive || u.Controlled || u.Carrying >= 0) continue;
                    if (u.Role != Role.Rifle && u.Role != Role.Mg) continue;
                    if (pass == 0 && u.Lane != lane) continue;
                    float d = near.HasValue ? Vec2.DistSq(u.Pos, near.Value) : Vec2.DistSq(u.Pos, front);
                    // 바로 옆에 적이 몰려 있는 몸은 넘겨받자마자 쓰러지므로 조금 피한다
                    int foes = CountNear(1 - team, u.Pos, 50);
                    if (foes >= 2) d += foes * 40 * 40;
                    if (d < bd) { bd = d; best = i; }
                }
            return best;
        }

        // ───────── 한 틱 ─────────
        public void Tick()
        {
            if (Winner >= 0) return;
            float dt = Cfg.Dt;
            Time += dt;
            Events.Clear();

            // 채취: 광맥은 캔 만큼만 준다. 시간이 아니라 매장량이 판의 길이를 정한다.
            for (int s = 0; s < Sectors.Length; s++)
            {
                var ss = Sectors[s];
                if (ss.Owner < 0 || ss.Reserve <= 0) continue;
                float amt = MathF.Min(ss.Reserve, ss.Rate * dt);
                ss.Reserve -= amt;
                Teams[ss.Owner].Materials += amt;
            }

            if (Time >= nextStaff)
            {
                nextStaff = Time + 3f;
                for (int t = 0; t < 2; t++) { UpdateFront(t); UpdateDesired(t); Spend(t); }
            }

            RebuildGrid();
            UpdateSquad();

            // 틱마다 먼저 움직이는 진영을 바꿔 선공의 이점이 한쪽에 쌓이지 않게 한다
            tick++;
            int offset = (tick & 1) == 0 ? 0 : Cfg.UnitsPerTeam;
            for (int k = 0; k < Units.Length; k++)
            {
                var u = Units[(k + offset) % Units.Length];
                switch (u.State)
                {
                    case UState.Alive: UpdateAlive(u, dt); break;
                    case UState.Downed:
                        if (u.CarriedBy < 0 && Time >= u.BleedAt) Kill(u);
                        break;
                    case UState.Dead:
                        if (Time >= u.RespawnAt && !TryRespawn(u)) u.RespawnAt = Time + 2f;
                        break;
                }
            }

            UpdateShells();
            if (Time >= nextHqFire) { nextHqFire = Time + 0.4f; HqDefense(0); HqDefense(1); }
            if (Time >= nextFire)
            {
                nextFire = Time + 0.5f;
                if (Terrain.Burning.Count > 0)
                {
                    Terrain.StepFire(rng);
                    for (int i = 0; i < Units.Length; i++)
                    {
                        var u = Units[i];
                        if (u.State == UState.Alive && u.CarriedBy < 0 && Terrain.Fire[Terrain.IndexAt(u.Pos)] > 0) Damage(u, 5f);
                    }
                }
            }
            if (Time >= nextCapture) { nextCapture = Time + 0.5f; UpdateCapture(0.5f); }
            if (Time >= nextSecond) { nextSecond = Time + 1f; StormHq(0); StormHq(1); CheckWin(); }
        }

        void RebuildGrid()
        {
            for (int t = 0; t < 2; t++) { var g = grid[t]; for (int i = 0; i < g.Length; i++) g[i].Clear(); }
            for (int i = 0; i < Units.Length; i++)
            {
                var u = Units[i];
                if (u.State != UState.Alive) continue;
                grid[u.Team][GridIndex(u.Pos)].Add(i);
            }
        }

        int GridIndex(Vec2 p)
        {
            int x = (int)(p.X / HashCell), y = (int)(p.Y / HashCell);
            if (x < 0) x = 0; else if (x >= gw) x = gw - 1;
            if (y < 0) y = 0; else if (y >= gh) y = gh - 1;
            return y * gw + x;
        }

        public int CountNear(int team, Vec2 p, float radius)
        {
            int x0 = Math.Max(0, (int)((p.X - radius) / HashCell)), x1 = Math.Min(gw - 1, (int)((p.X + radius) / HashCell));
            int y0 = Math.Max(0, (int)((p.Y - radius) / HashCell)), y1 = Math.Min(gh - 1, (int)((p.Y + radius) / HashCell));
            float r2 = radius * radius; int n = 0;
            for (int y = y0; y <= y1; y++)
            for (int x = x0; x <= x1; x++)
            {
                var l = grid[team][y * gw + x];
                for (int k = 0; k < l.Count; k++)
                    if (Vec2.DistSq(Units[l[k]].Pos, p) <= r2) n++;
            }
            return n;
        }

        // ───────── 이동 ─────────
        static int Cls(Unit u) { return u.Role == Role.Truck ? Nav.Veh : Nav.Inf; }

        float Speed(Unit u)
        {
            if (u.Carrying >= 0) return Cfg.CarrySpeed;
            switch (u.Role)
            {
                case Role.Truck: return Cfg.TruckSpeed;
                case Role.Mortar: return Cfg.MortarSpeed;
                case Role.Siege: return Cfg.SiegeSpeed;
                default: return Cfg.InfantrySpeed;
            }
        }

        bool Passable(Vec2 p, int cls)
        {
            if (!Terrain.InBounds(p)) return false;
            int i = Terrain.IndexAt(p);
            return (cls == Nav.Inf ? Terrain.InfFactor(i) : Terrain.VehFactor(i)) > 0;
        }

        void Step(Unit u, Vec2 dir, float dt)
        {
            int cls = Cls(u);
            int i = Terrain.IndexAt(u.Pos);
            float f = cls == Nav.Inf ? Terrain.InfFactor(i) : Terrain.VehFactor(i);
            if (f <= 0) f = 0.3f;   // 다리가 끊기는 등으로 못 가는 칸 위에 서게 됐을 때 빠져나오게 한다
            float d = Speed(u) * f * dt;
            var np = new Vec2(u.Pos.X + dir.X * d, u.Pos.Y + dir.Y * d);
            bool moved = true;
            if (Passable(np, cls)) u.Pos = np;
            else
            {
                var px = new Vec2(u.Pos.X + Math.Sign(dir.X) * d, u.Pos.Y);
                var py = new Vec2(u.Pos.X, u.Pos.Y + Math.Sign(dir.Y) * d);
                if (MathF.Abs(dir.X) > 0.05f && Passable(px, cls)) u.Pos = px;
                else if (MathF.Abs(dir.Y) > 0.05f && Passable(py, cls)) u.Pos = py;
                else moved = false;
            }
            if (!moved) return;
            u.Moved = true; u.Facing = dir; u.StillSince = Time;
            if (cls == Nav.Veh)
            {
                int ni = Terrain.IndexAt(u.Pos);
                if (ni != u.LastCell)
                {
                    u.LastCell = ni;
                    Terrain.AddWear(ni);
                    if (Terrain.VehFactor(ni) < 0.3f) ReportRoadDamage(u.Team, u.Pos);
                }
            }
        }

        void ReportRoadDamage(int team, Vec2 p)
        {
            var q = Teams[team].RepairQueue;
            if (q.Count >= 64) return;
            for (int k = 0; k < q.Count; k++) if (Vec2.DistSq(q[k], p) < 144) return;
            q.Add(p);
        }

        /// <summary>목표로 이동. 멀면 흐름장을 따르고 가까우면 곧장 간다. 도착하면 true.</summary>
        bool MoveTo(Unit u, Vec2 goal, int sector, float dt, float arrive = 1.5f)
        {
            u.Goal = goal;
            float d = Vec2.Dist(u.Pos, goal);
            if (d <= arrive) return true;
            u.WantMove = true;
            int cls = Cls(u);
            Vec2 tgt = goal;
            // 흐름장은 거점으로 향한다. 목표가 거점에서 떨어져 있으면, 거점 근처에 온 뒤로는 곧장 간다.
            float goalOff = Vec2.Dist(goal, Point(sector));
            bool nearSector = Vec2.Dist(u.Pos, Point(sector)) <= goalOff + 20;
            bool useFlow = cls == Nav.Veh ? d > 20 : ((d > 40 && !nearSector) || (u.Stuck && !nearSector));
            if (useFlow)
            {
                Vec2 wp;
                if (Nav.NextWaypoint(Nav.Field(sector, cls, Time), cls, u.Pos, out wp)) tgt = wp;
            }
            var dir = (tgt - u.Pos).Normalized;
            if (u.Stuck && !useFlow) dir = new Vec2(dir.X - dir.Y * 0.8f, dir.Y + dir.X * 0.8f).Normalized;
            Step(u, dir, dt);
            return false;
        }

        public int SectorAt(Vec2 p)
        {
            int c = Math.Min(MapData.Cols - 1, Math.Max(0, (int)(p.X / 400)));
            int r = Math.Min(MapData.Rows - 1, Math.Max(0, (int)(p.Y / 500)));
            return MapData.Sector(c, r);
        }

        int NearestOwnedBase(int team, Vec2 p, float needStock)
        {
            int best = -1, any = -1; float bd = float.MaxValue, ad = float.MaxValue;
            for (int s = 0; s < Sectors.Length; s++)
            {
                if (Sectors[s].Owner != team) continue;
                float d = Vec2.DistSq(p, Point(s));
                if (d < ad) { ad = d; any = s; }
                if (Sectors[s].Stock >= needStock && d < bd) { bd = d; best = s; }
            }
            return best >= 0 ? best : any;
        }

        // ───────── 살아 있는 병사 한 명의 갱신 ─────────
        void UpdateAlive(Unit u, float dt)
        {
            u.Moved = false; u.WantMove = false;
            u.Suppression = MathF.Max(0, u.Suppression - 0.4f * dt);

            if (u.Controlled) { UpdatePlayer(u, dt); return; }

            bool think = Time >= u.NextThink;
            if (think) u.NextThink = Time + 0.5f;

            switch (u.Role)
            {
                case Role.Rifle: case Role.Mg: UpdateFighter(u, dt, think); break;
                case Role.Medic: UpdateMedic(u, dt, think); break;
                case Role.Engineer: UpdateEngineer(u, dt, think); break;
                case Role.Truck: UpdateTruck(u, dt); break;
                case Role.Mortar: UpdateMortar(u, dt); break;
                case Role.Siege: UpdateSiege(u, dt); break;
            }

            // 3초마다 진척을 확인해 끼임을 감지한다
            if (Time - u.ProgressAt >= 3f)
            {
                u.Stuck = u.WantMove && Vec2.DistSq(u.Pos, u.ProgressPos) < 2.25f;
                u.ProgressPos = u.Pos; u.ProgressAt = Time;
            }
        }

        // ───────── 전투 ─────────
        public static int MaxAmmo(Role r)
        {
            switch (r) { case Role.Rifle: return 60; case Role.Mg: return 150; case Role.Mortar: return 12; case Role.Siege: return 12; default: return 0; }
        }

        float RefillCost(Role r)
        {
            switch (r) { case Role.Mg: return Cfg.MgRefill; case Role.Mortar: return Cfg.MortarRefill; case Role.Siege: return Cfg.SiegeRefill; default: return Cfg.RifleRefill; }
        }

        float WeaponRange(Unit u) { return u.Role == Role.Mg ? Cfg.MgRange : Cfg.RifleRange; }

        /// <summary>근처 아군 거점에서 탄을 채운다. 거점에 상자가 없으면 못 채운다 — 보급이 끊기면 전선이 무너지는 이유.</summary>
        bool TryRefill(Unit u)
        {
            float cost = RefillCost(u.Role);
            for (int s = 0; s < Sectors.Length; s++)
            {
                var ss = Sectors[s];
                if (ss.Owner != u.Team || ss.Stock < cost) continue;
                if (Vec2.DistSq(u.Pos, Point(s)) > 18 * 18) continue;
                ss.Stock -= cost; u.Ammo = MaxAmmo(u.Role);
                return true;
            }
            return false;
        }

        void GoResupply(Unit u, float dt)
        {
            int b = NearestOwnedBase(u.Team, u.Pos, RefillCost(u.Role));
            if (b < 0) return;
            if (MoveTo(u, Point(b), b, dt, 14f)) TryRefill(u);
        }

        void Scan(Unit u)
        {
            float range = WeaponRange(u);
            var p = u.Pos;
            int x0 = Math.Max(0, (int)((p.X - range) / HashCell)), x1 = Math.Min(gw - 1, (int)((p.X + range) / HashCell));
            int y0 = Math.Max(0, (int)((p.Y - range) / HashCell)), y1 = Math.Min(gh - 1, (int)((p.Y + range) / HashCell));
            int c0 = -1, c1 = -1, c2 = -1, c3 = -1; float d0 = range * range, d1 = d0, d2 = d0, d3 = d0;
            var g = grid[1 - u.Team];
            for (int y = y0; y <= y1; y++)
            for (int x = x0; x <= x1; x++)
            {
                var l = g[y * gw + x];
                for (int k = 0; k < l.Count; k++)
                {
                    int id = l[k];
                    float d = Vec2.DistSq(Units[id].Pos, p);
                    if (d >= d3) continue;
                    if (d < d0) { c3 = c2; d3 = d2; c2 = c1; d2 = d1; c1 = c0; d1 = d0; c0 = id; d0 = d; }
                    else if (d < d1) { c3 = c2; d3 = d2; c2 = c1; d2 = d1; c1 = id; d1 = d; }
                    else if (d < d2) { c3 = c2; d3 = d2; c2 = id; d2 = d; }
                    else { c3 = id; d3 = d; }
                }
            }
            u.Target = -1;
            for (int k = 0; k < 4; k++)
            {
                int id = k == 0 ? c0 : k == 1 ? c1 : k == 2 ? c2 : c3;
                if (id < 0) break;
                var e = Units[id];
                float d = Vec2.Dist(e.Pos, p);
                // 숲 속의 적은 가까이 가거나 사격으로 드러나기 전에는 보이지 않는다
                if (Terrain.Material[Terrain.IndexAt(e.Pos)] == (byte)Mat.Forest && d > 45 && Time - e.LastFired > 2f) continue;
                if (!Terrain.Los(p, e.Pos)) continue;
                u.Target = id; e.SeenUntil = Time + 4f;
                break;
            }
        }

        bool HasTarget(Unit u)
        {
            if (u.Target < 0) return false;
            var e = Units[u.Target];
            if (e.State != UState.Alive) { u.Target = -1; return false; }
            return true;
        }

        void Fire(Unit u, Unit e)
        {
            bool mg = u.Role == Role.Mg;
            float range = WeaponRange(u), dist = Vec2.Dist(u.Pos, e.Pos);
            u.NextShot = Time + (mg ? 0.3f : 1.3f + rng.Float() * 0.4f);
            u.Ammo--; u.LastFired = Time;
            bool human = u.Controlled;
            float near = human ? Cfg.PlayerHitNear : Cfg.HitNear, far = human ? Cfg.PlayerHitFar : Cfg.HitFar;
            float p = near - (near - far) * MathF.Min(1, dist / range);
            if (mg) p *= 0.6f;
            p *= Terrain.CoverAt(Terrain.IndexAt(e.Pos));
            if (u.Suppression > 0.5f) p *= human ? 0.75f : 0.5f;
            if (u.Moved) p *= human ? Cfg.PlayerMoveAccuracy : 0.5f;
            if (human && !mg) u.NextShot = Time + Cfg.PlayerRifleCooldown;
            if (e.Controlled) p *= Cfg.PlayerIncomingHit;
            if (e.Prone) p *= Cfg.ProneHitTaken;
            if (u.Prone && !u.Moved) p *= Cfg.ProneAim;
            if (u.Leader >= 0) p *= Cfg.SquadHitBonus;
            bool hit = rng.Float() < p;
            int result = 0;
            if (hit) result = Damage(e, mg ? Cfg.MgDamage : Cfg.RifleDamage, u);
            else e.Suppression = MathF.Min(1, e.Suppression + (mg ? 0.3f : 0.2f));
            Events.Add(new SimEvent { Kind = EventKind.Shot, A = u.Pos, B = e.Pos, Team = u.Team, Hit = hit, Ref = e.Id });
            if (u.Controlled && hit)
                Events.Add(new SimEvent { Kind = result == 3 ? EventKind.PlayerKill : result == 2 ? EventKind.PlayerDown : EventKind.PlayerHit, A = e.Pos, B = u.Pos, Team = u.Team, Ref = e.Id });
        }

        /// <summary>피해를 준다. 0 없음 · 1 다침 · 2 쓰러짐 · 3 전사.</summary>
        int Damage(Unit e, float dmg, Unit from = null)
        {
            if (e.State == UState.Dead) return 0;
            if (e.Controlled) dmg *= Cfg.PlayerDamageTaken;
            e.Hp -= dmg;
            if (e.Controlled && e.State == UState.Alive)
            {
                e.LastHurt = Time;
                Events.Add(new SimEvent { Kind = EventKind.PlayerHurt, A = e.Pos, B = from != null ? from.Pos : e.Pos, Team = e.Team, Ref = e.Id });
            }
            if (e.Hp > 0) return 1;
            if (e.State == UState.Alive && e.Role != Role.Truck && rng.Float() < Cfg.DownedChance)
            {
                // 즉사가 아니라 쓰러진다. 위생병이 후송하면 증원권을 아낀다.
                e.State = UState.Downed; e.BleedAt = Time + Cfg.BleedOutSeconds;
                DropCarried(e);
                Events.Add(new SimEvent { Kind = EventKind.Down, A = e.Pos, Team = e.Team, Ref = e.Id });
                return 2;
            }
            Kill(e);
            return 3;
        }

        void DropCarried(Unit u)
        {
            if (u.Carrying >= 0)
            {
                var c = Units[u.Carrying];
                c.CarriedBy = -1; c.ReservedBy = -1; c.BleedAt = Time + Cfg.BleedOutSeconds * 0.5f;
                u.Carrying = -1;
            }
            if (u.Role == Role.Medic && u.Task == 1 && u.TaskRef >= 0 && Units[u.TaskRef].ReservedBy == u.Id)
                Units[u.TaskRef].ReservedBy = -1;
            u.Task = 0; u.Working = false;
        }

        void Kill(Unit u)
        {
            DropCarried(u);
            if (u.CarriedBy >= 0) { Units[u.CarriedBy].Carrying = -1; }
            u.CarriedBy = -1; u.ReservedBy = -1;
            u.State = UState.Dead; u.RespawnAt = Time + Cfg.RespawnDelay;
            u.Cargo = 0; u.Dest = -1; u.Target = -1;
            Teams[u.Team].Deaths++;
            Events.Add(new SimEvent { Kind = EventKind.Death, A = u.Pos, Team = u.Team, Ref = u.Id });
        }

        void UpdateShells()
        {
            for (int k = shells.Count - 1; k >= 0; k--)
            {
                var sh = shells[k];
                if (Time < sh.LandAt) continue;
                shells.RemoveAt(k);
                Events.Add(new SimEvent { Kind = EventKind.Explosion, A = sh.Pos, B = new Vec2(sh.Radius, 0), Team = sh.Team });
                int broken = Terrain.IceBroken;
                Terrain.Explode(sh.Pos, sh.Radius * 0.6f, sh.Depth, rng);
                if (Terrain.IceBroken != broken)
                    for (int i = 0; i < Units.Length; i++)
                    {
                        // 얼음이 깨진 자리에 서 있던 병력과 차량은 강에 빠진다
                        var d = Units[i];
                        if (d.State == UState.Dead || d.CarriedBy >= 0) continue;
                        if (Vec2.DistSq(d.Pos, sh.Pos) < sh.Radius * sh.Radius && Terrain.Material[Terrain.IndexAt(d.Pos)] == (byte)Mat.Deep) Kill(d);
                    }
                if (sh.AtHq)
                {
                    var hq = Sectors[HqSector(1 - sh.Team)];
                    if (Vec2.Dist(sh.Pos, Point(hq.Index)) < 35)
                    {
                        hq.HqHp -= Cfg.SiegeHqDamage;
                        Events.Add(new SimEvent { Kind = EventKind.HqHit, A = sh.Pos, Team = 1 - sh.Team });
                    }
                }
                float r2 = sh.Radius * sh.Radius;
                for (int i = 0; i < Units.Length; i++)
                {
                    var u = Units[i];
                    if (u.State == UState.Dead) continue;
                    float d2 = Vec2.DistSq(u.Pos, sh.Pos);
                    if (d2 > r2) continue;
                    float d = MathF.Sqrt(d2);
                    if (u.State == UState.Downed) { if (d < sh.Radius * 0.5f) Kill(u); continue; }
                    int ci = Terrain.IndexAt(u.Pos);
                    float cover = Terrain.Trench[ci] > 0 ? 0.4f : (Terrain.Crater[ci] >= 4 ? 0.7f : 1f);
                    u.Suppression = 1;
                    Damage(u, sh.Damage * (1 - d / sh.Radius) * cover);
                }
                for (int b = 0; b < Terrain.Bridges.Count; b++)
                {
                    var br = Terrain.Bridges[b];
                    if (!br.Alive || Vec2.Dist(br.Center, sh.Pos) > 10) continue;
                    br.Hp -= sh.Siege ? 3 : 1;
                    if (br.Hp <= 0)
                    {
                        Terrain.SetBridge(br, false);
                        Events.Add(new SimEvent { Kind = EventKind.BridgeDown, A = br.Center, Ref = br.Id });
                    }
                }
            }
        }

        void HqDefense(int team)
        {
            var hq = Sectors[HqSector(team)];
            var p = Point(hq.Index);
            float range = Cfg.HqDefenseRange;
            int x0 = Math.Max(0, (int)((p.X - range) / HashCell)), x1 = Math.Min(gw - 1, (int)((p.X + range) / HashCell));
            int y0 = Math.Max(0, (int)((p.Y - range) / HashCell)), y1 = Math.Min(gh - 1, (int)((p.Y + range) / HashCell));
            int pick = -1, seen = 0;
            for (int y = y0; y <= y1; y++)
            for (int x = x0; x <= x1; x++)
            {
                var l = grid[1 - team][y * gw + x];
                for (int k = 0; k < l.Count; k++)
                {
                    if (Vec2.DistSq(Units[l[k]].Pos, p) > range * range) continue;
                    seen++;
                    if (rng.Int(seen) == 0) pick = l[k];
                }
            }
            if (pick < 0) return;
            var e = Units[pick];
            bool hit = rng.Float() < 0.35f * Terrain.CoverAt(Terrain.IndexAt(e.Pos));
            if (hit) Damage(e, Cfg.RifleDamage); else e.Suppression = MathF.Min(1, e.Suppression + 0.3f);
            Events.Add(new SimEvent { Kind = EventKind.Shot, A = p, B = e.Pos, Team = team, Hit = hit, Ref = e.Id });
        }

        // ───────── 점령과 승패 ─────────
        bool CanCapture(int team, int s)
        {
            int c = MapData.ColOf(s), r = MapData.RowOf(s);
            if (c > 0 && Sectors[s - 1].Owner == team) return true;
            if (c < MapData.Cols - 1 && Sectors[s + 1].Owner == team) return true;
            if (r > 0 && Sectors[s - MapData.Cols].Owner == team) return true;
            if (r < MapData.Rows - 1 && Sectors[s + MapData.Cols].Owner == team) return true;
            return false;
        }

        void UpdateCapture(float dt)
        {
            for (int s = 0; s < Sectors.Length; s++)
            {
                var ss = Sectors[s];
                if (ss.IsHq) continue;
                int n0 = CountNear(0, Point(s), Cfg.CaptureRadius), n1 = CountNear(1, Point(s), Cfg.CaptureRadius);
                n0 += HumanBonus(0, s); n1 += HumanBonus(1, s);
                int diff = n0 - n1;
                float delta = 0;
                if (diff > 0 && (ss.Owner == 0 || CanCapture(0, s))) delta = Math.Min(diff, Cfg.CaptureMaxAdvantage) * Cfg.CaptureRate * dt;
                else if (diff < 0 && (ss.Owner == 1 || CanCapture(1, s))) delta = -Math.Min(-diff, Cfg.CaptureMaxAdvantage) * Cfg.CaptureRate * dt;
                else if (diff == 0 && ss.Owner >= 0) delta = (ss.Owner == 0 ? 1 : -1) * 0.02f * dt;
                if (delta == 0) continue;
                float before = ss.Capture;
                ss.Capture = MathF.Max(-1, MathF.Min(1, before + delta));
                int owner = ss.Owner;
                if (ss.Capture >= 1) owner = 0;
                else if (ss.Capture <= -1) owner = 1;
                else if ((owner == 0 && ss.Capture <= 0) || (owner == 1 && ss.Capture >= 0)) owner = -1;
                if (owner != ss.Owner)
                {
                    ss.Owner = owner;
                    if (owner >= 0) ss.Stock *= 0.5f;   // 뺏은 창고의 절반은 노획
                    Events.Add(new SimEvent { Kind = EventKind.Capture, A = Point(s), Team = owner, Ref = s });
                    nextStaff = Time;                   // 전선이 움직였으니 참모가 바로 다시 판단한다
                }
            }
        }

        /// <summary>점령 반경 안의 사람 조종 병사는 여러 명 몫으로 센다.</summary>
        int HumanBonus(int team, int sector)
        {
            int bonus = 0, n = Cfg.UnitsPerTeam;
            float r2 = Cfg.CaptureRadius * Cfg.CaptureRadius;
            for (int i = team * n; i < (team + 1) * n; i++)
            {
                var u = Units[i];
                if (u.Controlled && u.State == UState.Alive && Vec2.DistSq(u.Pos, Point(sector)) <= r2) bonus += Cfg.PlayerCaptureWeight - 1;
            }
            return bonus;
        }

        /// <summary>수비대가 무너진 본영은 보병이 밀고 들어가 점거할 수 있다. 공성포를 기다리지 않아도 판이 끝난다.</summary>
        void StormHq(int team)
        {
            var hq = Sectors[HqSector(team)];
            var p = Point(hq.Index);
            int att = CountNear(1 - team, p, 40), def = CountNear(team, p, 60);
            if (att >= 10 && att > def * 2) hq.HqHp -= Cfg.StormDamagePerSecond;
        }

        // ───────── 분대장 한 판의 깃발 ─────────
        public static readonly int[] Flags = { MapData.Sector(1, 1), MapData.Sector(2, 1), MapData.Sector(3, 1) };
        readonly float[] flagHold = new float[2], bleed = new float[2];

        /// <summary>이 진영이 깃발 셋을 모두 쥐고 버틴 시간(초). 분대장 한 판에서만 쓴다.</summary>
        public float FlagHold(int team) { return flagHold[team]; }
        public int FlagsOwned(int team) { int n = 0; foreach (var f in Flags) if (Sectors[f].Owner == team) n++; return n; }
        /// <summary>분대장 한 판의 남은 시간(초). 큰 판에서는 무한.</summary>
        public float TimeLeft { get { return Cfg.Skirmish ? MathF.Max(0, Cfg.SkirmishMinutes * 60 - Time) : float.PositiveInfinity; } }

        void CheckSkirmish()
        {
            // 깃발이 적은 쪽은 증원권이 샌다(차이만큼)
            int diff = FlagsOwned(0) - FlagsOwned(1);
            if (diff != 0)
            {
                int loser = diff > 0 ? 1 : 0;
                bleed[loser] += Math.Abs(diff) / Cfg.SkirmishBleedSeconds;
                while (bleed[loser] >= 1 && Teams[loser].Tickets > 0) { bleed[loser] -= 1; Teams[loser].Tickets--; }
            }
            for (int t = 0; t < 2; t++)
            {
                if (Teams[t].Tickets <= 0) { Winner = 1 - t; WinCause = "tickets"; return; }
                if (FlagsOwned(t) == Flags.Length) flagHold[t] += 1f; else flagHold[t] = 0;
                if (flagHold[t] >= Cfg.SkirmishHoldSeconds) { Winner = t; WinCause = "flags"; return; }
            }
            if (TimeLeft <= 0)
            {
                int a = FlagsOwned(0), b = FlagsOwned(1);
                if (a == b) { a = Teams[0].Tickets + CountAlive(0); b = Teams[1].Tickets + CountAlive(1); }
                Winner = a >= b ? 0 : 1; WinCause = "time";
            }
        }

        int CountAlive(int t)
        {
            int n = Cfg.UnitsPerTeam, k = 0;
            for (int i = t * n; i < (t + 1) * n; i++) if (Units[i].State == UState.Alive) k++;
            return k;
        }

        void CheckWin()
        {
            if (Cfg.Skirmish) { CheckSkirmish(); if (Winner >= 0) return; }
            for (int t = 0; t < 2; t++)
            {
                if (Sectors[HqSector(t)].HqHp <= 0) { Winner = 1 - t; WinCause = "hq"; return; }
            }
            for (int t = 0; t < 2; t++)
            {
                if (Teams[t].Tickets > 0) continue;
                bool any = false;
                int n = Cfg.UnitsPerTeam;
                for (int i = t * n; i < (t + 1) * n; i++) if (Units[i].State != UState.Dead) { any = true; break; }
                if (!any) { Winner = 1 - t; WinCause = "attrition"; return; }
            }
        }

        // ───────── 재투입 ─────────
        void Place(Unit u, int sector)
        {
            u.State = UState.Alive;
            u.Hp = u.Role == Role.Truck ? 300 : 100;
            u.Ammo = MaxAmmo(u.Role);
            u.Pos = Point(sector) + u.Jitter * 12f - new Vec2(Dir(u.Team) * 8f, 0);
            if (!Passable(u.Pos, Cls(u))) u.Pos = Point(sector);
            u.Suppression = 0; u.Target = -1; u.Carrying = -1; u.CarriedBy = -1; u.ReservedBy = -1;
            u.Cargo = 0; u.Dest = -1; u.Task = 0; u.Working = false; u.Stuck = false;
            u.ProgressPos = u.Pos; u.ProgressAt = Time; u.StillSince = Time; u.LastCell = -1;
        }

        bool TryRespawn(Unit u)
        {
            var team = Teams[u.Team];
            if (team.Tickets <= 0) { u.RespawnAt = float.PositiveInfinity; return true; }
            if (!u.Controlled) AssignRoleAndLane(u);
            float cost = u.Role == Role.Truck ? Cfg.TruckCrates : Cfg.RespawnCrates;
            int hq = HqSector(u.Team), baseSector = -1;
            if (u.Role == Role.Truck) { if (Sectors[hq].Stock >= cost) baseSector = hq; }
            else
            {
                // 전선에서 가까운 거점부터 뒤로 훑는다. 상자가 없거나 적에게 밀린 거점에서는 못 나온다.
                int row = u.Lane, dir = Dir(u.Team);
                int f = team.Frontier[row];
                if (f >= 0)
                    for (int c = MapData.ColOf(f); c >= 0 && c < MapData.Cols; c -= dir)
                    {
                        int s = MapData.Sector(c, row);
                        if (Sectors[s].Owner != u.Team || Sectors[s].Stock < cost) continue;
                        if (CountNear(1 - u.Team, Point(s), 60) >= 5) continue;
                        baseSector = s; break;
                    }
                if (baseSector < 0 && Sectors[hq].Stock >= cost) baseSector = hq;
            }
            if (baseSector < 0) return false;
            Sectors[baseSector].Stock -= cost;
            team.Tickets--;
            Place(u, baseSector);
            Events.Add(new SimEvent { Kind = EventKind.Spawn, A = u.Pos, Team = u.Team, Ref = u.Id });
            return true;
        }
    }
}
