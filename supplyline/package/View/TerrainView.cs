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

        // 꼭짓점 한 개에 실리는 땅 정보. 셰이더가 두 겹(풀 / 맨흙)을 잡음 경계로 섞는다.
        struct Layers
        {
            public Color Veg, Bare;      // 풀 겹 색, 맨흙 겹 색(감마 공간)
            public float BareW;          // 맨흙 비율 0..1
            public float Dry;            // 물이 아닌 정도(꼭짓점 색 알파)
            public float Deep, Wet;      // 깊은 물 비율, 젖은 땅 정도
        }

        static readonly Color SandBed = new Color(0.66f, 0.58f, 0.40f);
        static readonly Color CraterSoil = new Color(0.34f, 0.25f, 0.15f);
        static readonly Color TrenchSoil = new Color(0.40f, 0.28f, 0.16f);
        static readonly Color SnowCol = new Color(0.86f, 0.88f, 0.90f);
        static readonly Color FireCol = new Color(0.80f, 0.26f, 0.05f);

        Layers CornerLayers(int vx, int vy)
        {
            Color veg = Color.black, bare = Color.black;
            float vegW = 0, bareW = 0, wet = 0, deep = 0; int n = 0, water = 0, bridge = 0, bridgeAt = -1;
            for (int dy = -1; dy <= 0; dy++)
            for (int dx = -1; dx <= 0; dx++)
            {
                int x = vx + dx, y = vy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                int i = y * t.W + x;
                n++;
                Mat mat = (Mat)t.Material[i];
                Color c = MatColor[(int)mat];
                bool isVeg = mat == Mat.Grass || mat == Mat.Forest || mat == Mat.Marsh;
                float bw = isVeg ? 0f : 1f;
                switch (mat)
                {
                    case Mat.Shallow: case Mat.Deep:
                        water++; if (mat == Mat.Deep) deep += 1f;
                        c = SandBed; break;
                    case Mat.Building: c = MatColor[(int)Mat.Dirt] * 0.82f; c.a = 1; break;
                    case Mat.Mud: wet += 1f; break;
                    case Mat.Bridge: bridge++; bridgeAt = i; break;
                    case Mat.Marsh: wet += 0.55f; break;
                }
                // 차가 자주 지나간 풀밭은 바퀴 자국이 드러난다
                if (isVeg && t.Wear[i] > 0) bw = Mathf.Max(bw, Mathf.Min(0.85f, t.Wear[i] / 90f));
                Color bc = isVeg ? MatColor[(int)Mat.Dirt] : c;
                if (t.Crater[i] > 0) { float k = Mathf.Min(1f, t.Crater[i] / 8f); bw = Mathf.Max(bw, 0.55f + 0.45f * k); bc = Color.Lerp(bc, CraterSoil, 0.5f + 0.5f * k); }
                if (t.Trench[i] > 0) { bw = 1f; bc = TrenchSoil; }
                if (Snow)
                {
                    if (isVeg) c = Color.Lerp(c, SnowCol, 0.72f);
                    if (mat == Mat.Dirt || mat == Mat.Road || mat == Mat.Building || isVeg) bc = Color.Lerp(bc, SnowCol, mat == Mat.Road ? 0.35f : 0.6f);
                }
                if (t.Fire[i] > 0) { c = FireCol; bc = FireCol; }
                if (isVeg) { veg += c; vegW += 1f; }
                bare += bc * bw; bareW += bw;
            }
            var L = new Layers();
            if (n == 0) { L.Veg = MatColor[0]; L.Bare = MatColor[1]; L.Dry = 1; return L; }
            L.Veg = vegW > 0 ? veg / vegW : NeighborAverage(vx, vy, true);
            L.Bare = bareW > 0 ? bare / bareW : NeighborAverage(vx, vy, false);
            L.BareW = Mathf.Lerp(bareW / n, OuterBare(vx, vy), 0.35f);
            L.Dry = 1f - water / (float)n;
            L.Deep = deep / n;
            L.Wet = Mathf.Min(1f, wet / n);
            // 다리 위 꼭짓점: 깊은 물 칸 대신 널판 방향을 적는다(-1 = 동서로 건넘, -2 = 남북으로 건넘)
            if (bridge >= 2) L.Deep = BridgeAlongX(bridgeAt) ? -1f : -2f;
            float v = 0.95f + 0.10f * Hash(vx, vy);
            L.Veg = new Color(L.Veg.r * v, L.Veg.g * v, L.Veg.b * v, 1);
            return L;
        }

        bool BridgeAlongX(int i)
        {
            int x = i % t.W, y = i / t.W, ax = 0, az = 0;
            for (int k = 1; k <= 6; k++)
            {
                if (x - k >= 0 && t.Material[i - k] == (byte)Mat.Bridge) ax++;
                if (x + k < t.W && t.Material[i + k] == (byte)Mat.Bridge) ax++;
                if (y - k >= 0 && t.Material[i - k * t.W] == (byte)Mat.Bridge) az++;
                if (y + k < t.H && t.Material[i + k * t.W] == (byte)Mat.Bridge) az++;
            }
            return ax >= az;
        }

        // 한 칸 더 바깥 고리(12칸)의 맨흙 비율. 섞으면 칸 모서리의 계단 모양이 둥글어진다.
        float OuterBare(int vx, int vy)
        {
            float b = 0; int k = 0;
            for (int dy = -2; dy <= 1; dy++)
            for (int dx = -2; dx <= 1; dx++)
            {
                if ((dx == -1 || dx == 0) && (dy == -1 || dy == 0)) continue;
                int x = vx + dx, y = vy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                int i = y * t.W + x;
                Mat mat = (Mat)t.Material[i];
                bool isVeg = mat == Mat.Grass || mat == Mat.Forest || mat == Mat.Marsh;
                float bw = isVeg ? 0f : 1f;
                if (t.Crater[i] > 0 || t.Trench[i] > 0) bw = 1f;
                b += bw; k++;
            }
            return k > 0 ? b / k : 0f;
        }

        // 꼭짓점 주변 2칸 안의 풀(또는 맨흙) 색 평균. 없으면 기본색.
        Color NeighborAverage(int vx, int vy, bool wantVeg)
        {
            Color sum = Color.black; int k = 0;
            for (int dy = -3; dy <= 2; dy++)
            for (int dx = -3; dx <= 2; dx++)
            {
                int x = vx + dx, y = vy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                int i = y * t.W + x;
                Mat mat = (Mat)t.Material[i];
                bool isVeg = mat == Mat.Grass || mat == Mat.Forest || mat == Mat.Marsh;
                if (isVeg != wantVeg) continue;
                if (mat == Mat.Shallow || mat == Mat.Deep) { sum += SandBed; k++; continue; }
                sum += mat == Mat.Building ? MatColor[(int)Mat.Dirt] : MatColor[(int)mat]; k++;
            }
            Color c = k > 0 ? sum / k : (wantVeg ? MatColor[(int)Mat.Grass] : MatColor[(int)Mat.Dirt]);
            if (Snow) c = Color.Lerp(c, SnowCol, wantVeg ? 0.72f : 0.6f);
            c.a = 1; return c;
        }

        // 그늘(AO): 움푹한 곳, 건물 옆, 숲 아래는 어둡다
        float CornerAO(int vx, int vy, float h, float hl, float hr, float hd, float hu)
        {
            float cav = (hl + hr + hd + hu) * 0.25f - h;
            float ao = 1f - Mathf.Clamp(cav * 0.45f, 0f, 0.5f);
            int forest = 0, bld = 0;
            for (int dy = -2; dy <= 1; dy++)
            for (int dx = -2; dx <= 1; dx++)
            {
                int x = vx + dx, y = vy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                Mat m = (Mat)t.Material[y * t.W + x];
                if (m == Mat.Forest) forest++;
                else if (m == Mat.Building) bld++;
            }
            ao *= 1f - 0.30f * forest / 16f;
            ao *= 1f - 0.40f * Mathf.Min(1f, bld / 6f);
            return Mathf.Clamp(ao, 0.35f, 1f);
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
                var L = CornerLayers(x0 + x, y0 + y);
                Color lin = L.Veg.linear; lin.a = L.Dry;
                mb.Colors.Add(lin);
                Color bl = L.Bare.linear;
                // UV0 = 맨흙 겹(선형 rgb, 비율), UV1 = (땅 표시, 그늘, 깊은 물, 젖은 땅). 나무·건물은 0 이라 꼭짓점 색 그대로 그린다.
                mb.Uv0.Add(new Vector4(bl.r, bl.g, bl.b, L.BareW));
                mb.Uv1.Add(new Vector4(1f, CornerAO(x0 + x, y0 + y, h, hl, hr, hd, hu), L.Deep, L.Wet));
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
