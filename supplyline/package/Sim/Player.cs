using System;

namespace Supplyline.Sim
{
    /// <summary>
    /// 사람이 할 수 있는 일. 병과가 없으므로 누구나 장비를 바꿔 들고, 부상자를 업고,
    /// 트럭을 몰아 보급하고, 참호를 파고, 다리를 고치고, 포를 쏜다.
    /// </summary>
    public enum PlayerAction : byte { None, Evacuate, Drop, PickUp, Board, RepairBridge, RepairRoad, Load, Unload, Dismount }

    public sealed partial class Simulation
    {
        static bool OnFoot(Unit u) { return u.Role != Role.Truck && u.Role != Role.Mortar && u.Role != Role.Siege; }

        int NearOwnBase(Unit u, float radius)
        {
            for (int s = 0; s < Sectors.Length; s++)
                if (Sectors[s].Owner == u.Team && Vec2.DistSq(u.Pos, Point(s)) <= radius * radius) return s;
            return -1;
        }

        int NearestAlly(Unit u, float radius, bool foot, UState state)
        {
            int n = Cfg.UnitsPerTeam, start = u.Team * n, best = -1; float bd = radius * radius;
            for (int i = start; i < start + n; i++)
            {
                var c = Units[i];
                if (i == u.Id || c.State != state || c.CarriedBy >= 0 || c.Controlled || OnFoot(c) != foot) continue;
                float d = Vec2.DistSq(c.Pos, u.Pos);
                if (d < bd) { bd = d; best = i; }
            }
            return best;
        }

        /// <summary>지금 E 를 누르면 일어날 일. 화면이 안내문을 띄우는 데도 쓴다.</summary>
        public PlayerAction Available(int unitId, out int target)
        {
            var u = Units[unitId];
            target = -1;
            if (u.State != UState.Alive) return PlayerAction.None;
            if (u.Role == Role.Truck)
            {
                int hqI = HqSector(u.Team);
                if (u.Cargo < Cfg.TruckCapacity && Sectors[hqI].Stock >= 1 && Vec2.Dist(u.Pos, Point(hqI)) <= 24) { target = hqI; return PlayerAction.Load; }
                int b = NearOwnBase(u, 22);
                if (u.Cargo > 0 && b >= 0 && b != hqI) { target = b; return PlayerAction.Unload; }
            }
            if (!OnFoot(u))
            {
                target = NearestAlly(u, 40, true, UState.Alive);
                return target >= 0 ? PlayerAction.Dismount : PlayerAction.None;
            }
            if (u.Carrying >= 0)
            {
                target = NearOwnBase(u, 18);
                return target >= 0 ? PlayerAction.Evacuate : PlayerAction.Drop;
            }
            target = NearestAlly(u, 4, true, UState.Downed);
            if (target >= 0) return PlayerAction.PickUp;
            target = NearestAlly(u, 7, false, UState.Alive);
            if (target >= 0) return PlayerAction.Board;
            if (u.Role == Role.Engineer)
            {
                for (int b = 0; b < Terrain.Bridges.Count; b++)
                {
                    var br = Terrain.Bridges[b];
                    if (!br.Alive && Vec2.Dist(br.Center, u.Pos) <= 40 && Sectors[HqSector(u.Team)].Stock >= Cfg.BridgeRepairCrates) { target = b; return PlayerAction.RepairBridge; }
                }
                if (Terrain.Crater[Terrain.IndexAt(u.Pos)] > 0) return PlayerAction.RepairRoad;
            }
            return PlayerAction.None;
        }

        /// <summary>E: 상황에 맞는 행동을 한다. 탈것을 넘겨받으면 조종하는 몸이 바뀌므로 새 번호를 돌려준다.</summary>
        public int Use(int unitId, out PlayerAction done)
        {
            int target;
            done = Available(unitId, out target);
            var u = Units[unitId];
            switch (done)
            {
                case PlayerAction.Load:
                    float load = MathF.Min(Cfg.TruckCapacity - u.Cargo, Sectors[target].Stock);
                    Sectors[target].Stock -= load; u.Cargo += load; u.Dest = -1;
                    break;
                case PlayerAction.Unload:
                    Sectors[target].Stock += u.Cargo; Teams[u.Team].CratesDelivered += u.Cargo; u.Cargo = 0; u.Dest = -1;
                    break;
                case PlayerAction.Dismount:
                case PlayerAction.Board:
                    Release(unitId); Possess(target);
                    return target;
                case PlayerAction.Evacuate:
                    var c = Units[u.Carrying];
                    c.State = UState.Alive; c.Hp = 100; c.CarriedBy = -1; c.ReservedBy = -1;
                    c.Pos = Point(target) + c.Jitter * 10; c.Suppression = 0; c.Target = -1;
                    c.ProgressPos = c.Pos; c.ProgressAt = Time; c.Stuck = false;
                    u.Carrying = -1; Teams[u.Team].Evacuated++;
                    break;
                case PlayerAction.Drop: DropCarried(u); break;
                case PlayerAction.PickUp:
                    var w = Units[target];
                    if (w.ReservedBy >= 0 && w.ReservedBy != u.Id) Units[w.ReservedBy].Task = 0;
                    u.Carrying = target; w.CarriedBy = u.Id; w.ReservedBy = u.Id; w.BleedAt = float.PositiveInfinity;
                    break;
                case PlayerAction.RepairBridge:
                    var br = Terrain.Bridges[target];
                    Sectors[HqSector(u.Team)].Stock -= Cfg.BridgeRepairCrates;
                    Terrain.SetBridge(br, true);
                    Events.Add(new SimEvent { Kind = EventKind.BridgeUp, A = br.Center, Ref = br.Id });
                    break;
                case PlayerAction.RepairRoad: Terrain.Repair(u.Pos, 8f); break;
            }
            return unitId;
        }

        /// <summary>아군 거점에서 장비를 바꿔 든다. 병과는 없고, 든 장비가 곧 역할이다.</summary>
        public bool Equip(int unitId, Role role)
        {
            var u = Units[unitId];
            if (u.State != UState.Alive || !OnFoot(u) || role == Role.Truck || role == Role.Mortar || role == Role.Siege) return false;
            int b = NearOwnBase(u, 18);
            if (b < 0) return false;
            u.Role = role; u.Target = -1; u.Task = 0; u.Working = false;
            float cost = RefillCost(role);
            int max = MaxAmmo(role);
            if (max > 0 && Sectors[b].Stock >= cost) { Sectors[b].Stock -= cost; u.Ammo = max; }
            else u.Ammo = 0;
            return true;
        }

        /// <summary>
        /// 사람이 겨눈 적. 조준점 둘레(PlayerAimAssist) 안에서 사거리·시야선이 닿는 적 가운데 조준점에 가장 가까운 적.
        /// 화면은 이것으로 조준선 색을 바꾼다(맞힐 수 있는 적이 조준선 안에 있다는 표시).
        /// </summary>
        public int AimTarget(Unit u)
        {
            var aim = u.Input.Aim;
            float r = Cfg.PlayerAimAssist, bd = r * r, range = WeaponRange(u);
            int best = -1;
            int x0 = Math.Max(0, (int)((aim.X - r) / HashCell)), x1 = Math.Min(gw - 1, (int)((aim.X + r) / HashCell));
            int y0 = Math.Max(0, (int)((aim.Y - r) / HashCell)), y1 = Math.Min(gh - 1, (int)((aim.Y + r) / HashCell));
            for (int y = y0; y <= y1; y++)
            for (int x = x0; x <= x1; x++)
            {
                var g = grid[1 - u.Team][y * gw + x];
                for (int k = 0; k < g.Count; k++)
                {
                    var e = Units[g[k]];
                    float dd = Vec2.DistSq(e.Pos, aim);
                    if (dd >= bd || e.State != UState.Alive) continue;
                    if (Vec2.Dist(u.Pos, e.Pos) > range || !Terrain.Los(u.Pos, e.Pos)) continue;
                    bd = dd; best = g[k];
                }
            }
            return best;
        }

        void UpdatePlayer(Unit u, float dt)
        {
            if (Time - u.LastHurt > Cfg.PlayerRegenDelay && u.Hp < 100) u.Hp = MathF.Min(100, u.Hp + Cfg.PlayerRegenPerSecond * dt);
            var mv = u.Input.Move;
            if (mv.LengthSq > 1) mv = mv.Normalized;
            // Shift: 기력이 남아 있으면 달린다. 달리는 동안은 쏘지 못하고, 업은 채로는 달리지 못한다
            u.Prone = u.Input.Prone && u.Carrying < 0 && !u.Input.Sprint;
            bool sprint = !u.Prone && u.Input.Sprint && u.Carrying < 0 && u.Stamina > 0.02f && mv.LengthSq > 0.01f;
            if (sprint) u.Stamina = MathF.Max(0, u.Stamina - dt / Cfg.SprintSeconds);
            else u.Stamina = MathF.Min(1, u.Stamina + dt / Cfg.SprintRecoverSeconds);
            if (mv.LengthSq > 0.01f) Step(u, mv.Normalized, dt * MathF.Min(1, mv.Length) * (sprint ? Cfg.SprintSpeed : (u.Prone ? Cfg.ProneSpeed : 1f)));
            if (u.Carrying >= 0) Units[u.Carrying].Pos = u.Pos;
            int maxAmmo = MaxAmmo(u.Role);
            if (maxAmmo > 0 && u.Ammo < maxAmmo / 2) TryRefill(u);

            // Q: 삽을 들었으면 서 있는 자리에 참호를 판다
            if (u.Input.Work && u.Role == Role.Engineer && Time >= u.WorkUntil)
            {
                Terrain.DigTrench(Terrain.IndexAt(u.Pos));
                u.WorkUntil = Time + 1.2f;
            }

            if (!u.Input.Fire || sprint || u.Ammo <= 0 || Time < u.NextShot || u.Carrying >= 0) return;
            if (u.Role == Role.Mortar || u.Role == Role.Siege)
            {
                bool siege = u.Role == Role.Siege;
                float d = Vec2.Dist(u.Pos, u.Input.Aim);
                float min = siege ? 80 : Cfg.MortarMin, max = siege ? 300 : Cfg.MortarMax;
                if (d < min || d > max) return;
                var hp = Point(HqSector(1 - u.Team));
                bool atHq = siege && Vec2.Dist(u.Input.Aim, hp) < 40 && Vec2.Dist(u.Pos, hp) <= Cfg.SiegeRange;
                u.Ammo--; u.LastFired = Time; u.NextShot = Time + (siege ? 6f : 4f);
                var land = (atHq ? hp : u.Input.Aim) + new Vec2(rng.Gauss() * 8, rng.Gauss() * 8);
                shells.Add(siege
                    ? new Shell { Pos = land, LandAt = Time + 4f, Radius = 10, Damage = 120, Depth = 7, Team = u.Team, Siege = true, AtHq = atHq }
                    : new Shell { Pos = land, LandAt = Time + 3.5f, Radius = 7, Damage = 90, Depth = 4, Team = u.Team });
                Events.Add(new SimEvent { Kind = EventKind.ShellFired, A = u.Pos, B = land, Team = u.Team });
                return;
            }
            if (maxAmmo == 0) return;
            int best = AimTarget(u);
            if (best >= 0)
            {
                u.Target = best; Fire(u, Units[best]);
            }
            else
            {
                u.Ammo--; u.NextShot = Time + (u.Role == Role.Mg ? 0.3f : Cfg.PlayerRifleCooldown); u.LastFired = Time;
                Events.Add(new SimEvent { Kind = EventKind.Shot, A = u.Pos, B = u.Input.Aim, Team = u.Team });
            }
        }
    }
}
