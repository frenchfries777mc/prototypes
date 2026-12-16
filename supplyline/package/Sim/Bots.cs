using System;
using System.Collections.Generic;

namespace Supplyline.Sim
{
    // 봇의 두뇌 2층: 진영 참모(전선 판단·편성·자원 배분)와 개별 병사 행동.
    public sealed partial class Simulation
    {
        // ───────── 진영 참모 ─────────
        void UpdateFront(int t)
        {
            var team = Teams[t];
            int dir = Dir(t), home = HomeCol(t), enemyHq = HqSector(1 - t);
            int bestAdv = -1;
            for (int r = 0; r < MapData.Rows; r++)
            {
                int f = -1;
                for (int c = home; c >= 0 && c < MapData.Cols; c += dir)
                {
                    int s = MapData.Sector(c, r);
                    if (Sectors[s].Owner == t) f = s; else break;
                }
                team.Frontier[r] = f;
                if (f < 0)
                {
                    // 본영 옆 구역을 뺏긴 전선: 본영을 지키며 되찾는다
                    team.Defend[r] = HqSector(t);
                    team.Target[r] = MapData.Sector(home, r);
                }
                else
                {
                    team.Defend[r] = f;
                    int nc = MapData.ColOf(f) + dir;
                    team.Target[r] = (nc >= 0 && nc < MapData.Cols) ? MapData.Sector(nc, r) : enemyHq;
                }
                int adv = f < 0 ? -1 : Math.Abs(MapData.ColOf(f) - home);
                if (adv > bestAdv || (adv == bestAdv && r == 1)) { bestAdv = adv; team.SiegeLane = r; }

                var dp = Point(team.Defend[r]);
                int ne = CountNear(1 - t, dp, 220), no = CountNear(t, dp, 220);
                team.Threatened[r] = ne > 6 && ne > no * 0.8f;
                team.LaneWeight[r] = (r == 1 ? 1.15f : 1f) + (team.Threatened[r] ? 0.7f : 0f);
            }
            if (Units != null)
            {
                RebalanceAttackers(t);
                int n = Cfg.UnitsPerTeam, enemyAlive = 0;
                for (int i = (1 - t) * n; i < (2 - t) * n; i++) if (Units[i].State == UState.Alive) enemyAlive++;
                team.Storm = Teams[1 - t].Tickets <= 0 && enemyAlive < n / 5;
            }
        }

        /// <summary>
        /// 전선마다 공격조 비율을 유지한다. 공격조는 더 많이 죽으므로 그대로 두면 방어조만 남아 전선이 굳는다.
        /// </summary>
        void RebalanceAttackers(int t)
        {
            var team = Teams[t];
            int n = Cfg.UnitsPerTeam, start = t * n;
            for (int r = 0; r < MapData.Rows; r++)
            {
                int fighters = 0, attackers = 0;
                for (int i = start; i < start + n; i++)
                {
                    var u = Units[i];
                    if (u.State != UState.Alive || u.Lane != r || (u.Role != Role.Rifle && u.Role != Role.Mg)) continue;
                    fighters++; if (u.Attack) attackers++;
                }
                int want = (int)(fighters * (team.Threatened[r] ? 0.35f : 0.7f));
                for (int i = start; i < start + n && attackers != want; i++)
                {
                    var u = Units[i];
                    if (u.State != UState.Alive || u.Lane != r || u.Controlled || (u.Role != Role.Rifle && u.Role != Role.Mg)) continue;
                    if (attackers < want && !u.Attack) { u.Attack = true; attackers++; }
                    else if (attackers > want && u.Attack) { u.Attack = false; attackers--; }
                }
            }
        }

        void UpdateDesired(int t)
        {
            var team = Teams[t];
            var d = team.Desired;
            float k = Cfg.UnitsPerTeam / 250f;
            d[(int)Role.Truck] = (int)(Cfg.Trucks * k);
            d[(int)Role.Medic] = (int)(Cfg.Medics * k);
            d[(int)Role.Engineer] = (int)(Cfg.Engineers * k);
            d[(int)Role.Mg] = (int)(Cfg.Mgs * k);
            d[(int)Role.Mortar] = team.Tech >= 2 ? (int)(Cfg.Mortars * k) : 0;
            d[(int)Role.Siege] = team.Tech >= 3 && !Cfg.Skirmish ? (int)(Cfg.SiegeGuns * k) : 0;
            int rest = Cfg.UnitsPerTeam;
            for (int r = 1; r < d.Length; r++) rest -= d[r];
            d[(int)Role.Rifle] = Math.Max(0, rest);
        }

        /// <summary>한 자원, 세 용도: 같은 자원을 보급 상자와 증원권 중 무엇으로 바꿀지 정한다.</summary>
        void Spend(int t)
        {
            var team = Teams[t];
            var hq = Sectors[HqSector(t)];
            float m = team.Materials;
            if (m < 1) return;
            float use = MathF.Min(m, MathF.Max(0, 200 - hq.Stock));
            hq.Stock += use; m -= use; team.Spent += use;
            int buy = Cfg.Skirmish ? 0 : (int)(m * 0.7f / Cfg.TicketCost);   // 분대장 한 판은 증원권을 사지 않는다
            team.Tickets += buy; m -= buy * Cfg.TicketCost; team.Spent += buy * Cfg.TicketCost;
            if (hq.Stock < 500) { hq.Stock += m; team.Spent += m; m = 0; }
            team.Materials = m;
            // 기술 단계는 시간이 아니라 누적 생산량으로 열린다
            if (team.Tech < 2 && team.Spent >= Cfg.Tech2At) { team.Tech = 2; team.Tech2Time = Time; }
            if (team.Tech < 3 && team.Spent >= Cfg.Tech3At) { team.Tech = 3; team.Tech3Time = Time; }
        }

        /// <summary>재투입하는 병사에게 진영에 가장 부족한 역할과 전선을 준다.</summary>
        void AssignRoleAndLane(Unit u)
        {
            var team = Teams[u.Team];
            int n = Cfg.UnitsPerTeam, start = u.Team * n;
            var roleCount = new int[7]; var laneCount = new int[3];
            for (int i = start; i < start + n; i++)
            {
                var o = Units[i];
                if (o == u || !o.Assigned) continue;
                if (o.State == UState.Dead && float.IsInfinity(o.RespawnAt)) continue;
                roleCount[(int)o.Role]++;
                if (o.Role != Role.Truck) laneCount[o.Lane]++;
            }
            int best = 0, bestDef = int.MinValue;
            for (int r = 0; r < 7; r++)
            {
                int def = team.Desired[r] - roleCount[r];
                if (def > bestDef) { bestDef = def; best = r; }
            }
            u.Role = (Role)best;

            float wsum = team.LaneWeight[0] + team.LaneWeight[1] + team.LaneWeight[2];
            int total = laneCount[0] + laneCount[1] + laneCount[2] + 1;
            int lane = 1; float worst = float.MinValue;
            for (int r = 0; r < 3; r++)
            {
                float lack = team.LaneWeight[r] / wsum * total - laneCount[r];
                if (lack > worst) { worst = lack; lane = r; }
            }
            u.Lane = Cfg.Skirmish ? 1 : (u.Role == Role.Siege ? team.SiegeLane : lane);
            u.Attack = rng.Float() < (team.Threatened[u.Lane] ? 0.35f : 0.7f);
            u.Assigned = true;
        }

        // ───────── 목표 지점 ─────────
        Vec2 DefendPos(Unit u, int sector)
        {
            var ss = Sectors[sector];
            var plan = ss.TrenchPlan[u.Team];
            if (plan != null && plan.Count > 0)
            {
                int cell = plan[(u.Id * 7) % plan.Count];
                if (Terrain.Trench[cell] > 0) return Terrain.CellCenter(cell);   // 파 놓은 참호가 있으면 거기로
            }
            return Point(sector) + new Vec2(Dir(u.Team) * (22 + u.Jitter.X * 8), u.Jitter.Y * 35);
        }

        Vec2 GoalPos(Unit u, out int sector)
        {
            var team = Teams[u.Team];
            if (u.Attack)
            {
                sector = team.Target[u.Lane];
                if (sector == HqSector(1 - u.Team))
                {
                    // 적 본영은 방어 화기 사거리 밖에서 포위한다. 본영은 공성포로만 깬다.
                    var hp = Point(sector);
                    if (team.Storm) return hp + u.Jitter * 25;   // 적 수비대가 무너졌다: 본영으로 돌입
                    var from = (Point(team.Defend[u.Lane]) - hp).Normalized;
                    return hp + from * 150 + u.Jitter * 45;
                }
                return Point(sector) + u.Jitter * 18;
            }
            sector = team.Defend[u.Lane];
            return DefendPos(u, sector);
        }

        // ───────── 소총수·기관총 ─────────
        void UpdateFighter(Unit u, float dt, bool think)
        {
            if (u.Leader >= 0) { UpdateSquadMember(u, dt, think); return; }
            if (u.Ammo <= 0) { GoResupply(u, dt); return; }
            if (think)
            {
                Scan(u);
                int ci = Terrain.IndexAt(u.Pos);
                if (u.Suppression > 0.5f && !Terrain.IsCover(ci) && Time >= u.CoverUntil) FindCover(u);
            }
            bool has = HasTarget(u);
            if (has && Time >= u.NextShot)
            {
                var e = Units[u.Target];
                bool ready = u.Role != Role.Mg || Time - u.StillSince >= 1.5f;   // 기관총은 자리를 잡아야 쏜다
                if (ready && Vec2.Dist(u.Pos, e.Pos) <= WeaponRange(u)) Fire(u, e);
            }

            if (Time < u.CoverUntil) { MoveTo(u, u.CoverPos, SectorAt(u.CoverPos), dt, 1f); return; }

            int sector; Vec2 goal = GoalPos(u, out sector);
            if (has)
            {
                if (u.Role == Role.Mg) return;
                if (!u.Attack) { if (Vec2.DistSq(u.Pos, goal) > 40 * 40) MoveTo(u, goal, sector, dt); return; }
                // 공격조는 교대로 전진한다(일부가 쏘는 동안 일부가 움직인다)
                bool advance = (((int)(Time / 4f) + u.Id) & 1) == 0;
                if (!advance || u.Suppression > 0.5f) return;
            }
            MoveTo(u, goal, sector, dt, 2.5f);
        }

        void FindCover(Unit u)
        {
            int cx = Terrain.CellX(u.Pos.X), cy = Terrain.CellY(u.Pos.Y);
            int best = -1, bd = int.MaxValue;
            for (int y = Math.Max(0, cy - 5); y <= Math.Min(Terrain.H - 1, cy + 5); y++)
            for (int x = Math.Max(0, cx - 5); x <= Math.Min(Terrain.W - 1, cx + 5); x++)
            {
                int i = y * Terrain.W + x;
                if (!Terrain.IsCover(i) || Terrain.InfFactor(i) <= 0) continue;
                int d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
                if (d < bd) { bd = d; best = i; }
            }
            if (best < 0) { u.CoverUntil = Time + 2f; u.CoverPos = u.Pos; return; }   // 엄폐물이 없으면 그 자리에 엎드린다
            u.CoverPos = Terrain.CellCenter(best); u.CoverUntil = Time + 6f;
        }

        // ───────── 위생병: 쓰러진 아군을 거점까지 후송한다 ─────────
        void UpdateMedic(Unit u, float dt, bool think)
        {
            if (u.Carrying >= 0)
            {
                var c = Units[u.Carrying];
                int b = NearestOwnedBase(u.Team, u.Pos, 0);
                if (b < 0) return;
                bool arrived = MoveTo(u, Point(b), b, dt, 15f);
                c.Pos = u.Pos;
                if (arrived)
                {
                    // 후송 성공: 증원권을 쓰지 않고 복귀한다
                    c.State = UState.Alive; c.Hp = 100; c.CarriedBy = -1; c.ReservedBy = -1;
                    c.Pos = Point(b) + c.Jitter * 10; c.Suppression = 0; c.Target = -1;
                    c.ProgressPos = c.Pos; c.ProgressAt = Time; c.Stuck = false;
                    u.Carrying = -1; u.Task = 0;
                    Teams[u.Team].Evacuated++;
                }
                return;
            }
            if (u.Task == 1)
            {
                var c = Units[u.TaskRef];
                bool valid = c.State == UState.Downed && c.CarriedBy < 0 && c.ReservedBy == u.Id && Time - u.TaskSince < 40;
                if (!valid) { if (c.ReservedBy == u.Id) c.ReservedBy = -1; u.Task = 0; }
                else if (MoveTo(u, c.Pos, SectorAt(c.Pos), dt, 2.5f))
                {
                    u.Carrying = c.Id; c.CarriedBy = u.Id; c.BleedAt = float.PositiveInfinity;
                }
                if (u.Task == 1) return;
            }
            if (think)
            {
                int n = Cfg.UnitsPerTeam, start = u.Team * n, best = -1; float bd = 160 * 160;
                for (int i = start; i < start + n; i++)
                {
                    var c = Units[i];
                    if (c.State != UState.Downed || c.CarriedBy >= 0 || c.ReservedBy >= 0) continue;
                    float d = Vec2.DistSq(c.Pos, u.Pos);
                    if (d < bd) { bd = d; best = i; }
                }
                if (best >= 0) { u.Task = 1; u.TaskRef = best; u.TaskSince = Time; Units[best].ReservedBy = u.Id; return; }
            }
            int sector = Teams[u.Team].Defend[u.Lane];
            MoveTo(u, Point(sector) + new Vec2(-Dir(u.Team) * 15 + u.Jitter.X * 10, u.Jitter.Y * 25), sector, dt, 3f);
        }

        // ───────── 공병: 다리 복구 > 보급로 복구 > 참호 ─────────
        List<int> TrenchPlan(int sector, int team)
        {
            var ss = Sectors[sector];
            if (ss.TrenchPlan[team] != null) return ss.TrenchPlan[team];
            var plan = new List<int>();
            var p = Point(sector);
            float baseAng = team == 0 ? 0 : MathF.PI;
            for (int ring = 0; ring < 2; ring++)
            {
                float rad = ring == 0 ? 30 : 21;
                int steps = (int)(rad * 2.6f / Terrain.Cell);
                for (int k = 0; k <= steps; k++)
                {
                    float a = baseAng - 1.3f + 2.6f * k / steps;
                    int cell = Terrain.IndexAt(p + new Vec2(MathF.Cos(a) * rad, MathF.Sin(a) * rad));
                    if (plan.Count == 0 || plan[plan.Count - 1] != cell) plan.Add(cell);
                }
            }
            ss.TrenchPlan[team] = plan;
            return plan;
        }

        void UpdateEngineer(Unit u, float dt, bool think)
        {
            var team = Teams[u.Team];
            if (u.Task == 0 && think)
            {
                float hqX = Point(HqSector(u.Team)).X;
                float reach = MathF.Abs(Point(team.Defend[u.Lane]).X - hqX) + 150;
                for (int b = 0; b < Terrain.Bridges.Count && u.Task == 0; b++)
                {
                    var br = Terrain.Bridges[b];
                    if (br.Alive || (int)(br.Center.Y / 500) != u.Lane) continue;
                    if (MathF.Abs(br.Center.X - hqX) > reach) continue;
                    u.Task = 2; u.TaskRef = b; u.TaskPos = br.Center;
                }
                if (u.Task == 0 && team.RepairQueue.Count > 0)
                {
                    int best = 0; float bd = float.MaxValue;
                    for (int k = 0; k < team.RepairQueue.Count; k++)
                    {
                        float d = Vec2.DistSq(team.RepairQueue[k], u.Pos);
                        if (d < bd) { bd = d; best = k; }
                    }
                    u.Task = 1; u.TaskPos = team.RepairQueue[best];
                    team.RepairQueue.RemoveAt(best);
                }
                if (u.Task == 0)
                {
                    int s = team.Defend[u.Lane];
                    var plan = TrenchPlan(s, u.Team);
                    var ss = Sectors[s];
                    while (ss.TrenchNext[u.Team] < plan.Count && Terrain.Trench[plan[ss.TrenchNext[u.Team]]] > 0) ss.TrenchNext[u.Team]++;
                    if (ss.TrenchNext[u.Team] < plan.Count)
                    {
                        u.Task = 3; u.TaskRef = plan[ss.TrenchNext[u.Team]++];
                        u.TaskPos = Terrain.CellCenter(u.TaskRef);
                    }
                }
                if (u.Task != 0) { u.TaskSince = Time; u.Working = false; }
            }

            if (u.Task == 0)
            {
                int sector = team.Defend[u.Lane];
                MoveTo(u, Point(sector) + new Vec2(-Dir(u.Team) * 10 + u.Jitter.X * 10, u.Jitter.Y * 20), sector, dt, 3f);
                return;
            }

            if (!u.Working)
            {
                float arrive = u.Task == 2 ? 28f : (u.Task == 1 ? 6f : 2.5f);
                bool arrived = MoveTo(u, u.TaskPos, SectorAt(u.TaskPos), dt, arrive);
                // 끊긴 다리는 끝까지 못 가므로, 가까이서 막히면 도착으로 본다
                if (!arrived && u.Task == 2 && u.Stuck && Vec2.Dist(u.Pos, u.TaskPos) < 60) arrived = true;
                if (arrived) { u.Working = true; u.WorkUntil = Time + (u.Task == 2 ? 20f : (u.Task == 1 ? 6f : 1.5f)); }
                else if (Time - u.TaskSince > 90) u.Task = 0;
                return;
            }
            if (Time < u.WorkUntil) return;
            switch (u.Task)
            {
                case 1: Terrain.Repair(u.TaskPos, 8f); break;
                case 2:
                    var br = Terrain.Bridges[u.TaskRef];
                    var hq = Sectors[HqSector(u.Team)];
                    if (!br.Alive && hq.Stock >= Cfg.BridgeRepairCrates)
                    {
                        hq.Stock -= Cfg.BridgeRepairCrates;
                        Terrain.SetBridge(br, true);
                        Events.Add(new SimEvent { Kind = EventKind.BridgeUp, A = br.Center, Ref = br.Id });
                    }
                    break;
                case 3: Terrain.DigTrench(u.TaskRef); break;
            }
            u.Task = 0; u.Working = false;
        }

        // ───────── 보급 트럭: 본영에서 상자를 싣고 가장 부족한 거점으로 ─────────
        int ChooseTruckDest(Unit u)
        {
            var team = Teams[u.Team];
            int hq = HqSector(u.Team), n = Cfg.UnitsPerTeam, start = u.Team * n;
            int best = -1; float bestDef = 10;
            for (int s = 0; s < Sectors.Length; s++)
            {
                var ss = Sectors[s];
                if (ss.Owner != u.Team || ss.IsHq) continue;
                int row = MapData.RowOf(s);
                float want = team.Defend[row] == s ? 160 : 40;
                float incoming = 0;
                for (int i = start; i < start + n; i++)
                {
                    var o = Units[i];
                    if (o != u && o.State == UState.Alive && o.Role == Role.Truck && o.Dest == s) incoming += o.Cargo;
                }
                float def = want - ss.Stock - incoming;
                if (def <= bestDef) continue;
                if (!Nav.Reachable(Nav.Field(s, Nav.Veh, Time), Point(hq))) continue;   // 다리가 끊겨 길이 없으면 못 간다
                bestDef = def; best = s;
            }
            return best;
        }

        void UpdateTruck(Unit u, float dt)
        {
            int hqI = HqSector(u.Team);
            var hq = Sectors[hqI];
            if (u.Cargo <= 0)
            {
                if (!MoveTo(u, Point(hqI), hqI, dt, 20f)) return;
                float avail = hq.Stock - 40;
                if (avail < 20) return;
                int dest = ChooseTruckDest(u);
                if (dest < 0) return;
                float load = MathF.Min(Cfg.TruckCapacity, avail);
                hq.Stock -= load; u.Cargo = load; u.Dest = dest;
                return;
            }
            if (u.Dest < 0 || Sectors[u.Dest].Owner != u.Team)
            {
                // 가던 거점을 뺏겼다: 본영으로 돌아가 짐을 내린다
                u.Dest = -1;
                if (MoveTo(u, Point(hqI), hqI, dt, 20f)) { hq.Stock += u.Cargo; u.Cargo = 0; }
                return;
            }
            if (MoveTo(u, Point(u.Dest), u.Dest, dt, 18f))
            {
                Sectors[u.Dest].Stock += u.Cargo;
                Teams[u.Team].CratesDelivered += u.Cargo;
                u.Cargo = 0; u.Dest = -1;
            }
        }

        // ───────── 박격포와 공성포 ─────────
        bool PickSpotted(Unit u, float min, float max, out Vec2 target)
        {
            int n = Cfg.UnitsPerTeam, start = (1 - u.Team) * n, seen = 0;
            target = u.Pos;
            for (int i = start; i < start + n; i++)
            {
                var e = Units[i];
                if (e.State != UState.Alive || e.SeenUntil < Time) continue;
                float d = Vec2.Dist(e.Pos, u.Pos);
                if (d < min || d > max) continue;
                seen++;
                if (rng.Int(seen) == 0) target = e.Pos;
            }
            return seen > 0;
        }

        void UpdateMortar(Unit u, float dt)
        {
            if (u.Ammo <= 0) { GoResupply(u, dt); return; }
            var team = Teams[u.Team];
            int sector = team.Defend[u.Lane];
            var goal = Point(sector) + new Vec2(-Dir(u.Team) * 70 + u.Jitter.X * 15, u.Jitter.Y * 40);
            if (!MoveTo(u, goal, sector, dt, 12f)) return;
            if (Time < u.NextShot) return;
            u.NextShot = Time + 4f;
            Vec2 target; bool ok = false;
            target = u.Pos;
            // 밀리는 전선에서는 적이 건너올 다리를 끊는다
            if (team.Threatened[u.Lane] && rng.Float() < 0.15f)
                for (int b = 0; b < Terrain.Bridges.Count; b++)
                {
                    var br = Terrain.Bridges[b];
                    float d = Vec2.Dist(br.Center, u.Pos);
                    if (!br.Alive || d < Cfg.MortarMin || d > Cfg.MortarMax) continue;
                    if ((br.Center.X - u.Pos.X) * Dir(u.Team) < 60) continue;
                    target = br.Center; ok = true; break;
                }
            if (!ok) ok = PickSpotted(u, Cfg.MortarMin, Cfg.MortarMax, out target);
            if (!ok) return;
            u.Ammo--; u.LastFired = Time;
            var land = target + new Vec2(rng.Gauss() * 9, rng.Gauss() * 9);
            shells.Add(new Shell { Pos = land, LandAt = Time + 3.5f, Radius = 7, Damage = 90, Depth = 4, Team = u.Team });
            Events.Add(new SimEvent { Kind = EventKind.ShellFired, A = u.Pos, B = land, Team = u.Team });
        }

        void UpdateSiege(Unit u, float dt)
        {
            if (u.Ammo <= 0) { GoResupply(u, dt); return; }
            var team = Teams[u.Team];
            u.Lane = team.SiegeLane;
            int enemyHq = HqSector(1 - u.Team);
            var hp = Point(enemyHq);
            int ec = HomeCol(1 - u.Team);
            int[] adj = { MapData.Sector(ec - Dir(u.Team), 1), MapData.Sector(ec, 0), MapData.Sector(ec, 2) };
            int anchor = -1; float bd = float.MaxValue;
            for (int k = 0; k < 3; k++)
            {
                if (Sectors[adj[k]].Owner != u.Team) continue;
                float d = Vec2.DistSq(Point(adj[k]), u.Pos);
                if (d < bd) { bd = d; anchor = adj[k]; }
            }
            if (anchor >= 0)
            {
                // 적 본영 옆 구역을 잡았다: 사거리까지 끌고 가서 본영을 포격한다
                float dist = Vec2.Dist(u.Pos, hp);
                if (dist > Cfg.SiegeRange - 10)
                {
                    var fire = hp + (Point(anchor) - hp).Normalized * (Cfg.SiegeRange - 25) + u.Jitter * 15;
                    if (Vec2.Dist(u.Pos, Point(anchor)) > 60 && dist > Vec2.Dist(Point(anchor), hp))
                        MoveTo(u, Point(anchor), anchor, dt, 30f);
                    else
                        MoveTo(u, fire, enemyHq, dt, 6f);
                    return;
                }
                if (Time < u.NextShot) return;
                u.NextShot = Time + 6f; u.Ammo--; u.LastFired = Time;
                var land = hp + new Vec2(rng.Gauss() * 10, rng.Gauss() * 10);
                shells.Add(new Shell { Pos = land, LandAt = Time + 4f, Radius = 10, Damage = 120, Depth = 7, Team = u.Team, Siege = true, AtHq = true });
                Events.Add(new SimEvent { Kind = EventKind.ShellFired, A = u.Pos, B = land, Team = u.Team });
                return;
            }
            // 아직 본영에 닿지 못했다: 전선 뒤에서 중포로 쓴다
            int sector = team.Defend[u.Lane];
            var goal = Point(sector) + new Vec2(-Dir(u.Team) * 95 + u.Jitter.X * 15, u.Jitter.Y * 35);
            if (!MoveTo(u, goal, sector, dt, 12f)) return;
            if (Time < u.NextShot) return;
            u.NextShot = Time + 8f;
            Vec2 target;
            if (!PickSpotted(u, 80, 300, out target)) return;
            u.Ammo--; u.LastFired = Time;
            var l2 = target + new Vec2(rng.Gauss() * 12, rng.Gauss() * 12);
            shells.Add(new Shell { Pos = l2, LandAt = Time + 4f, Radius = 10, Damage = 120, Depth = 7, Team = u.Team, Siege = true });
            Events.Add(new SimEvent { Kind = EventKind.ShellFired, A = u.Pos, B = l2, Team = u.Team });
        }
    }
}
