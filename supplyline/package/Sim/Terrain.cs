using System;
using System.Collections.Generic;

namespace Supplyline.Sim
{
    public enum Mat : byte
    {
        Grass, Dirt, Mud, Forest, Burnt, Marsh, Road, Shallow, Deep, Bridge, Building, Rubble, Ice
    }

    public sealed class Bridge
    {
        public int Id;
        public List<int> Cells = new List<int>();
        public Vec2 Center;
        public int Hp = 6;
        public bool Alive = true;
    }

    /// <summary>
    /// 변형 가능한 지형. 2m 격자의 높이·재질·구덩이·참호 값이 판 도중 실제로 바뀐다.
    /// </summary>
    public sealed class Terrain
    {
        public const float Cell = 2f;
        public const int ChunkCells = 32;
        public const int CraterBlocksVehicle = 8;   // 0.8m 이상 파이면 차량이 사실상 못 지나간다
        public const byte FlagRoad = 1;             // 원래 도로였던 칸(공병이 복구하면 도로로 돌아온다)

        public readonly int W, H;
        public readonly float SizeX, SizeY;
        public readonly float[] Height;
        public readonly byte[] Material;
        public readonly byte[] Crater;     // 구덩이 깊이(dm)
        public readonly byte[] Trench;     // 참호 여부
        public readonly byte[] Flags;
        public readonly ushort[] Wear;     // 차량 통행 누적

        /// <summary>보병/차량 통행 조건이 바뀔 때마다 올라간다. 길찾기가 이 값으로 갱신 여부를 판단한다.</summary>
        public int InfVersion = 1, VehVersion = 1;
        /// <summary>화면 쪽이 다시 그려야 할 구획. 화면 쪽에서 읽고 비운다.</summary>
        public readonly HashSet<int> DirtyChunks = new HashSet<int>();
        public readonly List<Bridge> Bridges = new List<Bridge>();
        /// <summary>도로를 그린 선분(시작, 끝 쌍). 지도의 아래쪽 절반 기준이며 위쪽 절반은 180도 돌린 복사본이다. 화면의 바퀴 자국용.</summary>
        public readonly List<Vec2> RoadSegs = new List<Vec2>();
        public int CraterCount;

        // ── 불과 날씨 ──
        /// <summary>칸마다 남은 연소 시간(불 연산 걸음 수). 0 이면 불이 없다.</summary>
        public readonly byte[] Fire;
        public readonly List<int> Burning = new List<int>();
        /// <summary>폭발이 불을 붙일 확률, 불이 옮겨붙는 정도, 노면이 닳는 속도. 판의 계절이 정한다.</summary>
        public float IgniteChance = 0.25f, SpreadGrass = 0.03f, SpreadForest = 0.02f, WearScale = 1f;
        public int WindX = 1, WindY = 0;
        public int BurntCells, IceBroken;
        public bool Frozen;

        static readonly float[] InfSpeed = { 1f, 1f, 0.55f, 0.75f, 0.9f, 0.4f, 1.1f, 0.45f, 0f, 1.1f, 0f, 0.6f, 0.85f };
        static readonly float[] VehSpeed = { 0.6f, 0.6f, 0.25f, 0f, 0.55f, 0f, 1f, 0f, 0f, 1f, 0f, 0f, 0.7f };

        public Terrain(float sizeX, float sizeY)
        {
            SizeX = sizeX; SizeY = sizeY;
            W = (int)(sizeX / Cell); H = (int)(sizeY / Cell);
            int n = W * H;
            Height = new float[n]; Material = new byte[n]; Crater = new byte[n];
            Trench = new byte[n]; Flags = new byte[n]; Wear = new ushort[n]; Fire = new byte[n];
        }

        public int CellX(float x) { int c = (int)(x / Cell); return c < 0 ? 0 : (c >= W ? W - 1 : c); }
        public int CellY(float y) { int c = (int)(y / Cell); return c < 0 ? 0 : (c >= H ? H - 1 : c); }
        public int IndexAt(Vec2 p) { return CellY(p.Y) * W + CellX(p.X); }
        public Vec2 CellCenter(int i) { return new Vec2((i % W + 0.5f) * Cell, (i / W + 0.5f) * Cell); }
        public bool InBounds(Vec2 p) { return p.X >= 1 && p.Y >= 1 && p.X <= SizeX - 1 && p.Y <= SizeY - 1; }

        public float InfFactor(int i)
        {
            float f = InfSpeed[Material[i]];
            if (Trench[i] > 0) f *= 0.8f;
            if (Crater[i] >= 6) f *= 0.8f;
            if (Fire[i] > 0) f *= 0.6f;
            return f;
        }

        public float VehFactor(int i)
        {
            float f = VehSpeed[Material[i]];
            if (f > 0 && Crater[i] >= CraterBlocksVehicle) f = 0.08f;
            return f;
        }

        /// <summary>피격 확률에 곱해지는 엄폐 계수(작을수록 잘 숨은 것).</summary>
        public float CoverAt(int i)
        {
            if (Trench[i] > 0) return 0.35f;
            byte m = Material[i];
            if (m == (byte)Mat.Rubble) return 0.5f;
            if (Crater[i] >= 4) return 0.55f;
            if (m == (byte)Mat.Forest) return 0.65f;
            if (m == (byte)Mat.Marsh) return 0.9f;
            return 1f;
        }

        public bool IsCover(int i) { return CoverAt(i) < 0.7f; }

        /// <summary>시야선 판정. 지면·숲·건물이 눈높이 선보다 높으면 막힌다.</summary>
        public bool Los(Vec2 a, Vec2 b)
        {
            float dist = Vec2.Dist(a, b);
            if (dist < 12) return true;
            float ha = Height[IndexAt(a)] + 1.6f, hb = Height[IndexAt(b)] + 1.3f;
            int steps = (int)(dist / 4f);
            for (int s = 2; s < steps - 1; s++)
            {
                float t = s / (float)steps;
                int i = IndexAt(new Vec2(a.X + (b.X - a.X) * t, a.Y + (b.Y - a.Y) * t));
                float g = Height[i];
                byte m = Material[i];
                if (Fire[i] > 0) g += 9f;            // 연기가 시야를 가린다
                else if (m == (byte)Mat.Forest) g += 6f;
                else if (m == (byte)Mat.Building) g += 7f;
                if (g > ha + (hb - ha) * t) return false;
            }
            return true;
        }

        void Touch(int i) { DirtyChunks.Add((i / W / ChunkCells) * 4096 + (i % W) / ChunkCells); }

        /// <summary>폭발: 구덩이를 만들고 재질을 바꾼다. 건물은 잔해가 되고 숲은 타고 참호는 무너진다.</summary>
        public void Explode(Vec2 p, float radius, int depthDm, Rng rng)
        {
            int cx = CellX(p.X), cy = CellY(p.Y), r = (int)MathF.Ceiling(radius / Cell);
            bool inf = false, veh = false;
            for (int y = Math.Max(0, cy - r); y <= Math.Min(H - 1, cy + r); y++)
            for (int x = Math.Max(0, cx - r); x <= Math.Min(W - 1, cx + r); x++)
            {
                float d = MathF.Sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) * Cell;
                if (d > radius) continue;
                int i = y * W + x;
                Mat m = (Mat)Material[i];
                if (m == Mat.Deep || m == Mat.Shallow || m == Mat.Bridge) continue;
                float k = 1f - d / radius;
                // 얼음은 포격에 깨져 다시 강이 된다
                if (m == Mat.Ice) { if (k > 0.25f) { Material[i] = (byte)Mat.Deep; IceBroken++; inf = veh = true; Touch(i); } continue; }
                if (rng.Float() < IgniteChance * k) Ignite(i);
                if (m == Mat.Building) { Material[i] = (byte)Mat.Rubble; inf = veh = true; Touch(i); continue; }
                int add = (int)(depthDm * k + 0.5f);
                if (add > 0)
                {
                    int before = Crater[i];
                    int after = Math.Min(30, before + add);
                    Crater[i] = (byte)after;
                    Height[i] -= (after - before) * 0.1f;
                    if (before < CraterBlocksVehicle && after >= CraterBlocksVehicle) veh = true;
                    if (m == Mat.Grass || m == Mat.Road || m == Mat.Burnt) Material[i] = (byte)Mat.Dirt;
                    if (m == Mat.Road) veh = true;
                }
                if (m == Mat.Forest && rng.Float() < 0.5f * k + 0.2f) { Material[i] = (byte)Mat.Burnt; inf = veh = true; }
                if (Trench[i] > 0 && k > 0.6f) Trench[i] = 0;
                Touch(i);
            }
            CraterCount++;
            if (inf) InfVersion++;
            if (veh) VehVersion++;
        }

        /// <summary>풀밭과 숲에 불을 붙인다. 참호와 구덩이는 방화대 구실을 한다.</summary>
        public bool Ignite(int i)
        {
            Mat m = (Mat)Material[i];
            if (Fire[i] > 0 || Trench[i] > 0 || Crater[i] >= 4 || (m != Mat.Grass && m != Mat.Forest)) return false;
            Fire[i] = (byte)(m == Mat.Forest ? 60 : 20);
            Burning.Add(i); Touch(i);
            return true;
        }

        /// <summary>불 한 걸음(0.5초). 타는 칸은 바람 쪽으로 옮겨붙고, 다 타면 은폐가 사라진 불탄 땅이 된다.</summary>
        public void StepFire(Rng rng)
        {
            bool changed = false;
            for (int k = Burning.Count - 1; k >= 0; k--)
            {
                int i = Burning[k];
                Mat m = (Mat)Material[i];
                if (m != Mat.Grass && m != Mat.Forest) { Fire[i] = 0; }
                else
                {
                    float p = m == Mat.Forest ? SpreadForest : SpreadGrass;
                    if (rng.Float() < p)
                    {
                        // 절반은 바람 방향, 나머지는 사방
                        int dx, dy;
                        if (rng.Float() < 0.5f) { dx = WindX; dy = WindY; }
                        else { int d = rng.Int(4); dx = d == 0 ? 1 : (d == 1 ? -1 : 0); dy = d == 2 ? 1 : (d == 3 ? -1 : 0); }
                        int x = i % W + dx, y = i / W + dy;
                        if (x >= 0 && y >= 0 && x < W && y < H) Ignite(y * W + x);
                    }
                    Fire[i]--;
                }
                if (Fire[i] == 0)
                {
                    if (m == Mat.Grass || m == Mat.Forest) { Material[i] = (byte)Mat.Burnt; BurntCells++; changed = true; }
                    Burning[k] = Burning[Burning.Count - 1]; Burning.RemoveAt(Burning.Count - 1);
                    Touch(i);
                }
            }
            if (changed) { InfVersion++; VehVersion++; }
        }

        /// <summary>혹한: 강과 여울이 얼어 건널 수 있게 된다(다리는 그대로).</summary>
        public void Freeze()
        {
            for (int i = 0; i < Material.Length; i++)
                if (Material[i] == (byte)Mat.Deep || Material[i] == (byte)Mat.Shallow) { Material[i] = (byte)Mat.Ice; Touch(i); }
            Frozen = true;
            InfVersion++; VehVersion++;
        }

        public void DigTrench(int i)
        {
            Mat m = (Mat)Material[i];
            if (m == Mat.Deep || m == Mat.Shallow || m == Mat.Bridge || m == Mat.Building) return;
            Trench[i] = 1;
            Touch(i);
        }

        /// <summary>공병의 노면 복구: 구덩이를 메우고 진창을 걷어낸다.</summary>
        public void Repair(Vec2 p, float radius)
        {
            int cx = CellX(p.X), cy = CellY(p.Y), r = (int)MathF.Ceiling(radius / Cell);
            for (int y = Math.Max(0, cy - r); y <= Math.Min(H - 1, cy + r); y++)
            for (int x = Math.Max(0, cx - r); x <= Math.Min(W - 1, cx + r); x++)
            {
                int i = y * W + x;
                Mat m = (Mat)Material[i];
                if (m != Mat.Dirt && m != Mat.Mud && m != Mat.Road && m != Mat.Grass && m != Mat.Burnt) continue;
                Height[i] += Crater[i] * 0.1f;
                Crater[i] = 0; Wear[i] = 0;
                if ((Flags[i] & FlagRoad) != 0) Material[i] = (byte)Mat.Road;
                else if (m == Mat.Mud) Material[i] = (byte)Mat.Dirt;
                Touch(i);
            }
            VehVersion++;
        }

        /// <summary>차량 통행으로 노면이 닳는다. 맨땅은 금방, 도로는 천천히 진창이 된다.</summary>
        public void AddWear(int i)
        {
            Mat m = (Mat)Material[i];
            if (m != Mat.Grass && m != Mat.Dirt && m != Mat.Burnt && m != Mat.Road) return;
            int w = Wear[i] + 1;
            Wear[i] = (ushort)Math.Min(60000, w);
            int limit = (int)((m == Mat.Road ? 400 : 120) * WearScale);
            if (w >= limit)
            {
                Material[i] = (byte)Mat.Mud; Wear[i] = 0;
                Touch(i); VehVersion++;
            }
        }

        public void SetBridge(Bridge b, bool alive)
        {
            b.Alive = alive; b.Hp = alive ? 6 : 0;
            foreach (int i in b.Cells) { Material[i] = (byte)(alive ? Mat.Bridge : Mat.Deep); Touch(i); }
            InfVersion++; VehVersion++;
        }
    }
}
