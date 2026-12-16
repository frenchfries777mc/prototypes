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

        /// <summary>혹한 판에서는 땅에 눈이 덮인다.</summary>
        public bool Snow;

        // 화면 모양 B: 장난감 모형 같은 선명한 색(시안 B 의 풀·흙길·물·지붕 색에 맞췄다)
        static readonly Color[] MatColor =
        {
            new Color(0.46f, 0.68f, 0.27f), // 풀
            new Color(0.70f, 0.55f, 0.34f), // 흙
            new Color(0.47f, 0.34f, 0.20f), // 진창
            new Color(0.33f, 0.52f, 0.18f), // 숲 바닥
            new Color(0.20f, 0.16f, 0.13f), // 불탄 땅
            new Color(0.42f, 0.56f, 0.30f), // 습지
            new Color(0.85f, 0.71f, 0.48f), // 도로
            new Color(0.38f, 0.76f, 0.84f), // 얕은 물
            new Color(0.15f, 0.55f, 0.76f), // 깊은 물
            new Color(0.72f, 0.47f, 0.25f), // 다리
            new Color(0.85f, 0.28f, 0.18f), // 건물 지붕
            new Color(0.62f, 0.57f, 0.50f), // 잔해
            new Color(0.82f, 0.92f, 0.96f), // 얼음
        };

        public TerrainView(SimTerrain terrain, Transform parent, Material material, bool snow = false)
        {
            Snow = snow;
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
            if (m == Mat.Deep || m == Mat.Shallow || m == Mat.Ice) return m == Mat.Ice ? 1.6f : 1.5f;
            if (m == Mat.Bridge) return 3.2f;
            float h = t.Height[i];
            if (t.Trench[i] > 0) h -= 1.2f;
            return h;
        }

        float CornerHeight(int vx, int vy)
        {
            float sum = 0, min = float.MaxValue; int n = 0; bool trench = false;
            for (int dy = -1; dy <= 0; dy++)
            for (int dx = -1; dx <= 0; dx++)
            {
                int x = vx + dx, y = vy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                int i = y * t.W + x;
                float h = CellHeight(i);
                Mat m = (Mat)t.Material[i];
                if (m == Mat.Rubble) h += 0.5f;
                if (t.Trench[i] > 0) trench = true;
                sum += h; n++;
                if (h < min) min = h;
            }
            if (n == 0) return 0;
            if (trench) return min;       // 참호는 파인 채로
            return sum / n;
        }

        Color CornerColor(int vx, int vy)
        {
            Color c = Color.black; int n = 0, wet = 0;
            for (int dy = -1; dy <= 0; dy++)
            for (int dx = -1; dx <= 0; dx++)
            {
                int x = vx + dx, y = vy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                int i = y * t.W + x;
                Mat mat = (Mat)t.Material[i];
                if (mat == Mat.Deep || mat == Mat.Shallow) wet++;
                Color m = mat == Mat.Building ? MatColor[(int)Mat.Dirt] : MatColor[t.Material[i]];
                if (Snow && (mat == Mat.Grass || mat == Mat.Dirt || mat == Mat.Forest || mat == Mat.Marsh || mat == Mat.Road))
                    m = Color.Lerp(m, new Color(0.86f, 0.88f, 0.90f), mat == Mat.Road ? 0.35f : 0.7f);
                if (t.Fire[i] > 0) m = new Color(0.80f, 0.26f, 0.05f);
                if (t.Crater[i] > 0) m = Color.Lerp(m, new Color(0.36f, 0.26f, 0.15f), Mathf.Min(1f, t.Crater[i] / 10f));
                if (t.Trench[i] > 0) m = new Color(0.42f, 0.29f, 0.16f);
                c += m; n++;
            }
            if (n > 0) c /= n;
            float v = 0.94f + 0.12f * Hash(vx, vy);
            return new Color(c.r * v, c.g * v, c.b * v, n > 0 ? 1f - wet / (float)n : 1f);
        }

        // 밝기만 바꾼다(알파는 물 표시라서 1로 둔다)
        static Color32 Shade(Color c, float v) { return new Color(c.r * v, c.g * v, c.b * v, 1f).linear; }

        bool IsBuilding(int x, int y)
        {
            return x >= 0 && y >= 0 && x < t.W && y < t.H && t.Material[y * t.W + x] == (byte)Mat.Building;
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
                Color cc = CornerColor(x0 + x, y0 + y);
                Color lin = cc.linear; lin.a = cc.a;
                mb.Colors.Add(lin);
            }
            int row = nx + 1;
            for (int y = 0; y < ny; y++)
            for (int x = 0; x < nx; x++)
            {
                int i = y * row + x;
                mb.Tris.Add(i); mb.Tris.Add(i + row); mb.Tris.Add(i + 1);
                mb.Tris.Add(i + 1); mb.Tris.Add(i + row); mb.Tris.Add(i + row + 1);
            }

            // 지형 위에 서는 것들: 건물, 잔해, 나무, 덤불, 갈대, 바위
            for (int y = 0; y < ny; y++)
            for (int x = 0; x < nx; x++)
            {
                int gx = x0 + x, gy = y0 + y;
                int i = gy * t.W + gx;
                Mat m = (Mat)t.Material[i];
                float r1 = Hash(gx * 7 + 3, gy * 5 + 1), r2 = Hash(gx * 3 + 11, gy * 13 + 7), r3 = Hash(gx + 101, gy + 57);
                float bx = gx * s, bz = gy * s, g = t.Height[i];
                switch (m)
                {
                    case Mat.Building:
                    {
                        // 칸마다 벽과 지붕을 세운다. 이웃이 건물이면 그쪽 벽은 생략한다.
                        float tone = 0.90f + 0.12f * Hash(gx / 5, gy / 5);
                        Color32 wall = new Color(0.93f * tone, 0.86f * tone, 0.72f * tone).linear;
                        Color32 roof = (Hash(gx / 5 + 9, gy / 5 + 4) > 0.5f ? new Color(0.85f, 0.28f, 0.18f) : new Color(0.91f, 0.39f, 0.25f)).linear;
                        float top = g + 5.2f + 1.6f * Hash(gx / 5 + 2, gy / 5 + 8), b0 = g - 1f;
                        Vector3 a = new Vector3(bx, top, bz), b = new Vector3(bx + s, top, bz), c = new Vector3(bx + s, top, bz + s), d = new Vector3(bx, top, bz + s);
                        mb.Quad(a, d, c, b, Vector3.up, roof);
                        if (!IsBuilding(gx, gy - 1)) mb.Quad(new Vector3(bx, b0, bz), a, b, new Vector3(bx + s, b0, bz), Vector3.back, wall);
                        if (!IsBuilding(gx + 1, gy)) mb.Quad(new Vector3(bx + s, b0, bz), b, c, new Vector3(bx + s, b0, bz + s), Vector3.right, wall);
                        if (!IsBuilding(gx, gy + 1)) mb.Quad(new Vector3(bx + s, b0, bz + s), c, d, new Vector3(bx, b0, bz + s), Vector3.forward, wall);
                        if (!IsBuilding(gx - 1, gy)) mb.Quad(new Vector3(bx, b0, bz + s), d, a, new Vector3(bx, b0, bz), Vector3.left, wall);
                        break;
                    }
                    case Mat.Rubble:
                    {
                        Color32 stone = new Color(0.60f + 0.12f * r1, 0.56f + 0.10f * r1, 0.50f + 0.10f * r1).linear;
                        var p = new Vector3(bx + 0.4f + r1 * 1.2f, g, bz + 0.4f + r2 * 1.2f);
                        mb.Box(p, Vector3.right, Vector3.forward, 0.3f + r2 * 0.5f, 0.3f + r3 * 0.5f, 0.4f + r1 * 1.3f, stone);
                        if (r3 > 0.5f) mb.Box(p + new Vector3(0.6f - r1, 0, r2 - 0.5f), Vector3.right, Vector3.forward, 0.25f, 0.4f, 0.3f + r2 * 0.6f, stone);
                        break;
                    }
                    case Mat.Forest:
                    case Mat.Burnt:
                        if (gx % 3 == 1 && gy % 3 == 1)
                        {
                            var p = new Vector3((gx + 0.5f + (r1 - 0.5f) * 1.5f) * s, g, (gy + 0.5f + (r2 - 0.5f) * 1.5f) * s);
                            if (m == Mat.Forest)
                            {
                                // 줄기 + 세 겹 잎
                                float h = 6f + r1 * 4f, rad = 2.0f + r3 * 0.9f;
                                Color32 trunk = new Color(0.42f, 0.27f, 0.14f).linear;
                                Color green = new Color(0.22f + 0.08f * r3, 0.50f + 0.14f * r1, 0.13f + 0.05f * r2);
                                mb.Box(p, Vector3.right, Vector3.forward, 0.22f, 0.22f, h * 0.35f, trunk);
                                mb.Cone(p + Vector3.up * h * 0.22f, rad, h * 0.42f, 6, Shade(green, 0.82f));
                                mb.Cone(p + Vector3.up * h * 0.45f, rad * 0.74f, h * 0.36f, 6, green.linear);
                                mb.Cone(p + Vector3.up * h * 0.68f, rad * 0.46f, h * 0.32f, 6, Shade(green, 1.18f));
                            }
                            else if (r3 > 0.35f)
                            {
                                mb.Box(p, Vector3.right, Vector3.forward, 0.16f, 0.16f, 2f + r1 * 3f, new Color(0.07f, 0.06f, 0.05f).linear);
                            }
                        }
                        break;
                    case Mat.Grass:
                        if (r1 > 0.988f)
                        {
                            Color bush = new Color(0.32f + 0.10f * r2, 0.58f + 0.12f * r3, 0.20f);
                            mb.Cone(new Vector3(bx + r2 * s, g, bz + r3 * s), 0.7f + r2 * 0.6f, 0.7f + r3 * 0.7f, 5, bush.linear);
                        }
                        break;
                    case Mat.Marsh:
                        if (r1 > 0.93f)
                            mb.Cone(new Vector3(bx + r2 * s, g, bz + r3 * s), 0.25f, 1.1f + r2, 4, new Color(0.74f, 0.68f, 0.34f).linear);
                        break;
                    case Mat.Dirt:
                        if (r1 > 0.992f && t.Crater[i] == 0)
                            mb.Box(new Vector3(bx + r2 * s, g - 0.1f, bz + r3 * s), Vector3.right, Vector3.forward, 0.3f + r2 * 0.4f, 0.3f + r3 * 0.3f, 0.35f + r2 * 0.4f, new Color(0.62f, 0.60f, 0.56f).linear);
                        break;
                }
            }

            var mesh = meshes[cy * cw + cx];
            mb.Apply(mesh);
            mesh.RecalculateBounds();
        }
    }
}
