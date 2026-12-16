using System;
using System.Collections.Generic;

namespace Supplyline.Sim
{
    /// <summary>
    /// 사람이 이끄는 분대. 혼자 499명 사이에 섞인 소총수가 아니라, 분대원 여럿을 데리고 움직이며
    /// "저기로"(G)와 "따라와"(H) 두 명령을 내린다. 분대원은 분대장이 겨눈 적을 같이 쏜다.
    /// </summary>
    public sealed partial class Simulation
    {
        public int SquadLeader { get; private set; } = -1;
        public SquadMode SquadMode { get; private set; }
        public Vec2 SquadPoint { get; private set; }
        public readonly List<int> Squad = new List<int>();
        float nextRecruit;

        /// <summary>
        /// 이 병사를 분대장으로 분대를 꾸린다. 이미 분대가 있으면 분대원은 그대로 새 분대장을 따른다
        /// (분대장이 쓰러져 다른 몸으로 옮겨 타도 분대가 흩어지지 않는다).
        /// </summary>
        public void FormSquad(int leader)
        {
            var l = Units[leader];
            for (int k = Squad.Count - 1; k >= 0; k--)
            {
                var m = Units[Squad[k]];
                if (m.Id == leader || m.Team != l.Team) { m.Leader = -1; Squad.RemoveAt(k); }
                else m.Leader = leader;
            }
            SquadLeader = leader;
            if (Squad.Count == 0) { SquadMode = SquadMode.Follow; SquadPoint = l.Pos; }
            Recruit();
        }

        public void DisbandSquad()
        {
            foreach (var id in Squad) Units[id].Leader = -1;
            Squad.Clear();
            SquadLeader = -1;
        }

        /// <summary>G: 찍은 자리로 가서 지킨다 · H: 분대장을 따라온다.</summary>
        public void OrderSquad(SquadMode mode, Vec2 point)
        {
            if (SquadLeader < 0) return;
            SquadMode = mode;
            SquadPoint = mode == SquadMode.Follow ? Units[SquadLeader].Pos : point;
            if (mode == SquadMode.Follow) nextRecruit = Time;   // 따라오라고 부르면 바로 빈 자리를 채운다
        }

        void Recruit()
        {
            var l = Units[SquadLeader];
            float r2 = Cfg.SquadRecruitRadius * Cfg.SquadRecruitRadius;
            int n = Cfg.UnitsPerTeam, start = l.Team * n;
            while (Squad.Count < Cfg.SquadSize)
            {
                int best = -1; float bd = r2;
                for (int i = start; i < start + n; i++)
                {
                    var c = Units[i];
                    if (c.State != UState.Alive || c.Controlled || c.Leader >= 0 || c.Carrying >= 0 || i == SquadLeader) continue;
                    if (c.Role != Role.Rifle && c.Role != Role.Mg) continue;
                    float d = Vec2.DistSq(c.Pos, l.Pos);
                    if (d < bd) { bd = d; best = i; }
                }
                if (best < 0) break;
                var m = Units[best];
                m.Leader = SquadLeader; m.Target = -1; m.CoverUntil = 0;
                Squad.Add(best);
            }
            // 대형의 자리를 다시 매긴다
            for (int k = 0; k < Squad.Count; k++) Units[Squad[k]].Slot = k;
        }

        void UpdateSquad()
        {
            if (SquadLeader < 0) return;
            var l = Units[SquadLeader];
            if (!l.Controlled) { DisbandSquad(); return; }
            for (int k = Squad.Count - 1; k >= 0; k--)
            {
                var m = Units[Squad[k]];
                if (m.State != UState.Alive || m.Controlled || (m.Role != Role.Rifle && m.Role != Role.Mg))
                { m.Leader = -1; Squad.RemoveAt(k); }
            }
            // 분대장이 살아 있는 동안 빈 자리를 분대장 근처의 아군으로 채운다
            if (l.State == UState.Alive && Time >= nextRecruit && Squad.Count < Cfg.SquadSize)
            {
                nextRecruit = Time + Cfg.SquadRecruitEvery;
                Recruit();
            }
        }

        /// <summary>대형 안의 자리. 따라올 때는 분대장 뒤에 부채꼴로, 지킬 때는 찍은 자리 둘레에 선다.</summary>
        public Vec2 SquadSlotPos(Unit m)
        {
            var l = Units[m.Leader];
            int k = m.Slot;
            if (SquadMode == SquadMode.Follow)
            {
                var f = l.Facing.LengthSq > 0.01f ? l.Facing.Normalized : new Vec2(Dir(l.Team), 0);
                var side = new Vec2(-f.Y, f.X);
                int row = k / 4 + 1; float col = (k % 4) - 1.5f;
                return l.Pos - f * (5f * row) + side * (col * 5.5f);
            }
            float a = k * (MathF.PI * 2 / Math.Max(1, Squad.Count)) + 0.4f;
            float rad = 7f + (k % 2) * 4f;
            return CoverNear(SquadPoint + new Vec2(MathF.Cos(a) * rad, MathF.Sin(a) * rad), 3);
        }

        /// <summary>p 에서 cells 칸 안의 가장 가까운 엄폐 칸(참호·구덩이·숲·잔해). 없으면 p.</summary>
        Vec2 CoverNear(Vec2 p, int cells)
        {
            int cx = Terrain.CellX(p.X), cy = Terrain.CellY(p.Y), best = -1, bd = int.MaxValue;
            for (int y = Math.Max(0, cy - cells); y <= Math.Min(Terrain.H - 1, cy + cells); y++)
            for (int x = Math.Max(0, cx - cells); x <= Math.Min(Terrain.W - 1, cx + cells); x++)
            {
                int i = y * Terrain.W + x;
                if (!Terrain.IsCover(i) || Terrain.InfFactor(i) <= 0) continue;
                int d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
                if (d < bd) { bd = d; best = i; }
            }
            return best >= 0 ? Terrain.CellCenter(best) : p;
        }

        void UpdateSquadMember(Unit u, float dt, bool think)
        {
            var l = Units[u.Leader];
            if (u.Ammo <= 0) { GoResupply(u, dt); return; }
            if (think)
            {
                Scan(u);
                // 분대장이 방금 쏜 적을 같이 쏜다
                if (l.Target >= 0 && Time - l.LastFired < 3f)
                {
                    var e = Units[l.Target];
                    if (e.State == UState.Alive && Vec2.Dist(u.Pos, e.Pos) <= WeaponRange(u) && Terrain.Los(u.Pos, e.Pos)) u.Target = l.Target;
                }
            }
            bool has = HasTarget(u);
            // 눌리면 대형 근처의 엄폐물로 엎드린다
            if (think && u.Suppression > 0.5f && !Terrain.IsCover(Terrain.IndexAt(u.Pos)) && Time >= u.CoverUntil)
            {
                FindCover(u);
                if (Vec2.Dist(u.CoverPos, SquadSlotPos(u)) > 14f) u.CoverUntil = 0;
            }
            if (has && Time >= u.NextShot)
            {
                var e = Units[u.Target];
                bool ready = u.Role != Role.Mg || Time - u.StillSince >= 1f;
                if (ready && Vec2.Dist(u.Pos, e.Pos) <= WeaponRange(u)) Fire(u, e);
            }
            if (Time < u.CoverUntil) { MoveTo(u, u.CoverPos, SectorAt(u.CoverPos), dt, 1f); return; }
            // 분대장이 쓰러져 있는 동안에는 그 자리를 지킨다
            var goal = l.State == UState.Alive || SquadMode == SquadMode.Move ? SquadSlotPos(u) : u.Pos;
            float d = Vec2.Dist(u.Pos, goal);
            if (has)
            {
                // 싸우는 중에도 대형에서 너무 벗어나지 않는다
                if (SquadMode == SquadMode.Follow ? d < 16f : d < 9f) return;
                if (u.Role == Role.Mg && d < 30f) return;
            }
            MoveTo(u, goal, SectorAt(goal), dt, 2f);
        }
    }
}
