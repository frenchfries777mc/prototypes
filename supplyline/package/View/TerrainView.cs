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
        /// <summary>그리고 있는 시뮬레이션 지형(불붙은 칸·바람을 효과가 읽는다).</summary>
        public SimTerrain Sim => t;
        readonly int cw, ch;
        readonly Mesh[] meshes;
        MeshBuilder mb = new MeshBuilder();   // 가까운 잔 장식(고사리)을 만들 때만 잠시 gb 로 바꿔 쓴다
        readonly HashSet<int> pending = new HashSet<int>();
        readonly List<int> work = new List<int>();
        readonly float[] hc = new float[(C + 3) * (C + 3)];

        /// <summary>혹한 판에서는 땅에 눈이 덮인다.</summary>
        public bool Snow;

        // 화면 모양 B: 장난감 모형 같은 선명한 색(시안 B 의 풀·흙길·물·지붕 색에 맞췄다)
        static readonly Color[] MatColor =
        {
            new Color(0.40f, 0.51f, 0.24f), // 풀(형광 연두가 아니게 조금 누그러뜨림)
            new Color(0.67f, 0.54f, 0.36f), // 흙
            new Color(0.47f, 0.34f, 0.20f), // 진창
            new Color(0.30f, 0.40f, 0.17f), // 숲 바닥
            new Color(0.20f, 0.16f, 0.13f), // 불탄 땅
            new Color(0.38f, 0.48f, 0.27f), // 습지
            new Color(0.58f, 0.51f, 0.40f), // 도로(모래빛이 아니라 다져진 흙빛)
            new Color(0.38f, 0.76f, 0.84f), // 얕은 물
            new Color(0.15f, 0.55f, 0.76f), // 깊은 물
            new Color(0.72f, 0.47f, 0.25f), // 다리
            new Color(0.85f, 0.28f, 0.18f), // 건물 지붕
            new Color(0.62f, 0.57f, 0.50f), // 잔해
            new Color(0.82f, 0.92f, 0.96f), // 얼음
        };

        /// <summary>밤 불빛 한 곳: 참호 등불, 불 켜진 아래층 창. FxView 가 밤에 가까운 것부터 점광으로 켠다.</summary>
        public struct Lamp { public Vector3 P; public Vector3 Col; public float R; public float Seed; public Vector3 Glow; }   // Glow = 빛무리를 그릴 등불 유리 자리(창이면 0)
        List<Lamp>[] lamps;
        int curChunk;

        void AddLamp(Vector3 p, Vector3 col, float r, Vector3 glow = default)
        {
            lamps[curChunk].Add(new Lamp { P = p, Col = col, R = r, Glow = glow, Seed = Hash(Mathf.FloorToInt(p.x * 7f), Mathf.FloorToInt(p.z * 7f)) * 50f });
        }

        /// <summary>사람이 사는 집 굴뚝 연통 끝. FxView 가 가는 연기를 피워 올린다(w = 씨앗).</summary>
        List<Vector4>[] chims;
        void AddChimney(Vector3 p) { chims[curChunk].Add(new Vector4(p.x, p.y, p.z, Hash(Mathf.FloorToInt(p.x * 5f), Mathf.FloorToInt(p.z * 5f)) * 50f)); }

        /// <summary>p 에서 r 안에 있는 굴뚝 연통 끝을 모두 outList 에 담는다.</summary>
        public void ChimneysNear(Vector3 p, float r, List<Vector4> outList)
        {
            outList.Clear();
            float cs = C * SimTerrain.Cell;
            int x0 = Mathf.Max(0, (int)((p.x - r) / cs)), x1 = Mathf.Min(cw - 1, (int)((p.x + r) / cs));
            int y0 = Mathf.Max(0, (int)((p.z - r) / cs)), y1 = Mathf.Min(ch - 1, (int)((p.z + r) / cs));
            for (int cy = y0; cy <= y1; cy++)
            for (int cx = x0; cx <= x1; cx++)
            {
                var l = chims[cy * cw + cx];
                if (l == null) continue;
                for (int k = 0; k < l.Count; k++)
                {
                    float dx = l[k].x - p.x, dz = l[k].z - p.z;
                    if (dx * dx + dz * dz < r * r) outList.Add(l[k]);
                }
            }
        }

        /// <summary>p 에서 r 안에 있는 밤 불빛을 모두 outList 에 담는다(구획 단위로 거른다).</summary>
        public void LampsNear(Vector3 p, float r, List<Lamp> outList)
        {
            outList.Clear();
            float cs = C * SimTerrain.Cell;
            int x0 = Mathf.Max(0, (int)((p.x - r) / cs)), x1 = Mathf.Min(cw - 1, (int)((p.x + r) / cs));
            int y0 = Mathf.Max(0, (int)((p.z - r) / cs)), y1 = Mathf.Min(ch - 1, (int)((p.z + r) / cs));
            for (int cy = y0; cy <= y1; cy++)
            for (int cx = x0; cx <= x1; cx++)
            {
                var l = lamps[cy * cw + cx];
                if (l == null) continue;
                for (int k = 0; k < l.Count; k++)
                {
                    float dx = l[k].P.x - p.x, dz = l[k].P.z - p.z;
                    if (dx * dx + dz * dz < r * r) outList.Add(l[k]);
                }
            }
        }

        /// <summary>
        /// 창유리 색: 밤에 불이 켜질 창이면 알파를 166 으로 올려 표시한다(셰이더 lampK, 0.58 넘으면 켜짐).
        /// 켜진 아래층 창은 바깥으로 노란 빛을 흘린다.
        /// </summary>
        Color32 WinGlass(Color32 glass, Vector3 c, Vector3 n, float yMid, float g, int seed)
        {
            if (Hash(Mathf.FloorToInt(c.x * 2.3f) * 31 + Mathf.FloorToInt(c.z * 2.3f) * 17 + seed, Mathf.FloorToInt(yMid * 3f) + 77) < 0.45f) return glass;
            glass.a = 166;
            if (yMid - g < 3.0f) AddLamp(new Vector3(c.x, yMid + 0.1f, c.z) + n * 1.1f, new Vector3(1f, 0.56f, 0.22f) * 1.7f, 6.5f);
            return glass;
        }

        public TerrainView(SimTerrain terrain, Transform parent, Material material, bool snow = false)
        {
            Snow = snow;
            t = terrain;
            parentT = parent; groundMat = material;
            cw = (t.W + C - 1) / C; ch = (t.H + C - 1) / C;
            lamps = new List<Lamp>[cw * ch];
            chims = new List<Vector4>[cw * ch];
            meshes = new Mesh[cw * ch];
            chunkVersion = new int[cw * ch];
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


        // ── 풀 포기 ─────────────────────────────────────────────────────────
        // 카메라 둘레의 구획에만 풀잎 다발을 심는다. 풀잎은 바람에 흔들리고(셰이더),
        // 둘레 가장자리에서는 땅으로 줄어들어 경계가 보이지 않는다(_SlGrass).
        // 구획이 파이거나 타서 다시 만들어지면 그 구획의 풀도 다시 심는다.
        readonly Transform parentT;
        readonly Material groundMat;
        readonly int[] chunkVersion;
        sealed class GrassChunk { public GameObject Go; public Mesh Mesh; public int Ver; public int Seen; }
        readonly Dictionary<int, GrassChunk> grass = new Dictionary<int, GrassChunk>();
        readonly MeshBuilder gb = new MeshBuilder();
        readonly List<int> grassDrop = new List<int>();
        int grassFrame;
        readonly Layers[] cellL = new Layers[4];

        /// <summary>풀을 심을 반지름(m). 많이 물러난 시점에서는 풀잎이 보이지 않으므로 심지 않는다.</summary>
        public static float GrassRadius(float zoom) { return zoom > 140f ? 0f : Mathf.Clamp(zoom * 1.4f, 50f, 90f); }

        public void UpdateGrass(Vector3 focus, float zoom, int budget)
        {
            float R = Snow ? 0f : GrassRadius(zoom);
            Shader.SetGlobalVector("_SlGrass", new Vector4(focus.x, focus.y, focus.z, R > 0 ? R : 0.001f));
            grassFrame++;
            if (R > 0)
            {
                float cs = C * SimTerrain.Cell;
                int cx0 = Mathf.Max(0, (int)((focus.x - R) / cs)), cx1 = Mathf.Min(cw - 1, (int)((focus.x + R) / cs));
                int cy0 = Mathf.Max(0, (int)((focus.z - R) / cs)), cy1 = Mathf.Min(ch - 1, (int)((focus.z + R) / cs));
                for (int cy = cy0; cy <= cy1; cy++)
                for (int cx = cx0; cx <= cx1; cx++)
                {
                    float nx = Mathf.Clamp(focus.x, cx * cs, (cx + 1) * cs) - focus.x, nz = Mathf.Clamp(focus.z, cy * cs, (cy + 1) * cs) - focus.z;
                    if (nx * nx + nz * nz > R * R) continue;
                    int key = cy * cw + cx;
                    if (!grass.TryGetValue(key, out var g))
                    {
                        if (budget <= 0) continue;
                        var go = new GameObject("Grass " + cx + "," + cy);
                        go.transform.SetParent(parentT, false);
                        g = new GrassChunk { Go = go, Mesh = new Mesh { name = "Grass" }, Ver = -1 };
                        go.AddComponent<MeshFilter>().sharedMesh = g.Mesh;
                        var mr = go.AddComponent<MeshRenderer>();
                        mr.sharedMaterial = groundMat;
                        mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;   // 풀잎 그림자는 잔물결처럼 지저분해 보인다
                        grass[key] = g;
                    }
                    if (g.Ver != chunkVersion[key] && budget > 0) { BuildGrass(cx, cy, g.Mesh); g.Ver = chunkVersion[key]; budget--; }
                    g.Seen = grassFrame;
                    if (!g.Go.activeSelf) g.Go.SetActive(true);
                }
            }
            // 벗어난 구획은 숨기고, 너무 많이 쌓이면 오래된 것부터 버린다
            grassDrop.Clear();
            foreach (var kv in grass)
            {
                if (kv.Value.Seen == grassFrame) continue;
                if (kv.Value.Go.activeSelf) kv.Value.Go.SetActive(false);
                if (grassFrame - kv.Value.Seen > 600) grassDrop.Add(kv.Key);
            }
            foreach (int k in grassDrop) { Object.Destroy(grass[k].Mesh); Object.Destroy(grass[k].Go); grass.Remove(k); }
        }

        void BuildGrass(int cx, int cy, Mesh mesh)
        {
            gb.Clear();
            int x0 = cx * C, y0 = cy * C;
            int nx = Mathf.Min(C, t.W - x0), ny = Mathf.Min(C, t.H - y0);
            float s = SimTerrain.Cell;
            for (int y = 0; y < ny; y++)
            for (int x = 0; x < nx; x++)
            {
                int gx = x0 + x, gy = y0 + y, i = gy * t.W + gx;
                Mat m = (Mat)t.Material[i];
                int n = m == Mat.Grass ? 7 : (m == Mat.Forest ? 3 : (m == Mat.Marsh ? 2 : 0));
                if (n == 0 || t.Fire[i] > 0 || t.Crater[i] > 0 || t.Trench[i] > 0) continue;
                {
                    float tn = TrenchNear(gx, gy);   // 참호 둘레는 풀이 밟혀 성기다
                    if (tn > 0.6f) continue;
                    if (tn > 0f) n = Mathf.Max(1, Mathf.RoundToInt(n * (1f - tn)));
                }
                // 밭: 갈아엎은 밭과 줄 작물엔 풀이 없고, 밀밭엔 금빛 이삭이 빽빽하고, 묵정밭 풀은 누렇고 짧다
                int fk = 0; float fScale = 1f; Color fCol = default;
                if (m == Mat.Grass && FieldGate(gx + 1, gy + 1) > 0.5f)
                {
                    fk = FieldAt((gx + 0.5f) * s, (gy + 0.5f) * s, out float fe, out float fsd);
                    if (fe < 2.0f) fk = 0;
                    if (fk == 2 || fk == 4) continue;
                    if (fk == 1) { n = 10; fScale = 1.45f; fCol = Color.Lerp(new Color(0.80f, 0.64f, 0.30f), new Color(0.74f, 0.66f, 0.36f), Hash(gx, gy)); fCol = Color.Lerp(fCol, new Color(0.62f, 0.64f, 0.30f), Mathf.SmoothStep(0f, 1f, (fsd - 0.55f) / 0.30f)); }
                    if (fk == 3) fScale = 0.85f;
                }
                float h00 = CornerHeight(gx, gy), h10 = CornerHeight(gx + 1, gy), h01 = CornerHeight(gx, gy + 1), h11 = CornerHeight(gx + 1, gy + 1);
                // 칸의 네 모서리 땅 정보를 한 번만 구해 두고 다발마다 가까운 모서리 것을 쓴다
                for (int q = 0; q < 4; q++) cellL[q] = CornerLayers(gx + (q & 1), gy + (q >> 1));
                for (int k = 0; k < n; k++)
                {
                    float fx = Hash(gx * 13 + k * 7, gy * 17 + k * 3), fz = Hash(gx * 5 + k * 11 + 1, gy * 9 + k * 5 + 2);
                    var L = cellL[(fx > 0.5f ? 1 : 0) + (fz > 0.5f ? 2 : 0)];
                    if (L.BareW > 0.46f || L.Dry < 0.98f) continue;
                    // 길섶(맨흙에 가까운 풀): 듬성듬성하고 키가 작으며 먼지 앉아 누렇게 바랬다
                    float edgeK = Mathf.InverseLerp(0.22f, 0.46f, L.BareW);
                    if (edgeK > 0f && Hash(gx * 3 + k * 5, gy * 11 + k) < edgeK * 0.55f) continue;
                    float hy = Mathf.Lerp(Mathf.Lerp(h00, h10, fx), Mathf.Lerp(h01, h11, fx), fz);
                    Color tv = fk == 1 ? fCol : (fk == 3 ? Color.Lerp(L.Veg, new Color(0.66f, 0.62f, 0.36f), 0.6f) : L.Veg);
                    if (edgeK > 0f) tv = Color.Lerp(tv, new Color(tv.r * 1.12f + 0.04f, tv.g * 1.0f + 0.02f, tv.b * 0.62f, 1f), edgeK * 0.6f);
                    Tuft(new Vector3((gx + fx) * s, hy, (gy + fz) * s), tv, gx * 31 + gy * 7 + k, (m == Mat.Grass ? 1f : 0.8f) * fScale * (1f - 0.25f * edgeK));
                }
                // 길가 잡초: 길에 닿은 풀밭 칸엔 키 큰 마른 풀대가 길 쪽으로 한두 포기 웃자랐다
                if (m == Mat.Grass && fk == 0)
                {
                    int rx = IsMat(gx - 1, gy, Mat.Road) ? -1 : IsMat(gx + 1, gy, Mat.Road) ? 1 : 0;
                    int ry = IsMat(gx, gy - 1, Mat.Road) ? -1 : IsMat(gx, gy + 1, Mat.Road) ? 1 : 0;
                    if (rx != 0 || ry != 0)
                    {
                        int nw = 1 + (int)(Hash(gx * 5 + 2, gy * 7 + 9) * 2.4f);
                        for (int k = 0; k < nw; k++)
                        {
                            float fx = rx < 0 ? 0.10f + 0.25f * Hash(gx + k * 13, gy + 41) : rx > 0 ? 0.65f + 0.25f * Hash(gx + k * 13, gy + 41) : 0.1f + 0.8f * Hash(gx + k * 13, gy + 41);
                            float fz = ry < 0 ? 0.10f + 0.25f * Hash(gx + 57, gy + k * 17) : ry > 0 ? 0.65f + 0.25f * Hash(gx + 57, gy + k * 17) : 0.1f + 0.8f * Hash(gx + 57, gy + k * 17);
                            float hy = Mathf.Lerp(Mathf.Lerp(h00, h10, fx), Mathf.Lerp(h01, h11, fx), fz);
                            float dk = Hash(gx * 9 + k, gy * 3 + 77);
                            Color wc = Color.Lerp(new Color(0.62f, 0.56f, 0.30f), new Color(0.44f, 0.48f, 0.22f), dk);
                            Tuft(new Vector3((gx + fx) * s, hy, (gy + fz) * s), wc, gx * 17 + gy * 29 + k * 3, 1.55f + 0.35f * dk);
                        }
                    }
                }
                if (m == Mat.Forest) ForestFloor(gx, gy, h00, h10, h01, h11);
                else if (m == Mat.Grass && fk == 0 && cellL[0].BareW < 0.3f) Wildflowers(gx, gy, h00, h10, h01, h11);
            }
            gb.Apply(mesh);
        }

        // ── 가까운 잔 장식 ───────────────────────────────────────────────────
        // 풀과 같은 층(카메라 둘레 구획에만 만든다)이라 맵 전체 정점 수를 늘리지 않고 가까이서만 촘촘하다.
        // 둘레 가장자리에서는 풀처럼 땅으로 줄어든다.

        static float Bilerp(float h00, float h10, float h01, float h11, float fx, float fz)
        {
            return Mathf.Lerp(Mathf.Lerp(h00, h10, fx), Mathf.Lerp(h01, h11, fx), fz);
        }

        /// <summary>gb 에 넣은 세 점으로 위를 보는 삼각형.</summary>
        void GTriUp(int i0, int i1, int i2)
        {
            if (Vector3.Cross(gb.Verts[i1] - gb.Verts[i0], gb.Verts[i2] - gb.Verts[i0]).y >= 0f) { gb.Tris.Add(i0); gb.Tris.Add(i1); gb.Tris.Add(i2); }
            else { gb.Tris.Add(i0); gb.Tris.Add(i2); gb.Tris.Add(i1); }
        }

        /// <summary>풀 층의 정적인 점 하나(낙엽·잔가지): 흔들리지 않고(UV1.y 0) 뿌리 그늘도 없다(UV1.z 1).</summary>
        void GFlat(Vector3 v, Vector3 n, Color32 c, Vector3 root)
        {
            gb.Verts.Add(v); gb.Normals.Add(n); gb.Colors.Add(c);
            gb.Uv0.Add(new Vector4(root.x, root.y, root.z, 0f));
            gb.Uv1.Add(new Vector4(-1f, 0f, 1f, 0f));
        }

        static readonly Color[] LitterCols =
        {
            new Color(0.38f, 0.25f, 0.12f), new Color(0.58f, 0.42f, 0.17f), new Color(0.22f, 0.15f, 0.08f),
            new Color(0.52f, 0.24f, 0.10f), new Color(0.44f, 0.40f, 0.19f), new Color(0.66f, 0.52f, 0.24f),
        };

        /// <summary>
        /// 숲 바닥: 고사리 덤불, 흩어진 낙엽(갈색·황토·녹슨 빨강), 떨어진 잔가지.
        /// 나무가 선 칸(3x3 묶음 가운데)엔 고사리를 두지 않는다.
        /// </summary>
        void ForestFloor(int gx, int gy, float h00, float h10, float h01, float h11)
        {
            float s = SimTerrain.Cell;
            float r1 = Hash(gx * 7 + 3, gy * 5 + 1), r2 = Hash(gx * 3 + 11, gy * 13 + 7), r3 = Hash(gx + 101, gy + 57);
            if ((gx % 3 != 1 || gy % 3 != 1) && r2 > 0.60f)
            {
                float fx = 0.2f + 0.6f * r1, fz = 0.2f + 0.6f * r3;
                var keep = mb; mb = gb; swayFade = 1f;
                Fern(new Vector3((gx + fx) * s, Bilerp(h00, h10, h01, h11, fx, fz), (gy + fz) * s), 1.0f + 0.6f * r3, gx * 7 + gy * 13);
                mb = keep; swayFade = 0f;
            }
            // 낙엽: 큰 얼룩마다 많고 적다
            float drift = Mathf.PerlinNoise(gx * 0.21f + 5.1f, gy * 0.21f + 2.7f);
            int leaves = 5 + (int)(drift * 12f);
            for (int k = 0; k < leaves; k++)
            {
                int sd = gx * 131 + gy * 71 + k * 17;
                float fx = Hash(sd, 1), fz = Hash(sd, 2);
                var c = new Vector3((gx + fx) * s, Bilerp(h00, h10, h01, h11, fx, fz) + 0.02f + 0.01f * Hash(sd, 3), (gy + fz) * s);
                float a = Hash(sd, 4) * 6.283f;
                var d = new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a)); var sd2 = new Vector3(-d.z, 0f, d.x);
                float len = 0.18f + 0.13f * Hash(sd, 5), w = len * (0.36f + 0.16f * Hash(sd, 6));
                float curl = (Hash(sd, 7) - 0.3f) * 0.05f;   // 말린 잎은 가운데가 들린다
                Color lc = Color.Lerp(LitterCols[(int)(Hash(sd, 8) * LitterCols.Length) % LitterCols.Length], new Color(0.28f, 0.24f, 0.13f), 0.35f + 0.25f * Hash(sd, 11)) * (0.85f + 0.3f * Hash(sd, 9));   // 땅빛에 조금 묻혀 색종이처럼 튀지 않게
                Color32 c0 = lc.linear, c1 = (lc * 1.18f).linear;
                var n = (Vector3.up + d * (Hash(sd, 10) - 0.5f) * 0.6f).normalized;
                int vi = gb.Verts.Count;
                GFlat(c - d * len * 0.5f, n, c0, c);
                GFlat(c - sd2 * w * 0.5f + Vector3.up * curl, n, c1, c);
                GFlat(c + d * len * 0.5f, n, c0, c);
                GFlat(c + sd2 * w * 0.5f + Vector3.up * curl, n, c1, c);
                GTriUp(vi, vi + 1, vi + 2); GTriUp(vi, vi + 2, vi + 3);
            }
            // 잔가지: 가늘고 긴 막대에 곁가지 하나
            if (Hash(gx * 5 + 9, gy * 11 + 3) < 0.45f)
            {
                int sd = gx * 37 + gy * 91;
                float fx = Hash(sd, 1), fz = Hash(sd, 2);
                var c = new Vector3((gx + fx) * s, Bilerp(h00, h10, h01, h11, fx, fz) + 0.03f, (gy + fz) * s);
                float a = Hash(sd, 3) * 6.283f;
                var d = new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a)); var sd2 = new Vector3(-d.z, 0f, d.x);
                float len = 0.45f + 0.55f * Hash(sd, 4), w = 0.018f + 0.012f * Hash(sd, 5);
                Color32 tc = new Color(0.27f, 0.21f, 0.15f).linear, tl = new Color(0.40f, 0.33f, 0.24f).linear;
                var a0 = c - d * len * 0.5f; var a1 = c + d * len * 0.5f + Vector3.up * 0.02f;
                int vi = gb.Verts.Count;
                GFlat(a0 - sd2 * w, Vector3.up, tc, c); GFlat(a0 + sd2 * w, Vector3.up, tl, c);
                GFlat(a1 + sd2 * w * 0.6f, Vector3.up, tl, c); GFlat(a1 - sd2 * w * 0.6f, Vector3.up, tc, c);
                GTriUp(vi, vi + 1, vi + 2); GTriUp(vi, vi + 2, vi + 3);
                var b0 = c + d * len * 0.1f; var bd = (d + sd2 * (Hash(sd, 6) > 0.5f ? 0.9f : -0.9f)).normalized;
                int bi = gb.Verts.Count;
                GFlat(b0 - sd2 * w * 0.7f, Vector3.up, tc, c); GFlat(b0 + sd2 * w * 0.7f, Vector3.up, tl, c);
                GFlat(b0 + bd * len * 0.38f + Vector3.up * 0.03f, Vector3.up, tl, c);
                GTriUp(bi, bi + 1, bi + 2);
            }
        }

        /// <summary>
        /// 들꽃: 풀밭의 큰 얼룩마다 한 가지 꽃이 무리 지어 핀다(붉은 양귀비, 흰 데이지, 노란 미나리아재비, 보라 엉겅퀴).
        /// 꽃마다 가는 줄기 하나와 종류별 꽃잎(밑동 좁고 끝 둥근 잎을 컵 모양으로), 가운데 꽃술 원반. 몇 포기엔 작은 봉오리가 곁에 달린다. 줄기 끝과 함께 바람에 흔들린다.
        /// </summary>
        void Wildflowers(int gx, int gy, float h00, float h10, float h01, float h11)
        {
            float patch = Mathf.PerlinNoise(gx * 0.085f + 11.3f, gy * 0.085f + 4.1f) * 0.75f + Mathf.PerlinNoise(gx * 0.31f + 2.2f, gy * 0.31f + 8.8f) * 0.25f;
            if (patch < 0.52f) return;
            int count = Mathf.Min(9, 1 + (int)((patch - 0.52f) * 34f));
            float sp = Mathf.PerlinNoise(gx * 0.035f + 31.7f, gy * 0.035f + 17.2f);
            int kind = sp < 0.38f ? 0 : sp < 0.55f ? 1 : sp < 0.68f ? 2 : 3;
            Color petal = kind == 0 ? new Color(0.78f, 0.10f, 0.06f) : kind == 1 ? new Color(0.93f, 0.91f, 0.84f) : kind == 2 ? new Color(0.94f, 0.78f, 0.16f) : new Color(0.52f, 0.32f, 0.66f);
            Color mid = kind == 0 ? new Color(0.10f, 0.07f, 0.06f) : kind == 1 ? new Color(0.95f, 0.75f, 0.15f) : kind == 2 ? new Color(0.80f, 0.58f, 0.10f) : new Color(0.36f, 0.20f, 0.46f);
            Color32 stemC = new Color(0.26f, 0.38f, 0.14f).linear;
            float s = SimTerrain.Cell;
            for (int k = 0; k < count; k++)
            {
                int sd = gx * 197 + gy * 53 + k * 29;
                float fx = Hash(sd, 1), fz = Hash(sd, 2);
                var root = new Vector3((gx + fx) * s, Bilerp(h00, h10, h01, h11, fx, fz), (gy + fz) * s);
                float h = 0.30f + 0.22f * Hash(sd, 3);
                float la = Hash(sd, 4) * 6.283f;
                var lean = new Vector3(Mathf.Cos(la), 0f, Mathf.Sin(la)) * h * 0.18f;
                var head = root + lean + Vector3.up * h;
                var rv = new Vector4(root.x, root.y, root.z, 0f);
                // 줄기
                var side = Vector3.Cross(head - root, ToCam).normalized * 0.014f;
                int vi = gb.Verts.Count;
                gb.Verts.Add(root - side); gb.Verts.Add(root + side); gb.Verts.Add(head);
                var sn = (Vector3.up + ToCam * 0.4f).normalized;
                for (int q = 0; q < 3; q++) { gb.Normals.Add(sn); gb.Colors.Add(stemC); gb.Uv0.Add(rv); }
                gb.Uv1.Add(new Vector4(-1f, 0f, 0f, 0f)); gb.Uv1.Add(new Vector4(-1f, 0f, 0f, 0f)); gb.Uv1.Add(new Vector4(-1f, h, 0f, 0f));
                if (Vector3.Dot(Vector3.Cross(gb.Verts[vi + 1] - gb.Verts[vi], head - gb.Verts[vi]), ToCam) >= 0f) { gb.Tris.Add(vi); gb.Tris.Add(vi + 1); gb.Tris.Add(vi + 2); }
                else { gb.Tris.Add(vi); gb.Tris.Add(vi + 2); gb.Tris.Add(vi + 1); }
                // 꽃: 종류마다 꽃잎 수·모양·오목함이 다르다(양귀비 넓은 넉 장 컵, 데이지 가는 열 장, 미나리아재비 둥근 다섯 장 컵, 엉겅퀴 솔)
                float r = (kind == 3 ? 0.070f : kind == 1 ? 0.085f : kind == 2 ? 0.078f : 0.095f) + 0.030f * Hash(sd, 5);   // 위에서 내려다보는 거리라 실제보다 조금 크게
                float open = Hash(sd, 8);
                if (open < 0.16f) r *= 0.55f;   // 덜 핀 봉오리
                var nrm = (Vector3.up * 0.8f + ToCam * 0.5f + lean.normalized * 0.2f).normalized;
                Color pc = petal * (0.86f + 0.24f * Hash(sd, 6));
                FlowerHead(head, nrm, r, kind, pc, mid, Hash(sd, 7) * 6.283f, open < 0.16f ? 1.6f : 1f, rv, h);
                // 몇 포기는 옆에 짧은 줄기로 작은 봉오리가 하나 더 달린다
                if (Hash(sd, 9) < 0.30f)
                {
                    var bh = root + new Vector3(Mathf.Cos(la + 2.2f), 0f, Mathf.Sin(la + 2.2f)) * h * 0.22f + Vector3.up * h * 0.62f;
                    var bside = Vector3.Cross(bh - root, ToCam).normalized * 0.010f;
                    int bi = gb.Verts.Count;
                    gb.Verts.Add(root - bside); gb.Verts.Add(root + bside); gb.Verts.Add(bh);
                    for (int q = 0; q < 3; q++) { gb.Normals.Add(sn); gb.Colors.Add(stemC); gb.Uv0.Add(rv); }
                    gb.Uv1.Add(new Vector4(-1f, 0f, 0f, 0f)); gb.Uv1.Add(new Vector4(-1f, 0f, 0f, 0f)); gb.Uv1.Add(new Vector4(-1f, h * 0.62f, 0f, 0f));
                    if (Vector3.Dot(Vector3.Cross(gb.Verts[bi + 1] - gb.Verts[bi], bh - gb.Verts[bi]), ToCam) >= 0f) { gb.Tris.Add(bi); gb.Tris.Add(bi + 1); gb.Tris.Add(bi + 2); }
                    else { gb.Tris.Add(bi); gb.Tris.Add(bi + 2); gb.Tris.Add(bi + 1); }
                    FlowerHead(bh, nrm, r * 0.45f, kind, Color.Lerp(pc, new Color(0.30f, 0.42f, 0.16f), 0.45f), new Color(0.26f, 0.38f, 0.14f), Hash(sd, 10) * 6.283f, 1.8f, rv, h * 0.62f);
                }
            }
        }

        /// <summary>
        /// 꽃송이 하나: 꽃잎마다 밑동이 좁고 끝이 둥근 여섯 점 잎을 부채꼴로 붙이고, 끝을 법선 쪽으로 들어 오목한 컵을 만든다.
        /// 꽃잎 밑동은 짙고 끝은 밝다. 가운데엔 살짝 솟은 꽃술 원반. cupMul 이 크면 오므린 봉오리.
        /// </summary>
        void FlowerHead(Vector3 head, Vector3 nrm, float r, int kind, Color pc, Color mid, float rot, float cupMul, Vector4 rv, float h)
        {
            int petals = kind == 0 ? 4 : kind == 1 ? 10 : kind == 2 ? 5 : 9;
            float w = kind == 0 ? 0.62f : kind == 1 ? 0.15f : kind == 2 ? 0.42f : 0.10f;   // 꽃잎 반폭(반지름 비)
            float cup = (kind == 0 ? 0.28f : kind == 1 ? 0.04f : kind == 2 ? 0.42f : 0.85f) * cupMul;
            float cen = kind == 1 ? 0.30f : kind == 3 ? 0.42f : 0.20f;
            var u = Vector3.Cross(nrm, Vector3.right).normalized; var v = Vector3.Cross(nrm, u);
            var uv1 = new Vector4(-1f, h, 0f, 0f);
            Color32 baseC = Color.Lerp(pc, mid, kind == 0 ? 0.70f : 0.30f).linear;
            Color32 bodyC = pc.linear;
            Color32 tipC = Color.Lerp(pc, Color.white, kind == 1 ? 0.10f : 0.06f).linear;
            for (int q = 0; q < petals; q++)
            {
                float ang = rot + q * 6.2832f / petals;
                var d = u * Mathf.Cos(ang) + v * Mathf.Sin(ang);
                var pp = Vector3.Cross(nrm, d);
                float pr = r * (kind == 3 ? 1f : 0.90f + 0.20f * Mathf.Abs(Mathf.Sin(ang * 3.7f + rot)));
                float ww = pr * w;
                var p0 = head + d * pr * 0.10f;
                var p1 = head + d * pr * 0.52f + pp * ww + nrm * pr * cup * 0.45f;
                var p2 = head + d * pr * 0.90f + pp * ww * 0.60f + nrm * pr * cup;
                var p3 = head + d * pr + nrm * pr * cup * 1.05f;
                var p4 = head + d * pr * 0.90f - pp * ww * 0.60f + nrm * pr * cup;
                var p5 = head + d * pr * 0.52f - pp * ww + nrm * pr * cup * 0.45f;
                var pn = (nrm - d * cup * 0.6f).normalized;   // 컵 안쪽을 보는 면이라 가운데 쪽으로 기운다
                int vi = gb.Verts.Count;
                gb.Verts.Add(p0); gb.Verts.Add(p1); gb.Verts.Add(p2); gb.Verts.Add(p3); gb.Verts.Add(p4); gb.Verts.Add(p5);
                gb.Colors.Add(baseC); gb.Colors.Add(bodyC); gb.Colors.Add(tipC); gb.Colors.Add(tipC); gb.Colors.Add(tipC); gb.Colors.Add(bodyC);
                for (int k = 0; k < 6; k++) { gb.Normals.Add(pn); gb.Uv0.Add(rv); gb.Uv1.Add(uv1); }
                for (int k = 1; k < 5; k++) FlowerTri(vi, vi + k, vi + k + 1, nrm);
            }
            // 꽃술 원반(데이지·미나리아재비는 노랗게, 양귀비는 검게, 엉겅퀴는 짙은 보라 솔)
            float cr = r * cen;
            int ci = gb.Verts.Count;
            Color32 mc = mid.linear, mrim = Color.Lerp(mid, pc, 0.25f).linear;
            gb.Verts.Add(head + nrm * (r * 0.10f + r * cup * (kind == 3 ? 0.9f : 0.25f))); gb.Normals.Add(nrm); gb.Colors.Add(mc); gb.Uv0.Add(rv); gb.Uv1.Add(uv1);
            for (int q = 0; q < 6; q++)
            {
                float ang = rot * 1.3f + q * 1.0472f;
                gb.Verts.Add(head + (u * Mathf.Cos(ang) + v * Mathf.Sin(ang)) * cr + nrm * r * (0.03f + cup * (kind == 3 ? 0.7f : 0.15f)));
                gb.Normals.Add(nrm); gb.Colors.Add(mrim); gb.Uv0.Add(rv); gb.Uv1.Add(uv1);
            }
            for (int q = 0; q < 6; q++) FlowerTri(ci, ci + 1 + q, ci + 1 + (q + 1) % 6, nrm);
        }

        void FlowerTri(int a, int b, int c, Vector3 n)
        {
            if (Vector3.Dot(Vector3.Cross(gb.Verts[b] - gb.Verts[a], gb.Verts[c] - gb.Verts[a]), n) >= 0f) { gb.Tris.Add(a); gb.Tris.Add(b); gb.Tris.Add(c); }
            else { gb.Tris.Add(a); gb.Tris.Add(c); gb.Tris.Add(b); }
        }

        static readonly Vector3 ToCam = new Vector3(0f, 0.9f, -0.44f);   // 고정 사선 카메라 쪽

        /// <summary>
        /// 풀 한 포기: 가늘고 휘어진 풀잎 일고여덟 장. 잎은 두 마디(뿌리·허리·끝)로 휘며 끝으로 갈수록 가늘어진다.
        /// 뿌리는 땅색에 가깝게 짙고(포기 안쪽 그늘), 허리는 풀빛, 끝은 볕을 받아 밝고 조금 누렇다.
        /// UV1.y 는 잎의 각 점 높이(바람에 휘는 정도와 셰이더의 뿌리 그늘에 쓴다).
        /// </summary>
        void Tuft(Vector3 root, Color veg, int seed, float scale)
        {
            int blades = 6 + (int)(Hash(seed, 3) * 4f);
            // 풀밭마다 키가 다르다: 큰 얼룩 단위로 웃자란 곳과 짧게 뜯긴 곳
            float meadow = Mathf.PerlinNoise(root.x * 0.06f + 3.7f, root.z * 0.06f + 1.3f);
            scale *= 0.65f + 0.75f * meadow;
            // 포기마다 색이 조금씩 다르다(누런 포기, 푸른 포기)
            float tint = Hash(seed, 19);
            veg = Color.Lerp(veg, new Color(veg.r * 1.12f, veg.g * 1.02f, veg.b * 0.78f), tint * 0.8f);
            Color baseC = veg * 0.60f, dry = new Color(0.86f, 0.82f, 0.50f);
            baseC.a = 1f;
            float spread = 0.16f + 0.10f * Hash(seed, 29);
            for (int b = 0; b < blades; b++)
            {
                float r1 = Hash(seed * 7 + b, 11), r2 = Hash(seed * 3 + b * 5, 23), r3 = Hash(seed + b * 13, 37), r4 = Hash(seed * 11 + b, b + 41);
                float yaw = (r1 - 0.5f) * 2.4f;                            // 카메라 쪽(-z)을 중심으로 ±70도
                var side = new Vector3(Mathf.Cos(yaw), 0f, Mathf.Sin(yaw));
                float h = (0.26f + 0.40f * r2) * scale, w = (0.020f + 0.016f * r3) * Mathf.Sqrt(scale);
                float la = r4 * Mathf.PI * 2f;
                var dirOut = new Vector3(Mathf.Cos(la), 0f, Mathf.Sin(la));
                var off = dirOut * spread * Mathf.Sqrt(r3);
                // 바깥 잎일수록 더 눕는다(포기가 부채처럼 벌어진다)
                var lean = dirOut * h * (0.18f + 0.45f * r1 * (0.4f + Mathf.Sqrt(r3)));
                Vector3 bp = root + off;
                Vector3 a = bp - side * w, c0 = bp + side * w;
                Vector3 mid = bp + lean * 0.30f + Vector3.up * h * 0.55f;
                Vector3 m0 = mid - side * w * 0.72f, m1 = mid + side * w * 0.72f;
                Vector3 tip = bp + lean + Vector3.up * h * (0.92f - 0.25f * r1 * r1);
                Color tipC = Color.Lerp(veg * (1.18f + 0.30f * r2), dry, r3 * r3 * 0.45f + meadow * 0.15f); tipC.a = 1f;
                Color midC = Color.Lerp(baseC, tipC, 0.55f) * 1.02f; midC.a = 1f;
                var geo = Vector3.Cross(c0 - a, tip - a);
                if (Vector3.Dot(geo, ToCam) < 0) { var tmp = a; a = c0; c0 = tmp; tmp = m0; m0 = m1; m1 = tmp; geo = -geo; }
                // 법선은 위로 기울여 땅처럼 해를 받게 한다(얇은 잎이 뒷면에서 시커멓게 보이지 않게)
                var nrm = (geo.normalized * 0.35f + Vector3.up).normalized;
                var nTip = (geo.normalized * 0.20f + Vector3.up + lean.normalized * 0.25f).normalized;
                int vi = gb.Verts.Count;
                gb.Verts.Add(a); gb.Verts.Add(c0); gb.Verts.Add(m0); gb.Verts.Add(m1); gb.Verts.Add(tip);
                gb.Normals.Add(nrm); gb.Normals.Add(nrm); gb.Normals.Add(nrm); gb.Normals.Add(nrm); gb.Normals.Add(nTip);
                gb.Colors.Add(baseC.linear); gb.Colors.Add(baseC.linear); gb.Colors.Add(midC.linear); gb.Colors.Add(midC.linear); gb.Colors.Add(tipC.linear);
                var rv = new Vector4(root.x, root.y, root.z, 0f);
                for (int q = 0; q < 5; q++) gb.Uv0.Add(rv);
                float hm = mid.y - root.y, ht = tip.y - root.y;
                gb.Uv1.Add(new Vector4(-1f, 0f, 0f, 0f)); gb.Uv1.Add(new Vector4(-1f, 0f, 0f, 0f));
                gb.Uv1.Add(new Vector4(-1f, hm * 0.6f, 0f, 0f)); gb.Uv1.Add(new Vector4(-1f, hm * 0.6f, 0f, 0f));
                gb.Uv1.Add(new Vector4(-1f, ht, 0f, 0f));
                gb.Tris.Add(vi); gb.Tris.Add(vi + 1); gb.Tris.Add(vi + 3);
                gb.Tris.Add(vi); gb.Tris.Add(vi + 3); gb.Tris.Add(vi + 2);
                gb.Tris.Add(vi + 2); gb.Tris.Add(vi + 3); gb.Tris.Add(vi + 4);
            }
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
            else if (t.Crater[i] > 0) h -= Mathf.Min(t.Crater[i], 14) * 0.07f;   // 포탄 구덩이는 실제로 파인다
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
                Mat m = (Mat)t.Material[i];
                // 다리 칸의 땅은 강물 높이(다리 바닥은 BridgeCell 이 따로 짓는다)
                float h = m == Mat.Bridge ? 1.5f : CellHeight(i);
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
            public float Crater;         // 포탄 구덩이 깊이 0..1(네 칸 평균)
            public float Fire;           // 불타는 칸 비율 0..1
        }

        static readonly Color SandBed = new Color(0.66f, 0.58f, 0.40f);
        static readonly Color CraterSoil = new Color(0.33f, 0.26f, 0.19f);
        static readonly Color TrenchSoil = new Color(0.35f, 0.27f, 0.19f);
        static readonly Color SpoilSoil = new Color(0.29f, 0.26f, 0.21f);   // 참호에서 퍼 올려 둘레에 흩은 흙(밟혀 풀이 죽었다)

        /// <summary>참호와 얼마나 가까운가: 바로 옆 칸 1, 두 칸 떨어지면 0.3 남짓, 그 너머 0. 참호 칸 자신은 0.</summary>
        float TrenchNear(int x, int y)
        {
            if (TrenchAt(x, y)) return 0f;
            float best = 0f;
            for (int dy = -2; dy <= 2; dy++)
            for (int dx = -2; dx <= 2; dx++)
            {
                if ((dx | dy) == 0 || !TrenchAt(x + dx, y + dy)) continue;
                float d = Mathf.Sqrt(dx * dx + dy * dy);
                best = Mathf.Max(best, 1f - (d - 1f) / 1.85f);
            }
            return Mathf.Clamp01(best);
        }
        static readonly Color CraterSoot = new Color(0.16f, 0.13f, 0.11f);
        static readonly Color SnowCol = new Color(0.86f, 0.88f, 0.90f);
        static readonly Color FireCol = new Color(0.15f, 0.12f, 0.10f);   // 불타는 땅: 숯처럼 검고 셰이더가 잉걸불을 그린다

        // 셰이더의 SlHash 와 같은 계산(밭 배치를 셰이더와 맞추려고)
        static float SlHash(float px, float py)
        {
            px *= 0.1031f; px -= Mathf.Floor(px); py *= 0.1030f; py -= Mathf.Floor(py);
            float d = px * (py + 33.33f) + py * (px + 33.33f);
            px += d; py += d;
            float v = (px + py) * px;
            return v - Mathf.Floor(v);
        }

        /// <summary>셰이더 SlFieldAt 과 같은 밭 배치. kind 0 풀밭, 1 밀밭, 2 갈아엎은 밭, 3 묵정밭, 4 줄 작물. edge = 밭 가장자리까지 m.</summary>
        public static int FieldAt(float x, float z, out float edge, out float seed)
        {
            const float ca = 0.94604f, sa = 0.32404f;
            float qx = ca * x + sa * z, qy = -sa * x + ca * z;
            float j = Mathf.Floor(qy / 36f);
            qx += SlHash(j, 7f) * 48f;
            float i = Mathf.Floor(qx / 48f);
            float lx = qx - i * 48f, ly = qy - j * 36f;
            float h = SlHash(i + 3.1f, j + 5.7f);
            edge = Mathf.Min(Mathf.Min(lx, 48f - lx), Mathf.Min(ly, 36f - ly));
            seed = SlHash(i + 1.7f, j + 9.2f);
            return h < 0.40f ? 0 : (h < 0.55f ? 1 : (h < 0.70f ? 2 : (h < 0.84f ? 3 : 4)));
        }

        // 밭으로 써도 되는 풀밭인지(0..1): 꼭짓점 둘레 8x8 칸 가운데 맨 풀밭(다니던 자국·구덩이·참호·불 없는)의 비율로 정한다.
        // 넓게 세어 부드럽게 바뀌므로 밭 가장자리가 칸 계단 모양이 아니라 둥글게 잦아든다. 눈 덮인 철에는 고랑만 희미하게 비친다.
        float FieldGate(int vx, int vy, bool raw = false)
        {
            int ok = 0, n = 0;
            for (int dy = -4; dy <= 3; dy++)
            for (int dx = -4; dx <= 3; dx++)
            {
                int x = vx + dx, y = vy + dy;
                n++;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                int i = y * t.W + x;
                if ((Mat)t.Material[i] != Mat.Grass || t.Wear[i] > 20 || t.Crater[i] > 0 || t.Trench[i] > 0 || t.Fire[i] > 0) continue;
                ok++;
            }
            float f = Mathf.Clamp01((ok / (float)n - 0.72f) / 0.22f);
            f = f * f * (3f - 2f * f);
            return Snow && !raw ? f * 0.3f : f;   // raw: 울타리·산울타리는 눈 속에도 그대로 선다
        }

        /// <summary>
        /// 이 칸에서 가장 가까운 밭 경계. 경계마다 한쪽 칸들만 true 를 돌려 같은 울타리를 두 번 세우지 않는다.
        /// on = 경계 위 점, dir = 경계 방향, key = 경계 토막마다 다른 씨앗(산울타리·나무 울타리·없음을 정한다).
        /// </summary>
        static bool FieldBoundary(float x, float z, float maxD, out Vector3 on, out Vector3 dir, out float key)
        {
            const float ca = 0.94604f, sa = 0.32404f;
            float qx0 = ca * x + sa * z, qy = -sa * x + ca * z;
            float j = Mathf.Floor(qy / 36f);
            float off = SlHash(j, 7f) * 48f;
            float qx = qx0 + off;
            float i = Mathf.Floor(qx / 48f);
            float lx = qx - i * 48f, ly = qy - j * 36f;
            on = dir = Vector3.zero; key = 0f;
            float bx, by;
            if (Mathf.Min(lx, 48f - lx) < Mathf.Min(ly, 36f - ly))
            {
                // 세로 경계(q.x 가 일정): 경계 왼쪽 칸만 세운다
                if (lx < 24f || 48f - lx >= maxD) return false;
                bx = (i + 1f) * 48f - off; by = qy;
                dir = new Vector3(-sa, 0f, ca);
                key = SlHash(i + 1.5f, j + 13.3f);
            }
            else
            {
                // 가로 경계: 위아래 띠가 엇갈려 있어 24m 토막마다 따로 정한다
                if (ly < 18f || 36f - ly >= maxD) return false;
                bx = qx0; by = (j + 1f) * 36f;
                dir = new Vector3(ca, 0f, sa);
                key = SlHash(Mathf.Floor(qx0 / 24f) + 0.5f, j + 41.7f);
            }
            on = new Vector3(ca * bx - sa * by, 0f, sa * bx + ca * by);
            return true;
        }

        static readonly Color HayCol = new Color(0.74f, 0.64f, 0.40f);

        // 밭 둘레: 산울타리(덤불이 줄지어 이어지고 가끔 큰 나무), 기둥과 가로대 둘인 목장 울타리, 묵정밭엔 둥근 건초더미
        void FieldEdgeProps(int gx, int gy)
        {
            if (FieldGate(gx + 1, gy + 1, true) < 0.5f) return;
            float s = SimTerrain.Cell;
            float cxw = (gx + 0.5f) * s, czw = (gy + 0.5f) * s;
            int seed = gx * 131 + gy * 71;
            if (FieldBoundary(cxw, czw, s * 0.5f * (0.94604f + 0.32404f), out var on, out var dir, out float key))
            {
                var outN = new Vector3(dir.z, 0f, -dir.x);
                if (key < 0.42f)
                {
                    // 산울타리: 칸마다 덤불 둘을 경계를 따라 잇는다. 군데군데 끊긴 문 자리.
                    float along = Vector3.Dot(on, dir);
                    if (Mathf.Repeat(along + key * 97f, 60f) < 4f) return;
                    for (int k = 0; k < 3; k++)
                    {
                        var p = on + dir * ((k - 1f) * 0.72f + (Hash(seed, 3 + k) - 0.5f) * 0.4f) + outN * ((Hash(seed, 5 + k) - 0.5f) * 0.5f);
                        p.y = GroundAt(p.x, p.z) - 0.05f;
                        float sz = 1.05f + 0.50f * Hash(seed, 7 + k) + 0.25f * key;
                        Bush(p, sz, gx + k * 3, gy);
                    }
                    if (Hash(seed, 9) < 0.07f)
                    {
                        var tp = on + outN * 0.3f; tp.y = GroundAt(tp.x, tp.z) - 0.1f;
                        Tree(tp, Hash(seed, 10), Hash(seed, 11), Hash(seed, 12), gx, gy);
                    }
                }
                else if (key < 0.68f)
                {
                    // 목장 울타리: 2m 마다 기둥, 거친 가로대 둘. 군데군데 가로대가 빠지거나 처졌다.
                    if (Hash(seed, 13) < 0.08f) return;
                    Color wood = new Color(0.44f, 0.36f, 0.27f), grey = new Color(0.55f, 0.52f, 0.47f), dark = new Color(0.26f, 0.21f, 0.15f);
                    var a = on - dir * 1.05f; a.y = GroundAt(a.x, a.z);
                    var b = on + dir * 1.05f; b.y = GroundAt(b.x, b.z);
                    float lean = (Hash(seed, 14) - 0.5f) * 0.12f;
                    int fv = mb.Verts.Count;
                    mb.Tube(a, a + Vector3.up * 1.20f + outN * lean, 0.10f, 0.085f, 5, dark.linear, Tone(grey, 0.9f).linear);
                    TagWood(fv, a.y, Vector3.zero);
                    for (int k = 0; k < 2; k++)
                    {
                        if (Hash(seed, 15 + k) < 0.10f) continue;
                        float y0 = 0.45f + 0.42f * k, sag = Hash(seed, 17 + k) < 0.12f ? -0.30f : 0f;
                        var ra = a + Vector3.up * y0 + outN * (lean * y0 / 1.15f);
                        var rb = b + Vector3.up * (y0 + sag);
                        Color rc = Tone(Color.Lerp(wood, grey, Hash(seed, 19 + k)), 0.85f + 0.2f * k);
                        int rv1 = mb.Verts.Count;
                        mb.Tube(ra, rb, 0.065f, 0.06f, 5, rc.linear, Tone(rc, 0.85f).linear, false);
                        TagWood(rv1, a.y, dir);
                    }
                    // 기둥 밑 웃자란 풀
                    var gp = a + outN * 0.1f;
                    Color gTop = new Color(0.40f, 0.50f, 0.20f), gBot = new Color(0.20f, 0.26f, 0.10f);
                    if (Snow) { gTop = Color.Lerp(gTop, SnowCol, 0.80f); gBot = Color.Lerp(new Color(0.42f, 0.38f, 0.30f), SnowCol, 0.35f); }   // 겨울: 마른 풀이 눈에 묻힌다
                    mb.Blob(gp + Vector3.up * 0.12f, new Vector3(0.28f, 0.18f, 0.28f), 6, 3, gTop, gBot, seed, 0.35f);
                    // 겨울: 기둥 머리에 눈이 소복이 얹힌다
                    if (Snow) mb.Blob(a + Vector3.up * 1.22f + outN * lean, new Vector3(0.12f, 0.06f, 0.12f), 6, 3, SnowCol, Color.Lerp(SnowCol, new Color(0.62f, 0.66f, 0.74f), 0.4f), seed + 5, 0.25f);
                }
            }
            // 묵정밭 한가운데 둥근 건초더미(가끔 두셋이 모여 있다)
            int fk = FieldAt(cxw, czw, out float fe, out float fsd);
            if (fk == 3 && fe > 5f && Hash(seed, 21) < 0.008f)
            {
                int nb = 1 + (int)(Hash(seed, 22) * 2.6f);
                for (int k = 0; k < nb; k++)
                {
                    float ang = Hash(seed, 23 + k) * 6.283f;
                    var c = new Vector3(cxw + Mathf.Cos(ang) * k * 1.9f, 0f, czw + Mathf.Sin(ang) * k * 1.9f);
                    c.y = GroundAt(c.x, c.z);
                    float yaw = Hash(seed, 26 + k) * 6.283f;
                    var ax = new Vector3(Mathf.Cos(yaw), 0f, Mathf.Sin(yaw));
                    float r = 0.68f + 0.08f * Hash(seed, 29 + k);
                    Color hc = Tone(Color.Lerp(HayCol, new Color(0.62f, 0.56f, 0.38f), Hash(seed, 32 + k) * 0.7f), 0.92f + 0.16f * Hash(seed, 35 + k));
                    var mid = c + Vector3.up * r;
                    int hv = mb.Verts.Count;
                    mb.Tube(mid - ax * 0.62f, mid + ax * 0.62f, r, r, 16, hc.linear, Tone(hc, 0.92f).linear);
                    // 짚 결은 셰이더가 그린다(UV1.x = -7, UV0 = 가운데)
                    PadUv(hv);
                    for (int q = hv; q < mb.Verts.Count; q++) { mb.Uv0.Add(new Vector4(mid.x, mid.y, mid.z, 0f)); mb.Uv1.Add(new Vector4(-7f, c.y, ax.x, ax.z)); }
                    // 바닥에 흘린 짚: 가는 짚 가닥이 둘레에 흩어져 있다
                    for (int q = 0; q < 10; q++)
                    {
                        float qa = Hash(seed + k * 13 + q, 41) * 6.283f, qd = r * 0.7f + 0.9f * Hash(seed + k * 13 + q, 43);
                        var sp = mid + new Vector3(Mathf.Cos(qa), 0f, Mathf.Sin(qa)) * qd; sp.y = GroundAt(sp.x, sp.z) + 0.02f;
                        float sy = Hash(seed + k * 13 + q, 47) * 6.283f;
                        var sa = new Vector3(Mathf.Cos(sy), 0f, Mathf.Sin(sy));
                        mb.Box(sp, sa, Vector3.Cross(Vector3.up, sa), 0.16f + 0.10f * Hash(seed + q, 49), 0.012f, 0.015f, Tone(HayCol, 0.80f + 0.25f * Hash(seed + q, 51)).linear);
                    }
                }
            }
        }

        Layers CornerLayers(int vx, int vy)
        {
            Color veg = Color.black, bare = Color.black;
            float vegW = 0, bareW = 0, wet = 0, deep = 0, crater = 0, fire = 0; int n = 0, water = 0;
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
                    case Mat.Bridge: water++; deep += 1f; c = SandBed; break;   // 다리 밑은 강물
                    case Mat.Marsh: wet += 0.55f; break;
                }
                // 차가 자주 지나간 풀밭은 바퀴 자국이 드러난다
                if (isVeg && t.Wear[i] > 0) bw = Mathf.Max(bw, Mathf.Min(0.85f, t.Wear[i] / 90f));
                // 집 둘레 마당: 사람이 오가며 다져진 맨흙이 벽 밑에 띠처럼 드러난다
                if (isVeg && (IsBuilding(x - 1, y) || IsBuilding(x + 1, y) || IsBuilding(x, y - 1) || IsBuilding(x, y + 1))) bw = Mathf.Max(bw, 0.62f);
                Color bc = isVeg ? MatColor[(int)Mat.Dirt] : c;
                if (t.Crater[i] > 0)
                {
                    crater += Mathf.Min(1f, t.Crater[i] / 8f);
                    // 갓 파인 구덩이: 뒤집힌 흙, 깊을수록 그을음이 짙고 바닥에 물이 고인다
                    float k = Mathf.Min(1f, t.Crater[i] / 8f);
                    bw = Mathf.Max(bw, 0.55f + 0.45f * k);
                    bc = Color.Lerp(Color.Lerp(bc, CraterSoil, 0.5f + 0.5f * k), CraterSoot, 0.40f * k * k);
                    if (t.Crater[i] >= 10) wet += 0.8f;
                }
                if (t.Trench[i] > 0) { bw = 1f; bc = TrenchSoil; }
                else if (isVeg && t.Crater[i] == 0)
                {
                    // 참호 둘레: 퍼 올린 흙과 오가는 발길에 풀이 죽어 맨흙이 드러난다(칸마다 들쭉날쭉)
                    float tn = TrenchNear(x, y);
                    if (tn > 0f)
                    {
                        float k = tn * (0.70f + 0.30f * Hash(x * 7 + 3, y * 13 + 5));
                        bw = Mathf.Max(bw, 0.20f + 0.75f * k);
                        bc = Color.Lerp(bc, SpoilSoil, k);
                    }
                }
                if (Snow)
                {
                    if (isVeg) c = Color.Lerp(c, SnowCol, 0.72f);
                    if (mat == Mat.Dirt || mat == Mat.Road || mat == Mat.Building || isVeg) bc = Color.Lerp(bc, SnowCol, mat == Mat.Road ? 0.35f : 0.6f);
                }
                if (t.Fire[i] > 0) { c = FireCol; bc = FireCol; bw = 1f; fire += 1f; }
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
            L.Crater = crater / n;
            L.Fire = fire / n;
            float v = 0.95f + 0.10f * Hash(vx, vy);
            L.Veg = new Color(L.Veg.r * v, L.Veg.g * v, L.Veg.b * v, 1);
            return L;
        }

        // 도로 꼭짓점: (도로 중심선에서 가로 거리 m, 바퀴 자국 세기, 가로 방향 x, z). 도로가 아니면 0.
        // 가로 거리는 선분 하나 안에서 위치에 대해 직선이라 꼭짓점 사이를 보간해도 바퀴 자국이 곧게 이어진다.
        Vector4 RoadUv(int vx, int vy)
        {
            if (t.RoadSegs.Count < 2) return Vector4.zero;
            int road = 0, n = 0;
            for (int dy = -1; dy <= 0; dy++)
            for (int dx = -1; dx <= 0; dx++)
            {
                int x = vx + dx, y = vy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                n++;
                if (t.Material[y * t.W + x] == (byte)Mat.Road) road++;
            }
            if (road == 0 || n == 0) return Vector4.zero;
            float s = SimTerrain.Cell;
            var p = new Vec2(vx * s, vy * s);
            // 위쪽 절반은 아래쪽을 180도 돌린 복사본이므로 점을 돌려서 원래 선분으로 잰다
            bool flip = vy * 2 >= t.H;
            if (flip) p = new Vec2(t.W * s - p.X, t.H * s - p.Y);
            float best = 1e9f, across = 0, k = 0; Vec2 perp = new Vec2(0, 1);
            for (int j = 0; j + 1 < t.RoadSegs.Count; j += 2)
            {
                Vec2 a = t.RoadSegs[j], b = t.RoadSegs[j + 1], ab = b - a;
                float len = ab.Length; if (len < 0.01f) continue;
                Vec2 dir = ab * (1f / len);
                Vec2 ap = p - a;
                float along = ap.X * dir.X + ap.Y * dir.Y;
                float cr = dir.X * ap.Y - dir.Y * ap.X;
                float over = Mathf.Max(0f, Mathf.Max(-along, along - len));
                float d = Mathf.Sqrt(cr * cr + over * over);
                if (d >= best) continue;
                best = d; across = cr;
                k = 1f - Mathf.SmoothStep(0f, 3f, over);
                perp = new Vec2(-dir.Y, dir.X);
            }
            if (best > 8f) return Vector4.zero;
            // 돌린 쪽은 가로 방향도 뒤집히지만, 방향 대신 거리의 부호를 뒤집어 두면 가운데 줄을 가로지르는 도로에서도
            // 꼭짓점 사이 값이 매끄럽게 이어진다(방향을 뒤집으면 보간 중에 0 을 지나 무늬가 가늘게 찢어진다).
            if (flip) across = -across;
            return new Vector4(across, k * road / (float)n, perp.X, perp.Y);
        }

        static readonly Color BrPlankA = new Color(0.40f, 0.33f, 0.25f), BrPlankB = new Color(0.47f, 0.40f, 0.31f), BrGrey = new Color(0.48f, 0.46f, 0.42f);
        static readonly Color BrBeam = new Color(0.27f, 0.21f, 0.15f), BrPile = new Color(0.30f, 0.24f, 0.18f), BrPileWet = new Color(0.15f, 0.17f, 0.13f);
        static readonly Color BrRail = new Color(0.44f, 0.34f, 0.23f), BrFoam = new Color(0.80f, 0.83f, 0.80f);

        /// <summary>
        /// 나무 다리 한 칸: 건너는 방향에 가로로 깐 널판(색·길이·틀어짐이 조금씩 다르다), 그 밑의 세로 들보,
        /// 세 칸마다 물속에 박은 말뚝 두 개와 머리 들보·X자 버팀대(물에 닿는 자리에 흰 물거품),
        /// 가장자리 칸에는 턱 들보·기둥·두 줄 난간. 다리 밑 땅은 강물로 그려진다.
        /// </summary>
        static Color32 Lk(Color c, float k) { return new Color(c.r * k, c.g * k, c.b * k, 1f).linear; }

        void BridgeCell(int i, int gx, int gy, float bx, float bz, float s)
        {
            bool ax = BridgeAlongX(i);
            Vector3 up = Vector3.up, A = ax ? Vector3.right : Vector3.forward, X = ax ? Vector3.forward : Vector3.right;
            const float deck = 3.2f, water = 1.5f;
            Vector3 c0 = new Vector3(bx + s * 0.5f, 0f, bz + s * 0.5f);
            int along = ax ? gx : gy;
            bool Br(int x, int y) => x >= 0 && y >= 0 && x < t.W && y < t.H && t.Material[y * t.W + x] == (byte)Mat.Bridge;
            bool sideL = ax ? !Br(gx, gy - 1) : !Br(gx - 1, gy);
            bool sideR = ax ? !Br(gx, gy + 1) : !Br(gx + 1, gy);
            // 널판: 2 m 칸에 8장
            for (int k = 0; k < 8; k++)
            {
                float h1 = Hash(gx * 8 + k, gy * 5 + k * 3), h2 = Hash(gy * 8 + k * 7, gx * 3 + k);
                Color col = Color.Lerp(BrPlankA, BrPlankB, h1);
                col = Color.Lerp(col, BrGrey, Mathf.Clamp01((h2 - 0.55f) * 1.4f) * 0.55f);
                if (h2 < 0.06f) col *= 0.78f;
                col.a = 1f;
                float ang = (h1 - 0.5f) * 2.2f;
                Vector3 a2 = Quaternion.AngleAxis(ang, up) * A, x2 = Quaternion.AngleAxis(ang, up) * X;
                Vector3 pc = c0 + up * (deck - 0.08f + h2 * 0.012f) + A * (-0.875f + k * 0.25f) + X * ((h2 - 0.5f) * 0.06f);
                mb.BevelBox(pc, a2, x2, 0.112f, 1.0f + h1 * 0.03f, 0.08f, 0.018f, col.linear, Lk(col, 1.10f));
            }
            // 세로 들보
            for (int k = -1; k <= 1; k += 2)
                mb.Box(c0 + up * (deck - 0.38f) + X * (k * 0.5f), X, A, 0.09f, 1.0f, 0.30f, BrBeam.linear);
            // 말뚝 줄: 세 칸마다
            if (((along % 3) + 3) % 3 == 0)
            {
                Vector3 cb = c0 - A * 0.6f;
                mb.Box(cb + up * (deck - 0.62f), A, X, 0.14f, 1.04f, 0.24f, BrBeam.linear);
                for (int k = -1; k <= 1; k += 2)
                {
                    Vector3 pp = cb + X * (k * 0.62f);
                    mb.Tube(pp + up * (water - 0.6f), pp + up * (water + 0.35f), 0.15f, 0.15f, 10, BrPileWet.linear, BrPile.linear, false);
                    mb.Tube(pp + up * (water + 0.35f), pp + up * (deck - 0.62f), 0.15f, 0.14f, 10, BrPile.linear, BrPile.linear, true);
                    mb.Tube(pp + up * (water + 0.005f), pp + up * (water + 0.03f), 0.24f, 0.22f, 12, BrFoam.linear, BrFoam.linear, true);
                }
                mb.Tube(cb - X * 0.62f + up * (water + 0.4f), cb + X * 0.62f + up * (deck - 0.75f), 0.045f, 0.045f, 6, BrBeam.linear, BrBeam.linear, true);
                mb.Tube(cb + X * 0.62f + up * (water + 0.4f), cb - X * 0.62f + up * (deck - 0.75f), 0.045f, 0.045f, 6, BrBeam.linear, BrBeam.linear, true);
            }
            // 가장자리: 턱 들보, 바깥 판, 기둥, 두 줄 난간
            for (int sd = -1; sd <= 1; sd += 2)
            {
                if (sd < 0 ? !sideL : !sideR) continue;
                Vector3 e = c0 + X * (sd * 0.90f);
                mb.Box(e + up * deck, X, A, 0.08f, 1.0f, 0.14f, BrBeam.linear);
                mb.Box(c0 + X * (sd * 0.99f) + up * (deck - 0.40f), X, A, 0.03f, 1.0f, 0.34f, Lk(BrBeam, 0.8f));
                mb.Box(e + up * (deck + 0.14f) - A * 0.85f, X, A, 0.065f, 0.065f, 0.95f, BrBeam.linear);
                mb.Box(e + up * (deck + 1.02f), X, A, 0.055f, 1.02f, 0.08f, BrRail.linear);
                mb.Box(e + up * (deck + 0.58f), X, A, 0.04f, 1.02f, 0.06f, Lk(BrRail, 0.85f));
            }
        }

        // 다리가 건너는 방향: 다리 칸에서 동서·남북으로 걸어 나가 뭍에 먼저 닿는 쪽이 건너는 쪽이다
        // (강을 따라가면 한참 물이 이어진다). 넓은 다리나 계단처럼 꺾인 다리도 모든 칸이 같은 방향을 얻는다.
        bool BridgeAlongX(int i)
        {
            int x = i % t.W, y = i / t.W;
            int Walk(int dx, int dy)
            {
                for (int k = 1; k <= 40; k++)
                {
                    int xx = x + dx * k, yy = y + dy * k;
                    if (xx < 0 || yy < 0 || xx >= t.W || yy >= t.H) return 40;
                    Mat m = (Mat)t.Material[yy * t.W + xx];
                    if (m != Mat.Bridge && m != Mat.Deep && m != Mat.Shallow && m != Mat.Ice) return k;
                }
                return 40;
            }
            return Walk(-1, 0) + Walk(1, 0) <= Walk(0, -1) + Walk(0, 1);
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

        /// <summary>꼭짓점 둘레 4x4 칸의 숲 비율(0..1). 길 바로 곁은 0: 셰이더가 UV2.zw 를 길 방향으로 읽기 때문.</summary>
        float ForestCanopy(int vx, int vy)
        {
            int forest = 0, nearRoad = 9;
            for (int dy = -4; dy <= 3; dy++)
            for (int dx = -4; dx <= 3; dx++)
            {
                int x = vx + dx, y = vy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                Mat m = (Mat)t.Material[y * t.W + x];
                if (m == Mat.Road) nearRoad = Mathf.Min(nearRoad, Mathf.Max(dx < 0 ? -dx - 1 : dx, dy < 0 ? -dy - 1 : dy));
                if (dx >= -2 && dx <= 1 && dy >= -2 && dy <= 1 && m == Mat.Forest) forest++;
            }
            if (nearRoad < 2) return 0f;
            // 길에서 멀어질수록 서서히(길 바로 곁 한 줄만 비운다)
            float roadFade = nearRoad >= 4 ? 1f : (nearRoad - 1) / 3f;
            return Mathf.SmoothStep(0f, 1f, Mathf.Clamp01((forest - 3) / 10f)) * roadFade;
        }

        // 그늘(AO): 움푹한 곳, 건물 옆, 숲 아래는 어둡다
        float CornerAO(int vx, int vy, float h, float hl, float hr, float hd, float hu)
        {
            float cav = (hl + hr + hd + hu) * 0.25f - h;
            float ao = 1f - Mathf.Clamp(cav * 0.45f, 0f, 0.5f);
            // 참호 바닥: 좁고 깊어 하늘이 적게 보인다. 셰이더는 이 값(0.5 안팎)으로 바닥을 알아보고 겨울엔 밟힌 진창을 그린다.
            for (int dy = -1; dy <= 0; dy++)
            for (int dx = -1; dx <= 0; dx++)
            {
                int x = vx + dx, y = vy + dy;
                if (x >= 0 && y >= 0 && x < t.W && y < t.H && t.Trench[y * t.W + x] > 0) ao = Mathf.Min(ao, 0.56f);
            }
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

        /// <summary>
        /// 집 둘레 마당 살림: 벽 바로 옆 칸에는 장작더미·나무통·자루와 상자·손수레 가운데 하나쯤.
        /// </summary>
        void YardProps(int gx, int gy, float g, float r1, float r3)
        {
            int best = 99, bdx = 0, bdy = 0;
            for (int dy = -1; dy <= 1; dy++)
            for (int dx = -1; dx <= 1; dx++)
            {
                if (!IsBuilding(gx + dx, gy + dy)) continue;
                int d = Mathf.Max(Mathf.Abs(dx), Mathf.Abs(dy));
                if (d < best || (d == best && Mathf.Abs(dx) + Mathf.Abs(dy) < Mathf.Abs(bdx) + Mathf.Abs(bdy))) { best = d; bdx = dx; bdy = dy; }
            }
            if (best > 1) return;
            float s = SimTerrain.Cell;
            var c = new Vector3((gx + 0.5f) * s, g, (gy + 0.5f) * s);
            // 집 쪽 방향(가장 가까운 축)
            Vector3 toW = Mathf.Abs(bdx) >= Mathf.Abs(bdy) ? new Vector3(Mathf.Sign(bdx), 0, 0) : new Vector3(0, 0, Mathf.Sign(bdy));
            var side = new Vector3(-toW.z, 0, toW.x);
            int seed = gx * 73 + gy * 151;
            Color wood = new Color(0.42f, 0.31f, 0.20f), woodD = new Color(0.30f, 0.22f, 0.14f), woodG = new Color(0.52f, 0.48f, 0.42f);
            if (best == 1)
            {
                if (r1 < 0.80f || IsBuilding(gx + (int)side.x, gy + (int)side.z) && IsBuilding(gx - (int)side.x, gy - (int)side.z)) return;
                var q = c + toW * (s * 0.30f) + side * ((r3 - 0.5f) * s * 0.5f);
                float pick = Hash(seed, 3);
                if (pick < 0.30f)
                {
                    // 장작더미: 벽에 기대 쌓은 통나무 토막, 위에 덮은 판자
                    int rows = 3, per = 5;
                    for (int ry = 0; ry < rows; ry++)
                        for (int k = 0; k < per - ry; k++)
                        {
                            float rad = 0.11f + 0.03f * Hash(seed + k, ry);
                            var m0 = q + side * ((k - (per - ry - 1) * 0.5f) * 0.25f) + Vector3.up * (0.12f + ry * 0.21f);
                            Color cw = Tone(Color.Lerp(wood, woodG, Hash(seed + k * 3, ry * 7)), 0.85f + 0.3f * Hash(k, seed + ry));
                            mb.Tube(m0 - toW * 0.45f, m0 + toW * 0.45f, rad, rad, 6, cw.linear, Tone(cw, 1.25f).linear);
                        }
                    mb.Box(q + Vector3.up * 0.80f, side, toW, 0.75f, 0.55f, 0.04f, Tone(woodG, 0.9f).linear);
                }
                else if (pick < 0.55f)
                {
                    // 나무통 두셋: 테 두른 통, 하나는 쓰러져 있다
                    int n = 2 + (int)(Hash(seed, 5) * 2f);
                    for (int k = 0; k < n; k++)
                    {
                        var b = q + side * ((k - (n - 1) * 0.5f) * 0.68f) + toW * ((Hash(seed + k, 9) - 0.5f) * 0.25f);
                        Color cw = Tone(wood, 0.85f + 0.3f * Hash(seed + k, 2));
                        if (k == n - 1 && Hash(seed, 8) > 0.6f)
                        {
                            b -= toW * 0.6f;
                            mb.Tube(b + Vector3.up * 0.3f - side * 0.42f, b + Vector3.up * 0.3f + side * 0.42f, 0.30f, 0.30f, 9, cw.linear, cw.linear);
                            continue;
                        }
                        mb.Cylinder(b, 0.28f, 0.30f, 0.45f, 9, cw.linear, Tone(cw, 1.1f).linear);
                        mb.Cylinder(b + Vector3.up * 0.45f, 0.30f, 0.27f, 0.45f, 9, Tone(cw, 1.1f).linear, cw.linear);
                        Color32 hoop = new Color(0.20f, 0.19f, 0.18f).linear;
                        mb.Cylinder(b + Vector3.up * 0.16f, 0.295f, 0.295f, 0.06f, 9, hoop, hoop);
                        mb.Cylinder(b + Vector3.up * 0.72f, 0.295f, 0.295f, 0.06f, 9, hoop, hoop);
                    }
                }
                else if (pick < 0.75f)
                {
                    // 자루와 상자: 불룩한 마대 몇 개와 나무 상자
                    Color sack = new Color(0.56f, 0.49f, 0.37f);
                    for (int k = 0; k < 3; k++)
                    {
                        var b = q + side * ((k - 1) * 0.62f) + toW * ((Hash(seed + k, 4) - 0.5f) * 0.3f);
                        int bv = mb.Verts.Count;
                        mb.Pillow(b, side, toW, 0.30f, 0.42f, 0.34f, Tone(sack, 0.85f + 0.25f * Hash(seed, k)), Tone(sack, 1.05f), 6, 5);
                        TagCloth(bv, b.y, 0f);
                    }
                    var cb = q - toW * 0.75f + side * 0.3f;
                    mb.BevelBox(cb, side, toW, 0.38f, 0.32f, 0.55f, 0.03f, Tone(wood, 1.05f).linear, Tone(wood, 1.15f).linear);
                }
                else
                {
                    // 손수레: 짐칸, 바퀴 둘, 손잡이 둘
                    var b = q - toW * 0.55f;
                    Color32 bed = Tone(wood, 0.95f).linear, rim = new Color(0.18f, 0.16f, 0.14f).linear;
                    mb.Box(b + Vector3.up * 0.55f, side, toW, 0.70f, 0.55f, 0.10f, bed);
                    mb.Box(b + Vector3.up * 0.65f + toW * 0.52f, side, toW, 0.70f, 0.04f, 0.32f, bed);
                    mb.Box(b + Vector3.up * 0.65f + side * 0.67f, side, toW, 0.04f, 0.55f, 0.32f, bed);
                    mb.Box(b + Vector3.up * 0.65f - side * 0.67f, side, toW, 0.04f, 0.55f, 0.32f, bed);
                    for (int k = -1; k <= 1; k += 2)
                        mb.Tube(b + side * (0.80f * k) + Vector3.up * 0.42f - side * 0.05f * k, b + side * (0.80f * k) + Vector3.up * 0.42f + side * 0.05f * k, 0.42f, 0.42f, 10, rim, rim);
                    for (int k = -1; k <= 1; k += 2)
                        mb.Tube(b + side * (0.45f * k) + Vector3.up * 0.55f - toW * 0.5f, b + side * (0.40f * k) + Vector3.up * 0.15f - toW * 1.5f, 0.04f, 0.04f, 4, bed, bed);
                }
                return;
            }
        }

        /// <summary>
        /// 집 마당 둘레 담: 집채 테두리에서 두 칸 바깥을 네모나게 두른다. 풀밭·흙·숲 칸에만 세우고
        /// 길·물·참호·다른 집과 그 마당 띠는 비운다. 앞쪽(문 쪽) 가운데는 대문 자리로 열고, 군데군데 무너졌다.
        /// 집마다 돌담 아니면 나무 울타리.
        /// </summary>
        void YardFence(int minX, int minY, int maxX, int maxY, int doorX, float hs)
        {
            const int M = 2;
            float s = SimTerrain.Cell;
            bool stone = hs > 0.5f;
            int x0 = minX - M, x1 = maxX + M, y0 = minY - M, y1 = maxY + M;
            for (int x = x0; x <= x1; x++)
            {
                if (Mathf.Abs(x - doorX) > 1) YardFenceCell(x, y0, new Vector3(x * s, 0, y0 * s), new Vector3((x + 1) * s, 0, y0 * s), Vector3.back, stone);
                YardFenceCell(x, y1, new Vector3((x + 1) * s, 0, (y1 + 1) * s), new Vector3(x * s, 0, (y1 + 1) * s), Vector3.forward, stone);
            }
            for (int y = y0; y <= y1; y++)
            {
                YardFenceCell(x0, y, new Vector3(x0 * s, 0, (y + 1) * s), new Vector3(x0 * s, 0, y * s), Vector3.left, stone);
                YardFenceCell(x1, y, new Vector3((x1 + 1) * s, 0, y * s), new Vector3((x1 + 1) * s, 0, (y + 1) * s), Vector3.right, stone);
            }
        }

        void YardFenceCell(int gx, int gy, Vector3 a, Vector3 b, Vector3 outN, bool stone)
        {
            if (gx < 1 || gy < 1 || gx >= t.W - 1 || gy >= t.H - 1) return;
            int i = gy * t.W + gx;
            Mat m = (Mat)t.Material[i];
            if (m != Mat.Grass && m != Mat.Dirt && m != Mat.Forest) return;
            if (t.Trench[i] > 0 || t.Crater[i] > 0) return;
            for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) if (IsBuilding(gx + dx, gy + dy)) return;
            int seed = gx * 191 + gy * 53;
            if (Hash(seed, 1) < 0.10f) return;   // 무너져 빈 곳
            float g = t.Height[i];
            a.y = b.y = g;
            var dir = (b - a).normalized; float len = (b - a).magnitude;
            a -= outN * 0.25f; b -= outN * 0.25f;
            if (stone)
            {
                // 막돌 담: 크고 작은 돌 세 단, 위로 갈수록 좁고 성기다. 돌마다 색·크기·기울기가 다르다.
                Color st = new Color(0.50f, 0.50f, 0.48f);
                int stoneFrom = mb.Verts.Count;
                bool broken = Hash(seed, 2) < 0.18f;
                for (int ry = 0; ry < 3; ry++)
                {
                    int n = ry == 2 ? 2 : 3;
                    for (int k = 0; k < n; k++)
                    {
                        if (broken && ry > 0 && k >= 1) continue;
                        float u = (k + 0.5f + (ry == 1 ? 0.5f : 0f)) / n;
                        if (u > 1f) u -= 1f;
                        int sd = seed + ry * 17 + k * 5;
                        var c = Vector3.Lerp(a, b, u) + outN * ((Hash(sd, 3) - 0.5f) * 0.10f) + Vector3.up * (ry * 0.30f - 0.06f);
                        float hw = len / n * (0.50f + 0.12f * Hash(sd, 4)) * (ry == 2 ? 0.85f : 1f);
                        float hl = (0.44f - ry * 0.07f) * (0.85f + 0.25f * Hash(sd, 5));
                        float hv = 0.74f + 0.38f * Hash(sd, 6);
                        Color sc = Tone(Color.Lerp(st, new Color(0.56f, 0.52f, 0.44f), Hash(sd, 7) * 0.6f), hv);
                        float hh = (0.20f + 0.05f * Hash(sd, 9));
                        bool alongX = Mathf.Abs(dir.x) > 0.5f;
                        var rad = alongX ? new Vector3(hw, hh, hl) : new Vector3(hl, hh, hw);
                        Color top = Hash(sd, 8) > 0.7f ? Color.Lerp(sc, new Color(0.36f, 0.42f, 0.22f), 0.55f) : Tone(sc, 1.08f);   // 이끼 낀 돌
                        mb.Blob(c + Vector3.up * (hh * 0.95f), rad, 9, 5, top, Tone(sc, 0.55f), sd, 0.26f);
                    }
                }
                // 담 밑 풀과 이끼 낀 돌 부스러기
                for (int k = 0; k < 2; k++)
                {
                    var c = Vector3.Lerp(a, b, Hash(seed, 10 + k)) + outN * 0.42f;
                    mb.Blob(c, new Vector3(0.16f, 0.10f, 0.14f), 5, 3, Tone(st, 0.9f), Tone(st, 0.5f), seed + k, 0.25f);
                }
                TagStone(stoneFrom, g, 1f);   // 막돌 결과 밑동 흙물 그늘(땅 닿는 곳이 짙어 담이 땅에 박혀 보인다)
            }
            else
            {
                // 나무 울타리: 굵은 기둥 사이에 가로대 둘, 가로대에 박은 널판 살(군데군데 빠지고 기울었다)
                Color wood = new Color(0.46f, 0.38f, 0.28f), weathered = new Color(0.56f, 0.52f, 0.46f), dark = new Color(0.28f, 0.22f, 0.15f);
                float lean = (Hash(seed, 2) - 0.5f) * 0.10f;
                var leanV = outN * lean;
                int yv0 = mb.Verts.Count;
                mb.Tube(a, a + Vector3.up * 1.20f + leanV, 0.08f, 0.07f, 5, dark.linear, Tone(weathered, 0.9f).linear);
                TagWood(yv0, a.y, Vector3.zero);
                for (int k = 0; k < 2; k++)
                {
                    float y = 0.35f + 0.50f * k;
                    int yv1 = mb.Verts.Count;
                    mb.Box(Vector3.Lerp(a, b, 0.5f) + Vector3.up * y + leanV * (y / 1.2f) + outN * 0.07f, dir, outN, len * 0.5f, 0.025f, 0.09f, Tone(wood, 0.85f + 0.15f * k).linear);
                    TagWood(yv1, a.y, dir);
                }
                int yv2 = mb.Verts.Count;
                int np = 7;
                for (int k = 0; k < np; k++)
                {
                    int sd = seed + k * 11;
                    if (Hash(sd, 3) < 0.12f) continue;   // 빠진 살
                    float u = (k + 0.5f) / np;
                    float hgt = 1.0f + 0.08f * Hash(sd, 4);
                    float tilt = Hash(sd, 5) < 0.12f ? 0.25f : 0f;
                    var c = Vector3.Lerp(a, b, u) + outN * 0.11f + leanV * 0.4f;
                    Color pc = Tone(Color.Lerp(wood, weathered, Hash(sd, 6)), 0.85f + 0.25f * Hash(sd, 7));
                    mb.Box(c + dir * tilt * 0.3f, Quaternion.AngleAxis(tilt * 40f, outN) * dir, outN, 0.055f, 0.013f, hgt, pc.linear);
                }
                TagWood(yv2, a.y, Vector3.zero);   // 널판 살: 결이 세로
            }
        }

        /// <summary>
        /// 길가 전신주: 길 한쪽 갓길을 따라 28m 마다 나무 기둥(가로대 둘, 흰 사기 애자), 기둥 사이에 처진 전선 넷.
        /// 지도 위쪽 절반은 아래쪽을 180도 돌린 복사본이라 기둥도 돌려 놓는다. 포탄 구덩이 위 기둥은 부러진 밑동만 남는다.
        /// 기둥은 그 자리가 든 구획이, 다음 기둥까지의 전선은 앞 기둥 구획이 만든다.
        /// </summary>
        void TelegraphPoles(int x0, int y0, int nx, int ny)
        {
            if (t.RoadSegs.Count < 2) return;
            float s = SimTerrain.Cell, W = t.W * s, H = t.H * s;
            const float Spacing = 28f, Off = 5.6f;
            Color pole = new Color(0.30f, 0.23f, 0.16f), poleTop = new Color(0.42f, 0.35f, 0.27f);
            Color32 porcelain = new Color(0.86f, 0.86f, 0.82f).linear, wire = new Color(0.10f, 0.10f, 0.10f).linear, arm = new Color(0.36f, 0.28f, 0.20f).linear;
            for (int half = 0; half < 2; half++)
            {
                float acc = 0f;
                Vector3? prevTop = null; Vector3 prevSide = Vector3.zero; bool prevOk = false; bool prevMine = false;
                for (int j = 0; j + 1 < t.RoadSegs.Count; j += 2)
                {
                    Vec2 a = t.RoadSegs[j], b = t.RoadSegs[j + 1];
                    if (half == 1) { a = new Vec2(W - a.X, H - a.Y); b = new Vec2(W - b.X, H - b.Y); }
                    Vec2 ab = b - a; float len = ab.Length; if (len < 0.01f) continue;
                    Vec2 dir = ab * (1f / len), perp = new Vec2(-dir.Y, dir.X);
                    // 앞 선분과 이어지지 않으면(다른 길) 기둥 간격과 전선을 새로 시작한다
                    if (j == 0 || (t.RoadSegs[j - 1] - t.RoadSegs[j]).Length > 0.5f) { acc = 0f; prevTop = null; prevOk = false; }
                    for (float d = (Spacing - acc) % Spacing; d < len; d += Spacing)
                    {
                        Vec2 q = a + dir * d + perp * Off;
                        int gx = (int)(q.X / s), gy = (int)(q.Y / s);
                        bool mine = gx >= x0 && gx < x0 + nx && gy >= y0 && gy < y0 + ny;
                        bool ok = gx > 0 && gy > 0 && gx < t.W - 1 && gy < t.H - 1;
                        int i = ok ? gy * t.W + gx : 0;
                        Mat m = ok ? (Mat)t.Material[i] : Mat.Deep;
                        ok = ok && m != Mat.Deep && m != Mat.Shallow && m != Mat.Bridge && m != Mat.Building && m != Mat.Road && t.Trench[i] == 0;
                        var side = new Vector3(perp.X, 0, perp.Y);
                        Vector3 top = Vector3.zero;
                        bool standing = false;
                        if (ok)
                        {
                            float g = t.Height[i];
                            var p = new Vector3(q.X, g - 0.3f, q.Y);
                            int seed = gx * 37 + gy * 11;
                            float lean = (Hash(seed, 1) - 0.5f) * 0.25f;
                            if (t.Crater[i] > 0)
                            {
                                // 부러진 밑동과 쓰러진 기둥 토막
                                if (mine)
                                {
                                    mb.Tube(p, p + Vector3.up * 1.5f, 0.15f, 0.12f, 6, pole.linear, Tone(pole, 0.6f).linear);
                                    var fall = new Vector3(dir.X, 0, dir.Y) * (Hash(seed, 2) > 0.5f ? 1f : -1f);
                                    mb.Tube(p + Vector3.up * 0.3f + fall * 0.6f, p + Vector3.up * 0.25f + fall * 5.5f + side * 0.8f, 0.13f, 0.10f, 6, Tone(pole, 0.7f).linear, poleTop.linear);
                                }
                            }
                            else
                            {
                                standing = true;
                                top = p + Vector3.up * 7.3f + side * lean;
                                if (mine)
                                {
                                    mb.Tube(p, top, 0.15f, 0.11f, 7, pole.linear, poleTop.linear);
                                    var al = new Vector3(dir.X, 0, dir.Y);
                                    for (int k = 0; k < 2; k++)
                                    {
                                        var c = Vector3.Lerp(p, top, 0.93f - 0.07f * k);
                                        mb.Box(c - Vector3.up * 0.06f, al, side, 0.06f, 0.75f, 0.12f, arm);
                                        for (int e = -1; e <= 1; e += 2)
                                        {
                                            var ins = c + side * (0.55f * e) + Vector3.up * 0.06f;
                                            mb.Cylinder(ins, 0.05f, 0.035f, 0.13f, 6, porcelain, porcelain);
                                        }
                                    }
                                    // 버팀 줄
                                    if (Hash(seed, 3) > 0.6f) mb.Tube(Vector3.Lerp(p, top, 0.75f), p + side * 3.2f + Vector3.up * 0.3f, 0.015f, 0.015f, 3, wire, wire, false);
                                }
                            }
                        }
                        // 앞 기둥에서 이 기둥까지 전선 넷(앞 기둥 구획이 만든다)
                        if (prevTop.HasValue && prevOk && standing && prevMine && (top - prevTop.Value).magnitude < Spacing * 1.5f)
                        {
                            for (int k = 0; k < 2; k++)
                                for (int e = -1; e <= 1; e += 2)
                                {
                                    float drop = 0.07f * k;
                                    Vector3 w0 = prevTop.Value + prevSide * (0.55f * e) + Vector3.up * (0.13f - 7.3f * drop);
                                    Vector3 w1 = top + side * (0.55f * e) + Vector3.up * (0.13f - 7.3f * drop);
                                    const int seg = 6;
                                    Vector3 last = w0;
                                    for (int u = 1; u <= seg; u++)
                                    {
                                        float f = u / (float)seg;
                                        var pt = Vector3.Lerp(w0, w1, f) - Vector3.up * (4f * f * (1f - f) * 0.9f);
                                        mb.Tube(last, pt, 0.025f, 0.025f, 3, wire, wire, false);
                                        last = pt;
                                    }
                                }
                        }
                        prevTop = standing ? top : (Vector3?)null; prevSide = side; prevOk = standing; prevMine = mine;
                    }
                    acc = (acc + len) % Spacing;
                }
            }
        }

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

        readonly HashSet<int> visited = new HashSet<int>();
        readonly List<int> comp = new List<int>();
        readonly Stack<int> stack = new Stack<int>();

        static Color Tone(Color c, float v) { return new Color(c.r * v, c.g * v, c.b * v, 1f); }

        // 활엽수: 줄기 + 잎 뭉치 3~5개. 아래는 짙고 위는 밝아 둥글게 보인다.
        /// <summary>
        /// 방금 쌓은 꼭짓점(v0 부터)에 바람 흔들림 표시를 단다: UV1.x = -2, UV0.xyz = 뿌리,
        /// UV1.y = 그 높이에서 흔들리는 폭(m), UV1.z = 잎 떨림. 뿌리는 그대로, 꼭대기로 갈수록 크게 휜다.
        /// </summary>
        /// <summary>1 이면 흔들리는 것도 풀처럼 둘레 가장자리에서 땅으로 줄어든다(UV0.w). 가까운 잔 장식 층에서만 1.</summary>
        float swayFade;

        void MarkSway(int v0, Vector3 root, float height, float amp, float leafFrom, float flutter, float kind = 0f)
        {
            while (mb.Uv0.Count < v0) mb.Uv0.Add(Vector4.zero);
            while (mb.Uv1.Count < v0) mb.Uv1.Add(Vector4.zero);
            var r = new Vector4(root.x, root.y, root.z, swayFade);
            for (int v = v0; v < mb.Verts.Count; v++)
            {
                float h = Mathf.Max(0f, mb.Verts[v].y - root.y);
                float k = Mathf.Clamp01(h / Mathf.Max(height, 0.1f));
                mb.Uv0.Add(r);
                mb.Uv1.Add(new Vector4(-2f, Mathf.Pow(k, 1.6f) * amp, h > leafFrom ? flutter : 0f, kind));
            }
        }

        void Tree(Vector3 p, float r1, float r2, float r3, int gx, int gy)
        {
            int v0 = mb.Verts.Count;
            bool pine = TreeMesh(p, r1, r2, r3, gx, gy, out float th, out float leafFrom);
            MarkSway(v0, p, th, 0.045f * th, leafFrom, 0.05f, pine ? 1f : 0f);
        }

        bool TreeMesh(Vector3 p, float r1, float r2, float r3, int gx, int gy, out float totalH, out float leafFrom)
        {
            bool pine = Hash(gx / 14 + 3, gy / 14 + 9) > 0.62f ? r3 > 0.2f : r3 > 0.85f;
            float size = 0.80f + 0.45f * r1;
            if (pine)
            {
                // 전나무: 짙은 속 원뿔에 가지 단(段)을 돌려 꽂는다. 가지마다 끝이 처지고 새순 끝은 밝다.
                // 위에서 보면 가지 끝이 겹겹이 삐죽한 별무늬를 그리고 가지 사이 틈은 깊은 그늘이 된다.
                float h = (8.0f + 3f * r2) * size;
                totalH = h + 1.2f * size; leafFrom = h * 0.12f;
                Color baseG = new Color(0.13f + 0.04f * r2, 0.27f + 0.06f * r1, 0.15f + 0.04f * r3);
                mb.Cylinder(p, 0.24f * size, 0.10f * size, h * 0.62f, 6, new Color(0.30f, 0.20f, 0.12f).linear, new Color(0.40f, 0.27f, 0.16f).linear);
                // 속 원뿔: 가지 사이로 보이는 어두운 속
                mb.ConeSmooth(p + Vector3.up * (h * 0.14f), 1.15f * size, h * 0.86f, 7, Tone(baseG, 0.42f).linear, Tone(baseG, 0.70f).linear, 0f);
                int seed = gx * 131 + gy * 17;
                Color tipTint = new Color(1.02f, 1.08f, 0.90f);   // 새순 끝도 누렇지 않고 푸른 기가 도는 초록
                const int tiers = 8;
                for (int k = 0; k < tiers; k++)
                {
                    float f = k / (float)(tiers - 1);
                    float y = h * (0.15f + 0.74f * f);
                    int nb = 9 - (int)(f * 4.5f);
                    float len0 = (2.75f - 2.15f * f) * size;
                    float tw = r1 * 6.283f + k * 2.39996f;   // 단마다 황금각만큼 돌려 위아래 가지가 겹치지 않는다
                    Color dark = Tone(baseG, 0.62f + 0.10f * f);
                    Color lit = Tone(baseG, 1.12f + 0.26f * f) * tipTint; lit.a = 1f;
                    for (int b = 0; b < nb; b++)
                    {
                        int sd = seed + k * 31 + b * 7;
                        float a = tw + b * 6.283f / nb + (Hash(sd, 3) - 0.5f) * 0.45f;
                        var d = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                        float len = len0 * (0.78f + 0.40f * Hash(sd, 5));
                        float yy = y + (Hash(sd, 9) - 0.5f) * h * 0.05f;
                        float hv = 0.90f + 0.20f * Hash(sd, 11);
                        Color lt = Tone(lit, hv); Color dk = Tone(dark, hv);
                        mb.Frond(p + Vector3.up * yy + d * 0.15f * size, d, len, (0.55f - 0.18f * f) * size, (0.55f + 0.45f * (1f - f)) * len * 0.45f, 0.10f, dk.linear, lt.linear, sd);
                    }
                }
                // 꼭대기 순: 곧게 선 작은 가지 묶음
                mb.FirLayer(p + Vector3.up * (h * 0.86f), 0.55f * size, 1.6f * size, 5, Tone(baseG, 0.95f).linear, (Tone(baseG, 1.7f) * tipTint).linear, 0.05f, r2 * 6.283f, gx + gy * 7);
            }
            else
            {
                // 활엽수: 줄기에서 갈라진 굵은 가지 끝마다 잎 무리가 달린다(무리 사이 틈으로 그늘과 가지가 보인다).
                // 속 뭉치는 짙게, 바깥 위쪽 뭉치는 볕을 받아 밝게. 나무마다 잎빛이 조금씩 다르다.
                Color leaf = new Color(0.17f + 0.06f * r2, 0.27f + 0.07f * r1, 0.12f + 0.05f * r3);   // 짙고 차분한 여름 잎(연두 장난감빛이 아니게)
                float kindL = Hash(gx + 19, gy + 23);
                if (kindL < 0.30f) leaf = new Color(0.13f + 0.04f * r2, 0.24f + 0.05f * r1, 0.16f + 0.04f * r3);        // 푸른 기 도는 짙은 잎(오리나무·너도밤나무)
                else if (kindL > 0.78f) leaf = new Color(0.25f + 0.05f * r2, 0.31f + 0.05f * r1, 0.13f + 0.03f * r3);   // 누런 올리브빛(포플러·버드나무)
                float autumn = Hash(gx + 7, gy + 3);
                if (autumn > 0.965f) leaf = new Color(0.58f, 0.40f, 0.14f);        // 가끔 물든 나무
                else if (autumn > 0.93f) leaf = new Color(0.44f, 0.45f, 0.16f);
                float trunkH = (2.6f + 1.2f * r3) * size;
                Color bark0 = new Color(0.30f, 0.23f, 0.16f), bark1 = new Color(0.42f, 0.35f, 0.26f);
                mb.Cylinder(p, 0.30f * size, 0.18f * size, trunkH + 1.2f * size, 6, bark0.linear, bark1.linear);
                float cr = (2.4f + 0.8f * r2) * size;
                var top = p + Vector3.up * (trunkH + cr * 0.75f);
                totalH = trunkH + cr * 1.6f; leafFrom = trunkH;
                int seed = gx * 97 + gy * 31;
                if (Snow)
                {
                    // 혹한: 잎이 다 진 맨가지. 위를 보는 가지 면엔 셰이더가 눈을 얹는다. 참나무 몇 그루는 마른 갈잎이 남아 있다.
                    BareCrown(p + Vector3.up * (trunkH + 0.9f * size), cr, size, bark0, bark1, seed);
                    if (Hash(seed, 77) < 0.28f)
                        LeafSpray(top, new Vector3(cr * 0.95f, cr * 0.75f, cr * 0.95f), 16 + (int)(r1 * 8f), cr * 0.22f, new Color(0.34f, 0.22f, 0.11f), new Color(0.56f, 0.38f, 0.18f), seed + 5);
                    leafFrom = totalH + 10f;   // 가지는 잎처럼 떨거나 잎 무늬를 받지 않는다
                    return pine;
                }
                // 수관: 굵은 가지 서너 개가 저마다 다른 방향·높이로 뻗고, 가지 끝마다 잎 무리(덩이 몇 개)가 달린다.
                // 무리 사이로 그늘진 틈과 가지가 보여 둥근 꽃양배추가 아니라 울퉁불퉁 비대칭인 수관이 된다.
                Color warm = new Color(1.05f, 1.04f, 0.88f);
                Color lit = Tone(leaf, 1.24f) * warm, dark = Tone(leaf, 0.52f); lit.a = 1f;   // 그늘 쪽도 너무 새까맣지 않게(빛 계산이 한 번 더 어둡게 한다)
                var cc0 = top + new Vector3((Hash(seed, 61) - 0.5f) * cr * 0.35f, 0f, (Hash(seed, 62) - 0.5f) * cr * 0.35f);   // 수관이 한쪽으로 조금 쏠린다
                int cv = mb.Verts.Count;
                // 속 덩어리(그늘): 무리 사이 틈으로 보이는 짙은 속
                mb.Blob(cc0 - Vector3.up * cr * 0.08f, new Vector3(cr * 0.62f, cr * 0.52f, cr * 0.62f), 8, 4, Tone(leaf, 0.88f), dark, seed, 0.10f);
                int limbs = 3 + (int)(r2 * 1.99f + Hash(seed, 63));
                int blobsLeft = 11 + (int)(r1 * 3f);
                int leavesLeft = 56 + (int)(r1 * 20f);   // 잎을 작게 많이: 덩이 윤곽이 잘게 부서진다
                var fork = p + Vector3.up * (trunkH * 0.85f);
                for (int l = 0; l < limbs; l++)
                {
                    int ls = seed + l * 41;
                    float a = (l / (float)limbs + r1) * 6.283f + (Hash(ls, 1) - 0.5f) * 0.9f;
                    float el = 0.30f + 0.75f * Hash(ls, 2);
                    float reach = cr * (0.50f + 0.35f * Hash(ls, 3));
                    var dir = new Vector3(Mathf.Cos(a) * Mathf.Cos(el), Mathf.Sin(el), Mathf.Sin(a) * Mathf.Cos(el));
                    var tip = cc0 + new Vector3(dir.x * reach, dir.y * reach * 0.75f - cr * 0.12f, dir.z * reach);
                    // 가지: 줄기 위 갈림에서 잎 무리 속으로
                    mb.Tube(fork, Vector3.Lerp(fork, tip, 0.88f), 0.14f * size, 0.05f * size, 5, bark0.linear, bark1.linear, false);
                    float lobeR = cr * (0.40f + 0.16f * Hash(ls, 4));
                    int nb = l == limbs - 1 ? blobsLeft : Mathf.Max(2, blobsLeft / (limbs - l));
                    blobsLeft -= nb;
                    for (int b = 0; b < nb; b++)
                    {
                        int bs = ls + b * 13;
                        float ba = Hash(bs, 5) * 6.283f, bu = Hash(bs, 6);
                        var o = new Vector3(Mathf.Cos(ba) * (1f - bu * 0.5f), 0.15f + 0.65f * bu, Mathf.Sin(ba) * (1f - bu * 0.5f)) * lobeR * 0.62f;
                        o += new Vector3(dir.x, 0f, dir.z) * lobeR * 0.20f;   // 바깥쪽으로 조금 더 뻗는다
                        float rr = lobeR * (0.55f + 0.32f * Hash(bs, 7)) * (b == 0 ? 1.15f : 1f);
                        float hv = 0.78f + 0.18f * Hash(bs, 8) + 0.36f * bu + 0.16f * dir.y;   // 위쪽 무리일수록 볕을 받아 밝다
                        mb.Blob(tip + o, new Vector3(rr, rr * 0.80f, rr), 7, 4, Tone(lit, hv), Tone(dark, hv), bs, 0.18f);
                        // 덩이 겉을 덮는 잔잎: 매끈한 덩이 겉이 아니라 잎 끝이 삐죽삐죽 겹친 윤곽이 된다
                        LeafSpray(tip + o + Vector3.up * rr * 0.10f, new Vector3(rr * 1.05f, rr * 0.88f, rr * 1.05f), 9, cr * 0.13f, Tone(dark, hv * 1.4f), Tone(lit, hv), bs + 3);
                    }
                    // 겉잎: 무리 둘레로 삐죽 나온 잎. 매끈한 덩이 윤곽을 깨고 위에서도 잎이 하나하나 읽힌다
                    int nl = l == limbs - 1 ? leavesLeft : leavesLeft / (limbs - l);
                    leavesLeft -= nl;
                    LeafSpray(tip + Vector3.up * lobeR * 0.25f + new Vector3(dir.x, 0f, dir.z) * lobeR * 0.15f, new Vector3(lobeR * 1.25f, lobeR * 0.95f, lobeR * 1.25f), nl, cr * 0.17f, Tone(leaf, 0.62f), lit, ls + 5);
                }
                // 수관 속 그늘: 무리 사이 틈과 수관 속·아래는 깊게 어둡고, 바깥 위 겉잎만 볕을 받아 밝다
                CanopyShade(cv, cc0 + Vector3.up * cr * 0.05f, new Vector3(cr * 1.30f, cr * 1.00f, cr * 1.30f), 0.62f);
            }
            return pine;
        }

        /// <summary>
        /// 잎 진 활엽수의 수관: 줄기 위에서 굵은 가지 대여섯이 비스듬히 위로 갈라지고, 가지마다 곁가지와 잔가지가 바깥으로 뻗는다.
        /// 끝으로 갈수록 가늘고 밝은 회갈색. 가지 끝은 수관 둘레(반지름 cr)에 고르게 퍼진다.
        /// </summary>
        void BareCrown(Vector3 fork, float cr, float size, Color bark0, Color bark1, int seed)
        {
            Color32 c0 = bark0.linear, c1 = bark1.linear, c2 = Color.Lerp(bark1, new Color(0.55f, 0.50f, 0.44f), 0.5f).linear;
            int limbs = 6 + (int)(Hash(seed, 41) * 3f);
            for (int k = 0; k < limbs; k++)
            {
                float a = (k / (float)limbs + Hash(seed, 43)) * 6.283f + (Hash(seed + k, 45) - 0.5f) * 0.6f;
                float el = 0.55f + 0.45f * Hash(seed + k, 47);   // 위로 선 각도
                var d = new Vector3(Mathf.Cos(a) * Mathf.Cos(el), Mathf.Sin(el), Mathf.Sin(a) * Mathf.Cos(el));
                var limbEnd = fork + d * cr * (0.80f + 0.25f * Hash(seed + k, 49));
                mb.Tube(fork, limbEnd, 0.16f * size, 0.07f * size, 5, c0, c1, false);
                int subs = 3 + (int)(Hash(seed + k, 51) * 2f);
                for (int j = 0; j < subs; j++)
                {
                    int sd = seed + k * 13 + j * 5;
                    float tt = 0.45f + 0.5f * (j + 0.5f) / subs;
                    var sp = Vector3.Lerp(fork, limbEnd, tt);
                    float sa = a + (Hash(sd, 53) - 0.5f) * 1.8f;
                    float se = el * 0.6f + (Hash(sd, 55) - 0.3f) * 0.6f;
                    var sdir = new Vector3(Mathf.Cos(sa) * Mathf.Cos(se), Mathf.Sin(se), Mathf.Sin(sa) * Mathf.Cos(se));
                    var se1 = sp + sdir * cr * (0.45f + 0.25f * Hash(sd, 57));
                    mb.Tube(sp, se1, 0.07f * size, 0.03f * size, 4, c1, c1, false);
                    for (int q = 0; q < 3; q++)
                    {
                        float ta = sa + (q - 1) * 0.65f + (Hash(sd + q, 59) - 0.5f) * 0.5f;
                        var tdir = new Vector3(Mathf.Cos(ta), 0.55f + 0.5f * Hash(sd + q, 61), Mathf.Sin(ta)).normalized;
                        var tp = Vector3.Lerp(sp, se1, 0.40f + 0.28f * q);
                        mb.Tube(tp, tp + tdir * cr * (0.28f + 0.16f * Hash(sd + q, 63)), 0.03f * size, 0.012f * size, 3, c1, c2, false);
                    }
                }
                // 가지 끝 잔가지 다발
                for (int q = 0; q < 2; q++)
                {
                    float ta = a + (q == 0 ? -0.45f : 0.45f);
                    var tdir = new Vector3(Mathf.Cos(ta) * 0.7f, 0.7f, Mathf.Sin(ta) * 0.7f).normalized;
                    mb.Tube(limbEnd, limbEnd + tdir * cr * 0.30f, 0.04f * size, 0.012f * size, 3, c1, c2, false);
                }
            }
        }

        bool IsLand(int x, int y)
        {
            if (x < 0 || y < 0 || x >= t.W || y >= t.H) return false;
            Mat m = (Mat)t.Material[y * t.W + x];
            return m != Mat.Deep && m != Mat.Shallow && m != Mat.Bridge && m != Mat.Ice;
        }

        /// <summary>
        /// 갈대 다발: 아래는 짙은 초록, 끝은 마른 짚빛인 가늘고 휜 잎(앞뒤 두 면), 몇 대는 부들 이삭을 단 줄기.
        /// </summary>
        void ReedClump(Vector3 p, int seed, float scale)
        {
            Color32 cB = new Color(0.24f, 0.33f, 0.12f).linear, cM = new Color(0.46f, 0.56f, 0.24f).linear, cT = new Color(0.82f, 0.76f, 0.46f).linear;
            Color32 stalk = new Color(0.46f, 0.50f, 0.26f).linear, head = new Color(0.30f, 0.19f, 0.10f).linear;
            int nb = 14 + (int)(Hash(seed, 3) * 9f);
            for (int k = 0; k < nb; k++)
            {
                float a = Hash(seed + k * 7, k + 1) * 6.283f, d = 0.42f * scale * Mathf.Sqrt(Hash(seed * 3 + k, k * 5 + 2));
                var b = p + new Vector3(Mathf.Cos(a) * d, -0.15f, Mathf.Sin(a) * d);
                float H = scale * (1.0f + 0.9f * Hash(seed + k, k * 3 + 9));
                float la = a + (Hash(seed - k, k + 4) - 0.5f) * 1.2f, lean = H * (0.18f + 0.30f * Hash(seed + k * 5, 11));
                var ld = new Vector3(Mathf.Cos(la), 0, Mathf.Sin(la));
                var side = new Vector3(-ld.z, 0, ld.x) * (0.035f + 0.02f * scale);
                var mid = b + Vector3.up * (H * 0.55f) + ld * (lean * 0.30f);
                var tip = b + Vector3.up * H + ld * lean;
                var fn = Vector3.Cross(mid - b, side).normalized;
                var n1 = (fn * 0.45f + Vector3.up * 0.9f).normalized;
                var n2 = (-fn * 0.45f + Vector3.up * 0.9f).normalized;
                for (int f = 0; f < 2; f++)
                {
                    var nn = f == 0 ? n1 : n2;
                    Vector3 a0 = b - side, a1 = b + side, m0 = mid - side * 0.8f, m1 = mid + side * 0.8f;
                    if (f == 1) { var tmp = a0; a0 = a1; a1 = tmp; tmp = m0; m0 = m1; m1 = tmp; }
                    if (Vector3.Dot(Vector3.Cross(a1 - a0, m1 - a0), f == 0 ? fn : -fn) < 0) { var tmp = a0; a0 = a1; a1 = tmp; tmp = m0; m0 = m1; m1 = tmp; }
                    mb.Tri(a0, a1, m1, nn, nn, nn, cB, cB, cM);
                    mb.Tri(a0, m1, m0, nn, nn, nn, cB, cM, cM);
                    mb.Tri(m0, m1, tip, nn, nn, nn, cM, cM, cT);
                }
                // 부들: 곧은 줄기 끝의 갈색 이삭
                if (k % 4 == 0)
                {
                    var top = b + Vector3.up * (H + 0.25f) + ld * (lean * 0.25f);
                    mb.Tube(b, top, 0.016f, 0.012f, 4, stalk, stalk, false);
                    mb.Tube(top - (top - b).normalized * 0.34f, top - (top - b).normalized * 0.06f, 0.045f, 0.045f, 6, head, head, true);
                }
            }
        }

        // 구덩이 한가운데 칸인가: 둘레 여덟 칸보다 깊다(같으면 번호가 작은 쪽)
        bool IsCraterCenter(int gx, int gy)
        {
            int i = gy * t.W + gx;
            int c = t.Crater[i];
            if (c < 2 || t.Trench[i] > 0) return false;
            Mat m = (Mat)t.Material[i];
            if (m == Mat.Deep || m == Mat.Shallow || m == Mat.Bridge || m == Mat.Building) return false;
            for (int dy = -1; dy <= 1; dy++)
            for (int dx = -1; dx <= 1; dx++)
            {
                if (dx == 0 && dy == 0) continue;
                int x = gx + dx, y = gy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                int j = y * t.W + x;
                if (t.Crater[j] > c || (t.Crater[j] == c && j < i)) return false;
            }
            return true;
        }

        // 꼭짓점 높이를 쌍선형으로 섞은 땅 높이(세계 좌표 m)
        float GroundAt(float wx, float wz)
        {
            float s = SimTerrain.Cell;
            float fx = wx / s, fz = wz / s;
            int vx = Mathf.FloorToInt(fx), vz = Mathf.FloorToInt(fz);
            float tx = fx - vx, tz = fz - vz;
            float a = CornerHeight(vx, vz), b = CornerHeight(vx + 1, vz), c = CornerHeight(vx, vz + 1), d = CornerHeight(vx + 1, vz + 1);
            return Mathf.Lerp(Mathf.Lerp(a, b, tx), Mathf.Lerp(c, d, tx), tz);
        }

        static readonly Color LipSoil = new Color(0.44f, 0.36f, 0.27f), Clod = new Color(0.30f, 0.22f, 0.14f);

        /// <summary>
        /// 구덩이 둘레의 흙 둔덕: 안쪽은 구덩이 바닥으로 떨어지고 바깥은 풀밭으로 잦아드는 고리.
        /// 땅처럼 그려지도록 땅 꼭짓점과 같은 UV 를 단다(바깥 가장자리는 풀과 섞인다).
        /// </summary>
        void CraterLip(int gx, int gy)
        {
            float s = SimTerrain.Cell;
            // 깊이를 무게로 한 5x5 중심, 네 방향으로 파인 칸 수로 반지름
            float sx = 0, sz = 0, sw = 0;
            for (int dy = -2; dy <= 2; dy++)
            for (int dx = -2; dx <= 2; dx++)
            {
                int x = gx + dx, y = gy + dy;
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                float w = t.Crater[y * t.W + x];
                w *= w;
                sx += (x + 0.5f) * w; sz += (y + 0.5f) * w; sw += w;
            }
            float cxw = sx / sw * s, czw = sz / sw * s;
            int reach = 0;
            for (int dir = 0; dir < 4; dir++)
            {
                int ddx = dir == 0 ? 1 : dir == 1 ? -1 : 0, ddy = dir == 2 ? 1 : dir == 3 ? -1 : 0;
                int k = 1;
                for (; k < 8; k++)
                {
                    int x = gx + ddx * k, y = gy + ddy * k;
                    if (x < 0 || y < 0 || x >= t.W || y >= t.H || t.Crater[y * t.W + x] == 0) break;
                }
                reach += k;
            }
            float R = Mathf.Clamp((reach / 4f) * s, 2.2f, 12f);
            int depth = t.Crater[gy * t.W + gx];
            float lipH = Mathf.Clamp(0.10f + 0.03f * depth, 0.12f, 0.40f);
            var L0 = CornerLayers(gx, gy);
            Color veg = L0.Veg.linear; veg.a = 1f;

            while (mb.Uv0.Count < mb.Verts.Count) mb.Uv0.Add(Vector4.zero);
            while (mb.Uv1.Count < mb.Verts.Count) mb.Uv1.Add(Vector4.zero);
            while (mb.Uv2.Count < mb.Verts.Count) mb.Uv2.Add(Vector4.zero);

            const int segs = 24;
            float[] pr = { 0.62f, 0.80f, 0.92f, 1.02f, 1.12f };          // 반지름 배율
            float[] ph = { 0.08f, 0.85f, 1.00f, 0.50f, 0.04f };          // 둔덕 높이 배율
            float[] pc = { 0.40f, 0.14f, 0.08f, 0.05f, 0.03f };           // 셰이더 구덩이 값(가장자리 밝힘용)
            float[] pb = { 1.00f, 1.00f, 1.00f, 1.00f, 1.00f };          // 맨흙 비율
            int P = pr.Length;
            int start = mb.Verts.Count;
            int seed = gx * 73 + gy * 151;
            for (int a = 0; a < segs; a++)
            {
                float ang = a * Mathf.PI * 2f / segs;
                float jr = 0.90f + 0.20f * Hash(seed + a, 17);
                float jh = 0.75f + 0.5f * Hash(seed + a, 29);
                var d = new Vector3(Mathf.Cos(ang), 0, Mathf.Sin(ang));
                var pos = new Vector3[P];
                for (int j = 0; j < P; j++)
                {
                    float r = R * pr[j] * jr;
                    float wx = cxw + d.x * r, wz = czw + d.z * r;
                    pos[j] = new Vector3(wx, GroundAt(wx, wz) + lipH * ph[j] * jh, wz);
                }
                for (int j = 0; j < P; j++)
                {
                    var pa = pos[Mathf.Max(0, j - 1)]; var pb2 = pos[Mathf.Min(P - 1, j + 1)];
                    float dr = Vector3.Dot(pb2 - pa, d), dh = pb2.y - pa.y;
                    float slope = dh / Mathf.Max(0.05f, dr);
                    // 바깥 두 줄은 밑의 땅(풀, 길, 흙)과 같은 값으로 섞어 이음매를 없앤다
                    float blend = j == P - 1 ? 1f : j == P - 2 ? 0.45f : 0f;
                    var nrm = new Vector3(-slope * d.x, 1f, -slope * d.z).normalized;
                    Color soil = Color.Lerp(LipSoil, CraterSoil, j == 0 ? 0.7f : 0.15f * (1f - Hash(seed + a, j))).linear;
                    Vector4 uv0 = new Vector4(soil.r, soil.g, soil.b, pb[j]);
                    Vector4 uv1 = new Vector4(1f + pc[j], j == 0 ? 0.78f : 1f, 0f, j == 0 ? 0.35f : 0f);
                    Vector4 uv2 = Vector4.zero;
                    Color vcol = veg;
                    if (blend > 0f)
                    {
                        int vx = Mathf.RoundToInt(pos[j].x / s), vy = Mathf.RoundToInt(pos[j].z / s);
                        var Lg = CornerLayers(vx, vy);
                        Color gb = Lg.Bare.linear;
                        uv0 += (new Vector4(gb.r, gb.g, gb.b, Lg.BareW) - uv0) * blend;
                        uv1 += (new Vector4(1f + Lg.Crater * 0.98f, 1f, 0f, Lg.Wet) - uv1) * blend;
                        uv2 = RoadUv(vx, vy) * blend;
                        Color gv = Lg.Veg.linear; gv.a = 1f;
                        vcol = Color.Lerp(veg, gv, blend);
                        nrm = (nrm * (1f - 0.6f * blend) + Vector3.up * (0.6f * blend)).normalized;
                    }
                    mb.Verts.Add(pos[j]);
                    mb.Normals.Add(nrm);
                    mb.Colors.Add(vcol);
                    mb.Uv0.Add(uv0);
                    mb.Uv1.Add(uv1);
                    mb.Uv2.Add(uv2);
                }
            }
            for (int a = 0; a < segs; a++)
            {
                int a0 = start + a * P, a1 = start + ((a + 1) % segs) * P;
                for (int j = 0; j < P - 1; j++)
                {
                    mb.Tris.Add(a0 + j); mb.Tris.Add(a1 + j); mb.Tris.Add(a0 + j + 1);
                    mb.Tris.Add(a0 + j + 1); mb.Tris.Add(a1 + j); mb.Tris.Add(a1 + j + 1);
                }
            }
            // 튕겨 나간 흙덩이
            int clods = 5 + (int)(R * 1.2f);
            for (int k = 0; k < clods; k++)
            {
                float ang = Hash(seed + k, 61) * Mathf.PI * 2f;
                float r = R * (1.05f + 0.9f * Hash(seed + k, 67) * Hash(seed + k, 71));
                float wx = cxw + Mathf.Cos(ang) * r, wz = czw + Mathf.Sin(ang) * r;
                float cs = 0.10f + 0.22f * Hash(seed + k, 73);
                float tone = 0.8f + 0.4f * Hash(seed + k, 79);
                Color cc = Clod * tone; cc.a = 1;
                mb.Blob(new Vector3(wx, GroundAt(wx, wz) + cs * 0.3f, wz), new Vector3(cs, cs * 0.6f, cs * 0.9f), 5, 3, cc * 1.15f, cc * 0.6f, seed + k * 7, 0.3f);
            }
        }

        static readonly Color BagTop = new Color(0.70f, 0.63f, 0.46f), BagLow = new Color(0.44f, 0.38f, 0.27f);
        static readonly Color32 Plank = new Color(0.62f, 0.48f, 0.31f).linear, PlankDark = new Color(0.50f, 0.38f, 0.24f).linear;

        static readonly Color BoardA = new Color(0.53f, 0.46f, 0.37f), BoardB = new Color(0.41f, 0.35f, 0.28f);
        static readonly Color32 PostC = new Color(0.34f, 0.26f, 0.17f).linear, PostTop = new Color(0.50f, 0.40f, 0.27f).linear;
        static readonly Color32 PuddleC = new Color(0.16f, 0.18f, 0.18f).linear;
        // 참호 바닥 흙탕물: 알파 0 = 물, 흙 표시(-8)를 달아 셰이더가 누런 흙탕물로 그린다(마른 철엔 질척한 젖은 진흙)
        static readonly Color32 PuddleMud = new Color(0.20f, 0.16f, 0.11f, 0f).linear;

        bool TrenchAt(int x, int y) => x >= 0 && y >= 0 && x < t.W && y < t.H && t.Trench[y * t.W + x] > 0;

        /// <summary>
        /// 참호 한 칸. 옆 칸이 참호가 아닌 쪽은 널판 옹벽(가로 널판 여러 장 + 1m 마다 말뚝)으로 막고,
        /// 그 위 땅에는 벽돌처럼 엇갈려 쌓은 모래주머니 흉벽(세 단, 위로 갈수록 뒤로 물러남)을 올린다.
        /// 바닥에는 참호 방향을 따라 깔판(레일 두 줄 + 가로 발판, 군데군데 빠짐)과 흙탕물 웅덩이를 깐다.
        /// </summary>
        void TrenchEdges(int gx, int gy, int i)
        {
            float s = SimTerrain.Cell;
            float bottom = CellHeight(i);
            for (int side = 0; side < 4; side++)
            {
                int nx = gx + (side == 0 ? -1 : side == 1 ? 1 : 0), ny = gy + (side == 2 ? -1 : side == 3 ? 1 : 0);
                if (nx < 0 || ny < 0 || nx >= t.W || ny >= t.H) continue;
                int j = ny * t.W + nx;
                if (t.Trench[j] > 0) continue;
                Mat nm = (Mat)t.Material[j];
                if (nm == Mat.Deep || nm == Mat.Shallow || nm == Mat.Building) continue;
                bool alongX = side >= 2;
                float edge = side == 0 ? gx * s : side == 1 ? (gx + 1) * s : side == 2 ? gy * s : (gy + 1) * s;
                Vector3 outward = side == 0 ? Vector3.left : side == 1 ? Vector3.right : side == 2 ? Vector3.back : Vector3.forward;
                var right = alongX ? Vector3.right : Vector3.forward;
                float start = alongX ? gx * s : gy * s;
                Vector3 At(float u, float y) => alongX ? new Vector3(start + u, y, edge) : new Vector3(edge, y, start + u);
                float top = t.Height[j];
                float wallH = Mathf.Max(0.3f, top - bottom + 0.06f);
                int hs = gx * 131 + gy * 71 + side * 17;

                // 널판 옹벽: 바닥부터 땅 높이까지 가로 널판을 쌓는다. 한 장씩 색, 두께, 들뜸이 다르다.
                int rows = Mathf.Clamp(Mathf.RoundToInt(wallH / 0.22f), 2, 8);
                float rh = wallH / rows;
                for (int r = 0; r < rows; r++)
                {
                    float h1 = Hash(hs + r * 3, 7), h2 = Hash(hs + r * 5, 13);
                    Color c = Color.Lerp(BoardA, BoardB, h1) * (0.80f + 0.30f * h2);
                    var cc = At(s * 0.5f + (h2 - 0.5f) * 0.06f, bottom + r * rh) - outward * (0.05f + 0.02f * h1);
                    int wv = mb.Verts.Count;
                    mb.BevelBox(cc, right, outward, s * 0.5f - 0.015f, 0.03f, rh * 0.88f, 0.012f, (c * 0.9f).linear, c.linear);
                    TagWood(wv, bottom, right);
                }
                // 말뚝: 1m 마다, 널판보다 조금 높이 솟는다.
                for (int k = 0; k < 2; k++)
                {
                    float hh = Hash(hs + k, 29);
                    int wv = mb.Verts.Count;
                    mb.BevelBox(At(0.5f + k, bottom) - outward * 0.12f, right, outward, 0.06f, 0.06f, wallH + 0.10f + hh * 0.12f, 0.02f, PostC, PostTop);
                    TagWood(wv, bottom, Vector3.zero);
                }

                // 등불: 몇 칸 걸러 옹벽 말뚝 높이에 쇠 걸쇠로 매단 석유 등. 밤엔 유리가 노랗게 빛나고 둘레 흙벽과 깔판을 비춘다.
                if (wallH > 0.8f && Hash(hs, 61) < 0.11f)
                {
                    float lu = s * (0.30f + 0.40f * Hash(hs, 63));
                    var lp = At(lu, bottom + Mathf.Min(wallH * 0.70f, 1.25f)) - outward * 0.17f;
                    Color32 iron = new Color(0.10f, 0.10f, 0.10f).linear, lglass = new Color(0.55f, 0.42f, 0.22f).linear;
                    lglass.a = 166;   // 늘 켜진 등불(셰이더 lampK)
                    mb.Box(lp + Vector3.up * 0.26f + outward * 0.08f, right, outward, 0.014f, 0.10f, 0.02f, iron);   // 걸쇠
                    mb.Box(lp, right, outward, 0.09f, 0.09f, 0.03f, iron);                                           // 바닥 판
                    mb.Box(lp + Vector3.up * 0.03f, right, outward, 0.07f, 0.07f, 0.16f, lglass);                   // 유리 갓
                    for (int sx = -1; sx <= 1; sx += 2) for (int sz = -1; sz <= 1; sz += 2)                         // 모서리 쇠살
                        mb.Box(lp + right * (0.072f * sx) + outward * (0.072f * sz) + Vector3.up * 0.03f, right, outward, 0.010f, 0.010f, 0.16f, iron);
                    mb.Box(lp + Vector3.up * 0.19f, right, outward, 0.095f, 0.095f, 0.035f, iron);                  // 뚜껑
                    mb.Box(lp + Vector3.up * 0.225f, right, outward, 0.014f, 0.014f, 0.06f, iron);                  // 고리
                    AddLamp(lp + Vector3.up * 0.12f - outward * 0.30f, new Vector3(1f, 0.50f, 0.18f) * 2.4f, 7.5f, lp + Vector3.up * 0.11f);
                }

                // 모래주머니 흉벽: 세 단, 벽돌처럼 반 개씩 엇갈림, 위 단일수록 뒤로 물러나 비탈을 이룬다.
                const float bagL = 0.66f;
                float y = top - 0.03f;
                for (int layer = 0; layer < 3; layer++)
                {
                    float back = 0.46f + layer * 0.10f;
                    for (int k = 0; k < 3; k++)
                    {
                        float u = (k + 0.5f + (layer & 1) * 0.5f) * bagL;
                        if (u > s + 0.05f) continue;
                        int bk = hs + layer * 7 + k;
                        float h1 = Hash(bk, 3), h2 = Hash(bk, 9);
                        Color bc = BagColor(h1, h2, layer);
                        float yaw = (h2 - 0.5f) * 0.16f;
                        var al = Quaternion.Euler(0, yaw * Mathf.Rad2Deg, 0) * right;
                        var ac = Vector3.Cross(Vector3.up, al);
                        var q = At(u + (h1 - 0.5f) * 0.06f, y + layer * 0.21f + h2 * 0.02f) + outward * back;
                        int bv = mb.Verts.Count;
                        // 자루마다 흙을 채운 양이 달라 길이·높이가 조금씩 다르다
                        mb.Sack(q, al, ac, bagL * 0.5f + 0.04f - 0.04f * h2, 0.27f + 0.02f * h1, 0.22f + 0.05f * h1, bc * 0.62f, bc * 1.05f, bk);
                        TagCloth(bv, y, 0f, al);
                    }
                }
                // 흉벽 뒤 흙 둔덕: 참호에서 퍼 올린 흙이 모래주머니 뒤로 낮고 넓게 쌓였다. 흙덩이가 둘레로 굴러 흩어져 있다.
                {
                    float h1 = Hash(hs, 41), h2 = Hash(hs, 43);
                    Color sc = Tone(SpoilSoil, 1.05f + 0.25f * h1);
                    if (Snow) sc = Tone(sc, 0.92f);   // 얼어 짙어진 흙. 눈은 셰이더가 윗면에 얹는다
                    var bp = At(s * 0.5f + (h2 - 0.5f) * 0.3f, top - 0.14f) + outward * (1.05f + 0.20f * h1);
                    var ext = alongX ? new Vector3(s * 0.64f, 0.26f + 0.08f * h2, 0.66f) : new Vector3(0.66f, 0.26f + 0.08f * h2, s * 0.64f);
                    int ev = mb.Verts.Count;
                    mb.Blob(bp, ext, 14, 6, Tone(sc, 1.08f), Tone(sc, 0.72f), hs + 3, 0.14f);
                    for (int k = 0; k < 3; k++)
                    {
                        int ck = hs + k * 19;
                        var cp = At(Hash(ck, 1) * s, top) + outward * (1.5f + 0.9f * Hash(ck, 2));
                        cp.y = GroundAt(cp.x, cp.z) + 0.02f;
                        float cr = 0.07f + 0.08f * Hash(ck, 3);
                        mb.Blob(cp, new Vector3(cr * 1.2f, cr * 0.7f, cr), 5, 3, Tone(sc, 1.0f + 0.15f * Hash(ck, 4)), Tone(sc, 0.55f), ck, 0.35f);
                    }
                    TagEarth(ev, top);
                }
            }

            // 바닥: 깔판과 웅덩이
            bool eW = TrenchAt(gx - 1, gy) || TrenchAt(gx + 1, gy), eN = TrenchAt(gx, gy - 1) || TrenchAt(gx, gy + 1);
            float y0 = bottom + 0.02f;
            Vector3 mid = new Vector3((gx + 0.5f) * s, y0, (gy + 0.5f) * s);
            float hp = Hash(gx * 17 + 5, gy * 23 + 9);
            if (hp < 0.45f)
            {
                int pv = mb.Verts.Count;
                mb.BevelBox(mid + new Vector3((hp - 0.22f) * 1.6f, -0.01f, (Hash(gx, gy * 3) - 0.5f) * 1.2f), Vector3.right, Vector3.forward,
                    0.5f + hp, 0.45f + Hash(gx * 3, gy) * 0.4f, 0.025f, 0.02f, PuddleMud, PuddleMud);
                TagEarth(pv, bottom);
            }
            for (int axis = 0; axis < 2; axis++)
            {
                bool on = axis == 0 ? (eW || !eN) : eN;
                if (!on) continue;
                var al = axis == 0 ? Vector3.right : Vector3.forward;
                var ac = axis == 0 ? Vector3.forward : Vector3.right;
                // 레일 두 줄
                int rv0 = mb.Verts.Count;
                for (int k = -1; k <= 1; k += 2)
                    mb.Box(mid + ac * (k * 0.26f), al, ac, s * 0.5f, 0.04f, 0.07f, PostC);
                TagWood(rv0, y0, al);
                // 가로 발판
                for (int k = 0; k < 9; k++)
                {
                    int sk = gx * 37 + gy * 53 + axis * 11 + k;
                    float h1 = Hash(sk, 1), h2 = Hash(sk, 5);
                    if (h1 < 0.07f) continue;   // 빠진 발판
                    Color c = Color.Lerp(BoardA, BoardB, h2) * (0.75f + 0.25f * h1);
                    var sl = mid + al * (-s * 0.5f + 0.11f + k * 0.222f) + Vector3.up * 0.07f;
                    var tw = Quaternion.Euler(0, (h2 - 0.5f) * 8f, 0) * ac;
                    int wv = mb.Verts.Count;
                    mb.BevelBox(sl, tw, Vector3.Cross(tw, Vector3.up), 0.34f, 0.07f, 0.035f, 0.01f, (c * 0.85f).linear, c.linear);
                    TagWood(wv, y0, tw);
                }
            }
        }


        /// <summary>
        /// 고사리: 땅에서 둥글게 뻗어 활처럼 휘는 잎줄기 아홉~열셋. 줄기 양옆으로 작은 깃잎이 빗살처럼 늘어서
        /// 위에서 보면 별 모양 판이 아니라 깃털 여러 개가 겹친 덤불로 보인다. 깃잎 사이로 땅이 비친다.
        /// </summary>
        void Fern(Vector3 p, float size, int seed)
        {
            int v0 = mb.Verts.Count;
            var up = Vector3.up;
            int n = 6 + (int)(Hash(seed, 1) * 3f);
            Color baseC = new Color(0.21f, 0.32f, 0.11f), tipC = new Color(0.52f + 0.12f * Hash(seed, 2), 0.66f, 0.25f);
            for (int k = 0; k < n; k++)
            {
                int sd = seed + k * 17;
                float a = (k / (float)n + Hash(seed, 3)) * 6.283f + (Hash(sd, 4) - 0.5f) * 0.5f;
                var dir = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                var side = new Vector3(-dir.z, 0, dir.x);
                float len = size * (0.80f + 0.50f * Hash(sd, 5));
                float lift = 0.55f + 0.45f * Hash(sd, 7), droop = len * (0.45f + 0.30f * Hash(sd, 8));
                float bend = (Hash(sd, 9) - 0.5f) * 0.6f;
                float tone = 0.88f + 0.24f * Hash(sd, 6);
                System.Func<float, Vector3> at = t => p + up * 0.04f + dir * (len * t) + side * (bend * len * t * t) + up * (lift * len * t - droop * t * t);
                // 깃잎 띠: 줄기 점 사이마다 양옆으로 뾰족한 깃잎 하나씩(줄기 점을 이웃 깃잎과 함께 쓴다).
                // 정점은 마디마다 셋(줄기, 왼 끝, 오른 끝)이라 가볍고, 윤곽은 톱니처럼 깃잎이 줄지어 보인다.
                const int segs = 8;
                int baseV = mb.Verts.Count;
                for (int j = 0; j <= segs; j++)
                {
                    float t = j / (float)segs;
                    var c = at(t);
                    var fwd = (at(Mathf.Min(1f, t + 0.05f)) - at(Mathf.Max(0f, t - 0.05f))).normalized;
                    var nrm = Vector3.Cross(fwd, side).normalized; if (nrm.y < 0) nrm = -nrm;
                    Color32 cs = Tone(Color.Lerp(baseC, tipC, t * 0.5f), tone * 0.92f).linear;
                    mb.Verts.Add(c); mb.Normals.Add(nrm); mb.Colors.Add(cs);
                    if (j == segs) break;
                    // 이 마디와 다음 마디 사이의 깃잎 한 쌍(가운데가 가장 길다)
                    float tm = (j + 0.5f) / segs;
                    var pc = at(tm);
                    var pf = (at(Mathf.Min(1f, tm + 0.05f)) - at(Mathf.Max(0f, tm - 0.05f))).normalized;
                    float pl = size * 0.30f * Mathf.Sin(Mathf.PI * Mathf.Min(1f, 0.12f + tm * 1.0f)) * (1f - 0.30f * tm);
                    Color32 ct = Tone(Color.Lerp(baseC, tipC, 0.40f + tm * 0.60f), tone * (1.04f + 0.10f * Hash(sd + j, 3))).linear;
                    for (int s2 = -1; s2 <= 1; s2 += 2)
                    {
                        var tip = pc + (side * s2 * 0.86f + pf * 0.40f - up * 0.20f).normalized * pl;
                        mb.Verts.Add(tip); mb.Normals.Add((nrm + side * s2 * 0.2f).normalized); mb.Colors.Add(ct);
                    }
                }
                for (int j = 0; j < segs; j++)
                {
                    int a0 = baseV + j * 3, a1 = a0 + 3, l = a0 + 1, r = a0 + 2;
                    // 위에서 볼 때 앞면이 되도록 감는다(왼쪽 깃잎: 줄기 다음 점, 줄기 점, 끝 / 오른쪽은 반대)
                    var A = mb.Verts[a0]; var B = mb.Verts[a1];
                    AddTriUp(a0, a1, l, A, B, mb.Verts[l]);
                    AddTriUp(a0, a1, r, A, B, mb.Verts[r]);
                }
            }
            MarkSway(v0, p, size * 0.6f, 0.06f * size, 0f, 0.05f, 0f);
        }

        /// <summary>둘레 r 칸 안의 포탄 구덩이 수.</summary>
        int ShellHits(int gx, int gy, int r)
        {
            int n = 0;
            for (int y = gy - r; y <= gy + r; y++)
            for (int x = gx - r; x <= gx + r; x++)
            {
                if (x < 0 || y < 0 || x >= t.W || y >= t.H) continue;
                if (t.Crater[y * t.W + x] > 0) n++;
            }
            return n;
        }

        /// <summary>
        /// 포탄에 맞은 나무: 줄기가 부러져 하얀 생나무 가시가 삐죽 솟고, 윗동은 옆으로 쓰러져 잎이 아직 붙어 있다.
        /// 여러 발 맞았으면 밑동만 짧게 남는다. 불탄 숲(burnt)은 검게 그을린 줄기만 서 있다.
        /// </summary>
        void ShatteredTree(Vector3 p, float r1, float r2, float r3, int gx, int gy, int hits, bool burnt)
        {
            bool pine = Hash(gx / 14 + 3, gy / 14 + 9) > 0.62f ? r3 > 0.2f : r3 > 0.85f;
            float size = 0.80f + 0.45f * r1;
            var up = Vector3.up;
            Color bark = burnt ? new Color(0.09f, 0.075f, 0.065f) : pine ? new Color(0.30f, 0.20f, 0.12f) : new Color(0.31f, 0.25f, 0.18f);
            Color bark1 = burnt ? new Color(0.16f, 0.13f, 0.11f) : Tone(bark, 1.25f);
            Color wood = burnt ? new Color(0.19f, 0.14f, 0.10f) : new Color(0.84f, 0.74f, 0.56f);   // 갓 부러진 생나무 속
            bool stumpOnly = hits >= 3 && !burnt;
            float stumpH = (burnt ? 3.2f + 3.0f * r2 : stumpOnly ? 0.8f + 1.0f * r2 : 2.0f + 2.6f * r2) * size;
            float rad = (pine ? 0.25f : 0.32f) * size;
            float la = r1 * 6.283f;
            var lean = new Vector3(Mathf.Cos(la), 0, Mathf.Sin(la));
            var top = p + up * stumpH + lean * stumpH * 0.07f;
            float topR = burnt ? rad * 0.45f : rad * 0.85f;
            mb.Tube(p - up * 0.25f, top, rad, topR, 7, bark.linear, bark1.linear);
            // 부러진 자리: 둘레를 따라 길고 짧은 나무 가시가 삐죽빼죽
            mb.Cylinder(top - up * 0.06f, topR * 0.92f, topR * 0.7f, 0.08f, 7, wood.linear, Tone(wood, 0.9f).linear);
            int ns = 6 + (int)(r3 * 5f);
            for (int k = 0; k < ns; k++)
            {
                float a = (k / (float)ns) * 6.283f + r2 * 3f;
                var o = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                float h = Hash(gx * 7 + k, gy * 3 + k * 5);
                float len = (0.25f + 1.1f * h * h) * size * (burnt ? 0.8f : 1f);
                var b0 = top + o * topR * 0.65f - up * 0.12f;
                var dir = (up + o * (0.18f + 0.25f * h) + lean * 0.15f).normalized;
                mb.Tube(b0, b0 + dir * len, topR * (0.30f + 0.15f * h), 0.012f, 4, (h > 0.5f ? bark1 : wood).linear, Tone(wood, 1.08f).linear, false);
            }
            // 줄기에 남은 부러진 가지
            int nl = burnt ? 3 : 2;
            for (int k = 0; k < nl; k++)
            {
                if (stumpH < 1.6f) break;
                float a = (r3 + k * 0.37f) * 6.283f;
                var d = new Vector3(Mathf.Cos(a), 0.30f + 0.25f * k, Mathf.Sin(a)).normalized;
                var b0 = p + up * stumpH * (0.45f + 0.22f * k);
                mb.Tube(b0, b0 + d * (0.55f + 0.7f * Hash(gx + k, gy - k)) * size, rad * 0.28f, rad * 0.07f, 5, bark.linear, bark1.linear, false);
            }
            if (burnt) return;

            // 쓰러진 윗동: 부러진 끝은 밑동 곁에, 우듬지는 바깥으로. 잎은 아직 푸르다
            float fa = la + 1.0f + r2 * 1.4f;
            var fall = new Vector3(Mathf.Cos(fa), 0, Mathf.Sin(fa));
            var side = new Vector3(-fall.z, 0, fall.x);
            float L = (stumpOnly ? 6.5f : 4.8f) * size * (pine ? 1.1f : 0.9f);
            float gy0 = p.y + 0.1f;
            var a0 = new Vector3(p.x, gy0 + topR * 0.9f, p.z) + fall * (rad + 0.25f);
            var a1 = a0 + fall * L + up * (0.15f + 0.3f * r3);
            mb.Tube(a0, a1, topR * 0.95f, topR * 0.25f, 6, bark.linear, bark1.linear);
            mb.Cylinder(a0 - fall * 0.05f - up * topR * 0.9f, topR * 0.85f, topR * 0.85f, 0.02f, 6, wood.linear, wood.linear);
            for (int k = 0; k < 4; k++)
            {
                float h = Hash(gx * 13 + k, gy * 11 - k);
                var o = (-fall + side * (h - 0.5f) * 0.9f + up * 0.25f).normalized;
                var b0 = a0 + side * (h - 0.5f) * topR;
                mb.Tube(b0, b0 + o * (0.25f + 0.6f * h) * size, topR * 0.22f, 0.01f, 4, wood.linear, Tone(wood, 1.05f).linear, false);
            }
            int seed = gx * 97 + gy * 31;
            if (pine)
            {
                // 누운 전나무: 줄기 따라 가지가 양옆과 위로 뻗고 땅 쪽 가지는 눌려 있다
                Color baseG = new Color(0.13f + 0.04f * r2, 0.27f + 0.06f * r1, 0.15f + 0.04f * r3);
                for (int k = 0; k < 14; k++)
                {
                    float f = 0.25f + 0.72f * (k / 13f);
                    var c = Vector3.Lerp(a0, a1, f);
                    float ang = k * 2.39996f + r1 * 6.283f;
                    var d = (side * Mathf.Cos(ang) + up * Mathf.Max(0.05f, Mathf.Sin(ang)) * 0.9f + fall * 0.35f).normalized;
                    float len = (2.2f - 1.6f * f) * size;
                    mb.Frond(c, d, len, (0.5f - 0.2f * f) * size, len * 0.35f, 0.05f, Tone(baseG, 0.62f).linear, (Tone(baseG, 1.45f) * new Color(1.08f, 1.12f, 0.80f)).linear, seed + k);
                }
            }
            else
            {
                Color leaf = new Color(0.22f + 0.08f * r2, 0.37f + 0.10f * r1, 0.12f + 0.05f * r3);
                Color lit = Tone(leaf, 1.05f) * new Color(1.06f, 1.04f, 0.84f), dark = Tone(leaf, 0.45f); lit.a = 1f;
                float cr = (2.0f + 0.6f * r2) * size;
                for (int k = 0; k < 6; k++)
                {
                    float f = 0.55f + 0.45f * Hash(seed + k, 3);
                    var c = Vector3.Lerp(a0, a1, f) + side * (Hash(seed + k, 5) - 0.5f) * cr * 1.2f + up * cr * (0.12f + 0.12f * Hash(seed + k, 6));
                    float rr = cr * (0.45f + 0.20f * Hash(seed + k, 7));
                    mb.Blob(c, new Vector3(rr, rr * 0.45f, rr), 7, 4, Tone(lit, 0.82f + 0.2f * Hash(seed + k, 8)), dark, seed + k * 13, 0.22f);
                }
            }
            // 둘레에 흩어진 나무 조각과 꺾인 잔가지
            for (int k = 0; k < 7; k++)
            {
                float h1 = Hash(seed + k, 21), h2 = Hash(seed - k, 22);
                float a = h1 * 6.283f, d = 0.6f + 2.4f * h2;
                var c = new Vector3(p.x + Mathf.Cos(a) * d, gy0 + 0.03f, p.z + Mathf.Sin(a) * d);
                var o = new Vector3(Mathf.Cos(a * 3f), 0, Mathf.Sin(a * 3f));
                if (k < 4) mb.Box(c, o, new Vector3(-o.z, 0, o.x), (0.25f + 0.35f * h2) * size, 0.10f * size, 0.06f, (k % 2 == 0 ? wood : bark1).linear);
                else mb.Tube(c, c + (o + up * 0.15f) * (0.8f + 0.8f * h1) * size, 0.05f * size, 0.02f, 4, bark.linear, bark1.linear, false);
            }
        }

        /// <summary>쓰러진 통나무: 이끼 낀 등, 부러진 밑동 쪽 밝은 나뭇결.</summary>
        void FallenLog(Vector3 p, float r1, float r3, bool burnt)
        {
            float a = r1 * 6.283f, len = 3.4f + 2.4f * r3, rad = 0.38f + 0.14f * r3;
            var d = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
            Color bark = burnt ? new Color(0.12f, 0.10f, 0.09f) : new Color(0.27f, 0.21f, 0.15f);
            Color moss = burnt ? new Color(0.16f, 0.13f, 0.11f) : new Color(0.30f, 0.38f, 0.15f);
            Vector3 a0 = p - d * len * 0.5f + Vector3.up * rad * 0.7f, a1 = p + d * len * 0.5f + Vector3.up * rad * 0.6f;
            mb.Tube(a0, a1, rad, rad * 0.8f, 7, bark.linear, Tone(bark, 1.1f).linear);
            // 이끼: 통나무 등에 얹힌 얇은 덮개
            mb.Tube(a0 + d * 0.3f + Vector3.up * rad * 0.35f, a1 - d * 0.5f + Vector3.up * rad * 0.30f, rad * 0.72f, rad * 0.55f, 6, moss.linear, Tone(moss, 1.15f).linear);
            // 부러진 가지 둘
            for (int k = 0; k < 2; k++)
            {
                var b0 = Vector3.Lerp(a0, a1, 0.35f + 0.35f * k);
                var sd = new Vector3(-d.z, 0, d.x) * (k == 0 ? 1f : -1f);
                mb.Tube(b0, b0 + sd * (0.7f + 0.3f * r3) + Vector3.up * 0.35f + d * 0.3f, rad * 0.35f, rad * 0.15f, 5, bark.linear, bark.linear);
            }
        }

        void Bush(Vector3 p, float size, int gx, int gy)
        {
            int v0 = mb.Verts.Count;
            BushMesh(p, size, gx, gy);
            MarkSway(v0, p, size * 1.2f, 0.10f * size, 0.1f, 0.03f);
        }

        void BushMesh(Vector3 p, float size, int gx, int gy)
        {
            // 덤불: 낮게 퍼진 잎 뭉치 몇 개. 아래는 짙고 위는 볕을 받는다.
            Color c = new Color(0.22f + 0.08f * Hash(gx, gy + 3), 0.36f + 0.08f * Hash(gx + 5, gy), 0.13f + 0.04f * Hash(gx + 2, gy + 9));
            int seed = gx * 53 + gy * 19;
            int cv = mb.Verts.Count;
            Color lit = Tone(c, 1.12f) * new Color(1.06f, 1.05f, 0.85f); lit.a = 1f;
            mb.Blob(p + Vector3.up * size * 0.30f, new Vector3(size * 0.85f, size * 0.55f, size * 0.85f), 8, 4, Tone(c, 0.95f), Tone(c, 0.45f), seed, 0.14f);
            int n = 4 + (int)(Hash(seed, 1) * 3f);
            for (int k = 0; k < n; k++)
            {
                float a = (k / (float)n + Hash(seed, 2)) * 6.283f;
                float rr = size * (0.42f + 0.22f * Hash(seed + k, 3));
                var o = new Vector3(Mathf.Cos(a) * size * 0.62f, size * (0.30f + 0.25f * Hash(seed + k, 5)), Mathf.Sin(a) * size * 0.62f);
                float hv = 0.88f + 0.24f * Hash(seed + k, 6);
                mb.Blob(p + o, new Vector3(rr, rr * 0.80f, rr), 7, 4, Tone(lit, hv), Tone(c, 0.50f * hv), seed + k * 11, 0.18f);
            }
            // 겉잎: 덩어리 겉에 작은 잎을 비늘처럼 꽂아 윤곽을 들쭉날쭉하게 만든다(매끈한 공처럼 보이지 않게)
            LeafSpray(p + Vector3.up * size * 0.40f, new Vector3(size * 1.12f, size * 0.72f, size * 1.12f), 22 + (int)(Hash(seed, 8) * 10f), size * 0.34f, c, lit, seed);
            // 작은 잔잎 한 겹 더: 덩어리 겉을 촘촘히 덮어 윤곽이 잎 끝으로 잘게 부서진다
            LeafSpray(p + Vector3.up * size * 0.40f, new Vector3(size * 1.40f, size * 0.95f, size * 1.40f), 44 + (int)(Hash(seed, 12) * 16f), size * 0.26f, c, lit, seed * 7 + 3);
            CanopyShade(cv, p + Vector3.up * size * 0.30f, new Vector3(size * 1.45f, size * 0.95f, size * 1.45f), 0.48f);
        }

        /// <summary>
        /// 잎 덩어리 전체에 속 그늘을 입힌다: 덩어리 중심(c, 반지름 rad) 가까운 꼭짓점·안쪽을 보는 면·아래쪽은 deep 배까지 어둡게,
        /// 바깥 위를 보는 겉면은 조금 밝고 따뜻하게. 덩이 사이 틈이 깊은 그늘로 읽혀 둥근 혹이 아니라 잎 무리가 겹친 수관이 된다.
        /// </summary>
        void CanopyShade(int from, Vector3 c, Vector3 rad, float deep)
        {
            for (int i = from; i < mb.Verts.Count; i++)
            {
                var d = mb.Verts[i] - c;
                var q = new Vector3(d.x / rad.x, d.y / rad.y, d.z / rad.z);
                float r = q.magnitude;
                var qn = r > 1e-4f ? q / r : Vector3.up;
                float outer = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.30f, 0.95f, r));
                float face = Mathf.Clamp01(Vector3.Dot(mb.Normals[i], qn) * 0.5f + 0.5f);
                float low = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(-0.85f, 0.35f, q.y));
                float k = Mathf.Lerp(deep, 1f, Mathf.Clamp01(outer * 0.50f + face * 0.25f + low * 0.25f));
                float rim = outer * face * Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.15f, 0.85f, qn.y)) * 0.16f;
                Color32 col = mb.Colors[i];
                float m = k * (1f + rim);
                col.r = (byte)Mathf.Min(255f, col.r * m * (1f + rim * 0.15f));
                col.g = (byte)Mathf.Min(255f, col.g * m);
                col.b = (byte)Mathf.Min(255f, col.b * m * (1f - rim * 0.25f));
                mb.Colors[i] = col;
                // 잎 법선을 덩어리 바깥 방향 쪽으로 반쯤 돌린다: 잎 한 장 한 장이 따로 번쩍이는 각진 플라스틱 대신
                // 덩어리 전체가 둥글게 볕을 받고, 잎 낱장의 결은 조금만 남는다(큰 게임들의 나무 법선 처리)
                var sn = new Vector3(q.x / rad.x, q.y / rad.y, q.z / rad.z);
                if (sn.sqrMagnitude > 1e-8f)
                    mb.Normals[i] = Vector3.Lerp(mb.Normals[i], sn.normalized, 0.60f).normalized;
            }
        }

        /// <summary>둥근 잎 덩어리 겉면에 바깥으로 살짝 들린 작은 잎(마름모 두 삼각형)을 흩뿌린다. 위쪽 잎은 밝고 아래·안쪽은 짙다.</summary>
        void LeafSpray(Vector3 c, Vector3 rad, int count, float leafLen, Color dark, Color lit, int seed)
        {
            for (int k = 0; k < count; k++)
            {
                float u = Hash(seed + k * 7, 31), v = Hash(seed - k * 3, 47), w = Hash(seed + k, 59);
                float a = u * 6.283f, y = -0.25f + 1.20f * Mathf.Sqrt(v);   // 위쪽에 더 많이
                y = Mathf.Min(y, 0.98f);
                float rxz = Mathf.Sqrt(Mathf.Max(0f, 1f - y * y));
                var d = new Vector3(Mathf.Cos(a) * rxz, y, Mathf.Sin(a) * rxz);
                var pos = c + new Vector3(d.x * rad.x, d.y * rad.y, d.z * rad.z) * (0.86f + 0.12f * w);
                var refv = Mathf.Abs(d.y) > 0.9f ? Vector3.right : Vector3.up;
                var t1 = Vector3.Cross(d, refv).normalized;
                float spin = w * 6.283f;
                var t2 = Vector3.Cross(d, t1);
                var tan = t1 * Mathf.Cos(spin) + t2 * Mathf.Sin(spin);
                var axis = (tan + d * 0.55f).normalized;
                float L = leafLen * (0.75f + 0.5f * Hash(seed + k, 71));
                var side = Vector3.Cross(d, axis).normalized * L * 0.24f;
                var b0 = pos - axis * L * 0.35f; var mid = b0 + axis * L * 0.45f; var tip = b0 + axis * L;
                var nn = (d * 0.7f + Vector3.up * 0.5f).normalized;
                float lk = Mathf.Clamp01(d.y * 0.6f + 0.45f) * (0.85f + 0.30f * Hash(seed + k, 83));
                Color32 cb = Tone(Color.Lerp(dark, lit, lk * 0.7f), 0.85f).linear, ct = Tone(Color.Lerp(dark, lit, lk), 1.05f).linear;
                int vi = mb.Verts.Count;
                mb.Verts.Add(b0); mb.Verts.Add(mid + side); mb.Verts.Add(tip); mb.Verts.Add(mid - side);
                mb.Normals.Add(nn); mb.Normals.Add(nn); mb.Normals.Add(nn); mb.Normals.Add(nn);
                mb.Colors.Add(cb); mb.Colors.Add(Color32.Lerp(cb, ct, 0.5f)); mb.Colors.Add(ct); mb.Colors.Add(Color32.Lerp(cb, ct, 0.5f));
                if (Vector3.Dot(Vector3.Cross(mid + side - b0, tip - b0), d) >= 0f) { mb.Tris.Add(vi); mb.Tris.Add(vi + 1); mb.Tris.Add(vi + 2); mb.Tris.Add(vi); mb.Tris.Add(vi + 2); mb.Tris.Add(vi + 3); }
                else { mb.Tris.Add(vi); mb.Tris.Add(vi + 2); mb.Tris.Add(vi + 1); mb.Tris.Add(vi); mb.Tris.Add(vi + 3); mb.Tris.Add(vi + 2); }
            }
        }

        /// <summary>이미 넣은 세 정점으로 위(하늘)를 보는 삼각형을 만든다.</summary>
        void AddTriUp(int i0, int i1, int i2, Vector3 a, Vector3 b, Vector3 c)
        {
            if (Vector3.Cross(b - a, c - a).y >= 0f) { mb.Tris.Add(i0); mb.Tris.Add(i1); mb.Tris.Add(i2); }
            else { mb.Tris.Add(i0); mb.Tris.Add(i2); mb.Tris.Add(i1); }
        }

        // 건물 한 채(이어진 건물 칸 묶음). 묶음의 가장 앞 칸이 있는 구획에서만 만든다.
        void BuildHouse(int start, int cx, int cy)
        {
            comp.Clear(); stack.Clear(); stack.Push(start); visited.Add(start);
            int minX = int.MaxValue, minY = int.MaxValue, maxX = -1, maxY = -1, anchor = int.MaxValue;
            float gMin = float.MaxValue, gMax = float.MinValue;
            while (stack.Count > 0 && comp.Count < 600)
            {
                int i = stack.Pop(); comp.Add(i);
                int x = i % t.W, y = i / t.W;
                if (i < anchor) anchor = i;
                minX = Mathf.Min(minX, x); maxX = Mathf.Max(maxX, x); minY = Mathf.Min(minY, y); maxY = Mathf.Max(maxY, y);
                gMin = Mathf.Min(gMin, t.Height[i]); gMax = Mathf.Max(gMax, t.Height[i]);
                if (x > 0 && IsBuilding(x - 1, y) && visited.Add(i - 1)) stack.Push(i - 1);
                if (x < t.W - 1 && IsBuilding(x + 1, y) && visited.Add(i + 1)) stack.Push(i + 1);
                if (y > 0 && IsBuilding(x, y - 1) && visited.Add(i - t.W)) stack.Push(i - t.W);
                if (y < t.H - 1 && IsBuilding(x, y + 1) && visited.Add(i + t.W)) stack.Push(i + t.W);
            }
            int ax = anchor % t.W, ay = anchor / t.W;
            if (ax / C != cx || ay / C != cy) return;   // 다른 구획이 만든다
            float s = SimTerrain.Cell;
            int w = maxX - minX + 1, l = maxY - minY + 1;
            bool rect = comp.Count == w * l;
            float hs = Hash(minX * 3 + 1, minY * 5 + 2), hs2 = Hash(minX + 9, minY + 4);
            float tone = 0.92f + 0.10f * hs2;
            Color wall = hs > 0.66f ? new Color(0.82f, 0.76f, 0.63f) : hs > 0.33f ? new Color(0.85f, 0.81f, 0.73f) : new Color(0.79f, 0.68f, 0.53f);   // 회칠·흙벽: 볕에 하얗게 날아가지 않을 만큼
            wall = Tone(wall, tone);
            // 지붕 빛: 새 주홍 기와, 바랜 기와, 짙은 밤빛 기와, 검붉은 기와, 푸른 잿빛 슬레이트, 이끼 낀 갈색 기와
            float hr = Hash(minX + 57, minY + 23);
            Color roof = hr < 0.26f ? new Color(0.70f, 0.40f, 0.28f) : hr < 0.44f ? new Color(0.72f, 0.50f, 0.38f) : hr < 0.60f ? new Color(0.50f, 0.30f, 0.23f)
                       : hr < 0.74f ? new Color(0.56f, 0.27f, 0.22f) : hr < 0.88f ? new Color(0.46f, 0.49f, 0.54f) : new Color(0.52f, 0.45f, 0.35f);
            float b0 = gMin - 1f;
            float floors = (w * l >= 30 && hs > 0.4f) ? 2 : 1;
            float top = gMax + 3.1f * floors;
            float X0 = minX * s, X1 = (maxX + 1) * s, Z0 = minY * s, Z1 = (maxY + 1) * s;
            bool ruined = false;
            foreach (int i in comp)
            {
                int gx = i % t.W, gy = i / t.W;
                if (IsMat(gx - 1, gy, Mat.Rubble) || IsMat(gx + 1, gy, Mat.Rubble) || IsMat(gx, gy - 1, Mat.Rubble) || IsMat(gx, gy + 1, Mat.Rubble)) { ruined = true; break; }
            }
            if (!rect && !ruined)
            {
                // 겹친 집채(ㄱ자·ㄷ자): 회칠 벽에 층마다 창(테·창살·창턱·인방), 층 사이 띠와 처마 돌림띠,
                // 몇 칸마다 벽기둥과 빗물받이 관, 아스팔트 평지붕(칸마다 얼룩진 방수포), 갓돌 얹은 난간,
                // 옥상에는 채광창·환기구·굴뚝·물탱크.
                YardFence(minX, minY, maxX, maxY, minX + w / 2, hs);
                Color32 rim = Tone(wall, 0.82f).linear, cope = Tone(wall, 1.05f).linear;
                bool nestUsed = false, hutUsed = false; int warItems = 0;   // 한 채에 둥지·계단실은 하나씩, 전쟁 물건은 셋까지
                // 셋에 둘은 기와 얹은 겹박공 집(ㄱ자면 날개 지붕이 몸채 지붕에 파고든다), 나머지는 평지붕 건물
                bool pitched = Hash(minX + 41, minY + 13) > 0.22f;
                foreach (int i in comp)
                {
                    int gx = i % t.W, gy = i / t.W;
                    float bx = gx * s, bz = gy * s;
                    if (pitched)
                    {
                        if (!IsBuilding(gx, gy - 1)) CompoundWall(new Vector3(bx, 0, bz), new Vector3(bx + s, 0, bz), Vector3.back, b0, gMin, top, floors, wall, gx + gy * 7, gx, gy, 0, false, false, default, false);
                        if (!IsBuilding(gx + 1, gy)) CompoundWall(new Vector3(bx + s, 0, bz), new Vector3(bx + s, 0, bz + s), Vector3.right, b0, gMin, top, floors, wall, gx * 3 + gy, gy, gx, 1, false, false, default, false);
                        if (!IsBuilding(gx, gy + 1)) CompoundWall(new Vector3(bx + s, 0, bz + s), new Vector3(bx, 0, bz + s), Vector3.forward, b0, gMin, top, floors, wall, gx * 5 + gy * 2, gx, gy, 2, false, false, default, false);
                        if (!IsBuilding(gx - 1, gy)) CompoundWall(new Vector3(bx, 0, bz + s), new Vector3(bx, 0, bz), Vector3.left, b0, gMin, top, floors, wall, gx * 9 + gy * 4, gy, gx, 3, false, false, default, false);
                        continue;
                    }
                    float rfh = Hash(gx * 13 + 5, gy * 7 + 3);
                    Color32 rf = Tone(new Color(0.47f, 0.46f, 0.43f), 0.95f + 0.08f * rfh).linear;
                    FlatRoofQuad(bx, bz, bx + s, bz + s, top, rf, hs * 13f);
                    bool sN = !IsBuilding(gx, gy - 1), sE = !IsBuilding(gx + 1, gy), sS = !IsBuilding(gx, gy + 1), sW = !IsBuilding(gx - 1, gy);
                    if (sN) CompoundWall(new Vector3(bx, 0, bz), new Vector3(bx + s, 0, bz), Vector3.back, b0, gMin, top, floors, wall, gx + gy * 7, gx, gy, 0);
                    if (sE) CompoundWall(new Vector3(bx + s, 0, bz), new Vector3(bx + s, 0, bz + s), Vector3.right, b0, gMin, top, floors, wall, gx * 3 + gy, gy, gx, 1);
                    if (sS) CompoundWall(new Vector3(bx + s, 0, bz + s), new Vector3(bx, 0, bz + s), Vector3.forward, b0, gMin, top, floors, wall, gx * 5 + gy * 2, gx, gy, 2);
                    if (sW) CompoundWall(new Vector3(bx, 0, bz + s), new Vector3(bx, 0, bz), Vector3.left, b0, gMin, top, floors, wall, gx * 9 + gy * 4, gy, gx, 3);
                    // 난간과 갓돌
                    if (sN) { mb.Box(new Vector3(bx + s * 0.5f, top, bz + 0.12f), Vector3.right, Vector3.forward, s * 0.5f, 0.12f, 0.50f, rim); mb.Box(new Vector3(bx + s * 0.5f, top + 0.50f, bz + 0.12f), Vector3.right, Vector3.forward, s * 0.5f + 0.02f, 0.18f, 0.07f, cope); }
                    if (sE) { mb.Box(new Vector3(bx + s - 0.12f, top, bz + s * 0.5f), Vector3.right, Vector3.forward, 0.12f, s * 0.5f, 0.50f, rim); mb.Box(new Vector3(bx + s - 0.12f, top + 0.50f, bz + s * 0.5f), Vector3.right, Vector3.forward, 0.18f, s * 0.5f + 0.02f, 0.07f, cope); }
                    if (sS) { mb.Box(new Vector3(bx + s * 0.5f, top, bz + s - 0.12f), Vector3.right, Vector3.forward, s * 0.5f, 0.12f, 0.50f, rim); mb.Box(new Vector3(bx + s * 0.5f, top + 0.50f, bz + s - 0.12f), Vector3.right, Vector3.forward, s * 0.5f + 0.02f, 0.18f, 0.07f, cope); }
                    if (sW) { mb.Box(new Vector3(bx + 0.12f, top, bz + s * 0.5f), Vector3.right, Vector3.forward, 0.12f, s * 0.5f, 0.50f, rim); mb.Box(new Vector3(bx + 0.12f, top + 0.50f, bz + s * 0.5f), Vector3.right, Vector3.forward, 0.18f, s * 0.5f + 0.02f, 0.07f, cope); }
                    // 옥상 설비(가장자리 칸은 피한다)
                    if (sN || sE || sS || sW) continue;
                    float it = Hash(gx * 5 + 3, gy * 11 + 2);
                    var q = new Vector3(bx + s * 0.5f, top, bz + s * 0.5f);
                    RoofItem(q, it);
                    if (warItems < 3)
                    {
                        int kind = RoofWarItem(q, it, gx * 29 + gy * 13, wall, !nestUsed, !hutUsed);
                        if (kind == 1) nestUsed = true;
                        if (kind == 2) hutUsed = true;
                        if (kind != 0) warItems++;
                    }
                }
                if (pitched) CrossGables(minX, minY, top, gMin, wall, roof, hs);
                return;
            }
            if (!rect || ruined)
            {
                // 모양이 반듯하지 않거나 옆 칸이 무너졌으면(포격 맞은 집): 칸마다 들쭉날쭉 부서진 두꺼운 벽(창 구멍과 그을음),
                // 일부만 남은 지붕, 무너진 안쪽에는 잔해 둔덕·벽 덩어리·기와 조각·그을린 들보.
                Color32 rf = Tone(new Color(0.55f, 0.50f, 0.44f), 0.9f).linear;
                Color32 hole = new Color(0.05f, 0.045f, 0.04f).linear, soot = Tone(wall, 0.45f).linear;
                Color wallSide = Tone(wall, 0.80f);
                const float th = 0.18f;
                ruinCells.Clear();
                foreach (int i in comp) ruinCells.Add(i);
                // 반듯한 집이 포격을 맞으면: 한쪽 끝은 기와 지붕이 남고, 나머지는 무너져 그을린 서까래만 앙상하다
                bool rAlongX = w >= l;
                int dimA = rAlongX ? w : l, dimC = rAlongX ? l : w;
                // 축 양 끝에서 칸이 꽉 찬 줄이 몇 줄 이어지는지 센다: 더 많이 남은 끝에 지붕이 남는다
                int nLo = 0, nHi = 0;
                for (int a = 0; a < dimA; a++) { bool full = true; for (int c = 0; c < dimC && full; c++) full = rAlongX ? IsBuilding(minX + a, minY + c) : IsBuilding(minX + c, minY + a); if (!full) break; nLo++; }
                for (int a = dimA - 1; a >= 0; a--) { bool full = true; for (int c = 0; c < dimC && full; c++) full = rAlongX ? IsBuilding(minX + a, minY + c) : IsBuilding(minX + c, minY + a); if (!full) break; nHi++; }
                bool keepLow = nLo > nHi || (nLo == nHi && hs2 > 0.5f);
                int kn = Mathf.Min(keepLow ? nLo : nHi, Mathf.CeilToInt((0.30f + 0.40f * hs) * dimA));
                float keepF = (float)kn / dimA;
                bool broken = kn >= 1 && dimA >= 2 && dimC >= 2;
                if (broken) BrokenRoof(X0, Z0, X1, Z1, top, gMin, wall, roof, rAlongX, keepLow, keepF, hs, minX, minY);
                foreach (int i in comp)
                {
                    int gx = i % t.W, gy = i / t.W;
                    float bx = gx * s, bz = gy * s, hh = Hash(gx * 3 + 7, gy * 5 + 1);
                    float tp = top - 0.3f - 2.4f * hh * hh;
                    bool roofed = hh < 0.32f;
                    if (broken)
                    {
                        float tc = rAlongX ? (gx - minX + 0.5f) / w : (gy - minY + 0.5f) / l;
                        roofed = keepLow ? tc < keepF : tc > 1f - keepF;
                        if (roofed) tp = top;
                    }
                    if (roofed && broken) { }
                    else if (roofed)
                    {
                        Vector3 a = new Vector3(bx, tp, bz), b = new Vector3(bx + s, tp, bz), c = new Vector3(bx + s, tp, bz + s), d = new Vector3(bx, tp, bz + s);
                        mb.Quad(a, d, c, b, Vector3.up, rf);
                    }
                    else RubbleCell(gx, gy, gMin + 0.05f, false, wall);
                    // 바깥 벽: 칸마다 네 토막, 토막마다 높이가 다르다(모서리 쪽이 더 남는다)
                    for (int side = 0; side < 4; side++)
                    {
                        int nx = gx + (side == 0 ? 0 : side == 1 ? 1 : side == 2 ? 0 : -1), ny = gy + (side == 0 ? -1 : side == 1 ? 0 : side == 2 ? 1 : 0);
                        if (IsBuilding(nx, ny)) continue;
                        bool alongX = side == 0 || side == 2;
                        Vector3 nrm = side == 0 ? Vector3.back : side == 1 ? Vector3.right : side == 2 ? Vector3.forward : Vector3.left;
                        var dir = alongX ? Vector3.right : Vector3.forward;
                        float edge = side == 0 ? bz : side == 1 ? bx + s : side == 2 ? bz + s : bx;
                        for (int k = 0; k < 4; k++)
                        {
                            float hk = Hash(gx * 17 + side * 5 + k, gy * 13 + 3);
                            float keep = roofed ? 1f : 0.30f + 0.70f * Mathf.Sqrt(hk) * (k == 0 || k == 3 ? 1.15f : 0.85f);
                            float wtp = Mathf.Lerp(gMin + 0.3f, tp, Mathf.Clamp01(keep));
                            float u = (k + 0.5f) * s * 0.25f;
                            var outer = alongX ? new Vector3(bx + u, 0, edge) : new Vector3(edge, 0, bz + u);
                            var c = outer - nrm * th + Vector3.up * b0;
                            mb.BevelBox(c, dir, nrm, s * 0.125f + 0.005f, th, wtp - b0, 0.02f, wallSide.linear, wall.linear);
                            // 창 구멍과 그 위 그을음
                            if ((k == 1 || k == 2) && wtp > gMin + 2.3f)
                            {
                                WallRect(outer, dir, nrm, s * 0.125f - 0.06f, gMin + 1.0f, Mathf.Min(gMin + 2.1f, wtp - 0.15f), 0.01f, hole);
                                if (wtp > gMin + 2.6f) WallRect(outer, dir, nrm, s * 0.125f - 0.02f, gMin + 2.1f, Mathf.Min(gMin + 2.6f, wtp - 0.05f), 0.008f, soot);
                            }
                        }
                    }
                }
                return;
            }
            // 반듯한 집: 칸마다 자세한 벽(창틀·창턱·인방·층 띠·처마 돌림띠, 앞면 가운데 칸에 문, 덧문)
            Color32 wallL = wall.linear;
            bool shutters = hs2 > 0.45f && hs2 < 0.9f;
            Color32 shutterC = (Hash(minX, minY + 3) > 0.5f ? new Color(0.24f, 0.40f, 0.30f) : new Color(0.44f, 0.29f, 0.18f)).linear;
            int doorX = minX + w / 2;
            // 평지붕은 마을 안 넓고 반듯한 건물만. 들판의 길쭉한 농가는 늘 기와 박공지붕(평지붕이면 컨테이너처럼 보인다)
            bool flatRoof = hs2 < 0.2f && w >= 3 && l >= 3;
            YardFence(minX, minY, maxX, maxY, doorX, hs);
            for (int gx = minX; gx <= maxX; gx++)
            {
                float bx = gx * s;
                CompoundWall(new Vector3(bx, 0, Z0), new Vector3(bx + s, 0, Z0), Vector3.back, b0, gMin, top, floors, wall, gx + minY * 7, gx, minY, 0, gx == doorX, shutters, shutterC, flatRoof);
                CompoundWall(new Vector3(bx + s, 0, Z1), new Vector3(bx, 0, Z1), Vector3.forward, b0, gMin, top, floors, wall, gx * 5 + maxY * 2, gx, maxY, 2, false, shutters, shutterC, flatRoof);
            }
            for (int gy = minY; gy <= maxY; gy++)
            {
                float bz = gy * s;
                CompoundWall(new Vector3(X1, 0, bz), new Vector3(X1, 0, bz + s), Vector3.right, b0, gMin, top, floors, wall, maxX * 3 + gy, gy, maxX, 1, false, shutters, shutterC, flatRoof);
                CompoundWall(new Vector3(X0, 0, bz + s), new Vector3(X0, 0, bz), Vector3.left, b0, gMin, top, floors, wall, minX * 9 + gy * 4, gy, minX, 3, false, shutters, shutterC, flatRoof);
            }
            float ov = 0.45f;
            if (flatRoof)
            {
                Color32 rf = Tone(Color.Lerp(new Color(0.36f, 0.35f, 0.33f), roof, 0.10f), 1.0f).linear, rim = Tone(wall, 0.80f).linear;   // 타르 먹인 방수포는 짙은 잿빛
                FlatRoofQuad(X0, Z0, X1, Z1, top, rf, hs * 13f);
                // 난간
                mb.Box(new Vector3((X0 + X1) * 0.5f, top, Z0 + 0.15f), Vector3.right, Vector3.forward, (X1 - X0) * 0.5f, 0.15f, 0.5f, rim);
                mb.Box(new Vector3((X0 + X1) * 0.5f, top, Z1 - 0.15f), Vector3.right, Vector3.forward, (X1 - X0) * 0.5f, 0.15f, 0.5f, rim);
                mb.Box(new Vector3(X0 + 0.15f, top, (Z0 + Z1) * 0.5f), Vector3.right, Vector3.forward, 0.15f, (Z1 - Z0) * 0.5f, 0.5f, rim);
                mb.Box(new Vector3(X1 - 0.15f, top, (Z0 + Z1) * 0.5f), Vector3.right, Vector3.forward, 0.15f, (Z1 - Z0) * 0.5f, 0.5f, rim);
                Color32 cope = Tone(Color.Lerp(wall, new Color(0.55f, 0.53f, 0.49f), 0.5f), 0.92f).linear;   // 갓돌은 빗물에 때가 탄 돌빛
                mb.Box(new Vector3((X0 + X1) * 0.5f, top + 0.5f, Z0 + 0.15f), Vector3.right, Vector3.forward, (X1 - X0) * 0.5f + 0.02f, 0.21f, 0.07f, cope);
                mb.Box(new Vector3((X0 + X1) * 0.5f, top + 0.5f, Z1 - 0.15f), Vector3.right, Vector3.forward, (X1 - X0) * 0.5f + 0.02f, 0.21f, 0.07f, cope);
                mb.Box(new Vector3(X0 + 0.15f, top + 0.5f, (Z0 + Z1) * 0.5f), Vector3.right, Vector3.forward, 0.21f, (Z1 - Z0) * 0.5f + 0.02f, 0.07f, cope);
                mb.Box(new Vector3(X1 - 0.15f, top + 0.5f, (Z0 + Z1) * 0.5f), Vector3.right, Vector3.forward, 0.21f, (Z1 - Z0) * 0.5f + 0.02f, 0.07f, cope);
                // 옥상의 채광창·환기구·굴뚝·물탱크
                int items = 2 + (int)(hs * 3f);
                for (int k = 0; k < items; k++)
                {
                    float u = 0.2f + 0.6f * Hash(minX + k * 3, minY + 7), v = 0.2f + 0.6f * Hash(minX + 5, minY + k * 11);
                    RoofItem(new Vector3(Mathf.Lerp(X0, X1, u), top, Mathf.Lerp(Z0, Z1, v)), 0.781f + 0.218f * Hash(k + minX, minY - k));
                }
                // 전쟁 통의 옥상: 계단실, 모래주머니 기관총 둥지, 보급 상자 중 하나쯤
                if (X1 - X0 > 5f && Z1 - Z0 > 5f)
                    RoofWarItem(new Vector3(Mathf.Lerp(X0, X1, 0.3f + 0.4f * hs2), top, Mathf.Lerp(Z0, Z1, 0.35f + 0.3f * hs)), hs2 * 0.30f, minX * 29 + minY * 13, wall);
                return;
            }
            GableRoof(X0, Z0, X1, Z1, top, gMin, wall, roof, hs, minX, minY, 0, Hash(minX + 31, minY + 7) > 0.70f);
        }

        // 무너진 박공지붕: 남은 쪽(keepLow 면 축의 앞쪽)만 기와 두 면과 박공 벽, 끊긴 자리엔 들쭉날쭉한 기와 끝,
        // 무너진 쪽엔 그을린 서까래(일부는 부러져 짧고, 일부는 처져 잔해로 꺾여 들어간다)와 처진 마룻대.
        void BrokenRoof(float X0, float Z0, float X1, float Z1, float top, float g, Color wall, Color roof, bool alongX, bool keepLow, float keepF, float hs, int minX, int minY)
        {
            Vector3 ax = alongX ? Vector3.right : Vector3.forward, cr = alongX ? Vector3.forward : Vector3.right;
            var ctr = new Vector3((X0 + X1) * 0.5f, 0, (Z0 + Z1) * 0.5f);
            float L = alongX ? X1 - X0 : Z1 - Z0, Wd = alongX ? Z1 - Z0 : X1 - X0;
            const float ov = 0.45f;
            float hl = L * 0.5f + ov, hw = Wd * 0.5f + ov, yE = top - ov * 0.8f, ridge = top + Wd * 0.42f, rise = ridge - yE;
            System.Func<float, float, float, Vector3> P = (al, ac, y) => ctr + ax * al + cr * ac + Vector3.up * y;
            float sg = keepLow ? -1f : 1f;                 // 남은 끝 쪽
            float aEnd = sg * hl;                          // 남은 지붕의 바깥 끝(처마 넘어)
            float aBrk = sg * (L * 0.5f - keepF * L);      // 끊긴 자리
            Color32 wallL = wall.linear, rl = Tone(roof, 0.74f).linear, rh = Tone(roof, 1.05f).linear;
            Color32 ridgeC = Tone(roof, 0.66f).linear, wood = new Color(0.20f, 0.14f, 0.10f).linear, charW = new Color(0.07f, 0.06f, 0.05f).linear;
            Color32 woodD = new Color(0.17f, 0.12f, 0.09f).linear;
            float lo = Mathf.Min(aEnd, aBrk), hiA = Mathf.Max(aEnd, aBrk);
            // 남은 기와 두 면: 끊긴 쪽 끝은 기와 조각마다 길이가 달라 들쭉날쭉하다
            int nb = Mathf.Max(3, (int)(Wd / 0.9f));
            for (int sd = -1; sd <= 1; sd += 2)
            {
                RoofPlane(P(lo, sd * hw, yE), P(lo, 0, ridge), P(hiA, 0, ridge), P(hiA, sd * hw, yE), rl, rh, hs * 41f + sd, false);
                for (int k = 0; k < nb; k++)
                {
                    float f0 = (float)k / nb, f1 = (float)(k + 1) / nb;
                    float jut = (Hash(minX * 7 + k * 3 + sd, minY + 5) - 0.35f) * 0.9f;
                    if (jut <= 0.05f) continue;
                    float a0 = aBrk, a1 = aBrk - sg * jut;
                    float c0 = sd * hw * (1f - f0), c1 = sd * hw * (1f - f1);
                    float y0 = ridge - rise * (1f - f0), y1 = ridge - rise * (1f - f1);
                    RoofPlane(P(Mathf.Min(a0, a1), c0, y0 + 0.01f), P(Mathf.Min(a0, a1), c1, y1 + 0.01f), P(Mathf.Max(a0, a1), c1, y1 + 0.01f), P(Mathf.Max(a0, a1), c0, y0 + 0.01f), rl, rh, hs * 13f + k, false);
                }
            }
            // 남은 끝의 박공 벽과 박공 널, 용마루
            mb.TriOut(P(sg * L * 0.5f, -Wd * 0.5f, top), P(sg * L * 0.5f, Wd * 0.5f, top), P(sg * L * 0.5f, 0, ridge - 0.05f), ax * sg, wallL);
            for (int sd = -1; sd <= 1; sd += 2) mb.Tube(P(aEnd, sd * hw, yE - 0.02f), P(aEnd, 0, ridge + 0.04f), 0.09f, 0.09f, 4, wood, wood, true);
            mb.Tube(P(lo, 0, ridge + 0.02f), P(hiA, 0, ridge + 0.02f), 0.16f, 0.16f, 8, ridgeC, ridgeC, true);
            for (int sd = -1; sd <= 1; sd += 2) mb.Tube(P(lo, sd * hw, yE - 0.06f), P(hiA, sd * hw, yE - 0.06f), 0.09f, 0.09f, 4, woodD, woodD, true);
            // 끊긴 자리 너머: 마룻대는 조금 뻗다가 아래로 처져 꺾인다
            float far = -sg * hl;
            float span = Mathf.Abs(far - aBrk);
            float rb = 0.25f + 0.45f * Hash(minX + 3, minY + 77);
            var rp0 = P(aBrk, 0, ridge - 0.08f); var rp1 = P(aBrk - sg * span * rb, 0, ridge - 0.35f); var rp2 = P(aBrk - sg * span * (rb + 0.25f), 0.4f, g + 0.6f);
            mb.Tube(rp0, rp1, 0.10f, 0.09f, 5, wood, charW, true);
            mb.Tube(rp1, rp2, 0.09f, 0.08f, 5, charW, charW, true);
            // 서까래: 0.6 m 마다 양쪽 비탈에. 끊긴 자리에서 멀수록 남은 길이가 짧고 더 그을렸다
            int nr = (int)(span / 0.6f);
            for (int k = 0; k <= nr; k++)
            {
                float al = aBrk - sg * (k * 0.6f + 0.05f);
                float dist = (k * 0.6f) / Mathf.Max(span, 0.1f);
                for (int sd = -1; sd <= 1; sd += 2)
                {
                    float hk = Hash(minX * 13 + k * 7 + sd * 3, minY * 3 + 41);
                    float keep = Mathf.Clamp01(1.05f - dist * 0.9f - hk * 0.55f);
                    if (keep < 0.12f) continue;
                    var e0 = P(al, sd * (Wd * 0.5f), top - 0.05f);
                    var full = P(al, 0, ridge - 0.12f);
                    var e1 = Vector3.Lerp(e0, full, keep);
                    if (hk > 0.72f) e1 = Vector3.Lerp(e0, P(al + sg * 0.2f, sd * Wd * 0.15f, g + 0.8f), keep);   // 꺾여 안으로 떨어진 서까래
                    Color32 cc = Color32.Lerp(wood, charW, Mathf.Clamp01(dist * 1.3f + hk * 0.3f));
                    mb.Tube(e0, e1, 0.065f, 0.05f, 4, cc, charW, true);
                }
                // 남은 가로 졸대 몇 가닥(서까래 위)
                if (k < nr * 0.4f)
                    for (int sd = -1; sd <= 1; sd += 2)
                    {
                        float f = 0.35f + 0.25f * Hash(k, minX + sd);
                        mb.Tube(P(al, sd * Wd * 0.5f * (1f - f), top - 0.03f + rise * f), P(al - sg * 0.62f, sd * Wd * 0.5f * (1f - f), top - 0.03f + rise * f), 0.025f, 0.025f, 4, woodD, woodD, false);
                    }
            }
        }

        // 겹친 집채의 지붕: 칸 무리를 큰 네모부터 나눠, 몸채는 제 긴 쪽을 따라(가끔 우진각),
        // 날개는 몸채와 맞닿은 쪽으로 용마루를 내고 몸채 한가운데까지 늘여 비탈끼리 골을 이루게 한다.
        struct RoofRect { public int x, y, width, height; public RoofRect(int x, int y, int w, int h) { this.x = x; this.y = y; width = w; height = h; } }
        readonly List<RoofRect> roofRects = new List<RoofRect>();
        readonly List<int> roofAxes = new List<int>();
        readonly HashSet<int> roofLeft = new HashSet<int>();
        void CrossGables(int minX, int minY, float top, float g, Color wall, Color roof, float hs)
        {
            float s = SimTerrain.Cell;
            roofRects.Clear(); roofAxes.Clear(); roofLeft.Clear();
            foreach (int i in comp) roofLeft.Add(i);
            while (roofLeft.Count > 0 && roofRects.Count < 8)
            {
                RoofRect best = default; int bestA = 0;
                foreach (int i in roofLeft)
                {
                    int x0 = i % t.W, y0 = i / t.W;
                    int maxH = int.MaxValue;
                    for (int ww = 1; roofLeft.Contains(y0 * t.W + x0 + ww - 1) && x0 + ww - 1 < t.W; ww++)
                    {
                        int hh = 0;
                        while (hh < maxH && y0 + hh < t.H && roofLeft.Contains((y0 + hh) * t.W + x0 + ww - 1)) hh++;
                        maxH = hh;
                        int a = ww * hh;
                        if (a > bestA || (a == bestA && (y0 * t.W + x0) < (best.y * t.W + best.x))) { bestA = a; best = new RoofRect(x0, y0, ww, hh); }
                    }
                }
                if (bestA == 0) break;
                for (int y = best.y; y < best.y + best.height; y++)
                    for (int x = best.x; x < best.x + best.width; x++) roofLeft.Remove(y * t.W + x);
                int axis = 0; float e0 = 0f, e1 = 0f;
                for (int j = 0; j < roofRects.Count; j++)
                {
                    var A = roofRects[j];
                    bool ovX = best.x < A.x + A.width && A.x < best.x + best.width;
                    bool ovZ = best.y < A.y + A.height && A.y < best.y + best.height;
                    int aAx = roofAxes[j];
                    float wdA = (aAx == 1 ? A.height : A.width) * s;
                    if (ovX && (best.y + best.height == A.y || A.y + A.height == best.y))
                    {
                        axis = 2;
                        if (best.width * s <= wdA + 0.01f) { float ext = A.height * s * 0.5f; if (A.y > best.y) e1 = ext; else e0 = ext; }
                        break;
                    }
                    if (ovZ && (best.x + best.width == A.x || A.x + A.width == best.x))
                    {
                        axis = 1;
                        if (best.height * s <= wdA + 0.01f) { float ext = A.width * s * 0.5f; if (A.x > best.x) e1 = ext; else e0 = ext; }
                        break;
                    }
                }
                if (axis == 0) axis = best.width >= best.height ? 1 : 2;
                roofRects.Add(best); roofAxes.Add(axis);
                float X0 = best.x * s, X1 = (best.x + best.width) * s, Z0 = best.y * s, Z1 = (best.y + best.height) * s;
                if (axis == 1) { X0 -= e0; X1 += e1; } else { Z0 -= e0; Z1 += e1; }
                bool hip = roofRects.Count == 1 && Hash(minX + 17, minY + 29) > 0.55f;
                GableRoof(X0, Z0, X1, Z1, top, g, wall, roof, Mathf.Repeat(hs + 0.37f * roofRects.Count, 1f), best.x, best.y, axis, hip);
            }
        }

        /// <summary>
        /// 박공지붕: 기와 두 면(셰이더가 기와·이끼·빗물 줄·가끔 포탄 구멍을 그린다), 박공 벽과 통풍창,
        /// 처마 널·물받이·선홈통, 박공 널, 반원 용마루 기와, 지붕창(넓은 집), 갓돌과 연통 얹은 굴뚝.
        /// 용마루는 긴 쪽을 따른다. 아래에서 축(ax)은 용마루 방향, 가로(cr)는 그와 직각인 수평 방향.
        /// </summary>
        void GableRoof(float X0, float Z0, float X1, float Z1, float top, float g, Color wall, Color roof, float hs, int minX, int minY, int axis = 0, bool hip = false)
        {
            bool alongX = axis == 0 ? (X1 - X0) >= (Z1 - Z0) : axis == 1;
            Vector3 ax = alongX ? Vector3.right : Vector3.forward, cr = alongX ? Vector3.forward : Vector3.right;
            var ctr = new Vector3((X0 + X1) * 0.5f, 0, (Z0 + Z1) * 0.5f);
            float L = alongX ? X1 - X0 : Z1 - Z0, Wd = alongX ? Z1 - Z0 : X1 - X0;
            const float ov = 0.45f;
            float hl = L * 0.5f + ov, hw = Wd * 0.5f + ov, yE = top - ov * 0.8f, ridge = top + Wd * 0.42f, rise = ridge - yE;
            System.Func<float, float, float, Vector3> P = (al, ac, y) => ctr + ax * al + cr * ac + Vector3.up * y;
            System.Func<float, float> roofY = ac => ridge - rise * Mathf.Abs(ac) / hw;
            Color32 wallL = wall.linear, rl = Tone(roof, 0.80f).linear, rh = Tone(roof, 1.12f).linear;
            Color32 ridgeC = Tone(roof, 0.70f).linear, ridgeJ = Tone(roof, 0.55f).linear;
            Color32 wood = new Color(0.30f, 0.21f, 0.14f).linear, woodD = new Color(0.20f, 0.14f, 0.10f).linear;
            Color32 metal = new Color(0.36f, 0.37f, 0.38f).linear, frame = Tone(wall, 1.15f).linear, glass = new Color(0.14f, 0.19f, 0.24f).linear;
            glass.a = 128;   // 창유리 표시: 밤에 불이 켜진다(VertexColorLit lampK)
            // 우진각이면 용마루가 짧고(양 끝이 처마 폭만큼 들어간다) 끝도 기와 비탈이다
            float rl2 = hip ? Mathf.Max(0.25f, hl - hw) : hl;
            // 지붕 두 면(구멍은 넓은 면에만)
            for (int sd = -1; sd <= 1; sd += 2)
                RoofPlane(P(-hl, sd * hw, yE), P(-rl2, 0, ridge), P(rl2, 0, ridge), P(hl, sd * hw, yE), rl, rh, hs * 37f + (sd > 0 ? 5f : 0f), L >= 6f);
            if (hip)
            {
                // 양 끝 세모 비탈, 모서리 마루 기와(내림마루), 끝쪽 처마 널과 물받이
                for (int e = -1; e <= 1; e += 2)
                {
                    RoofPlane(P(e * hl, e * hw, yE), P(e * rl2, 0, ridge), P(e * rl2, 0, ridge), P(e * hl, -e * hw, yE), rl, rh, hs * 23f + e * 3f);
                    for (int sd = -1; sd <= 1; sd += 2)
                    {
                        var c0 = P(e * hl, sd * hw, yE + 0.04f); var c1 = P(e * rl2, 0, ridge + 0.04f);
                        mb.Tube(c0, c1, 0.13f, 0.13f, 6, ridgeC, ridgeC, true);
                        int nh = Mathf.Max(2, (int)(Vector3.Distance(c0, c1) / 0.45f));
                        for (int k = 1; k < nh; k++)
                        {
                            var pk = Vector3.Lerp(c0, c1, (float)k / nh); var dk = (c1 - c0).normalized * 0.03f;
                            mb.Tube(pk - dk, pk + dk, 0.145f, 0.145f, 6, ridgeJ, ridgeJ, false);
                        }
                    }
                    mb.Tube(P(e * hl, -hw, yE - 0.06f), P(e * hl, hw, yE - 0.06f), 0.09f, 0.09f, 4, woodD, woodD, true);
                    mb.Tube(P(e * (hl + 0.10f), -hw - 0.10f, yE - 0.14f), P(e * (hl + 0.10f), hw + 0.10f, yE - 0.14f), 0.09f, 0.09f, 6, metal, metal, true);
                }
            }
            // 박공 벽 + 통풍창(나무 살), 박공 널
            for (int e = -1; e <= 1 && !hip; e += 2)
            {
                var o = ax * e;
                mb.TriOut(P(e * L * 0.5f, -Wd * 0.5f, top), P(e * L * 0.5f, Wd * 0.5f, top), P(e * L * 0.5f, 0, ridge - 0.05f), o, wallL);
                if (ridge - top > 1.3f)
                {
                    var vc = P(e * L * 0.5f, 0, 0);
                    float vy = top + (ridge - top) * 0.30f;
                    WallRect(vc, cr, o, 0.36f, vy, vy + 0.62f, 0.03f, frame);
                    WallRect(vc, cr, o, 0.28f, vy + 0.07f, vy + 0.55f, 0.05f, Tone(new Color(0.06f, 0.06f, 0.06f), 1f).linear);
                    for (int k = 0; k < 4; k++) WallRect(vc, cr, o, 0.28f, vy + 0.10f + k * 0.12f, vy + 0.15f + k * 0.12f, 0.06f + k * 0.002f, wood);
                }
                for (int sd = -1; sd <= 1; sd += 2)
                    mb.Tube(P(e * hl, sd * hw, yE - 0.02f), P(e * hl, 0, ridge + 0.04f), 0.09f, 0.09f, 4, wood, wood, true);
            }
            // 처마 널, 물받이, 선홈통
            for (int sd = -1; sd <= 1; sd += 2)
            {
                mb.Tube(P(-hl, sd * hw, yE - 0.06f), P(hl, sd * hw, yE - 0.06f), 0.09f, 0.09f, 4, woodD, woodD, true);
                mb.Tube(P(-hl, sd * (hw + 0.10f), yE - 0.14f), P(hl, sd * (hw + 0.10f), yE - 0.14f), 0.09f, 0.09f, 6, metal, metal, true);
                int pe = Hash(minX + sd * 3, minY + 17) > 0.5f ? 1 : -1;
                var top0 = P(pe * (hl - 0.25f), sd * (hw + 0.10f), yE - 0.14f);
                var bend = P(pe * (L * 0.5f - 0.25f), sd * (Wd * 0.5f + 0.12f), yE - 0.55f);
                mb.Tube(top0, bend, 0.055f, 0.055f, 6, metal, metal, true);
                mb.Tube(bend, P(pe * (L * 0.5f - 0.25f), sd * (Wd * 0.5f + 0.12f), g + 0.05f), 0.055f, 0.055f, 6, metal, metal, true);
                mb.Tube(P(pe * (L * 0.5f - 0.25f), sd * (Wd * 0.5f + 0.12f), g + 0.30f), P(pe * (L * 0.5f - 0.25f), sd * (Wd * 0.5f + 0.40f), g + 0.05f), 0.06f, 0.07f, 6, metal, metal, true);
            }
            // 반원 용마루 기와와 이음매
            mb.Tube(P(-rl2, 0, ridge + 0.02f), P(rl2, 0, ridge + 0.02f), 0.16f, 0.16f, 8, ridgeC, ridgeC, true);
            int nj = Mathf.Max(2, (int)(rl2 * 2f / 0.45f));
            for (int k = 1; k < nj; k++)
            {
                float al = -rl2 + rl2 * 2f * k / nj;
                mb.Tube(P(al - 0.03f, 0, ridge + 0.02f), P(al + 0.03f, 0, ridge + 0.02f), 0.175f, 0.175f, 8, ridgeJ, ridgeJ, false);
            }
            // 지붕창(카메라 쪽 비탈, 넓고 긴 집에만)
            if (L >= 8f && Wd >= 6f && Hash(minX + 2, minY + 9) > 0.30f)
            {
                int nd = L >= 14f ? 2 : 1;
                float af = Wd * 0.5f - 0.5f, yb = roofY(af) - 0.05f, dw = 0.72f;
                float dh = Mathf.Min(1.35f, ridge - yb - 0.75f);
                if (dh > 0.8f)
                {
                    float yt = yb + dh;
                    float abT = (ridge - yt) * hw / rise, abR = (ridge - yt - 0.48f) * hw / rise, abE = (ridge - yt + 0.06f) * hw / rise;
                    Color32 drl = Tone(roof, 0.74f).linear, drh = Tone(roof, 1.0f).linear, cheek = Tone(roof, 0.55f).linear;
                    for (int k = 0; k < nd; k++)
                    {
                        float al = nd == 1 ? (Hash(minX, minY + 21) - 0.5f) * L * 0.3f : (k == 0 ? -L * 0.25f : L * 0.25f);
                        if (hip) al = Mathf.Clamp(al, -(rl2 - 0.2f), rl2 - 0.2f);
                        if (hip && rl2 < dw + 0.6f) continue;
                        var fo = -cr;
                        mb.QuadOut(P(al - dw, -af, yb), P(al - dw, -af, yt), P(al + dw, -af, yt), P(al + dw, -af, yb), fo, wallL);
                        mb.TriOut(P(al - dw, -af, yt), P(al + dw, -af, yt), P(al, -af, yt + 0.46f), fo, wallL);
                        mb.TriOut(P(al - dw, -af, yb), P(al - dw, -af, yt), P(al - dw, -abT, yt), -ax, cheek);
                        mb.TriOut(P(al + dw, -af, yb), P(al + dw, -af, yt), P(al + dw, -abT, yt), ax, cheek);
                        RoofPlane(P(al - dw - 0.14f, -af - 0.16f, yt - 0.06f), P(al, -af - 0.16f, yt + 0.50f), P(al, -abR, yt + 0.50f), P(al - dw - 0.14f, -abE, yt - 0.06f), drl, drh, hs * 11f + k, false);
                        RoofPlane(P(al + dw + 0.14f, -abE, yt - 0.06f), P(al, -abR, yt + 0.50f), P(al, -af - 0.16f, yt + 0.50f), P(al + dw + 0.14f, -af - 0.16f, yt - 0.06f), drl, drh, hs * 11f + k + 3f, false);
                        mb.Tube(P(al, -af - 0.16f, yt + 0.52f), P(al, -abR, yt + 0.52f), 0.08f, 0.08f, 6, ridgeC, ridgeC, true);
                        var wc = P(al, -af, 0);
                        WallRect(wc, ax, fo, 0.50f, yb + 0.18f, yt - 0.10f, 0.02f, frame);
                        WallRect(wc, ax, fo, 0.40f, yb + 0.26f, yt - 0.18f, 0.04f, WinGlass(glass, wc, fo, (yb + yt) * 0.5f, 0f, (int)hs));
                        WallRect(wc, ax, fo, 0.03f, yb + 0.26f, yt - 0.18f, 0.05f, frame);
                        WallRect(wc, ax, fo, 0.40f, (yb + yt) * 0.5f + 0.02f, (yb + yt) * 0.5f + 0.07f, 0.05f, frame);
                    }
                }
            }
            // 굴뚝: 벽돌 몸통, 위쪽 띠, 갓돌, 연통 둘
            {
                float al = (0.25f + 0.5f * hs - 0.5f) * L * 0.8f, ac = Wd * 0.22f;
                float yb = roofY(ac) - 0.5f, yt = ridge + 1.1f;
                var cb = P(al, ac, yb);
                Color32 brick = new Color(0.55f, 0.29f, 0.21f).linear, brickT = new Color(0.44f, 0.24f, 0.18f).linear;
                Color32 stone = new Color(0.30f, 0.29f, 0.28f).linear, pot = new Color(0.66f, 0.32f, 0.18f).linear, hole = new Color(0.04f, 0.035f, 0.03f).linear;
                mb.BevelBox(cb, ax, cr, 0.48f, 0.36f, yt - yb, 0.03f, brick, brickT);
                mb.Box(cb + Vector3.up * (yt - yb - 0.40f), ax, cr, 0.52f, 0.40f, 0.12f, brickT);
                mb.BevelBox(cb + Vector3.up * (yt - yb), ax, cr, 0.56f, 0.44f, 0.10f, 0.03f, stone, stone);
                for (int k = -1; k <= 1; k += 2)
                {
                    var pb = cb + ax * (k * 0.22f) + Vector3.up * (yt - yb + 0.10f);
                    mb.Tube(pb, pb + Vector3.up * 0.55f, 0.14f, 0.11f, 8, pot, pot, true);
                    mb.Tube(pb + Vector3.up * 0.55f, pb + Vector3.up * 0.56f, 0.075f, 0.075f, 8, hole, hole, true);
                    // 집 열에 여섯은 불을 때고 있어 연통 하나에서 가는 연기가 오른다
                    if (k < 0 && Hash((int)(hs * 1000f), 83) < 0.6f) AddChimney(pb + Vector3.up * 0.62f);
                }
            }
        }

        /// <summary>평지붕 위 설비 하나(it 0.78~1: 물탱크·굴뚝·환기구·채광창, 그보다 작으면 없음).</summary>
        void RoofItem(Vector3 q, float it)
        {
            if (it > 0.88f)
            {
                // 채광창: 낮은 턱 위의 유리판과 살
                Color32 frameC = new Color(0.40f, 0.42f, 0.44f).linear, sky = new Color(0.22f, 0.30f, 0.36f).linear;
                mb.BevelBox(q, Vector3.right, Vector3.forward, 0.72f, 0.72f, 0.22f, 0.04f, frameC, frameC);
                mb.Quad(q + new Vector3(-0.62f, 0.23f, -0.62f), q + new Vector3(-0.62f, 0.23f, 0.62f), q + new Vector3(0.62f, 0.23f, 0.62f), q + new Vector3(0.62f, 0.23f, -0.62f), Vector3.up, sky);
                mb.Box(q + new Vector3(0, 0.22f, 0), Vector3.right, Vector3.forward, 0.03f, 0.64f, 0.03f, frameC);
                mb.Box(q + new Vector3(0, 0.22f, 0), Vector3.right, Vector3.forward, 0.64f, 0.03f, 0.03f, frameC);
            }
            else if (it > 0.83f)
            {
                // 환기구: 몸통 + 넓은 갓
                Color32 metal = new Color(0.58f, 0.60f, 0.62f).linear;
                mb.BevelBox(q, Vector3.right, Vector3.forward, 0.32f, 0.32f, 0.55f, 0.05f, Tone(new Color(0.58f, 0.60f, 0.62f), 0.8f).linear, metal);
                mb.BevelBox(q + Vector3.up * 0.62f, Vector3.right, Vector3.forward, 0.46f, 0.46f, 0.10f, 0.08f, metal, metal);
            }
            else if (it > 0.80f)
            {
                // 벽돌 굴뚝
                Color32 brick = new Color(0.55f, 0.29f, 0.21f).linear, dark = new Color(0.12f, 0.10f, 0.09f).linear;
                mb.BevelBox(q, Vector3.right, Vector3.forward, 0.40f, 0.40f, 1.8f, 0.03f, brick, Tone(new Color(0.55f, 0.29f, 0.21f), 0.8f).linear);
                mb.Box(q + Vector3.up * 1.6f, Vector3.right, Vector3.forward, 0.48f, 0.48f, 0.12f, Tone(new Color(0.55f, 0.29f, 0.21f), 0.7f).linear);
                mb.Quad(q + new Vector3(-0.26f, 1.81f, -0.26f), q + new Vector3(-0.26f, 1.81f, 0.26f), q + new Vector3(0.26f, 1.81f, 0.26f), q + new Vector3(0.26f, 1.81f, -0.26f), Vector3.up, dark);
            }
            else if (it > 0.78f)
            {
                // 다리 넷 위의 물탱크
                Color32 tank = new Color(0.46f, 0.40f, 0.33f).linear, leg = new Color(0.30f, 0.30f, 0.31f).linear;
                for (int lx = -1; lx <= 1; lx += 2) for (int lz = -1; lz <= 1; lz += 2)
                    mb.Tube(q + new Vector3(lx * 0.55f, 0, lz * 0.55f), q + new Vector3(lx * 0.5f, 0.9f, lz * 0.5f), 0.05f, 0.05f, 4, leg, leg, false);
                mb.Tube(q + Vector3.up * 0.9f, q + Vector3.up * 2.1f, 0.78f, 0.78f, 12, tank, Tone(new Color(0.46f, 0.40f, 0.33f), 1.15f).linear, true);
                mb.Tube(q + Vector3.up * 2.1f, q + Vector3.up * 2.35f, 0.80f, 0.10f, 12, Tone(new Color(0.46f, 0.40f, 0.33f), 1.2f).linear, tank, true);
            }
        }

        readonly HashSet<int> ruinCells = new HashSet<int>();
        bool RubbleAt(int x, int y) => x >= 0 && y >= 0 && x < t.W && y < t.H && (t.Material[y * t.W + x] == (byte)Mat.Rubble || ruinCells.Contains(y * t.W + x));

        /// <summary>잔해 더미 높이(m). 칸 가운데 값(잔해 1, 아니면 0)을 이어 보간해 옆 칸 더미와 매끈하게 이어진다.</summary>
        float RubbleH(float x, float z)
        {
            float s = SimTerrain.Cell;
            float fx = x / s - 0.5f, fz = z / s - 0.5f;
            int ix = Mathf.FloorToInt(fx), iz = Mathf.FloorToInt(fz);
            float tx = fx - ix, tz = fz - iz;
            tx = tx * tx * (3f - 2f * tx); tz = tz * tz * (3f - 2f * tz);
            float d = Mathf.Lerp(Mathf.Lerp(RubbleAt(ix, iz) ? 1f : 0f, RubbleAt(ix + 1, iz) ? 1f : 0f, tx),
                                 Mathf.Lerp(RubbleAt(ix, iz + 1) ? 1f : 0f, RubbleAt(ix + 1, iz + 1) ? 1f : 0f, tx), tz);
            float n = Mathf.PerlinNoise(x * 0.55f + 11.3f, z * 0.55f + 4.1f) * 0.7f + Mathf.PerlinNoise(x * 1.7f, z * 1.7f) * 0.3f;
            return Mathf.Max(0f, d * d * (0.45f + 1.30f * n) - 0.04f);
        }

        /// <summary>
        /// 무너진 집 한 칸: 이어진 잔해 둔덕(회칠 가루, 돌, 벽돌 얼룩), 그 위에 흩어진 벽 덩어리·벽돌·기와 조각,
        /// 삐죽 튀어나온 그을린 들보, 잔해 가장자리에 남은 들쭉날쭉한 벽 밑동.
        /// </summary>
        void RubbleCell(int gx, int gy, float g, bool stubs = true, Color? wallCol = null)
        {
            float s = SimTerrain.Cell, bx = gx * s, bz = gy * s;
            int seed = gx * 977 + gy * 131;
            float hw = Hash(gx * 3 + 1, gy * 7 + 5);
            Color plaster = wallCol ?? (hw > 0.66f ? new Color(0.86f, 0.80f, 0.67f) : hw > 0.33f ? new Color(0.88f, 0.85f, 0.78f) : new Color(0.80f, 0.70f, 0.56f));
            Color dust = Color.Lerp(plaster, new Color(0.42f, 0.39f, 0.35f), 0.55f);
            Color brickC = new Color(0.66f, 0.36f, 0.25f);
            // 둔덕
            mb.Patch(5, 5, (u, v) =>
            {
                float x = bx + u * s, z = bz + v * s;
                return new Vector3(x, g + RubbleH(x, z) - 0.02f, z);
            }, (u, v, n) =>
            {
                float x = bx + u * s, z = bz + v * s;
                float k = Mathf.PerlinNoise(x * 2.1f + 3f, z * 2.1f + 8f);
                Color c = Color.Lerp(dust, plaster * 0.92f, k);
                if (Mathf.PerlinNoise(x * 0.9f + 20f, z * 0.9f) > 0.62f) c = Color.Lerp(c, brickC, 0.55f);
                float sootK = Mathf.SmoothStep(0f, 1f, (Mathf.PerlinNoise(x * 0.7f + 41f, z * 0.7f + 7f) - 0.58f) * 6f);
                c = Color.Lerp(c, new Color(0.13f, 0.12f, 0.11f), sootK * 0.7f);
                return c * (0.72f + 0.22f * n.y);
            }, Vector3.up);
            // 덩어리
            int chunks = 6 + (int)(Hash(seed, 1) * 5f);
            for (int k = 0; k < chunks; k++)
            {
                float h1 = Hash(seed + k * 13, 2), h2 = Hash(seed + k * 7, 3), h3 = Hash(seed + k * 5, 4);
                float x = bx + 0.15f * s + h1 * 0.7f * s, z = bz + 0.15f * s + h2 * 0.7f * s;
                float y = g + RubbleH(x, z) - 0.10f;
                var dir = new Vector3(Mathf.Cos(h3 * 6.28f), 0, Mathf.Sin(h3 * 6.28f));
                var right = (Quaternion.AngleAxis((h1 - 0.5f) * 40f, dir) * new Vector3(-dir.z, 0, dir.x)).normalized;
                Color c = h3 > 0.7f ? brickC * (0.85f + 0.3f * h1) : plaster * (0.62f + 0.28f * h2);
                float sz = 0.16f + 0.30f * h2 * h2;
                mb.BevelBox(new Vector3(x, y, z), dir, right, sz * 1.3f, sz, sz * (0.7f + h1), 0.03f, (c * 0.8f).linear, c.linear);
            }
            // 기와 조각
            for (int k = 0; k < 5; k++)
            {
                float h1 = Hash(seed + k * 17, 21), h2 = Hash(seed + k * 3, 23);
                if (h1 > 0.6f) continue;
                float x = bx + h1 * s * 1.5f, z = bz + h2 * s;
                var dir = new Vector3(Mathf.Cos(h2 * 9f), 0, Mathf.Sin(h2 * 9f));
                Color tile = new Color(0.60f, 0.33f, 0.24f) * (0.8f + 0.3f * h2);
                mb.BevelBox(new Vector3(x, g + RubbleH(x, z) - 0.01f, z), dir, new Vector3(-dir.z, 0, dir.x), 0.17f, 0.12f, 0.04f, 0.01f, (tile * 0.8f).linear, tile.linear);
            }
            // 그을린 들보
            float hb = Hash(seed, 31);
            if (hb > 0.45f)
            {
                Color32 beam = new Color(0.17f, 0.13f, 0.10f).linear, beamEnd = new Color(0.30f, 0.23f, 0.16f).linear;
                var a0 = new Vector3(bx + s * (0.2f + 0.3f * hb), 0, bz + s * (0.8f - 0.5f * hb));
                a0.y = g + RubbleH(a0.x, a0.z) - 0.1f;
                var dir = new Vector3(Mathf.Cos(hb * 17f), 0.45f + 0.3f * hb, Mathf.Sin(hb * 17f)).normalized;
                mb.Tube(a0, a0 + dir * (1.6f + hb * 1.4f), 0.11f, 0.09f, 5, beam, beamEnd, true);
            }
            // 가장자리 벽 밑동: 잔해 바깥쪽 변에 들쭉날쭉하게 남는다
            if (!stubs) return;
            Color32 wl = (plaster * 0.95f).linear;
            for (int side = 0; side < 4; side++)
            {
                int nx = gx + (side == 0 ? -1 : side == 1 ? 1 : 0), ny = gy + (side == 2 ? -1 : side == 3 ? 1 : 0);
                if (RubbleAt(nx, ny) || IsBuilding(nx, ny)) continue;
                if (Hash(seed + side, 41) < 0.35f) continue;
                bool alongX = side >= 2;
                float edge = side == 0 ? bx + 0.15f : side == 1 ? bx + s - 0.15f : side == 2 ? bz + 0.15f : bz + s - 0.15f;
                for (int k = 0; k < 4; k++)
                {
                    float hk = Hash(seed + side * 5 + k, 43);
                    float wh = 0.3f + 2.2f * hk * hk * Hash(seed + side, 47);
                    if (wh < 0.35f) continue;
                    float u = (k + 0.5f) * s * 0.25f;
                    var c = alongX ? new Vector3(bx + u, g - 0.2f, edge) : new Vector3(edge, g - 0.2f, bz + u);
                    mb.BevelBox(c, alongX ? Vector3.right : Vector3.forward, alongX ? Vector3.forward : Vector3.right, s * 0.125f + 0.01f, 0.13f, wh + 0.2f, 0.03f, wl, wl);
                }
            }
        }

        static readonly Color32 GunMetal = new Color(0.16f, 0.17f, 0.17f).linear, AmmoBox = new Color(0.34f, 0.36f, 0.22f).linear;

        /// <summary>
        /// 전쟁 중인 마을 옥상의 것들. it 가 작을수록 드물다.
        /// it &lt; 0.07: 모래주머니 기관총 둥지(두 단 고리, 앞쪽 총구 틈, 세발 받침 위 기관총, 탄약 상자).
        /// it &lt; 0.15: 계단실(벽색 작은 집채, 덮개 판, 문).
        /// it &lt; 0.22: 방수포 덮은 보급 상자 무더기.
        /// </summary>
        int RoofWarItem(Vector3 q, float it, int seed, Color wall, bool allowNest = true, bool allowHut = true)
        {
            if (it < 0.07f && !allowNest) return 0;
            if (it >= 0.07f && it < 0.11f && !allowHut) return 0;
            if (it < 0.07f)
            {
                float face = Hash(seed, 3) * 6.283f;
                const float R = 1.15f;
                for (int layer = 0; layer < 2; layer++)
                {
                    int n = 9;
                    for (int k = 0; k < n; k++)
                    {
                        float a = face + (k + 0.5f * layer) / n * 6.283f;
                        float fr0 = (k + 0.5f * layer) / n;
                        if (layer == 1 && (fr0 < 0.07f || fr0 > 0.93f)) continue;   // 총구 틈
                        var dir = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                        var tan = new Vector3(-dir.z, 0, dir.x);
                        float h1 = Hash(seed + k * 7, layer + 5);
                        Color bc = BagColor(h1, Hash(seed + k * 3, layer + 11), layer);
                        int bv = mb.Verts.Count;
                        mb.Sack(q + dir * (R - layer * 0.08f) + Vector3.up * (layer * 0.21f), tan, dir, 0.38f, 0.24f, 0.23f, bc * 0.62f, bc * 1.05f, seed + k * 7 + layer * 131);
                        TagCloth(bv, q.y, 0f, tan);
                    }
                }
                // 기관총: 세발 받침, 몸통, 총열(냉각 덮개), 탄띠 상자
                var fd = new Vector3(Mathf.Cos(face), 0, Mathf.Sin(face));
                var fr = new Vector3(-fd.z, 0, fd.x);
                var gp = q + fd * 0.35f + Vector3.up * 0.45f;
                for (int k = 0; k < 3; k++)
                {
                    float a = face + 3.14f + (k - 1) * 0.9f;
                    mb.Tube(gp, q + fd * 0.35f + new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)) * 0.5f, 0.025f, 0.025f, 4, GunMetal, GunMetal, false);
                }
                mb.BevelBox(gp - fd * 0.25f, fd, fr, 0.22f, 0.08f, 0.14f, 0.02f, GunMetal, GunMetal);
                mb.Tube(gp + Vector3.up * 0.07f, gp + Vector3.up * 0.07f + fd * 0.85f, 0.06f, 0.05f, 8, GunMetal, GunMetal, true);
                mb.Tube(gp + Vector3.up * 0.07f + fd * 0.85f, gp + Vector3.up * 0.07f + fd * 1.05f, 0.02f, 0.02f, 5, GunMetal, GunMetal, true);
                for (int k = 0; k < 2; k++)
                    mb.BevelBox(q - fd * 0.4f + fr * (k * 0.32f - 0.16f), fd, fr, 0.14f, 0.09f, 0.17f, 0.02f, AmmoBox, AmmoBox);
                return 1;
            }
            else if (it < 0.11f)
            {
                float yaw = Hash(seed, 9) > 0.5f ? 0f : 90f;
                var r = Quaternion.Euler(0, yaw, 0) * Vector3.right;
                var f = Vector3.Cross(r, Vector3.up) * -1f;
                Color32 wl = Tone(wall, 0.95f).linear, cap = Tone(new Color(0.50f, 0.49f, 0.46f), 1f).linear;
                mb.BevelBox(q, r, f, 0.95f, 0.80f, 2.2f, 0.03f, wl, wl);
                mb.BevelBox(q + Vector3.up * 2.2f, r, f, 1.05f, 0.90f, 0.12f, 0.03f, cap, cap);
                Color32 door = new Color(0.36f, 0.25f, 0.16f).linear;
                mb.Box(q + f * 0.81f, r, f, 0.42f, 0.03f, 1.95f, door);
                return 2;
            }
            else if (it < 0.22f)
            {
                float yaw = Hash(seed, 4) * 40f - 20f;
                var r = Quaternion.Euler(0, yaw, 0) * Vector3.right;
                var f = Vector3.Cross(r, Vector3.up) * -1f;
                Color32 crate = new Color(0.50f, 0.38f, 0.22f).linear, crateTop = new Color(0.60f, 0.47f, 0.29f).linear;
                for (int k = 0; k < 3; k++)
                {
                    var c = q + r * ((k % 2) * 0.62f - 0.31f) + Vector3.up * (k / 2) * 0.5f + f * (k == 2 ? 0f : 0.05f);
                    mb.BevelBox(c, r, f, 0.30f, 0.26f, 0.48f, 0.03f, crate, crateTop);
                }
                Color tarp = new Color(0.36f, 0.40f, 0.28f);
                mb.Pillow(q + Vector3.up * 0.48f + r * 0.0f, r, f, 0.72f, 0.36f, 0.30f, tarp * 0.7f, tarp, 8, 3);
                return 3;
            }
            return 0;
        }

        /// <summary>마대 빛깔: 흙물 든 삼베 갈색이 대부분, 가끔 국방색이나 햇볕에 바랜 잿빛 자루. 아래 단은 흙에 절어 짙다.</summary>
        static Color BagColor(float h1, float h2, int layer)
        {
            // 삼베 자루: 누렇게 바랜 것, 잿빛 카키, 흙물 든 짙은 것, 햇볕에 하얗게 바랜 것이 섞여 있다
            float tone = 0.82f + 0.22f * h1;
            Color bc = new Color(0.46f, 0.41f, 0.32f);
            if (h2 > 0.84f) bc = new Color(0.43f, 0.42f, 0.33f);
            else if (h2 > 0.70f) bc = new Color(0.41f, 0.35f, 0.27f);
            else if (h2 < 0.12f) bc = new Color(0.56f, 0.53f, 0.45f);
            bc *= tone * (layer == 0 ? 0.84f : 1f);
            bc.a = 1f;
            return bc;
        }

        /// <summary>나무: 이 꼭짓점들에 UV1.x = -6 을 단다(셰이더가 결, 옹이, 바램, 밑동 흙탕을 그린다). axis = 결 방향(수평), 0 이면 세로 결.</summary>
        void TagWood(int from, float groundY, Vector3 axis)
        {
            while (mb.Uv1.Count < from) mb.Uv1.Add(Vector4.zero);
            axis.y = 0f; if (axis.sqrMagnitude > 1e-4f) axis.Normalize();
            var wood = new Vector4(-6f, groundY, axis.x, axis.z);
            for (int k = mb.Uv1.Count; k < mb.Verts.Count; k++) mb.Uv1.Add(wood);
        }

        /// <summary>퍼 올린 흙: 이 꼭짓점들에 UV1.x = -8 을 단다(셰이더가 흙덩이 알갱이와 그늘, 젖은 진흙을 그린다).</summary>
        void TagEarth(int from, float groundY)
        {
            while (mb.Uv1.Count < from) mb.Uv1.Add(Vector4.zero);
            var e = new Vector4(-8f, groundY, 0f, 0f);
            for (int k = mb.Uv1.Count; k < mb.Verts.Count; k++) mb.Uv1.Add(e);
        }

        /// <summary>돌: 이 꼭짓점들에 UV1.x = -9 를 단다(셰이더가 막돌 결, 얼룩, 지의류, 밑동 흙물 그늘을 그린다). kind 0 마름돌 / 1 막돌.</summary>
        void TagStone(int from, float groundY, float kind)
        {
            while (mb.Uv1.Count < from) mb.Uv1.Add(Vector4.zero);
            var st = new Vector4(-9f, groundY, kind, 0f);
            for (int k = mb.Uv1.Count; k < mb.Verts.Count; k++) mb.Uv1.Add(st);
        }

        /// <summary>마대·천막 천: 이 꼭짓점들에 UV1.x = -5 를 단다(셰이더가 거친 올, 얼룩, 땅 닿는 쪽 흙탕을 그린다). y = 땅 높이, z = 0 마대 / 1 천막.</summary>
        void TagCloth(int from, float groundY, float kind, Vector3 axis = default)
        {
            while (mb.Uv1.Count < from) mb.Uv1.Add(Vector4.zero);
            // w = 1 + 자루 길이 방향의 각(0..π), 0 이면 방향 없음(천막)
            float aw = 0f;
            if (axis.sqrMagnitude > 1e-4f) aw = 1f + Mathf.Repeat(Mathf.Atan2(axis.z, axis.x), Mathf.PI);
            var cloth = new Vector4(-5f, groundY, kind, aw);
            for (int k = mb.Uv1.Count; k < mb.Verts.Count; k++) mb.Uv1.Add(cloth);
        }

        /// <summary>앞서 쌓은 꼭짓점은 UV 를 0 으로 채우고, 이번 꼭짓점의 UV 를 단다.</summary>
        void PadUv(int upTo)
        {
            while (mb.Uv0.Count < upTo) mb.Uv0.Add(Vector4.zero);
            while (mb.Uv1.Count < upTo) mb.Uv1.Add(Vector4.zero);
        }

        // 지붕 한 면: 처마 a-d, 용마루 b-c. 기와 무늬는 셰이더가 그린다(UV1.x = -3, UV0 = 처마를 따라 m, 비탈을 따라 m, 씨앗).
        // UV0.w = 처마 길이(구멍을 허락할 때만, 0 이면 구멍 없음). 법선이 아래를 보면 감는 방향을 뒤집는다.
        void RoofPlane(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color32 lo, Color32 hi, float seed, bool holes = false)
        {
            var n = Vector3.Cross(b - a, d - a).normalized;
            bool flip = n.y < 0f;
            if (flip) n = -n;
            // 기와 좌표: 처마를 따라(u), 처마에서 비탈 위로(v). 사다리꼴·세모 면도 기와 줄이 처마와 나란하다
            float eave = (d - a).magnitude;
            var eu = (d - a) / Mathf.Max(eave, 1e-4f);
            var sv = Vector3.Cross(n, eu).normalized;
            if (Vector3.Dot(sv, b - a) < 0f) sv = -sv;
            int i = mb.Verts.Count;
            PadUv(i);
            mb.Verts.Add(a); mb.Verts.Add(b); mb.Verts.Add(c); mb.Verts.Add(d);
            for (int j = 0; j < 4; j++) mb.Normals.Add(n);
            mb.Colors.Add(lo); mb.Colors.Add(hi); mb.Colors.Add(hi); mb.Colors.Add(lo);
            float hw = holes ? eave : 0f;
            mb.Uv0.Add(new Vector4(0, 0, seed, hw));
            mb.Uv0.Add(new Vector4(Vector3.Dot(b - a, eu), Vector3.Dot(b - a, sv), seed, hw));
            mb.Uv0.Add(new Vector4(Vector3.Dot(c - a, eu), Vector3.Dot(c - a, sv), seed, hw));
            mb.Uv0.Add(new Vector4(eave, 0, seed, hw));
            for (int j = 0; j < 4; j++) mb.Uv1.Add(new Vector4(-3f, 0, 0, 0));
            if (flip) { mb.Tris.Add(i); mb.Tris.Add(i + 2); mb.Tris.Add(i + 1); mb.Tris.Add(i); mb.Tris.Add(i + 3); mb.Tris.Add(i + 2); }
            else { mb.Tris.Add(i); mb.Tris.Add(i + 1); mb.Tris.Add(i + 2); mb.Tris.Add(i); mb.Tris.Add(i + 2); mb.Tris.Add(i + 3); }
        }

        // 평지붕 한 칸: 방수포 무늬는 셰이더가 그린다(UV1 = (-3, 1): 평지붕, UV0 = 월드 x, 월드 z, 씨앗).
        void FlatRoofQuad(float x0, float z0, float x1, float z1, float y, Color32 col, float seed)
        {
            int i = mb.Verts.Count;
            PadUv(i);
            mb.Quad(new Vector3(x0, y, z0), new Vector3(x0, y, z1), new Vector3(x1, y, z1), new Vector3(x1, y, z0), Vector3.up, col);
            mb.Uv0.Add(new Vector4(x0, z0, seed, 0)); mb.Uv0.Add(new Vector4(x0, z1, seed, 0)); mb.Uv0.Add(new Vector4(x1, z1, seed, 0)); mb.Uv0.Add(new Vector4(x1, z0, seed, 0));
            for (int j = 0; j < 4; j++) mb.Uv1.Add(new Vector4(-3f, 1f, 0, 0));
        }

        void Chimney(Vector3 p, float top, float ridge, float span, Color roof)
        {
            Color32 brick = new Color(0.58f, 0.30f, 0.22f).linear, dark = new Color(0.12f, 0.10f, 0.09f).linear;
            float h = ridge + 1.0f - (top - 0.5f);
            p.y = top - 0.5f;
            mb.Box(p, Vector3.right, Vector3.forward, 0.42f, 0.42f, h, brick);
            mb.Quad(new Vector3(p.x - 0.28f, p.y + h + 0.01f, p.z - 0.28f), new Vector3(p.x - 0.28f, p.y + h + 0.01f, p.z + 0.28f), new Vector3(p.x + 0.28f, p.y + h + 0.01f, p.z + 0.28f), new Vector3(p.x + 0.28f, p.y + h + 0.01f, p.z - 0.28f), Vector3.up, dark);
        }

        // 벽 한 면(a→b 방향, 바깥 법선 n): 바탕 벽, 아래 띠, 창문(테 + 유리 + 덧문), 앞면이면 문
        void WallSide(Vector3 a, Vector3 b, Vector3 n, float b0, float g, float top, Color wall, float floors, int seed, bool door)
        {
            Color32 wl = wall.linear, plinth = Tone(wall, 0.60f).linear;
            // 바탕 벽: 회칠 얼룩·흙탕·벗겨진 곳의 벽돌은 셰이더가 그린다(UV1.x = -4, UV0 = 벽을 따라 m, 땅에서 높이 m, 씨앗)
            int wv = mb.Verts.Count;
            mb.Quad(new Vector3(a.x, b0, a.z), new Vector3(a.x, top, a.z), new Vector3(b.x, top, b.z), new Vector3(b.x, b0, b.z), n, wl);
            float wlen = Vector3.Distance(new Vector3(a.x, 0, a.z), new Vector3(b.x, 0, b.z));
            PadUv(wv);
            mb.Uv0.Add(new Vector4(0, b0 - g, seed * 0.37f, 0)); mb.Uv0.Add(new Vector4(0, top - g, seed * 0.37f, 0));
            mb.Uv0.Add(new Vector4(wlen, top - g, seed * 0.37f, 0)); mb.Uv0.Add(new Vector4(wlen, b0 - g, seed * 0.37f, 0));
            for (int j = 0; j < 4; j++) mb.Uv1.Add(new Vector4(-4f, 0, 0, 0));
            var o = n * 0.03f;
            mb.Quad(new Vector3(a.x, b0, a.z) + o, new Vector3(a.x, g + 0.55f, a.z) + o, new Vector3(b.x, g + 0.55f, b.z) + o, new Vector3(b.x, b0, b.z) + o, n, plinth);
            var along = b - a; along.y = 0; float len = along.magnitude; var dir = along / len;
            int count = Mathf.Max(1, Mathf.FloorToInt((len - 0.8f) / 2.4f));
            float step = len / count;
            Color32 glass = new Color(0.16f, 0.22f, 0.28f).linear, frame = Tone(wall, 1.12f).linear;
            glass.a = 128;   // 창유리 표시: 밤에 불이 켜진다(VertexColorLit lampK)
            Color32 shutter = (Hash(seed, 3) > 0.5f ? new Color(0.24f, 0.42f, 0.30f) : new Color(0.46f, 0.30f, 0.18f)).linear;
            bool shutters = Hash(seed, 5) > 0.45f;
            int doorAt = door ? Mathf.Min(count - 1, (int)(Hash(seed, 9) * count)) : -1;
            for (int f = 0; f < (int)floors; f++)
            {
                float y0 = g + 1.05f + f * 3.1f, y1 = y0 + 1.25f;
                for (int k = 0; k < count; k++)
                {
                    var c = a + dir * (step * (k + 0.5f));
                    if (f == 0 && k == doorAt)
                    {
                        Color32 wood = new Color(0.34f, 0.20f, 0.11f).linear;
                        WallRect(c, dir, n, 0.55f, g + 0.1f, g + 2.2f, 0.05f, frame);
                        WallRect(c, dir, n, 0.45f, g + 0.1f, g + 2.1f, 0.08f, wood);
                        continue;
                    }
                    WallRect(c, dir, n, 0.55f, y0 - 0.1f, y1 + 0.1f, 0.04f, frame);
                    WallRect(c, dir, n, 0.45f, y0, y1, 0.06f, WinGlass(glass, c, n, (y0 + y1) * 0.5f, g, seed));
                    // 창살 십자
                    WallRect(c, dir, n, 0.04f, y0, y1, 0.07f, frame);
                    WallRect(c + Vector3.up * 0f, dir, n, 0.45f, (y0 + y1) * 0.5f - 0.03f, (y0 + y1) * 0.5f + 0.03f, 0.07f, frame);
                    if (shutters)
                    {
                        WallRect(c - dir * 0.78f, dir, n, 0.22f, y0, y1, 0.05f, shutter);
                        WallRect(c + dir * 0.78f, dir, n, 0.22f, y0, y1, 0.05f, shutter);
                    }
                }
            }
        }

        /// <summary>
        /// 겹친 집채의 바깥 벽 한 칸(a→b, 바깥 법선 n): 회칠 바탕, 굽도리, 층마다 창(테·창살·창턱·인방) 또는 문,
        /// 층 사이 띠, 처마 돌림띠, 몇 칸마다 벽기둥과 빗물받이 관. u 는 벽을 따라 칸 번호, v 는 벽과 수직인 칸 번호.
        /// </summary>
        void CompoundWall(Vector3 a, Vector3 b, Vector3 n, float b0, float g, float top, float floors, Color wall, int seed, int u, int v, int side, bool forceDoor = false, bool shutters = false, Color32 shutterC = default, bool cornice = true)
        {
            PlasterQuad(a, b, n, b0, g, top, wall, seed);
            var along = b - a; along.y = 0; float len = along.magnitude; var dir = along / len;
            var mid = (a + b) * 0.5f; mid.y = 0;
            Color32 plinth = Tone(wall, 0.58f).linear, band = Tone(wall, 0.80f).linear, light = Tone(wall, 1.08f).linear, pilaster = Tone(wall, 0.74f).linear;
            Color32 glass = new Color(0.14f, 0.19f, 0.24f).linear, frame = Tone(wall, 1.15f).linear, sill = Tone(wall, 0.70f).linear;
            glass.a = 128;   // 창유리 표시: 밤에 불이 켜진다(VertexColorLit lampK)
            // 굽도리(아래쪽 짙은 띠)
            var o = n * 0.04f;
            mb.Quad(new Vector3(a.x, b0, a.z) + o, new Vector3(a.x, g + 0.55f, a.z) + o, new Vector3(b.x, g + 0.55f, b.z) + o, new Vector3(b.x, b0, b.z) + o, n, plinth);
            mb.Box(mid + n * 0.06f + Vector3.up * (g + 0.52f), dir, n, len * 0.5f, 0.06f, 0.08f, band);
            // 처마 돌림띠(위쪽 두 단)
            if (cornice)
            {
                mb.Box(mid + n * 0.08f + Vector3.up * (top - 0.42f), dir, n, len * 0.5f + 0.08f, 0.08f, 0.16f, band);
                mb.Box(mid + n * 0.14f + Vector3.up * (top - 0.26f), dir, n, len * 0.5f + 0.14f, 0.14f, 0.12f, light);
            }
            int fl = (int)floors;
            for (int f = 0; f < fl; f++)
            {
                if (f > 0) mb.Box(mid + n * 0.06f + Vector3.up * (g + f * 3.1f - 0.12f), dir, n, len * 0.5f, 0.06f, 0.14f, band);
                float y0 = g + 1.0f + f * 3.1f, y1 = y0 + 1.35f;
                float h = Hash(u * 7 + side * 31 + f * 13, v * 3 + seed);
                bool doorHere = f == 0 && (forceDoor || h < 0.14f);
                if (doorHere)
                {
                    Color32 wood = new Color(0.30f, 0.19f, 0.11f).linear, woodL = new Color(0.40f, 0.26f, 0.15f).linear;
                    WallRect(mid, dir, n, 0.62f, g + 0.0f, g + 2.35f, 0.05f, frame);
                    WallRect(mid, dir, n, 0.50f, g + 0.05f, g + 2.22f, 0.08f, wood);
                    WallRect(mid, dir, n, 0.02f, g + 0.05f, g + 2.22f, 0.09f, woodL);
                    for (int k = 0; k < 3; k++) WallRect(mid, dir, n, 0.46f, g + 0.4f + k * 0.62f, g + 0.46f + k * 0.62f, 0.09f, woodL);
                    mb.Box(mid + n * 0.25f + Vector3.up * (g - 0.3f), dir, n, 0.75f, 0.25f, 0.32f, sill);   // 문 앞 계단
                    mb.Box(mid + n * 0.12f + Vector3.up * (g + 2.42f), dir, n, 0.78f, 0.14f, 0.08f, band); // 문 위 차양
                    continue;
                }
                if (h > 0.90f) continue;   // 창 없는 칸
                bool boarded = h > 0.80f;
                WallRect(mid, dir, n, 0.56f, y0 - 0.10f, y1 + 0.10f, 0.04f, frame);
                if (boarded)
                {
                    // 판자로 막은 창
                    Color32 plank = new Color(0.42f, 0.32f, 0.20f).linear, plankD = new Color(0.32f, 0.24f, 0.15f).linear;
                    WallRect(mid, dir, n, 0.46f, y0, y1, 0.05f, Tone(new Color(0.05f, 0.05f, 0.05f), 1f).linear);
                    for (int k = 0; k < 4; k++)
                    {
                        float py = Mathf.Lerp(y0 + 0.1f, y1 - 0.1f, k / 3f);
                        WallRect(mid + dir * ((k & 1) * 0.04f - 0.02f), dir, n, 0.52f, py - 0.10f, py + 0.10f, 0.08f + k * 0.004f, (k & 1) == 0 ? plank : plankD);
                    }
                }
                else
                {
                    WallRect(mid, dir, n, 0.46f, y0, y1, 0.06f, WinGlass(glass, mid, n, (y0 + y1) * 0.5f, g, seed));
                    if (shutters)
                    {
                        // 덧문 한 쌍(가끔 한 짝이 떨어져 나갔다), 가운데 이음 줄
                        Color32 sd = new Color32((byte)(shutterC.r * 0.6f), (byte)(shutterC.g * 0.6f), (byte)(shutterC.b * 0.6f), 255);
                        for (int k = -1; k <= 1; k += 2)
                        {
                            if (k == 1 && h > 0.74f) continue;
                            WallRect(mid + dir * (k * 0.80f), dir, n, 0.21f, y0 - 0.04f, y1 + 0.04f, 0.05f, shutterC);
                            for (int q = 0; q < 5; q++) WallRect(mid + dir * (k * 0.80f), dir, n, 0.19f, y0 + 0.08f + q * 0.26f, y0 + 0.11f + q * 0.26f, 0.055f, sd);
                        }
                    }
                    WallRect(mid, dir, n, 0.035f, y0, y1, 0.075f, frame);
                    WallRect(mid, dir, n, 0.46f, y0 + 0.86f, y0 + 0.92f, 0.075f, frame);
                    // 깨진 유리 한 장(어둡게 뚫린 칸)
                    if (h > 0.62f) WallRect(mid - dir * 0.24f, dir, n, 0.19f, y0 + 0.05f, y0 + 0.82f, 0.065f, Tone(new Color(0.03f, 0.03f, 0.03f), 1f).linear);
                }
                mb.Box(mid + n * 0.10f + Vector3.up * (y0 - 0.20f), dir, n, 0.64f, 0.10f, 0.09f, sill);   // 창턱
                mb.Box(mid + n * 0.05f + Vector3.up * (y1 + 0.10f), dir, n, 0.62f, 0.05f, 0.16f, band);   // 인방
            }
            // 몇 칸마다 벽기둥, 가끔 빗물받이 관
            if (cornice && ((u + side) % 3) == 0)
                mb.Box(new Vector3(a.x, b0, a.z) + n * 0.05f, dir, n, 0.20f, 0.05f, top - 0.42f - b0, pilaster);
            if (Hash(u * 3 + 11, v + side * 5) > 0.82f)
            {
                Color32 pipe = new Color(0.30f, 0.31f, 0.32f).linear;
                var pp = new Vector3(b.x, 0, b.z) - dir * 0.30f + n * 0.12f;
                mb.Tube(pp + Vector3.up * (b0 + 0.1f), pp + Vector3.up * (top - 0.30f), 0.06f, 0.06f, 6, pipe, pipe, true);
                mb.Box(pp + Vector3.up * (top - 0.42f) - n * 0.02f, dir, n, 0.14f, 0.12f, 0.14f, pipe);
            }
        }

        bool IsMat(int x, int y, Mat m)
        {
            return x >= 0 && y >= 0 && x < t.W && y < t.H && t.Material[y * t.W + x] == (byte)m;
        }

        /// <summary>회칠 무늬를 받는 벽 한 면(셰이더 SlWall).</summary>
        void PlasterQuad(Vector3 a, Vector3 b, Vector3 n, float b0, float g, float top, Color wall, int seed)
        {
            int wv = mb.Verts.Count;
            mb.Quad(new Vector3(a.x, b0, a.z), new Vector3(a.x, top, a.z), new Vector3(b.x, top, b.z), new Vector3(b.x, b0, b.z), n, wall.linear);
            // 벽 무늬가 칸마다 끊기지 않게 '벽을 따라' 좌표는 월드 x 또는 z 를 쓴다
            float ua = Mathf.Abs(n.x) > 0.5f ? a.z : a.x, ub = Mathf.Abs(n.x) > 0.5f ? b.z : b.x;
            PadUv(wv);
            mb.Uv0.Add(new Vector4(ua, b0 - g, 3.1f, 0)); mb.Uv0.Add(new Vector4(ua, top - g, 3.1f, 0));
            mb.Uv0.Add(new Vector4(ub, top - g, 3.1f, 0)); mb.Uv0.Add(new Vector4(ub, b0 - g, 3.1f, 0));
            for (int j = 0; j < 4; j++) mb.Uv1.Add(new Vector4(-4f, 0, 0, 0));
        }

        void WallRect(Vector3 c, Vector3 dir, Vector3 n, float halfW, float y0, float y1, float off, Color32 col)
        {
            var o = n * off;
            Vector3 l = c - dir * halfW + o, r = c + dir * halfW + o;
            mb.Quad(new Vector3(l.x, y0, l.z), new Vector3(l.x, y1, l.z), new Vector3(r.x, y1, r.z), new Vector3(r.x, y0, r.z), n, col);
        }

        void Build(int cx, int cy)
        {
            chunkVersion[cy * cw + cx]++;
            curChunk = cy * cw + cx;
            if (lamps[curChunk] == null) lamps[curChunk] = new List<Lamp>(); else lamps[curChunk].Clear();
            if (chims[curChunk] == null) chims[curChunk] = new List<Vector4>(); else chims[curChunk].Clear();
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
                // UV1.x = 1 + 구덩이 깊이(0..0.98): 1 보다 크면 땅이라는 표시는 그대로다
                // UV1.z = 깊은 물 비율, 밭으로 쓸 수 있는 풀밭이면 2 를 더한다(셰이더는 z-1 을 밭 세기로 읽는다)
                // w: 젖은 땅 정도, 불타는 중이면 음수(-불 비율)
                mb.Uv1.Add(new Vector4(1f + L.Crater * 0.98f, CornerAO(x0 + x, y0 + y, h, hl, hr, hd, hu), L.Deep + 2f * FieldGate(x0 + x, y0 + y), L.Fire > 0f ? -Mathf.Max(0.05f, L.Fire) : L.Wet));
                var ru = RoadUv(x0 + x, y0 + y);
                if (ru.y == 0f) ru.w = ForestCanopy(x0 + x, y0 + y);   // 길이 없는 꼭짓점: w 에 숲 지붕 그늘 정도
                mb.Uv2.Add(ru);
            }
            int row = nx + 1;
            for (int y = 0; y < ny; y++)
            for (int x = 0; x < nx; x++)
            {
                int i = y * row + x;
                mb.Tris.Add(i); mb.Tris.Add(i + row); mb.Tris.Add(i + 1);
                mb.Tris.Add(i + 1); mb.Tris.Add(i + row); mb.Tris.Add(i + row + 1);
            }

            // 포탄 구덩이마다 둥글게 솟은 흙 둔덕과 흩어진 흙덩이(칸 단위 땅만으로는 네모나게 보이므로)
            for (int y = 0; y < ny; y++)
            for (int x = 0; x < nx; x++)
            {
                int gx = x0 + x, gy = y0 + y;
                if (IsCraterCenter(gx, gy)) CraterLip(gx, gy);
            }

            TelegraphPoles(x0, y0, nx, ny);

            // 지형 위에 서는 것들: 건물, 잔해, 나무, 덤불, 갈대, 바위
            visited.Clear();
            for (int y = 0; y < ny; y++)
            for (int x = 0; x < nx; x++)
            {
                int gx = x0 + x, gy = y0 + y;
                int i = gy * t.W + gx;
                Mat m = (Mat)t.Material[i];
                float r1 = Hash(gx * 7 + 3, gy * 5 + 1), r2 = Hash(gx * 3 + 11, gy * 13 + 7), r3 = Hash(gx + 101, gy + 57);
                float bx = gx * s, bz = gy * s, g = t.Height[i];
                if (t.Trench[i] > 0) TrenchEdges(gx, gy, i);
                if ((m == Mat.Grass || m == Mat.Dirt) && t.Trench[i] == 0 && t.Crater[i] == 0) YardProps(gx, gy, g, r1, r3);
                switch (m)
                {
                    case Mat.Building:
                        if (!visited.Contains(i)) BuildHouse(i, cx, cy);
                        break;
                    case Mat.Rubble:
                        RubbleCell(gx, gy, g);
                        break;
                    case Mat.Forest:
                    case Mat.Burnt:
                    {
                        // 3x3 칸 묶음마다 나무 하나. 자리를 크게 흔들어 줄 맞춘 느낌을 없앤다.
                        if (gx % 3 != 1 || gy % 3 != 1)
                        {
                            // 숲 바닥: 가끔 쓰러진 통나무
                            // (고사리와 낙엽은 카메라 가까운 곳에만 까는 잔 장식 층에서 만든다: ForestFloor)
                            if (r2 < (ShellHits(gx, gy, 1) > 0 ? 0.22f : 0.035f)) FallenLog(new Vector3(bx + s * 0.5f, g, bz + s * 0.5f), r1, r3, m == Mat.Burnt);   // 포탄 맞은 숲엔 쓰러진 줄기가 많다
                            break;
                        }
                        var p = new Vector3((gx + 0.5f + (r1 - 0.5f) * 2.6f) * s, 0, (gy + 0.5f + (r2 - 0.5f) * 2.6f) * s);
                        int pi = t.IndexAt(new Vec2(p.x, p.z));
                        p.y = t.Height[pi] - 0.1f;
                        int hits = ShellHits(gx, gy, 2);
                        if (m == Mat.Forest && hits == 0) Tree(p, r1, r2, r3, gx, gy);
                        else if (m == Mat.Forest) ShatteredTree(p, r1, r2, r3, gx, gy, hits, false);
                        else if (r3 > 0.3f) ShatteredTree(p, r1, r2, r3, gx, gy, 9, true);
                        // 숲 가장자리에는 덤불
                        if (m == Mat.Forest && r3 > 0.6f) Bush(new Vector3(bx + s * (r2 + 0.2f), g, bz + s * (1.2f - r1)), 0.8f + r1 * 0.5f, gx, gy);
                        break;
                    }
                    case Mat.Grass:
                        if (t.Trench[i] == 0 && t.Crater[i] == 0 && t.Fire[i] == 0) FieldEdgeProps(gx, gy);
                        // 밭 한가운데엔 덤불·나무를 두지 않는다(농부가 베어 냈다)
                        if ((r1 > 0.986f || r1 < 0.004f) && FieldGate(gx + 1, gy + 1, true) > 0.5f && FieldAt((gx + 0.5f) * s, (gy + 0.5f) * s, out float ife, out _) != 0 && ife > 2.5f) break;
                        if (r1 > 0.986f) Bush(new Vector3(bx + r2 * s, g, bz + r3 * s), 0.7f + r2 * 0.6f, gx, gy);
                        else if (r1 < 0.004f) Tree(new Vector3(bx + r2 * s, g - 0.1f, bz + r3 * s), r2, r3, r1 * 200f, gx, gy);
                        break;
                    case Mat.Marsh:
                        if (r1 > 0.90f)
                        {
                            // 갈대 다발
                            ReedClump(new Vector3(bx + r2 * s, g, bz + r3 * s), gx * 31 + gy * 17, 1f);
                        }
                        break;
                    case Mat.Bridge:
                        BridgeCell(i, gx, gy, bx, bz, s);
                        break;
                    case Mat.Shallow:
                        // 뭍과 닿은 얕은 물가에는 갈대 다발
                        if (r3 > 0.22f && (IsLand(gx - 1, gy) || IsLand(gx + 1, gy) || IsLand(gx, gy - 1) || IsLand(gx, gy + 1)))
                        {
                            ReedClump(new Vector3(bx + (0.25f + 0.5f * r2) * s, g, bz + (0.25f + 0.5f * r1) * s), gx * 13 + gy * 29, 1.1f + 0.6f * r3);
                            if (r2 > 0.35f) ReedClump(new Vector3(bx + (0.8f - 0.5f * r2) * s, g, bz + (0.2f + 0.6f * r3) * s), gx * 7 + gy * 41, 0.9f + 0.5f * r1);
                            if (r1 > 0.6f) ReedClump(new Vector3(bx + (0.15f + 0.3f * r1) * s, g, bz + (0.85f - 0.3f * r2) * s), gx * 19 + gy * 3, 0.8f + 0.5f * r2);
                        }
                        if (r1 > 0.94f)
                        {
                            Color rock = new Color(0.58f, 0.57f, 0.54f) * (0.85f + 0.3f * r2); rock.a = 1;
                            int rf = mb.Verts.Count;
                            mb.Blob(new Vector3(bx + r2 * s, 1.3f, bz + r3 * s), new Vector3(0.5f + r2 * 0.5f, 0.35f + r3 * 0.3f, 0.45f + r3 * 0.4f), 9, 5, rock, rock * 0.5f, gx * 5 + gy * 9, 0.28f);
                            TagStone(rf, 1.0f, 1f);
                        }
                        break;
                    case Mat.Dirt:
                    case Mat.Road:
                        if (r1 > 0.990f && t.Crater[i] == 0 && t.Trench[i] == 0)
                        {
                            Color rock = new Color(0.64f, 0.62f, 0.58f) * (0.85f + 0.3f * r2); rock.a = 1;
                            int rf = mb.Verts.Count;
                            mb.Blob(new Vector3(bx + r2 * s, g - 0.05f, bz + r3 * s), new Vector3(0.35f + r2 * 0.35f, 0.22f + r3 * 0.2f, 0.3f + r3 * 0.3f), 8, 4, rock, rock * 0.55f, gx * 3 + gy * 7, 0.28f);
                            TagStone(rf, g, 1f);
                        }
                        break;
                }
            }

            var mesh = meshes[cy * cw + cx];
            mb.Apply(mesh);
            mesh.RecalculateBounds();
        }
    }
}
