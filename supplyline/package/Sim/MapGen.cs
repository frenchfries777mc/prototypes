using System;
using System.Collections.Generic;

namespace Supplyline.Sim
{
    /// <summary>전장 배치 정보: 15개 구역의 거점 위치와 지형.</summary>
    public sealed class MapData
    {
        public const int Cols = 5, Rows = 3, SectorCount = 15;
        public const float SizeX = 2000, SizeY = 1500;
        public const int Hq0 = 5, Hq1 = 9;   // (열0,행1), (열4,행1)
        public Terrain Terrain;
        public Vec2[] Points = new Vec2[SectorCount];
        public uint Seed;

        public static int Sector(int col, int row) { return row * Cols + col; }
        public static int ColOf(int s) { return s % Cols; }
        public static int RowOf(int s) { return s / Cols; }
    }

    /// <summary>
    /// 판마다 새 전장을 만든다. 큰 지형은 180도 회전 대칭이라 양 진영 조건이 같다.
    /// 대칭은 절반을 만든 뒤 나머지 절반에 그대로 뒤집어 복사해 정확히 보장한다.
    /// </summary>
    public static class MapGen
    {
        const float SX = MapData.SizeX, SY = MapData.SizeY;

        static float Hash(int x, int y, uint seed)
        {
            uint h = (uint)(x * 374761393) ^ (uint)(y * 668265263) ^ (seed * 2246822519u);
            h = (h ^ (h >> 13)) * 1274126177u;
            h ^= h >> 16;
            return (h & 0xFFFFFF) / 16777216f;
        }

        static float Noise(float x, float y, uint seed)
        {
            int xi = (int)MathF.Floor(x), yi = (int)MathF.Floor(y);
            float fx = x - xi, fy = y - yi;
            fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
            float a = Hash(xi, yi, seed), b = Hash(xi + 1, yi, seed);
            float c = Hash(xi, yi + 1, seed), d = Hash(xi + 1, yi + 1, seed);
            return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
        }

        static float Fbm(float x, float y, uint seed)
        {
            float v = 0, amp = 0.5f, f = 1;
            for (int o = 0; o < 4; o++) { v += amp * Noise(x * f, y * f, seed + (uint)o * 17u); amp *= 0.5f; f *= 2; }
            return v / 0.9375f;
        }

        // 회전 대칭 잡음: (x,y) 와 (SX-x, SY-y) 에서 값이 같다.
        static float Sym(float x, float y, float scale, uint seed)
        {
            return 0.5f * (Fbm(x / scale, y / scale, seed) + Fbm((SX - x) / scale, (SY - y) / scale, seed));
        }

        public static MapData Generate(uint seed)
        {
            var rng = new Rng(seed * 7919u + 13u);
            var map = new MapData { Seed = seed, Terrain = new Terrain(SX, SY) };
            var t = map.Terrain;

            // 거점 위치(대칭 흔들림)
            for (int k = 0; k < MapData.SectorCount; k++)
            {
                int c = MapData.ColOf(k), r = MapData.RowOf(k);
                map.Points[k] = new Vec2((c + 0.5f) * 400, (r + 0.5f) * 500);
            }
            for (int k = 0; k < 7; k++)
            {
                var j = new Vec2(rng.Range(-40, 40), rng.Range(-60, 60));
                if (k == MapData.Hq0) j = new Vec2(rng.Range(-20, 0), 0);
                map.Points[k] = map.Points[k] + j;
                map.Points[14 - k] = map.Points[14 - k] - j;
            }

            // 강 두 줄기가 중앙 열을 감싼다. 강 B 는 강 A 의 회전 대칭.
            float ph1 = rng.Range(0, 6.28f), ph2 = rng.Range(0, 6.28f);
            float fordA = rng.Range(290, 460), fordB = rng.Range(1040, 1210);
            Func<float, float> riverA = y => 800 + 45 * MathF.Sin(y / 170 + ph1) + 25 * MathF.Sin(y / 67 + ph2);

            for (int cy = 0; cy < t.H; cy++)
            for (int cx = 0; cx < t.W; cx++)
            {
                int i = cy * t.W + cx;
                float x = (cx + 0.5f) * Terrain.Cell, y = (cy + 0.5f) * Terrain.Cell;
                float dA = MathF.Abs(x - riverA(y));
                float dB = MathF.Abs(x - (SX - riverA(SY - y)));
                float d = MathF.Min(dA, dB);
                // 여울: 강 A 는 fordA/fordB 높이에서, 강 B 는 그 대칭 위치에서 얕다
                float fy = dA < dB ? y : SY - y;
                bool ford = MathF.Abs(fy - fordA) < 12 || MathF.Abs(fy - fordB) < 12;

                float h = 6 + 24 * Sym(x, y, 380, seed) - 5 * MathF.Max(0, 1 - d / 60);
                Mat m = Mat.Grass;
                if (d < 10) m = ford ? Mat.Shallow : Mat.Deep;
                else if (d < 14) m = Mat.Shallow;
                else if (d < 150 && Sym(x, y, 150, seed + 101u) > 0.60f) m = Mat.Marsh;
                else if (Sym(x, y, 170, seed + 202u) > 0.555f) m = Mat.Forest;
                else if (Sym(x, y, 90, seed + 303u) > 0.60f) m = Mat.Dirt;
                if (m == Mat.Deep || m == Mat.Shallow) h = MathF.Min(h, 3);
                t.Height[i] = h; t.Material[i] = (byte)m;
            }

            // 거점 주변은 트인 땅
            for (int k = 0; k < MapData.SectorCount; k++) Clear(t, map.Points[k], 45);

            // 마을: 건물은 시야와 이동을 막고, 포격을 받으면 잔해가 된다
            int[] towns = { MapData.Sector(1, 1), MapData.Sector(3, 1), MapData.Sector(2, 0), MapData.Sector(1, 0) };
            foreach (int k in towns)
                for (int b = 0; b < 16; b++)
                {
                    float ang = rng.Range(0, 6.28f), rad = rng.Range(38, 95);
                    var c = map.Points[k] + new Vec2(MathF.Cos(ang) * rad, MathF.Sin(ang) * rad);
                    Rect(t, c, rng.Range(4, 8), rng.Range(4, 8), Mat.Building);
                }

            // 도로: 본영에서 세 전선의 거점을 차례로 잇는다. 물 위는 다리가 된다.
            for (int r = 0; r < MapData.Rows; r++)
            {
                Vec2 prev = map.Points[MapData.Hq0];
                for (int c = 0; c < MapData.Cols; c++)
                {
                    Vec2 p = map.Points[MapData.Sector(c, r)];
                    Road(t, prev, p);
                    prev = p;
                }
                Road(t, prev, map.Points[MapData.Hq1]);
            }

            // 절반을 뒤집어 복사해 정확한 회전 대칭을 만든다
            int n = t.W * t.H;
            for (int i = 0; i < n / 2; i++)
            {
                int j = n - 1 - i;
                t.Height[j] = t.Height[i]; t.Material[j] = t.Material[i]; t.Flags[j] = t.Flags[i];
            }

            FindBridges(t);
            return map;
        }

        static void Clear(Terrain t, Vec2 p, float radius)
        {
            int cx = t.CellX(p.X), cy = t.CellY(p.Y), r = (int)(radius / Terrain.Cell);
            for (int y = Math.Max(0, cy - r); y <= Math.Min(t.H - 1, cy + r); y++)
            for (int x = Math.Max(0, cx - r); x <= Math.Min(t.W - 1, cx + r); x++)
            {
                if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > r * r) continue;
                int i = y * t.W + x;
                Mat m = (Mat)t.Material[i];
                if (m == Mat.Forest || m == Mat.Marsh || m == Mat.Building) t.Material[i] = (byte)Mat.Grass;
            }
        }

        static void Rect(Terrain t, Vec2 c, float hw, float hh, Mat mat)
        {
            for (int y = t.CellY(c.Y - hh); y <= t.CellY(c.Y + hh); y++)
            for (int x = t.CellX(c.X - hw); x <= t.CellX(c.X + hw); x++)
            {
                int i = y * t.W + x;
                Mat m = (Mat)t.Material[i];
                if (m == Mat.Deep || m == Mat.Shallow) continue;
                t.Material[i] = (byte)mat;
            }
        }

        static void Road(Terrain t, Vec2 a, Vec2 b)
        {
            t.RoadSegs.Add(a); t.RoadSegs.Add(b);
            float len = Vec2.Dist(a, b);
            int steps = (int)len + 1;
            for (int s = 0; s <= steps; s++)
            {
                float k = s / (float)steps;
                var p = new Vec2(a.X + (b.X - a.X) * k, a.Y + (b.Y - a.Y) * k);
                int cx = t.CellX(p.X), cy = t.CellY(p.Y);
                for (int y = Math.Max(0, cy - 4); y <= Math.Min(t.H - 1, cy + 4); y++)
                for (int x = Math.Max(0, cx - 4); x <= Math.Min(t.W - 1, cx + 4); x++)
                {
                    int d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
                    if (d2 > 16) continue;
                    int i = y * t.W + x;
                    Mat m = (Mat)t.Material[i];
                    if (m == Mat.Deep || m == Mat.Shallow || m == Mat.Bridge)
                    {
                        if (d2 <= 9) t.Material[i] = (byte)Mat.Bridge;
                    }
                    else if (d2 <= 5) { t.Material[i] = (byte)Mat.Road; t.Flags[i] |= Terrain.FlagRoad; }
                    else if (m == Mat.Forest || m == Mat.Marsh || m == Mat.Building) t.Material[i] = (byte)Mat.Grass;
                }
            }
        }

        // 이어진 다리 칸을 묶어 다리 하나로 등록한다
        static void FindBridges(Terrain t)
        {
            var seen = new bool[t.W * t.H];
            var stack = new Stack<int>();
            for (int i = 0; i < seen.Length; i++)
            {
                if (seen[i] || t.Material[i] != (byte)Mat.Bridge) continue;
                var b = new Bridge { Id = t.Bridges.Count };
                float sx = 0, sy = 0;
                stack.Push(i); seen[i] = true;
                while (stack.Count > 0)
                {
                    int c = stack.Pop();
                    b.Cells.Add(c);
                    var cc = t.CellCenter(c); sx += cc.X; sy += cc.Y;
                    int x = c % t.W, y = c / t.W;
                    for (int d = 0; d < 4; d++)
                    {
                        int nx = x + (d == 0 ? 1 : d == 1 ? -1 : 0), ny = y + (d == 2 ? 1 : d == 3 ? -1 : 0);
                        if (nx < 0 || ny < 0 || nx >= t.W || ny >= t.H) continue;
                        int ni = ny * t.W + nx;
                        if (seen[ni] || t.Material[ni] != (byte)Mat.Bridge) continue;
                        seen[ni] = true; stack.Push(ni);
                    }
                }
                b.Center = new Vec2(sx / b.Cells.Count, sy / b.Cells.Count);
                t.Bridges.Add(b);
            }
        }
    }
}
