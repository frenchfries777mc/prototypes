using System.Collections.Generic;
using UnityEngine;
using Supplyline.Sim;
using SimTerrain = Supplyline.Sim.Terrain;

namespace Supplyline.View
{
    /// <summary>
    /// 지형을 구획(32x32칸) 메시로 그린다. 시뮬레이션이 바꾼 구획만 다시 만든다 —
    /// 포탄 구덩이, 참호, 잔해, 불탄 숲, 끊긴 다리가 그대로 화면에 남는다.
    /// </summary>
    public sealed class TerrainView
    {
        const int C = SimTerrain.ChunkCells;
        readonly SimTerrain t;
        readonly int cw, ch;
        readonly Mesh[] meshes;
        readonly MeshBuilder mb = new MeshBuilder();
        readonly HashSet<int> pending = new HashSet<int>();
        readonly List<int> work = new List<int>();
        readonly float[] hc = new float[(C + 3) * (C + 3)];

        static readonly Color[] MatColor =
        {
            new Color(0.36f, 0.48f, 0.25f), // 풀
            new Color(0.47f, 0.38f, 0.27f), // 흙
            new Color(0.33f, 0.26f, 0.19f), // 진창
            new Color(0.22f, 0.33f, 0.18f), // 숲 바닥
            new Color(0.16f, 0.14f, 0.13f), // 불탄 땅
            new Color(0.30f, 0.38f, 0.27f), // 습지
            new Color(0.62f, 0.56f, 0.45f), // 도로
            new Color(0.35f, 0.55f, 0.60f), // 얕은 물
            new Color(0.16f, 0.33f, 0.45f), // 깊은 물
            new Color(0.50f, 0.40f, 0.28f), // 다리
            new Color(0.60f, 0.33f, 0.26f), // 건물 지붕
            new Color(0.50f, 0.47f, 0.44f), // 잔해
        };

        public TerrainView(SimTerrain terrain, Transform parent, Material material)
        {
            t = terrain;
            cw = (t.W + C - 1) / C; ch = (t.H + C - 1) / C;
            meshes = new Mesh[cw * ch];
            for (int cy = 0; cy < ch; cy++)
            for (int cx = 0; cx < cw; cx++)
            {
                var go = new GameObject("Chunk " + cx + "," + cy);
                go.transform.SetParent(parent, false);
                var mesh = new Mesh { name = "TerrainChunk" };
                go.AddComponent<MeshFilter>().sharedMesh = mesh;
                go.AddComponent<MeshRenderer>().sharedMaterial = material;
                meshes[cy * cw + cx] = mesh;
                Build(cx, cy);
            }
            t.DirtyChunks.Clear();
        }

        /// <summary>바뀐 구획을 프레임당 몇 개씩 다시 만든다.</summary>
        public void Update(int budget)
        {
            if (t.DirtyChunks.Count > 0)
            {
                foreach (int key in t.DirtyChunks)
                {
                    int cx = key % 4096, cy = key / 4096;
                    // 경계 꼭짓점을 공유하므로 이웃 구획도 함께 갱신한다
                    for (int dy = -1; dy <= 1; dy++)
                    for (int dx = -1; dx <= 1; dx++)
                    {
                        int nx = cx + dx, ny = cy + dy;
                        if (nx >= 0 && ny >= 0 && nx < cw && ny < ch) pending.Add(ny * cw + nx);
                    }
                }
                t.DirtyChunks.Clear();
            }
            if (pending.Count == 0) return;
            work.Clear();
            foreach (int k in pending) { work.Add(k); if (work.Count >= budget) break; }
            foreach (int k in work) { pending.Remove(k); Build(k % cw, k / cw); }
        }

        public float HeightAt(Vec2 p)
        {
            int i = t.IndexAt(p);
            return CellHeight(i);
        }

        float CellHeight(int i)
        {
            Mat m = (Mat)t.Material[i];
            if (m == Mat.Deep || m == Mat.Shallow) return 1.5f;
            if (m == Mat.Bridge) return 3.2f;
            float h = t.Height[i];
            if (t.Trench[i] > 0) h -= 1.2f;
            return h;
        }

        float CornerHeight(int vx, int vy)
        {
            float sum = 0, min = float.MaxValue, max = float.MinValue; int n = 0; bool trench = false, building = false;
            for (int dy = -1; dy <= 0; dy++)
            for (int dx = -1; dx <= 0; dx++)
            {
                int x = vx + dx, y = vy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                int i = y * t.W + x;
                float h = CellHeight(i);
                Mat m = (Mat)t.Material[i];
                if (m == Mat.Building) { h += 6f; building = true; }
                else if (m == Mat.Rubble) h += 0.8f;
                if (t.Trench[i] > 0) trench = true;
                sum += h; n++;
                if (h < min) min = h;
                if (h > max) max = h;
            }
            if (n == 0) return 0;
            if (building) return max;     // 건물은 벽이 서도록
            if (trench) return min;       // 참호는 파인 채로
            return sum / n;
        }

        Color CornerColor(int vx, int vy)
        {
            Color c = Color.black; int n = 0;
            for (int dy = -1; dy <= 0; dy++)
            for (int dx = -1; dx <= 0; dx++)
            {
                int x = vx + dx, y = vy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                int i = y * t.W + x;
                Color m = MatColor[t.Material[i]];
                if (t.Crater[i] > 0) m = Color.Lerp(m, new Color(0.25f, 0.20f, 0.15f), Mathf.Min(1f, t.Crater[i] / 10f));
                if (t.Trench[i] > 0) m = new Color(0.30f, 0.24f, 0.17f);
                c += m; n++;
            }
            if (n > 0) c /= n;
            float v = 0.94f + 0.12f * Hash(vx, vy);
            return new Color(c.r * v, c.g * v, c.b * v, 1f);
        }

        static float Hash(int x, int y)
        {
            uint h = (uint)(x * 374761393) ^ (uint)(y * 668265263);
            h = (h ^ (h >> 13)) * 1274126177u;
            return ((h ^ (h >> 16)) & 0xFFFF) / 65535f;
        }

        void Build(int cx, int cy)
        {
            int x0 = cx * C, y0 = cy * C;
            int nx = Mathf.Min(C, t.W - x0), ny = Mathf.Min(C, t.H - y0);
            int hw = C + 3;
            // 법선 계산용으로 한 칸 바깥까지 높이를 구해 둔다(구획 경계에서 음영이 끊기지 않게)
            for (int y = -1; y <= ny + 1; y++)
            for (int x = -1; x <= nx + 1; x++)
                hc[(y + 1) * hw + x + 1] = CornerHeight(x0 + x, y0 + y);

            mb.Clear();
            float s = SimTerrain.Cell;
            for (int y = 0; y <= ny; y++)
            for (int x = 0; x <= nx; x++)
            {
                float h = hc[(y + 1) * hw + x + 1];
                float hl = hc[(y + 1) * hw + x], hr = hc[(y + 1) * hw + x + 2];
                float hd = hc[y * hw + x + 1], hu = hc[(y + 2) * hw + x + 1];
                mb.Verts.Add(new Vector3((x0 + x) * s, h, (y0 + y) * s));
                mb.Normals.Add(new Vector3(hl - hr, 2 * s, hd - hu).normalized);
                mb.Colors.Add(CornerColor(x0 + x, y0 + y).linear);
            }
            int row = nx + 1;
            for (int y = 0; y < ny; y++)
            for (int x = 0; x < nx; x++)
            {
                int i = y * row + x;
                mb.Tris.Add(i); mb.Tris.Add(i + row); mb.Tris.Add(i + 1);
                mb.Tris.Add(i + 1); mb.Tris.Add(i + row); mb.Tris.Add(i + row + 1);
            }

            // 나무와 불탄 그루터기
            for (int y = 0; y < ny; y++)
            for (int x = 0; x < nx; x++)
            {
                int gx = x0 + x, gy = y0 + y;
                if (gx % 3 != 1 || gy % 3 != 1) continue;
                int i = gy * t.W + gx;
                Mat m = (Mat)t.Material[i];
                if (m != Mat.Forest && m != Mat.Burnt) continue;
                float r1 = Hash(gx * 7 + 3, gy * 5 + 1), r2 = Hash(gx * 3 + 11, gy * 13 + 7), r3 = Hash(gx + 101, gy + 57);
                var p = new Vector3((gx + 0.5f + (r1 - 0.5f) * 1.5f) * s, t.Height[i], (gy + 0.5f + (r2 - 0.5f) * 1.5f) * s);
                if (m == Mat.Forest)
                {
                    var green = new Color(0.13f + 0.06f * r3, 0.30f + 0.10f * r1, 0.14f + 0.05f * r2);
                    mb.Cone(p + Vector3.up * 0.8f, 1.9f + r3 * 0.9f, 5f + r1 * 3.5f, 5, green.linear);
                }
                else if (r3 > 0.4f)
                {
                    mb.Cone(p, 0.35f, 2.2f + r1 * 2f, 4, new Color(0.08f, 0.07f, 0.06f).linear);
                }
            }

            var mesh = meshes[cy * cw + cx];
            mb.Apply(mesh);
            mesh.RecalculateBounds();
        }
    }
}
