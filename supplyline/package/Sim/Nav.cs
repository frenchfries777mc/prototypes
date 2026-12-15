using System;

namespace Supplyline.Sim
{
    /// <summary>한 목적지로 가는 흐름장. 칸마다 "다음에 갈 칸"을 담는다.</summary>
    public sealed class FlowField
    {
        public int[] Next;
        public float[] Dist;
        public int Version;
        public float ComputedAt = -1000;
    }

    /// <summary>
    /// 길찾기. 지형이 계속 바뀌므로 6m 격자의 흐름장을 목적지별로 두고, 지형 판이 바뀐 것만 다시 계산한다.
    /// 500명이 각자 경로를 찾지 않고 같은 흐름장을 공유한다.
    /// </summary>
    public sealed class Nav
    {
        public const int Scale = 3;                       // 길찾기 칸 = 지형 3칸 = 6m
        public const float CellSize = Terrain.Cell * Scale;
        public const int Inf = 0, Veh = 1;

        public readonly int W, H;
        // 길찾기 격자를 지형 한가운데에 맞춘다. 한쪽으로 치우치면 두 진영의 경로가 달라져 공정하지 않다.
        readonly int offX, offY;
        readonly Terrain t;
        readonly float[][] cost = new float[2][];
        readonly Vec2[][] way = new Vec2[2][];            // 칸 안에서 실제로 밟을 수 있는 지점
        readonly int[] costVersion = { 0, 0 };
        readonly FlowField[][] fields = new FlowField[2][];
        readonly Vec2[] dests;

        // 다익스트라용 이진 힙
        readonly int[] heapIdx; readonly float[] heapKey; int heapN;

        public Nav(Terrain terrain, Vec2[] destinations)
        {
            t = terrain; dests = destinations;
            W = (t.W + Scale - 1) / Scale; H = (t.H + Scale - 1) / Scale;
            offX = (W * Scale - t.W) / 2; offY = (H * Scale - t.H) / 2;
            for (int c = 0; c < 2; c++)
            {
                cost[c] = new float[W * H]; way[c] = new Vec2[W * H];
                fields[c] = new FlowField[dests.Length];
                for (int d = 0; d < dests.Length; d++)
                    fields[c][d] = new FlowField { Next = new int[W * H], Dist = new float[W * H] };
            }
            heapIdx = new int[W * H * 8]; heapKey = new float[W * H * 8];
        }

        public int CellOf(Vec2 p)
        {
            int x = (int)((p.X / Terrain.Cell + offX) / Scale), y = (int)((p.Y / Terrain.Cell + offY) / Scale);
            if (x < 0) x = 0; else if (x >= W) x = W - 1;
            if (y < 0) y = 0; else if (y >= H) y = H - 1;
            return y * W + x;
        }

        void BuildCost(int cls)
        {
            int ver = cls == Inf ? t.InfVersion : t.VehVersion;
            if (costVersion[cls] == ver) return;
            costVersion[cls] = ver;
            var c = cost[cls]; var w = way[cls];
            for (int ny = 0; ny < H; ny++)
            for (int nx = 0; nx < W; nx++)
            {
                float sum = 0, best = 0, bx = 0, by = 0; int pass = 0, total = 0, bestN = 0;
                for (int dy = 0; dy < Scale; dy++)
                for (int dx = 0; dx < Scale; dx++)
                {
                    int x = nx * Scale + dx - offX, y = ny * Scale + dy - offY;
                    if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                    total++;
                    int i = y * t.W + x;
                    float f = cls == Inf ? t.InfFactor(i) : t.VehFactor(i);
                    if (f <= 0) continue;
                    pass++; sum += f;
                    // 가장 빠른 칸들의 중심을 디딤점으로 삼는다(도로가 걸친 칸이면 도로 위가 된다)
                    if (f > best + 0.01f) { best = f; bestN = 0; bx = by = 0; }
                    if (f >= best - 0.01f) { bestN++; bx += (x + 0.5f) * Terrain.Cell; by += (y + 0.5f) * Terrain.Cell; }
                }
                int n = ny * W + nx;
                if (pass < 3) { c[n] = float.PositiveInfinity; continue; }
                c[n] = (1f / (sum / pass)) * (1f + 0.5f * (total - pass) / total);
                w[n] = new Vec2(bx / bestN, by / bestN);
            }
        }

        /// <summary>목적지 d 로 가는 흐름장. 지형이 바뀌었고 최소 간격이 지났으면 다시 계산한다.</summary>
        public FlowField Field(int d, int cls, float now)
        {
            var f = fields[cls][d];
            int ver = cls == Inf ? t.InfVersion : t.VehVersion;
            if (f.Version != ver && now - f.ComputedAt >= (cls == Inf ? 5f : 12f))
            {
                BuildCost(cls);
                Compute(f, d, cls);
                f.Version = ver; f.ComputedAt = now;
            }
            return f;
        }

        void Push(int idx, float key)
        {
            if (heapN >= heapIdx.Length) return;
            int i = heapN++;
            while (i > 0)
            {
                int p = (i - 1) >> 1;
                if (heapKey[p] <= key) break;
                heapIdx[i] = heapIdx[p]; heapKey[i] = heapKey[p]; i = p;
            }
            heapIdx[i] = idx; heapKey[i] = key;
        }

        int Pop(out float key)
        {
            int top = heapIdx[0]; key = heapKey[0];
            heapN--;
            if (heapN > 0)
            {
                int li = heapIdx[heapN]; float lk = heapKey[heapN];
                int i = 0;
                while (true)
                {
                    int a = i * 2 + 1;
                    if (a >= heapN) break;
                    if (a + 1 < heapN && heapKey[a + 1] < heapKey[a]) a++;
                    if (heapKey[a] >= lk) break;
                    heapIdx[i] = heapIdx[a]; heapKey[i] = heapKey[a]; i = a;
                }
                heapIdx[i] = li; heapKey[i] = lk;
            }
            return top;
        }

        static readonly int[] Dx = { 1, -1, 0, 0, 1, 1, -1, -1 };
        static readonly int[] Dy = { 0, 0, 1, -1, 1, -1, 1, -1 };

        void Compute(FlowField f, int d, int cls)
        {
            var c = cost[cls];
            var dist = f.Dist; var next = f.Next;
            for (int i = 0; i < dist.Length; i++) { dist[i] = float.PositiveInfinity; next[i] = -1; }
            int start = CellOf(dests[d]);
            if (float.IsInfinity(c[start])) return;
            heapN = 0;
            dist[start] = 0; Push(start, 0);
            while (heapN > 0)
            {
                float key; int cur = Pop(out key);
                if (key > dist[cur]) continue;
                int cx = cur % W, cy = cur / W;
                for (int k = 0; k < 8; k++)
                {
                    int nx = cx + Dx[k], ny = cy + Dy[k];
                    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
                    int ni = ny * W + nx;
                    float nc = c[ni];
                    if (float.IsInfinity(nc)) continue;
                    if (k >= 4)
                    {
                        // 대각선은 양옆이 모두 뚫려 있어야 한다(모서리 끼어들기 방지)
                        if (float.IsInfinity(c[cy * W + nx]) || float.IsInfinity(c[ny * W + cx])) continue;
                    }
                    float nd = key + (k >= 4 ? 1.4142f : 1f) * 0.5f * (c[cur] + nc);
                    if (nd < dist[ni]) { dist[ni] = nd; next[ni] = cur; Push(ni, nd); }
                }
            }
        }

        /// <summary>흐름장을 따라 다음에 향할 지점. 길이 없으면 false.</summary>
        public bool NextWaypoint(FlowField f, int cls, Vec2 pos, out Vec2 target)
        {
            int n = f.Next[CellOf(pos)];
            if (n < 0) { target = pos; return false; }
            target = way[cls][n];
            return true;
        }

        public bool Reachable(FlowField f, Vec2 pos) { return !float.IsInfinity(f.Dist[CellOf(pos)]); }
    }
}
