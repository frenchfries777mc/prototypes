using System.Collections.Generic;
using UnityEngine;
using Supplyline.Sim;

namespace Supplyline.View
{
    /// <summary>
    /// 전투 효과를 그린다. 시뮬레이션이 내보낸 사건 기록에서 만든다.
    /// - 입자(ParticleFx 셰이더): 폭발 불덩이, 피어오르는 연기 기둥, 땅을 기는 흙먼지 고리, 튀는 흙덩이, 불티,
    ///   총구 섬광과 화약 연기, 탄이 맞은 자리의 흙먼지, 불타는 땅의 불꽃과 연기, 빛나는 예광탄.
    /// - 번쩍이는 빛(_SlFlashPos/_SlFlashCol): 폭발·총구 섬광·불이 주변 땅과 병사를 잠깐 물들인다(VertexColorLit 가 받는다).
    /// - 평면 표시(VertexColorFx 셰이더): 조준선, 분대 고리, 명령 지점, 충격파 고리, 포탄 낙하 예고 그림자.
    /// </summary>
    public sealed class FxView
    {
        struct Blast { public Vector3 P; public float Radius, Born; }
        struct Incoming { public Vector3 P; public float Born, Until; }

        /// <summary>입자 하나. 색은 선형 값, 알파는 불투명도.</summary>
        struct Part
        {
            public Vector3 P, V;
            public float Born, Life, S0, S1, Drag, Grav, Heat, Seed, Edge, Hard, SoftD, Add, Wind, Stretch, FadeIn;
            public Color C0, C1;
            public bool Ground;
        }

        struct Flash { public Vector3 P, Col; public float R, Born, Life; public bool Flicker; }

        const int MaxParts = 4000, MaxFlashes = 64, Lights = 16;
        const float CellSize = Supplyline.Sim.Terrain.Cell;

        readonly TerrainView terrain;
        readonly Mesh mesh, pmesh;
        readonly MeshBuilder mb = new MeshBuilder(), pb = new MeshBuilder();
        readonly List<Blast> blasts = new List<Blast>();
        readonly List<Incoming> incoming = new List<Incoming>();
        readonly List<Part> parts = new List<Part>(MaxParts);
        readonly List<Flash> flashes = new List<Flash>();
        readonly List<int> order = new List<int>(MaxParts);
        readonly float[] depthKey = new float[MaxParts];
        readonly System.Comparison<int> farFirst;
        readonly Vector4[] flashPos = new Vector4[Lights], flashCol = new Vector4[Lights];
        readonly float[] flashScore = new float[Lights];
        uint rng = 0x9E3779B9u;
        float lastNow = -1f, nextFireScan;
        Vector3 camPos, focus = new Vector3(-1e5f, 0, -1e5f);

        public FxView(TerrainView terrainView, Transform parent, Material material, Material particleMaterial)
        {
            terrain = terrainView;
            mesh = NewMesh("Fx", parent, material);
            pmesh = NewMesh("Particles", parent, particleMaterial);
            farFirst = (x, y) => depthKey[y].CompareTo(depthKey[x]);
        }

        static Mesh NewMesh(string name, Transform parent, Material mat)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var m = new Mesh { name = name };
            m.MarkDynamic();
            go.AddComponent<MeshFilter>().sharedMesh = m;
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = mat;
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            r.receiveShadows = false;
            return m;
        }

        // ───── 난수 ─────
        float Rnd() { rng ^= rng << 13; rng ^= rng >> 17; rng ^= rng << 5; return (rng & 0xFFFFFF) / 16777216f; }
        float Rnd(float a, float b) { return a + (b - a) * Rnd(); }
        Vector3 RndDir(float upBias)
        {
            float a = Rnd() * Mathf.PI * 2f, y = Rnd(-0.2f + upBias, 1f), r = Mathf.Sqrt(Mathf.Max(0f, 1f - y * y));
            return new Vector3(Mathf.Cos(a) * r, y, Mathf.Sin(a) * r);
        }

        Vector3 W(Vec2 p, float up) { return new Vector3(p.X, terrain.HeightAt(p) + up, p.Y); }
        float GroundY(Vector3 p) { return terrain.HeightAt(new Vec2(p.x, p.z)); }
        static float Flat2(Vector3 a, Vector3 b) { float dx = a.x - b.x, dz = a.z - b.z; return dx * dx + dz * dz; }

        void Add(Part p)
        {
            if (parts.Count >= MaxParts) return;
            if (p.FadeIn <= 0f) p.FadeIn = 0.06f;
            parts.Add(p);
        }

        void AddFlash(Vector3 p, Vector3 col, float r, float life, float now, bool flicker = false)
        {
            if (flashes.Count >= MaxFlashes) flashes.RemoveAt(0);
            flashes.Add(new Flash { P = p, Col = col, R = r, Born = now, Life = life, Flicker = flicker });
        }

        public void Consume(List<SimEvent> events, float now)
        {
            for (int i = 0; i < events.Count; i++)
            {
                var e = events[i];
                switch (e.Kind)
                {
                    case EventKind.Shot:
                        Shot(e, now);
                        break;
                    case EventKind.Explosion:
                    {
                        var p = W(e.A, 0f);
                        blasts.Add(new Blast { P = p + Vector3.up * 0.2f, Radius = e.B.X, Born = now });
                        Explode(p, e.B.X, now);
                        break;
                    }
                    case EventKind.PlayerHit:
                    case EventKind.PlayerDown:
                    case EventKind.PlayerKill:
                        // 맞은 자리에 흙먼지가 확 튄다
                        if (Feel) Impact(W(e.A, 0.9f), e.Kind == EventKind.PlayerHit ? 1f : 1.6f, now);
                        break;
                    case EventKind.ShellFired:
                        incoming.Add(new Incoming { P = W(e.B, 0.25f), Born = now, Until = now + 4f });
                        // 쏜 자리: 포구 섬광과 화약 연기
                        if (Flat2(W(e.A, 0), focus) < 250f * 250f) Cannon(W(e.A, 1.2f), now);
                        break;
                }
            }
        }

        // ───── 효과 만들기 ─────

        /// <summary>총 한 발: 예광탄, 총구 섬광, 화약 연기, 맞은 자리의 흙먼지.</summary>
        void Shot(SimEvent e, float now)
        {
            Vector3 a = W(e.A, 1.25f), b = W(e.B, 0.9f);
            Vector3 d = b - a; float len = d.magnitude;
            if (len < 0.5f) return;
            d /= len;
            if (Flat2(a, focus) > 170f * 170f && Flat2(b, focus) > 170f * 170f) return;
            Color tc = e.Team == 0 ? new Color(0.55f, 0.85f, 1f, 1f) : new Color(1f, 0.62f, 0.22f, 1f);
            Color tg = new Color(tc.r, tc.g, tc.b, 0.22f);   // 둘레 빛무리(빛 번짐이 이어받아 더 넓게 퍼진다)
            // 예광탄: 빛나는 심지와 그 둘레의 옅은 빛무리가 쏜 자리에서 맞은 자리로 날아간다(Stretch 가 꼬리 길이).
            // 실제보다 느리게 날려 위에서 내려다보는 화면에서도 선이 또렷이 보이게 한다.
            float life = Mathf.Clamp(len / 240f, 0.07f, 0.38f);
            Vector3 tv = d * ((len - 1.2f) / life);
            Add(new Part { P = a + d * 1.2f, V = tv, Born = now, Life = life, S0 = 0.10f, S1 = 0.09f, Heat = 0.62f, Add = 1f, Hard = 0.7f, SoftD = 0.05f, Stretch = 0.040f, FadeIn = 0.01f, C0 = tc, C1 = tc });
            Add(new Part { P = a + d * 1.2f, V = tv, Born = now, Life = life, S0 = 0.50f, S1 = 0.44f, Heat = 0.35f, Add = 1f, Hard = 0.0f, SoftD = 0.05f, Stretch = 0.032f, FadeIn = 0.01f, C0 = tg, C1 = tg });
            if (Flat2(a, focus) < 130f * 130f)
            {
                Vector3 m = a + d * 0.9f;
                // 섬광: 작고 뜨거운 심지와 앞·양옆으로 갈라지는 불꽃 가시(별 모양)
                Add(new Part { P = m, Born = now, Life = 0.05f, S0 = 0.32f, S1 = 0.45f, Heat = 1f, Add = 1f, Hard = 0.45f, Edge = 0.4f, SoftD = 0.1f, FadeIn = 0.01f, Seed = Rnd() * 50f, C0 = new Color(1f, 0.66f, 0.26f, 1f), C1 = new Color(1f, 0.42f, 0.10f, 0.5f) });
                Vector3 side = Vector3.Cross(d, Vector3.up).normalized;
                Add(new Part { P = m + d * 0.3f, V = d * 16f, Born = now, Life = 0.05f, S0 = 0.13f, S1 = 0.11f, Heat = 1f, Add = 1f, Hard = 0.6f, SoftD = 0.1f, Stretch = 0.05f, FadeIn = 0.01f, C0 = new Color(1f, 0.70f, 0.30f, 1f), C1 = new Color(1f, 0.45f, 0.12f, 1f) });
                for (int k = -1; k <= 1; k += 2)
                {
                    Vector3 sd = (d * 0.75f + side * (0.65f * k)).normalized;
                    Add(new Part { P = m + sd * 0.15f, V = sd * 9f, Born = now, Life = 0.04f, S0 = 0.08f, S1 = 0.07f, Heat = 1f, Add = 1f, Hard = 0.6f, SoftD = 0.1f, Stretch = 0.045f, FadeIn = 0.01f, C0 = new Color(1f, 0.62f, 0.24f, 1f), C1 = new Color(1f, 0.40f, 0.10f, 1f) });
                }
                // 화약 연기: 엷고 천천히 퍼진다
                Add(new Part { P = m, V = d * 2.2f + Vector3.up * 0.6f, Born = now, Life = Rnd(1.0f, 1.6f), S0 = 0.25f, S1 = 1.4f, Drag = 2.2f, Wind = 0.8f, Edge = 0.5f, Hard = 0.1f, SoftD = 0.6f, Seed = Rnd() * 50f, FadeIn = 0.05f, C0 = new Color(0.62f, 0.61f, 0.58f, 0.32f), C1 = new Color(0.70f, 0.69f, 0.66f, 0f) });
                if (Flat2(a, focus) < 70f * 70f) AddFlash(m, new Vector3(1f, 0.62f, 0.30f) * 2.6f, 6f, 0.07f, now);
            }
            // 맞은 자리: 땅을 맞히면 흙이 튄다(사람에게 맞은 탄은 손맛 연출이 따로 그린다)
            if (!e.Hit && Flat2(b, focus) < 110f * 110f && Rnd() < 0.6f)
            {
                Vector3 g = new Vector3(b.x, GroundY(b) + 0.15f, b.z);
                Add(new Part { P = g, V = Vector3.up * 1.2f - d * 0.6f, Born = now + life, Life = Rnd(0.5f, 0.8f), S0 = 0.15f, S1 = 0.7f, Drag = 3f, Wind = 0.4f, Edge = 0.5f, Hard = 0.2f, SoftD = 0.3f, Seed = Rnd() * 50f, FadeIn = 0.02f, C0 = new Color(0.42f, 0.34f, 0.24f, 0.65f), C1 = new Color(0.50f, 0.44f, 0.34f, 0f), Ground = true });
                // 예광탄이 땅에 박히는 순간의 작은 불티
                Add(new Part { P = g + Vector3.up * 0.1f, Born = now + life, Life = 0.08f, S0 = 0.25f, S1 = 0.4f, Heat = 1f, Add = 1f, Hard = 0.4f, Edge = 0.4f, SoftD = 0.1f, FadeIn = 0.01f, Seed = Rnd() * 50f, C0 = new Color(tc.r, tc.g * 0.9f, tc.b * 0.7f, 0.9f), C1 = new Color(tc.r, tc.g * 0.6f, tc.b * 0.4f, 0f) });
                for (int k = 0; k < 2; k++)
                    Add(new Part { P = g, V = (RndDir(0.5f) - d * 0.5f) * Rnd(5f, 9f) + Vector3.up * 3f, Born = now + life, Life = Rnd(0.15f, 0.3f), S0 = 0.05f, S1 = 0.04f, Grav = 14f, Heat = 1f, Add = 1f, Hard = 0.6f, SoftD = 0.05f, Stretch = 0.03f, FadeIn = 0.01f, C0 = new Color(1f, 0.75f, 0.35f, 1f), C1 = new Color(1f, 0.4f, 0.1f, 1f) });
                for (int k = 0; k < 2; k++)
                    Add(new Part { P = g, V = RndDir(0.6f) * Rnd(2f, 4f) + Vector3.up * 2f, Born = now + life, Life = 0.5f, S0 = 0.06f, S1 = 0.06f, Grav = 14f, Hard = 0.9f, Edge = 0.2f, SoftD = 0.05f, FadeIn = 0.01f, C0 = new Color(0.20f, 0.15f, 0.10f, 1f), C1 = new Color(0.20f, 0.15f, 0.10f, 1f), Ground = true });
            }
        }

        /// <summary>포를 쏜 자리: 큰 섬광과 짙은 화약 연기.</summary>
        void Cannon(Vector3 p, float now)
        {
            Add(new Part { P = p, Born = now, Life = 0.12f, S0 = 1.4f, S1 = 2.0f, Heat = 1f, Add = 1f, Hard = 0.3f, Edge = 0.5f, SoftD = 0.3f, FadeIn = 0.01f, Seed = Rnd() * 50f, C0 = new Color(1f, 0.85f, 0.5f, 1f), C1 = new Color(1f, 0.45f, 0.12f, 0.5f) });
            for (int k = 0; k < 5; k++)
                Add(new Part { P = p + RndDir(0f) * 0.4f, V = RndDir(0.3f) * Rnd(1.5f, 3.5f) + Vector3.up * 1.2f, Born = now + k * 0.03f, Life = Rnd(2.2f, 3.4f), S0 = 0.6f, S1 = 3.0f, Drag = 1.6f, Wind = 1f, Edge = 0.55f, Hard = 0.1f, SoftD = 1.2f, Seed = Rnd() * 50f, C0 = new Color(0.55f, 0.54f, 0.52f, 0.55f), C1 = new Color(0.66f, 0.65f, 0.62f, 0f) });
            AddFlash(p, new Vector3(1f, 0.6f, 0.28f) * 4f, 10f, 0.12f, now);
        }

        /// <summary>포탄 폭발: 섬광 → 불덩이 → 연기 기둥, 땅을 기는 흙먼지 고리, 튀어 오르는 흙덩이와 불티.</summary>
        void Explode(Vector3 g, float radius, float now)
        {
            ScareBirds(g, now);
            float s = Mathf.Clamp(radius / 7f, 0.4f, 2f);
            Vector3 c = g + Vector3.up * 0.6f * s;
            AddFlash(c + Vector3.up * 2.5f, new Vector3(1f, 0.50f, 0.18f) * 3.2f * s, 12f * s, 0.45f, now);
            // 첫 섬광
            Add(new Part { P = c, Born = now, Life = 0.10f, S0 = 1.3f * s, S1 = 2.0f * s, Heat = 1f, Add = 1f, Hard = 0.3f, Edge = 0.5f, SoftD = 0.8f, FadeIn = 0.01f, Seed = Rnd() * 50f, C0 = new Color(1f, 0.80f, 0.45f, 1f), C1 = new Color(1f, 0.45f, 0.12f, 0.4f) });
            // 불덩이: 작은 덩이 여럿이 밝게 타오르다 검붉게 식는다
            for (int k = 0; k < 20; k++)
            {
                Vector3 dir = RndDir(0.35f);
                Add(new Part { P = c + Vector3.up * 0.8f * s + dir * 0.7f * s, V = dir * Rnd(3f, 7.5f) * s + Vector3.up * 4f * s, Born = now + Rnd(0f, 0.06f), Life = Rnd(0.45f, 0.85f), S0 = 1.0f * s, S1 = Rnd(1.7f, 2.4f) * s, Drag = 4.5f, Grav = -3f, Heat = 1f, Add = 0.2f, Hard = 0.5f, Edge = 0.6f, SoftD = 0.4f, Wind = 0.3f, Seed = Rnd() * 50f, FadeIn = 0.02f, C0 = new Color(1f, 0.36f, 0.05f, 1f), C1 = new Color(0.16f, 0.08f, 0.04f, 0.85f) });
            }
            // 불덩이를 감싸는 검은 그을음: 불이 식는 자리에서 짙게 뭉쳤다가 옅어진다
            for (int k = 0; k < 8; k++)
            {
                Vector3 dir = RndDir(0.5f);
                Add(new Part { P = c + Vector3.up * 1.5f * s + dir * 1.6f * s, V = dir * Rnd(1.5f, 3.5f) * s + Vector3.up * 3f * s, Born = now + Rnd(0.18f, 0.32f), Life = Rnd(1.6f, 2.6f), S0 = 1.4f * s, S1 = Rnd(2.4f, 3.4f) * s, Drag = 1.6f, Grav = -0.6f, Wind = 0.9f, Edge = 0.85f, Hard = 0.5f, SoftD = 2f, Seed = Rnd() * 50f, FadeIn = 0.06f, C0 = new Color(0.10f, 0.09f, 0.08f, 0.75f), C1 = new Color(0.32f, 0.30f, 0.28f, 0f) });
            }
            // 흙기둥: 포탄이 파헤친 흙이 곧게 치솟았다가 무너져 내린다
            for (int k = 0; k < 9; k++)
            {
                Vector3 j = new Vector3(Rnd(-1f, 1f), 0, Rnd(-1f, 1f)) * 0.8f * s;
                Add(new Part { P = g + j + Vector3.up * 0.5f, V = new Vector3(j.x * 2f, Rnd(11f, 19f) * Mathf.Sqrt(s), j.z * 2f), Born = now + Rnd(0f, 0.08f), Life = Rnd(1.3f, 2.0f), S0 = 0.7f * s, S1 = Rnd(1.8f, 2.6f) * s, Drag = 0.6f, Grav = 9f, Wind = 0.3f, Edge = 0.8f, Hard = 0.55f, SoftD = 1f, Seed = Rnd() * 50f, FadeIn = 0.16f, C0 = new Color(0.27f, 0.21f, 0.15f, 0.88f), C1 = new Color(0.46f, 0.40f, 0.32f, 0f) });
            }
            // 연기 기둥: 불덩이 뒤를 이어 솟아올라 바람에 밀린다(작은 덩이 여럿이라 뭉게뭉게).
            // 너무 높이 오르면 위에서 내려다보는 카메라 쪽으로 다가와 화면을 덮으므로 낮게 퍼지며 눕는다
            for (int k = 0; k < 28; k++)
            {
                Vector3 j = new Vector3(Rnd(-1f, 1f), 0, Rnd(-1f, 1f)) * 1.5f * s;
                // 덩이 빛깔: 그을음(짙은 잿빛), 흙먼지(누런 갈색), 그 사이
                float soot = Rnd(), dust = Rnd() * (1f - soot);
                Color c0 = new Color(0.24f - 0.10f * soot + 0.06f * dust, 0.22f - 0.09f * soot + 0.03f * dust, 0.20f - 0.08f * soot - 0.01f * dust, 0.86f);
                Color c1 = new Color(0.46f + 0.04f * dust, 0.44f + 0.02f * dust, 0.41f - 0.02f * dust, 0f);
                Add(new Part { P = c + j + Vector3.up * Rnd(0.5f, 3.0f) * s, V = new Vector3(j.x * 1.6f, Rnd(2.2f, 5.5f) * s, j.z * 1.6f), Born = now + Rnd(0.05f, 0.50f), Life = Rnd(3.5f, 6.5f), S0 = 0.9f * s, S1 = Rnd(2.1f, 3.4f) * s, Drag = 1.1f, Grav = -0.2f, Wind = 1f, Edge = 0.9f, Hard = 0.62f, SoftD = 2.5f, Seed = Rnd() * 50f, FadeIn = 0.08f, C0 = c0, C1 = c1 });
            }
            // 흙먼지 고리: 땅을 따라 빠르게 퍼졌다가 가라앉는다
            for (int k = 0; k < 22; k++)
            {
                float a = (k + Rnd()) / 22f * Mathf.PI * 2f;
                Vector3 dir = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                Add(new Part { P = g + dir * 1.2f * s + Vector3.up * 0.4f, V = dir * Rnd(7f, 12f) * s + Vector3.up * Rnd(0.5f, 1.5f), Born = now + 0.02f, Life = Rnd(1.6f, 2.8f), S0 = 0.9f * s, S1 = Rnd(2.6f, 3.8f) * s, Drag = 2.8f, Wind = 0.6f, Edge = 0.8f, Hard = 0.35f, SoftD = 1.5f, Seed = Rnd() * 50f, FadeIn = 0.14f, Ground = true, C0 = new Color(0.47f, 0.41f, 0.33f, 0.72f), C1 = new Color(0.58f, 0.54f, 0.47f, 0f) });
            }
            // 흙덩이: 높이 솟았다가 포물선을 그리며 떨어진다
            for (int k = 0; k < 26; k++)
            {
                Vector3 dir = RndDir(0.5f);
                float sz = Rnd(0.05f, 0.15f) * Mathf.Sqrt(s);
                Add(new Part { P = c + dir * 0.4f, V = new Vector3(dir.x, 0, dir.z) * Rnd(3f, 9f) * s + Vector3.up * Rnd(8f, 17f) * Mathf.Sqrt(s), Born = now, Life = Rnd(1.2f, 2.0f), S0 = sz, S1 = sz, Drag = 0.15f, Grav = 20f, Hard = 0.85f, Edge = 0.35f, SoftD = 0.05f, Seed = Rnd() * 50f, FadeIn = 0.01f, Ground = true, C0 = new Color(0.17f, 0.13f, 0.09f, 1f), C1 = new Color(0.17f, 0.13f, 0.09f, 1f) });
            }
            // 불티
            for (int k = 0; k < 10; k++)
                Add(new Part { P = c, V = RndDir(0.4f) * Rnd(12f, 24f) * s, Born = now, Life = Rnd(0.25f, 0.55f), S0 = 0.07f, S1 = 0.05f, Grav = 12f, Heat = 1f, Add = 1f, Hard = 0.6f, SoftD = 0.05f, Stretch = 0.035f, FadeIn = 0.01f, C0 = new Color(1f, 0.75f, 0.35f, 1f), C1 = new Color(1f, 0.4f, 0.1f, 1f) });
        }

        /// <summary>맞은 자리의 작은 흙먼지(손맛 연출).</summary>
        void Impact(Vector3 p, float k, float now)
        {
            Add(new Part { P = p, V = Vector3.up * 1.5f, Born = now, Life = 0.9f, S0 = 0.3f * k, S1 = 1.6f * k, Drag = 3f, Wind = 0.4f, Edge = 0.5f, Hard = 0.15f, SoftD = 0.5f, Seed = Rnd() * 50f, FadeIn = 0.02f, C0 = new Color(0.40f, 0.32f, 0.23f, 0.7f), C1 = new Color(0.48f, 0.42f, 0.33f, 0f) });
            for (int j = 0; j < 4; j++)
                Add(new Part { P = p, V = RndDir(0.5f) * Rnd(2f, 5f) + Vector3.up * 2.5f, Born = now, Life = 0.6f, S0 = 0.08f, S1 = 0.08f, Grav = 14f, Hard = 0.9f, Edge = 0.2f, SoftD = 0.05f, FadeIn = 0.01f, Ground = true, C0 = new Color(0.20f, 0.15f, 0.10f, 1f), C1 = new Color(0.20f, 0.15f, 0.10f, 1f) });
        }

        /// <summary>불타는 땅: 화면 가까이의 불붙은 칸에서 불꽃과 검은 연기가 오른다.</summary>
        void FireScan(float now)
        {
            if (now < nextFireScan) return;
            const float Every = 0.12f;
            nextFireScan = now + Every;
            var t = terrain.Sim;
            const int r = 45;   // 칸(=90m)
            int fx = (int)(focus.x / CellSize), fy = (int)(focus.z / CellSize);
            int x0 = Mathf.Max(0, fx - r), x1 = Mathf.Min(t.W - 1, fx + r), y0 = Mathf.Max(0, fy - r), y1 = Mathf.Min(t.H - 1, fy + r);
            if (x0 > x1 || y0 > y1) return;
            int count = 0;
            for (int y = y0; y <= y1; y++)
                for (int x = x0; x <= x1; x++)
                    if (t.Fire[y * t.W + x] > 0) count++;
            if (count == 0) return;
            float chance = Mathf.Min(1f, 24f / count);
            int lights = 0;
            for (int y = y0; y <= y1; y++)
                for (int x = x0; x <= x1; x++)
                {
                    int i = y * t.W + x;
                    if (t.Fire[i] == 0 || Rnd() > chance) continue;
                    var cc = t.CellCenter(i);
                    float k = t.Material[i] == (byte)Mat.Forest ? 1.5f : 1f;
                    Vector3 p = W(cc, 0.3f) + new Vector3(Rnd(-0.9f, 0.9f), 0, Rnd(-0.9f, 0.9f));
                    Add(new Part { P = p + Vector3.up * 0.4f * k, V = Vector3.up * Rnd(1.8f, 3.2f) * k, Born = now, Life = Rnd(0.5f, 0.9f), S0 = 0.9f * k, S1 = 0.3f * k, Drag = 1f, Wind = 0.6f, Heat = 1f, Add = 0.7f, Hard = 0.35f, Edge = 0.6f, SoftD = 0.4f, Seed = Rnd() * 50f, FadeIn = 0.15f, C0 = new Color(1f, 0.38f, 0.06f, 1f), C1 = new Color(0.5f, 0.08f, 0.02f, 0.4f) });
                    if (Rnd() < 0.3f)
                        Add(new Part { P = p + Vector3.up * 1.6f * k, V = Vector3.up * Rnd(2.2f, 3.6f), Born = now, Life = Rnd(4f, 6.5f), S0 = 1.0f * k, S1 = Rnd(3f, 4.5f) * k, Drag = 0.4f, Grav = -0.15f, Wind = 2.2f, Edge = 0.7f, Hard = 0.25f, SoftD = 2f, Seed = Rnd() * 50f, FadeIn = 0.1f, C0 = new Color(0.12f, 0.11f, 0.10f, 0.55f), C1 = new Color(0.36f, 0.35f, 0.33f, 0f) });
                    if (lights < 3 && Rnd() < 0.5f) { lights++; AddFlash(p + Vector3.up * 1.5f, new Vector3(1f, 0.45f, 0.15f) * 2.2f * k, 9f * k, Every * 1.6f, now, true); }
                }
        }

        /// <summary>손맛 연출이 켜져 있는지. 켜져 있으면 조준선과 명중 흙먼지를 그린다.</summary>
        public bool Feel;
        public Vector3 Reticle; public float ReticleRadius; public bool ReticleHot, ShowReticle;
        /// <summary>분대 표시(연출이 아니라 조작에 필요한 표시라 늘 그린다): 분대원 발밑 고리와 "저기로" 찍은 자리.</summary>
        public readonly List<Vector3> SquadMarks = new List<Vector3>();
        /// <summary>병사·차량 발밑의 접지 그늘(UnitView.Contacts 를 그대로 받는다). 몸이 땅에 붙어 보이게 한다.</summary>
        public List<Vector4> Contacts;
        /// <summary>움직이는 병사·트럭·포(UnitView.Movers 를 그대로 받는다): 흙먼지, 배기 연기, 바퀴 자국.</summary>
        public List<UnitView.Mover> Movers;
        /// <summary>계절: 비 오는 철이면 먼지 대신 흙탕이 튀고, 혹한이면 눈가루가 날린다.</summary>
        public bool Rainy, Snowy, Foggy;
        /// <summary>시간대: 밤엔 조명탄이 뜨고 트럭이 전조등을 켠다. 해 질 녘엔 트럭 전조등만.</summary>
        public bool Night, Dusk;
        public bool ShowOrder; public Vector3 OrderPoint; public float OrderRadius = 9f;
        /// <summary>지금 살아 있는 입자 수(확인용).</summary>
        public int ParticleCount => parts.Count;

        /// <summary>매 프레임: 입자를 움직이고 그린다. viewFocus = 화면 가운데 땅(멀리 있는 효과는 덜 만든다).</summary>
        public void Render(float now, Vector3 cameraPos, Quaternion cameraRot, Vector3 viewFocus)
        {
            camPos = cameraPos; focus = viewFocus;
            Vector3 cr = cameraRot * Vector3.right, cu = cameraRot * Vector3.up, cf = cameraRot * Vector3.forward;
            float dt = lastNow < 0 ? 0f : Mathf.Clamp(now - lastNow, 0f, 0.1f);
            lastNow = now;
            FireScan(now);
            SmoulderScan(now);
            MoverFx(now, dt);
            BirdStep(now, dt);
            WeatherStep(now, dt);
            NightStep(now, dt);
            ChimneyStep(now, dt);
            Step(now, dt);
            RenderParticles(now, cr, cu, cf);
            UpdateLights(now);
            RenderFlat(now);
        }

        // ───── 사람 사는 집 굴뚝 연기 ─────
        readonly List<Vector4> nearChims = new List<Vector4>();
        float nextChimScan = -1f;

        /// <summary>바라보는 곳 둘레 집 굴뚝마다 가는 잿빛 연기가 끊이지 않고 오르다 바람에 눕는다(비 오는 날엔 낮게 깔린다).</summary>
        void ChimneyStep(float now, float dt)
        {
            if (now >= nextChimScan || now < nextChimScan - 2f) { terrain.ChimneysNear(focus, 75f, nearChims); nextChimScan = now + 0.5f; }
            if (dt <= 0f || nearChims.Count == 0) return;
            var t = terrain.Sim;
            Vector3 wind = new Vector3(t.WindX, 0, t.WindY);
            if (wind.sqrMagnitude < 0.01f) wind = new Vector3(0.94f, 0, 0.34f) * 1.5f;
            float rise = Rainy ? 0.55f : 0.95f;
            Color c0 = Night ? new Color(0.50f, 0.50f, 0.52f, 0.30f) : new Color(0.60f, 0.59f, 0.57f, 0.30f);
            Color c1 = new Color(0.74f, 0.73f, 0.71f, 0f);
            for (int i = 0; i < nearChims.Count; i++)
            {
                var ch = nearChims[i];
                // 굴뚝마다 숨 쉬듯 진했다 옅어진다
                float breath = 0.65f + 0.35f * Mathf.Sin(now * 0.7f + ch.w);
                if (Rnd() > dt * 6f * breath) continue;
                var p = new Vector3(ch.x, ch.y, ch.z);
                Add(new Part { P = p + RndDir(0f) * 0.04f, V = Vector3.up * rise * Rnd(0.8f, 1.2f) + wind * 0.08f, Born = now, Life = Rnd(4.5f, 6.5f), S0 = 0.16f, S1 = Rnd(1.6f, 2.3f), Drag = 0.35f, Grav = -0.08f, Wind = 0.85f, Edge = 0.6f, Hard = 0.1f, SoftD = 0.6f, Seed = Rnd() * 50f, FadeIn = 0.25f, C0 = c0, C1 = c1 });
            }
        }

        // ───── 밤: 조명탄, 트럭 전조등 ─────
        struct Flare { public Vector3 P; public float Born, Life, Seed; }
        readonly List<Flare> flares = new List<Flare>();
        readonly List<TerrainView.Lamp> nearLamps = new List<TerrainView.Lamp>();
        readonly List<Flash> steady = new List<Flash>();   // 이번 프레임에만 켜지는 고른 빛(조명탄, 전조등)
        float nextFlare;

        /// <summary>
        /// 밤엔 몇 초마다 전장 위로 낙하산 조명탄이 터져 하얗게 땅을 비추며 천천히 내려온다.
        /// 트럭은 밤과 해 질 녘에 전조등을 켜서 앞길을 비춘다.
        /// </summary>
        void NightStep(float now, float dt)
        {
            steady.Clear();
            if (!Night) flares.Clear();
            else
            {
                if (now >= nextFlare && flares.Count < 3)
                {
                    nextFlare = now + Rnd(7f, 13f);
                    var g = focus + new Vector3(Rnd(-50f, 50f), 0f, Rnd(-15f, 40f));
                    var p = new Vector3(g.x, GroundY(g) + Rnd(30f, 38f), g.z);
                    flares.Add(new Flare { P = p, Born = now, Life = Rnd(15f, 19f), Seed = Rnd() * 50f });
                    Add(new Part { P = p, Born = now, Life = 0.3f, S0 = 2.2f, S1 = 4.5f, Heat = 1f, Add = 1f, Hard = 0.3f, Edge = 0.5f, SoftD = 0.5f, FadeIn = 0.01f, Seed = Rnd() * 50f, C0 = new Color(1f, 0.95f, 0.80f, 1f), C1 = new Color(1f, 0.75f, 0.45f, 0.3f) });
                }
                float one = Mathf.Max(dt, 0.008f) * 0.9f;   // 한 프레임만 사는 입자
                for (int i = flares.Count - 1; i >= 0; i--)
                {
                    var f = flares[i];
                    float age = now - f.Born;
                    if (age > f.Life || f.P.y < GroundY(f.P) + 3f) { flares.RemoveAt(i); continue; }
                    // 낙하산에 매달려 바람에 흔들리며 내려온다
                    f.P += new Vector3(0.9f + Mathf.Sin(age * 0.45f + f.Seed) * 0.6f, -1.5f, Mathf.Cos(age * 0.33f + f.Seed) * 0.5f) * dt;
                    flares[i] = f;
                    float k = Mathf.Clamp01(age / 0.5f) * Mathf.Clamp01((f.Life - age) / 2.5f);
                    float flick = 0.86f + 0.14f * Mathf.Sin(now * 29f + f.Seed) * Mathf.Sin(now * 17.3f + f.Seed * 2f);
                    steady.Add(new Flash { P = f.P, Col = new Vector3(1f, 0.90f, 0.74f) * 2.0f * k * flick, R = 36f });
                    Add(new Part { P = f.P, Born = now, Life = one, S0 = 1.3f, S1 = 1.3f, Heat = 1f, Add = 1f, Hard = 0.45f, Edge = 0.5f, SoftD = 0.2f, FadeIn = 0.0005f, Seed = f.Seed, C0 = new Color(1f, 0.97f, 0.88f, k), C1 = new Color(1f, 0.92f, 0.75f, k) });
                    Add(new Part { P = f.P, Born = now, Life = one, S0 = 5.5f, S1 = 5.5f, Heat = 0.6f, Add = 1f, Hard = 0f, Edge = 0.3f, SoftD = 0.2f, FadeIn = 0.0005f, Seed = f.Seed, C0 = new Color(1f, 0.85f, 0.60f, 0.16f * k * flick), C1 = new Color(1f, 0.85f, 0.60f, 0.16f * k * flick) });
                    // 하얀 연기 꼬리가 타고 남는다
                    if (Rnd() < dt * 16f)
                        Add(new Part { P = f.P + Vector3.up * 0.4f, V = Vector3.up * 0.4f, Born = now, Life = Rnd(3.5f, 5.5f), S0 = 0.6f, S1 = Rnd(2.2f, 3.2f), Drag = 1f, Wind = 1f, Edge = 0.55f, Hard = 0.1f, SoftD = 1f, Seed = Rnd() * 50f, C0 = new Color(0.78f, 0.79f, 0.82f, 0.40f * k), C1 = new Color(0.62f, 0.63f, 0.66f, 0f) });
                }
            }
            // 참호 등불과 불 켜진 창: 바라보는 곳 둘레 것만 고른 빛으로 켠다. 불꽃이 바람에 흔들려 조금씩 일렁인다.
            if (Night || Dusk)
            {
                terrain.LampsNear(focus, 70f, nearLamps);
                float b = Night ? 1f : 0.35f;
                for (int i = 0; i < nearLamps.Count; i++)
                {
                    var l = nearLamps[i];
                    float flick = 0.88f + 0.08f * Mathf.Sin(now * 7.3f + l.Seed) + 0.04f * Mathf.Sin(now * 17.9f + l.Seed * 1.7f);
                    steady.Add(new Flash { P = l.P, Col = l.Col * (b * flick), R = l.R });
                    // 등불 유리 둘레의 빛무리(한 프레임만 사는 덧그림 입자): 블룸과 함께 불이 켜져 있음을 멀리서도 보여 준다
                    if (l.Glow.sqrMagnitude > 0f)
                    {
                        float one = Mathf.Max(dt, 0.008f) * 0.9f;
                        Add(new Part { P = l.Glow, Born = now, Life = one, S0 = 0.22f, S1 = 0.22f, Heat = 1f, Add = 1f, Hard = 0.5f, Edge = 0.5f, SoftD = 0.1f, FadeIn = 0.0005f, Seed = l.Seed, C0 = new Color(1f, 0.80f, 0.45f, 0.9f * b * flick), C1 = new Color(1f, 0.80f, 0.45f, 0.9f * b * flick) });
                        Add(new Part { P = l.Glow, Born = now, Life = one, S0 = 1.5f, S1 = 1.5f, Heat = 0.5f, Add = 1f, Hard = 0f, Edge = 0.3f, SoftD = 0.1f, FadeIn = 0.0005f, Seed = l.Seed + 1f, C0 = new Color(1f, 0.62f, 0.28f, 0.10f * b * flick), C1 = new Color(1f, 0.62f, 0.28f, 0.10f * b * flick) });
                    }
                }
            }
            if ((Night || Dusk) && Movers != null)
            {
                float one = Mathf.Max(dt, 0.008f) * 0.9f;
                for (int m = 0; m < Movers.Count; m++)
                {
                    var v = Movers[m];
                    if (v.Kind != 1 || Flat2(v.P, focus) > 130f * 130f) continue;
                    Vector3 f = v.F, r = new Vector3(f.z, 0, -f.x);
                    float b = Night ? 1f : 0.55f;
                    for (int sgn = -1; sgn <= 1; sgn += 2)
                    {
                        var lamp = v.P + f * 2.75f + r * (0.72f * sgn) + Vector3.up * 1.05f;
                        Add(new Part { P = lamp, Born = now, Life = one, S0 = 0.32f, S1 = 0.32f, Heat = 1f, Add = 1f, Hard = 0.5f, Edge = 0.5f, SoftD = 0.1f, FadeIn = 0.0005f, Seed = m + sgn, C0 = new Color(1f, 0.93f, 0.75f, b), C1 = new Color(1f, 0.93f, 0.75f, b) });
                        Add(new Part { P = lamp + f * 0.3f, Born = now, Life = one, S0 = 1.6f, S1 = 1.6f, Heat = 0.5f, Add = 1f, Hard = 0f, Edge = 0.3f, SoftD = 0.1f, FadeIn = 0.0005f, Seed = m - sgn, C0 = new Color(1f, 0.88f, 0.62f, 0.14f * b), C1 = new Color(1f, 0.88f, 0.62f, 0.14f * b) });
                    }
                    steady.Add(new Flash { P = v.P + f * 8f + Vector3.up * 1.6f, Col = new Vector3(1f, 0.90f, 0.70f) * 1.7f * b, R = 11f });
                }
            }
        }

        // ───── 날씨: 빗줄기, 눈송이, 낮게 깔리는 안개 ─────
        struct Drop { public Vector3 P; public float Seed; }
        readonly List<Drop> drops = new List<Drop>();
        readonly List<Vector4> splashes = new List<Vector4>();   // (x, y, z, 생긴 때)
        int weatherKind = -1;
        const float WBox = 38f, WTop = 28f;

        /// <summary>철에 맞는 날씨 입자를 카메라 둘레 상자 안에서 돌려쓴다. 상자 밖으로 나간 것은 반대편에서 다시 나온다.</summary>
        void WeatherStep(float now, float dt)
        {
            int kind = Rainy ? 1 : Snowy ? 2 : Foggy ? 3 : 0;
            if (kind != weatherKind)
            {
                weatherKind = kind; drops.Clear(); splashes.Clear();
                int count = kind == 1 ? 2000 : kind == 2 ? 1300 : kind == 3 ? 120 : 0;
                for (int i = 0; i < count; i++)
                {
                    Vector3 p = new Vector3(focus.x + Rnd(-WBox, WBox), 0, focus.z + Rnd(-WBox, WBox));
                    float gy = GroundY(p);
                    float sd = Rnd();
                    p.y = kind == 3 ? MistY(p, sd) : gy + Rnd(0f, WTop);
                    drops.Add(new Drop { P = p, Seed = sd });
                }
            }
            if (kind == 0 || dt <= 0f) return;
            var t = terrain.Sim;
            Vector3 wind = new Vector3(t.WindX, 0, t.WindY);
            if (wind.sqrMagnitude < 0.01f) wind = new Vector3(0.94f, 0, 0.34f) * 1.5f;
            for (int i = 0; i < drops.Count; i++)
            {
                var d = drops[i];
                Vector3 v = WeatherVel(kind, d, now, wind);
                d.P += v * dt;
                // 상자 밖으로 나가면 반대편으로 감는다
                float dx = d.P.x - focus.x, dz = d.P.z - focus.z;
                if (dx > WBox) d.P.x -= 2f * WBox; else if (dx < -WBox) d.P.x += 2f * WBox;
                if (dz > WBox) d.P.z -= 2f * WBox; else if (dz < -WBox) d.P.z += 2f * WBox;
                float gy = GroundY(d.P);
                if (kind == 3)
                {
                    // 안개는 둘레 들판 높이를 따라 낮게 흐른다(참호·구덩이 위를 지날 땐 그 위에 머물러 패인 곳에 고인다)
                    if ((i & 7) == (Time.frameCount & 7)) d.P.y = MistY(d.P, d.Seed);
                }
                else if (d.P.y < gy)
                {
                    // 땅에 닿았다: 비는 작은 물방울 동그라미를 남긴다
                    if (kind == 1 && splashes.Count < 260 && d.Seed < 0.55f) splashes.Add(new Vector4(d.P.x, gy, d.P.z, now));
                    d.P.y = gy + WTop * (0.85f + 0.15f * d.Seed);
                    d.Seed = Rnd();
                }
                else if (d.P.y > gy + WTop * 1.2f) d.P.y = gy + WTop * 0.6f;
                drops[i] = d;
            }
        }

        /// <summary>안개 덩이 높이: 둘레 다섯 곳 땅 가운데 가장 높은 곳 위. 낮게 까는 얇은 막(MistSheet)과 그 위로 뜬 옅은 덩이 두 가지.</summary>
        const float MistSheet = 0.78f;
        float MistY(Vector3 p, float seed)
        {
            float g = GroundY(p);
            g = Mathf.Max(g, GroundY(p + new Vector3(4f, 0, 0))); g = Mathf.Max(g, GroundY(p - new Vector3(4f, 0, 0)));
            g = Mathf.Max(g, GroundY(p + new Vector3(0, 0, 4f))); g = Mathf.Max(g, GroundY(p - new Vector3(0, 0, 4f)));
            return seed < MistSheet ? g + 0.25f + 0.35f * (seed / MistSheet) : g + 2.0f + 3.0f * seed;
        }

        static Vector3 WeatherVel(int kind, Drop d, float now, Vector3 wind)
        {
            if (kind == 1) return wind * 0.45f + new Vector3(0, -(19f + 6f * d.Seed), 0);
            if (kind == 2)
            {
                float ph = now * (1.2f + d.Seed) + d.Seed * 40f;
                return wind * 0.55f + new Vector3(Mathf.Sin(ph) * 0.55f, -(1.1f + 0.8f * d.Seed), Mathf.Cos(ph * 0.8f) * 0.45f);
            }
            return wind * (0.25f + 0.15f * d.Seed);
        }

        void RenderWeather(Vector3 cr, Vector3 cu, Vector3 cf)
        {
            if (weatherKind <= 0) return;
            var t = terrain.Sim;
            Vector3 wind = new Vector3(t.WindX, 0, t.WindY);
            if (wind.sqrMagnitude < 0.01f) wind = new Vector3(0.94f, 0, 0.34f) * 1.5f;
            for (int i = 0; i < drops.Count; i++)
            {
                var d = drops[i];
                if (weatherKind == 1)
                {
                    // 빗줄기: 떨어지는 방향으로 늘인 가는 선. 짧고 옅은 줄을 많이 뿌려 굵은 흰 막대 몇 개가 아니라 자욱한 빗발로 보이게 한다.
                    Vector3 v = WeatherVel(1, d, 0f, wind);
                    Vector3 tail = d.P - v * (0.035f + 0.025f * d.Seed);
                    Vector3 side = Vector3.Cross(v, cf);
                    side = side.sqrMagnitude < 1e-6f ? cr * 0.016f : side.normalized * 0.02f;
                    // 높이 떠 있는 빗방울(카메라에 가까운 것)은 더 옅게: 화면 가득 큰 줄이 긋지 않게
                    float hk = Mathf.Clamp01((d.P.y - GroundY(d.P)) / WTop);
                    var col = new Color(0.74f, 0.78f, 0.86f, (0.20f + 0.16f * d.Seed) * (1f - 0.55f * hk));
                    Emit(tail - side, tail + side, d.P + side, d.P - side, col, 0.15f, d.Seed, new Vector4(0, 0, 0.02f, 0.85f));
                }
                else if (weatherKind == 2)
                {
                    float s = 0.08f + 0.08f * d.Seed;
                    Vector3 r = cr * s, u = cu * s;
                    var col = new Color(0.97f, 0.98f, 1.00f, 0.85f);
                    Emit(d.P - r - u, d.P + r - u, d.P + r + u, d.P - r + u, col, 0.05f, d.Seed, new Vector4(0, 0, 0.02f, 0.55f));
                }
                else
                {
                    if (d.Seed < MistSheet)
                    {
                        // 땅에 깔린 안개 막: 눕힌 판이라 땅과의 깊이 차만큼 짙어진다. 평평한 들판엔 얇게, 참호·포탄 구덩이엔 우윳빛으로 고인다
                        float k = d.Seed / MistSheet;
                        float s = 7f + 7f * k;
                        float ang = k * 40f;
                        Vector3 ax = new Vector3(Mathf.Cos(ang), 0, Mathf.Sin(ang)) * s, az = new Vector3(-Mathf.Sin(ang), 0, Mathf.Cos(ang)) * s;
                        var col = new Color(0.86f, 0.87f, 0.86f, 0.09f + 0.05f * k);
                        Emit(d.P - ax - az, d.P + ax - az, d.P + ax + az, d.P - ax + az, col, 0f, d.Seed * 23f, new Vector4(0, 0.7f, 2.2f, 0f));
                    }
                    else
                    {
                        // 그 위로 뜬 옅은 안개 덩이: 크고 옅으며 바람 따라 천천히 흘러간다
                        float s = 12f + 8f * d.Seed;
                        Vector3 r = cr * s, u = cu * s * 0.75f;
                        var col = new Color(0.82f, 0.82f, 0.80f, 0.10f + 0.06f * d.Seed);
                        Emit(d.P - r - u, d.P + r - u, d.P + r + u, d.P - r + u, col, 0f, d.Seed * 17f, new Vector4(0, 0.7f, 3.5f, 0f));
                    }
                }
            }
        }

        /// <summary>빗방울이 땅·물에 닿은 자리에 작은 동그라미가 퍼졌다 사라진다.</summary>
        void RenderSplashes(float now)
        {
            for (int i = splashes.Count - 1; i >= 0; i--)
            {
                var s = splashes[i];
                float age = now - s.w;
                if (age > 0.28f || age < 0f) { splashes[i] = splashes[splashes.Count - 1]; splashes.RemoveAt(splashes.Count - 1); continue; }
                float k = age / 0.28f;
                // 빗방울 자국: 작고 옅은 동그라미가 퍼지며 사라진다(정지 화면에서 하얀 고리로 떠 보이지 않게)
                Ring(new Vector3(s.x, s.y + 0.04f, s.z), 0.03f + 0.13f * k, 0.018f, new Color(0.78f, 0.82f, 0.88f, 0.22f * (1f - k) * (1f - k)));
            }
        }

        // ───── 무너진 집에서 오르는 연기 ─────
        float nextSmoulder;
        static float CellHash(int i) { uint h = (uint)i * 2654435761u; h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; return (h & 0xFFFF) / 65535f; }

        /// <summary>폐허 몇 군데에서 가는 잿빛 연기가 바람에 기울며 오르고, 드물게 갓 맞은 집처럼 검은 연기 기둥이 높이 솟는다.</summary>
        void SmoulderScan(float now)
        {
            if (now < nextSmoulder) return;
            const float Every = 0.25f;
            nextSmoulder = now + Every;
            var t = terrain.Sim;
            const int r = 60;
            int fx = (int)(focus.x / CellSize), fy = (int)(focus.z / CellSize);
            int x0 = Mathf.Max(0, fx - r), x1 = Mathf.Min(t.W - 1, fx + r), y0 = Mathf.Max(0, fy - r), y1 = Mathf.Min(t.H - 1, fy + r);
            for (int y = y0; y <= y1; y++)
                for (int x = x0; x <= x1; x++)
                {
                    int i = y * t.W + x;
                    if (t.Material[i] != (byte)Mat.Rubble || t.Fire[i] > 0) continue;
                    float h = CellHash(i);
                    if (h > 0.10f) continue;
                    bool column = h < 0.025f;
                    if (Rnd() > (column ? 0.55f : 0.30f)) continue;
                    var p = W(t.CellCenter(i), 0.6f) + new Vector3(Rnd(-0.6f, 0.6f), 0f, Rnd(-0.6f, 0.6f));
                    if (column)
                    {
                        // 검은 연기 기둥: 아래는 짙고 위로 갈수록 퍼지며 잿빛으로 옅어진다
                        Add(new Part { P = p + Vector3.up * 1.2f, V = Vector3.up * Rnd(3.2f, 4.6f) + new Vector3(Rnd(-0.3f, 0.3f), 0f, Rnd(-0.3f, 0.3f)), Born = now, Life = Rnd(9f, 12f), S0 = 1.6f, S1 = Rnd(6.5f, 9f), Drag = 0.12f, Grav = -0.05f, Wind = 2.6f, Edge = 0.7f, Hard = 0.22f, SoftD = 2.5f, Seed = Rnd() * 50f, FadeIn = 0.06f, C0 = new Color(0.07f, 0.065f, 0.06f, 0.62f), C1 = new Color(0.40f, 0.39f, 0.37f, 0f) });
                        if (Rnd() < 0.25f) AddFlash(p + Vector3.up * 0.8f, new Vector3(1f, 0.40f, 0.12f) * 1.2f, 5f, Every * 1.4f, now, true);   // 잔불
                    }
                    else
                        Add(new Part { P = p + Vector3.up * 0.6f, V = Vector3.up * Rnd(1.0f, 1.6f), Born = now, Life = Rnd(6f, 9f), S0 = 0.7f, S1 = Rnd(3.5f, 5f), Drag = 0.15f, Grav = -0.08f, Wind = 2.0f, Edge = 0.8f, Hard = 0.15f, SoftD = 2f, Seed = Rnd() * 50f, FadeIn = 0.12f, C0 = new Color(0.32f, 0.31f, 0.30f, 0.32f), C1 = new Color(0.58f, 0.57f, 0.55f, 0f) });
                }
        }

        // ───── 새 떼: 들판 위를 맴도는 까마귀, 포탄이 떨어지면 놀라 흩어져 달아난다 ─────
        struct Bird { public Vector3 P, V; public float Phase, Off, Rad, Alt; public int Flock; }
        sealed class Flock { public Vector3 C; public float R, H, Spin, FleeUntil; }
        readonly List<Bird> birds = new List<Bird>();
        readonly List<Flock> flocks = new List<Flock>();

        void PlaceFlock(Flock f, int fi, float now, bool spawnBirds)
        {
            float a = Rnd() * 6.283f, d = Rnd(25f, 90f);
            f.C = new Vector3(focus.x + Mathf.Cos(a) * d, 0f, focus.z + Mathf.Sin(a) * d);
            f.R = Rnd(8f, 16f); f.H = Rnd(14f, 24f); f.Spin = (Rnd() < 0.5f ? -1f : 1f) * Rnd(0.35f, 0.6f); f.FleeUntil = 0f;
            if (!spawnBirds) return;
            int n = 5 + (int)(Rnd() * 9f);
            for (int k = 0; k < n; k++)
            {
                var b = new Bird { Flock = fi, Off = Rnd() * 6.283f, Rad = Rnd(0.55f, 1.15f), Alt = Rnd(-3f, 3f), Phase = Rnd() * 6.283f };
                b.P = BirdTarget(f, b, now);
                b.V = Vector3.zero;
                birds.Add(b);
            }
        }

        Vector3 BirdTarget(Flock f, Bird b, float now)
        {
            float a = now * f.Spin + b.Off;
            float g = terrain.HeightAt(new Vec2(f.C.x, f.C.z));
            return f.C + new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a)) * f.R * b.Rad + Vector3.up * (g + f.H + b.Alt + 2.5f * Mathf.Sin(now * 0.6f + b.Off));
        }

        void BirdStep(float now, float dt)
        {
            if (flocks.Count == 0)
                for (int k = 0; k < 3; k++) { var f = new Flock(); flocks.Add(f); PlaceFlock(f, k, now, true); }
            // 화면에서 멀어진 떼는 지금 보는 곳 근처로 옮긴다(멀리서 새로 날아든 듯이)
            for (int k = 0; k < flocks.Count; k++)
            {
                var f = flocks[k];
                if (Flat2(f.C, focus) < 210f * 210f) continue;
                PlaceFlock(f, k, now, false);
                Vector3 from = focus + (f.C - focus).normalized * 160f;
                for (int i = 0; i < birds.Count; i++)
                    if (birds[i].Flock == k) { var b = birds[i]; b.P = from + new Vector3(Rnd(-6f, 6f), f.H + 20f, Rnd(-6f, 6f)); b.V = Vector3.zero; birds[i] = b; }
            }
            if (dt <= 0f) return;
            for (int i = 0; i < birds.Count; i++)
            {
                var b = birds[i];
                var f = flocks[b.Flock];
                bool flee = now < f.FleeUntil;
                Vector3 to = BirdTarget(f, b, now) - b.P;
                float speed = flee ? 15f : 8.5f;
                Vector3 want = to.sqrMagnitude > 0.01f ? to.normalized * Mathf.Min(speed, to.magnitude * 1.5f + 3f) : Vector3.zero;
                b.V = Vector3.Lerp(b.V, want, Mathf.Clamp01(dt * (flee ? 3f : 1.6f)));
                b.P += b.V * dt;
                // 날갯짓: 쫓길 땐 쉼 없이 빠르게, 평소엔 몇 번 치고 미끄러지듯 활공한다
                bool beat = flee || b.V.y > 0.8f || Mathf.Sin(now * 0.8f + b.Off * 3f) > -0.1f;
                b.Phase += dt * (beat ? (flee ? 17f : 9f) : 0f);
                birds[i] = b;
            }
        }

        void ScareBirds(Vector3 g, float now)
        {
            for (int k = 0; k < flocks.Count; k++)
            {
                var f = flocks[k];
                if (Flat2(f.C, g) > 90f * 90f) continue;
                Vector3 away = f.C - g; away.y = 0f;
                if (away.sqrMagnitude < 1f) away = new Vector3(1f, 0f, 0.3f);
                f.C += away.normalized * Rnd(55f, 80f);
                f.H += 8f; if (f.H > 40f) f.H = 40f;
                f.FleeUntil = now + Rnd(5f, 7f);
            }
        }

        void RenderBirds(float now)
        {
            Color body0 = new Color(0.045f, 0.045f, 0.055f, 0.97f);
            for (int i = 0; i < birds.Count; i++)
            {
                var b = birds[i];
                if (Flat2(b.P, focus) > 170f * 170f) continue;
                // 카메라 코앞을 지나는 새는 화면을 가리는 커다란 검은 조각이 되므로 가까울수록 옅게 지운다
                // (카메라~초점 거리의 40% 안쪽은 지우고 75% 까지 서서히 드러낸다: 확대해도 같은 비율)
                float camD = (b.P - camPos).magnitude, viewD = Mathf.Max(5f, (focus - camPos).magnitude);
                float camK = Mathf.Clamp01((camD / viewD - 0.40f) / 0.35f);
                if (camK <= 0f) continue;
                Color body = body0; body.a *= camK;
                Vector3 d = b.V; d.y = 0f;
                d = d.sqrMagnitude > 0.01f ? d.normalized : Vector3.forward;
                Vector3 r = new Vector3(d.z, 0f, -d.x);
                float flap = Mathf.Sin(b.Phase) * 0.85f;
                const float sc = 1.5f;   // 실제 까마귀보다 조금 크게(멀리서도 알아보게)
                float span = 0.62f * sc;
                Vector3 tipOff = (r * Mathf.Cos(flap) + Vector3.up * Mathf.Sin(flap)) * span;
                Vector3 nose = b.P + d * 0.24f * sc, tail = b.P - d * 0.30f * sc;
                // 몸통(앞뒤로 길쭉한 마름모)과 꼬리 깃
                BirdTri(nose, b.P + r * 0.08f * sc, tail, body); BirdTri(nose, tail, b.P - r * 0.08f * sc, body);
                BirdTri(tail + d * 0.07f * sc, tail - d * 0.16f * sc + r * 0.11f * sc, tail - d * 0.16f * sc - r * 0.11f * sc, body);
                // 날개 둘: 어깨에서 뒤로 젖힌 끝까지
                Vector3 sh0 = b.P + d * 0.12f * sc, sh1 = b.P - d * 0.12f * sc;
                BirdTri(sh0, sh0 + tipOff - d * 0.14f * sc, sh1, body);
                Vector3 tipL = (-r * Mathf.Cos(flap) + Vector3.up * Mathf.Sin(flap)) * span;
                BirdTri(sh0, sh1, sh0 + tipL - d * 0.14f * sc, body);
                // 땅에 진 작은 그림자
                float g = terrain.HeightAt(new Vec2(b.P.x, b.P.z));
                float hgt = b.P.y - g;
                if (hgt < 45f) SoftDisc(new Vector3(b.P.x + hgt * 0.785f, g + 0.07f, b.P.z - hgt * 0.785f), 0.6f, 0.20f * (1f - hgt / 45f));   // 해 방향(Look.SunRot)으로 비껴 진다
            }
        }

        // 위·아래 어느 쪽에서 봐도 보이게 앞뒷면을 모두 넣는다
        void BirdTri(Vector3 a, Vector3 b, Vector3 c, Color col)
        {
            int i = mb.Verts.Count;
            mb.Verts.Add(a); mb.Verts.Add(b); mb.Verts.Add(c);
            for (int q = 0; q < 3; q++) { mb.Normals.Add(Vector3.up); mb.Colors.Add(col); }
            mb.Tris.Add(i); mb.Tris.Add(i + 1); mb.Tris.Add(i + 2);
            mb.Tris.Add(i); mb.Tris.Add(i + 2); mb.Tris.Add(i + 1);
        }

        // ───── 움직이는 것들이 남기는 것 ─────
        struct TrackSeg { public Vector3 A, B; public float Born, Dark, W; }
        const int MaxTracks = 3000;
        const float TrackLife = 150f;
        readonly List<TrackSeg> tracks = new List<TrackSeg>(MaxTracks);
        readonly Dictionary<int, Vector3> lastTrack = new Dictionary<int, Vector3>();

        Mat GroundMat(Vector3 p)
        {
            var t = terrain.Sim;
            int cx = Mathf.Clamp((int)(p.x / CellSize), 0, t.W - 1), cy = Mathf.Clamp((int)(p.z / CellSize), 0, t.H - 1);
            return (Mat)t.Material[cy * t.W + cx];
        }

        /// <summary>트럭 뒷바퀴의 흙먼지(마른 땅)·흙탕 튐(진창·비)·눈가루, 배기관 연기, 달리는 병사 발밑 먼지, 바퀴 자국.</summary>
        void MoverFx(float now, float dt)
        {
            if (Movers == null || dt <= 0f) return;
            for (int m = 0; m < Movers.Count; m++)
            {
                var v = Movers[m];
                if (Flat2(v.P, focus) > 140f * 140f) continue;
                Vector3 f = v.F, r = new Vector3(f.z, 0, -f.x);
                if (v.Kind == 0)
                {
                    // 병사: 뛸 때만, 마른 흙길에서 발밑에 작은 먼지
                    if (v.Speed < 2.2f || Rainy || Snowy) continue;
                    var gm = GroundMat(v.P);
                    if (gm != Mat.Dirt && gm != Mat.Road && gm != Mat.Burnt) continue;
                    if (Rnd() > 3.5f * dt) continue;
                    Add(new Part { P = v.P + Vector3.up * 0.15f - f * 0.2f, V = -f * 0.6f + Vector3.up * 0.4f, Born = now, Life = Rnd(0.8f, 1.3f), S0 = 0.15f, S1 = Rnd(0.55f, 0.8f), Drag = 2f, Wind = 0.5f, Edge = 0.6f, Hard = 0.1f, SoftD = 0.4f, Seed = Rnd() * 50f, FadeIn = 0.1f, C0 = new Color(0.50f, 0.42f, 0.30f, 0.30f), C1 = new Color(0.56f, 0.50f, 0.40f, 0f) });
                    continue;
                }
                bool truck = v.Kind == 1;
                float k = Mathf.Clamp01((v.Speed - 0.6f) / 6f);
                float halfW = truck ? 0.98f : 0.85f;
                Vector3 axle = v.P - f * (truck ? 1.85f : 0.4f);
                // 바퀴 자국: 바퀴 줄마다 0.7 m 마다 한 토막
                for (int sd = -1; sd <= 1; sd += 2)
                {
                    var w = axle + r * sd * halfW;
                    w.y = GroundY(w);
                    int key = v.Id * 2 + (sd > 0 ? 1 : 0);
                    if (!lastTrack.TryGetValue(key, out var lp) || Flat2(lp, w) > 16f) { lastTrack[key] = w; continue; }
                    if (Flat2(lp, w) < 0.49f) continue;
                    lastTrack[key] = w;
                    var gm = GroundMat(w);
                    if (gm == Mat.Deep || gm == Mat.Shallow || gm == Mat.Bridge || gm == Mat.Building || gm == Mat.Ice) continue;
                    float dark = gm == Mat.Mud || gm == Mat.Marsh ? 1f : gm == Mat.Grass || gm == Mat.Forest ? 0.70f : gm == Mat.Road ? 0.45f : 0.75f;
                    if (Rainy) dark = Mathf.Min(1f, dark * 1.35f);
                    if (Snowy) dark = Mathf.Max(dark, 0.8f);
                    if (tracks.Count >= MaxTracks) tracks.RemoveAt(0);
                    tracks.Add(new TrackSeg { A = lp, B = w, Born = now, Dark = dark, W = truck ? 0.19f : 0.13f });
                }
                if (k <= 0.01f) { if (truck && Rnd() < 1.5f * dt) Exhaust(v, f, r, now, 0f); continue; }
                if (truck && Rnd() < (3f + 5f * k) * dt) Exhaust(v, f, r, now, k);
                var g0 = GroundMat(axle);
                bool wetG = Rainy || g0 == Mat.Mud || g0 == Mat.Marsh || g0 == Mat.Shallow;
                for (int sd = -1; sd <= 1; sd += 2)
                {
                    var w = axle + r * sd * (halfW + 0.1f) + Vector3.up * 0.25f;
                    if (Snowy)
                    {
                        if (Rnd() < 8f * k * dt)
                            Add(new Part { P = w, V = -f * Rnd(1f, 2.5f) + r * sd * Rnd(0.2f, 0.8f) + Vector3.up * Rnd(0.5f, 1.2f), Born = now, Life = Rnd(1.6f, 2.6f), S0 = 0.35f, S1 = Rnd(1.6f, 2.4f), Drag = 1.4f, Wind = 0.9f, Edge = 0.6f, Hard = 0.05f, SoftD = 0.8f, Seed = Rnd() * 50f, FadeIn = 0.08f, C0 = new Color(0.86f, 0.89f, 0.93f, 0.40f), C1 = new Color(0.90f, 0.92f, 0.95f, 0f) });
                    }
                    else if (wetG)
                    {
                        // 흙탕 튐: 무거운 흙덩이가 뒤로 튀어 떨어진다
                        if (Rnd() < 10f * k * dt)
                            Add(new Part { P = w, V = -f * Rnd(1.5f, 3.5f) + r * sd * Rnd(0.3f, 1.2f) + Vector3.up * Rnd(1.5f, 3f), Born = now, Life = 0.8f, S0 = 0.07f, S1 = 0.06f, Grav = 12f, Hard = 0.9f, Edge = 0.2f, SoftD = 0.05f, FadeIn = 0.01f, Ground = true, C0 = new Color(0.14f, 0.11f, 0.08f, 1f), C1 = new Color(0.14f, 0.11f, 0.08f, 0.8f) });
                    }
                    else
                    {
                        // 마른 땅의 흙먼지: 바퀴 뒤로 굴러 나와 부풀며 바람에 밀린다. 풀밭에선 엷다
                        float amt = g0 == Mat.Grass || g0 == Mat.Forest ? 0.3f : g0 == Mat.Road ? 1.0f : 0.85f;
                        if (Rnd() < 7f * k * amt * dt)
                            Add(new Part { P = w, V = -f * Rnd(1.5f, 3f) * k + r * sd * Rnd(0.2f, 0.9f) + Vector3.up * Rnd(0.4f, 1.0f), Born = now, Life = Rnd(3.0f, 5.0f), S0 = 0.6f, S1 = Rnd(3.2f, 4.6f) * (0.6f + 0.4f * k), Drag = 1.1f, Grav = -0.06f, Wind = 1.2f, Edge = 0.75f, Hard = 0.05f, SoftD = 1.2f, Seed = Rnd() * 50f, FadeIn = 0.10f, C0 = new Color(0.62f, 0.55f, 0.43f, 0.50f * (0.5f + 0.5f * k)), C1 = new Color(0.70f, 0.65f, 0.56f, 0f) });
                    }
                }
            }
        }

        /// <summary>트럭 배기관(운전석 뒤로 선 관) 끝에서 오르는 엷은 잿빛 연기. 세게 달릴수록 짙고 잦다.</summary>
        void Exhaust(UnitView.Mover v, Vector3 f, Vector3 r, float now, float k)
        {
            var tip = v.P + Vector3.up * 2.40f + f * 0.62f + r * 0.92f;
            Add(new Part { P = tip, V = Vector3.up * Rnd(0.9f, 1.5f) - f * (0.5f + 2f * k), Born = now, Life = Rnd(1.4f, 2.2f), S0 = 0.12f, S1 = Rnd(0.8f, 1.2f), Drag = 1.2f, Grav = -0.1f, Wind = 1.2f, Edge = 0.7f, Hard = 0.1f, SoftD = 0.3f, Seed = Rnd() * 50f, FadeIn = 0.05f, C0 = new Color(0.16f, 0.16f, 0.17f, 0.30f + 0.25f * k), C1 = new Color(0.40f, 0.40f, 0.42f, 0f) });
        }

        /// <summary>바퀴 자국 한 토막: 짙은 띠(가장자리는 엷게), 오래될수록 흐려진다.</summary>
        void TrackStrip(TrackSeg s, float now)
        {
            float age = now - s.Born, fade = 1f - age / TrackLife;
            if (fade <= 0f) return;
            fade = fade * fade * (3f - 2f * fade);
            var d = s.B - s.A; d.y = 0;
            if (d.sqrMagnitude < 1e-4f) return;
            var side = new Vector3(d.z, 0, -d.x).normalized;
            float a = 0.55f * s.Dark * fade;
            Color mid = new Color(0.07f, 0.055f, 0.04f, a), edge = new Color(0.07f, 0.055f, 0.04f, 0f), rim = new Color(0.12f, 0.10f, 0.07f, a * 0.45f);
            var up = Vector3.up * 0.07f;
            Vector3 a0 = s.A + up, b0 = s.B + up;
            int i = mb.Verts.Count;
            // 단면: 바깥 테(밀려난 흙, 엷게) - 가운데 짙은 홈 - 바깥 테
            float w = s.W;
            Vector3[] off = { -side * (w * 1.6f), -side * w * 0.6f, side * w * 0.6f, side * (w * 1.6f) };
            Color[] cs = { edge, mid, mid, edge };
            for (int e = 0; e < 4; e++) { mb.Verts.Add(a0 + off[e]); mb.Verts.Add(b0 + off[e]); mb.Normals.Add(Vector3.up); mb.Normals.Add(Vector3.up); mb.Colors.Add(cs[e]); mb.Colors.Add(cs[e]); }
            for (int e = 0; e < 3; e++)
            {
                int q = i + e * 2;
                mb.Tris.Add(q); mb.Tris.Add(q + 1); mb.Tris.Add(q + 3);
                mb.Tris.Add(q); mb.Tris.Add(q + 3); mb.Tris.Add(q + 2);
            }
        }

        void Step(float now, float dt)
        {
            var t = terrain.Sim;
            Vector3 wind = new Vector3(t.WindX, 0, t.WindY);
            wind = wind.sqrMagnitude > 0.01f ? wind.normalized * 1.3f : new Vector3(0.94f, 0, 0.34f) * 1.3f;
            for (int i = parts.Count - 1; i >= 0; i--)
            {
                var p = parts[i];
                float age = now - p.Born;
                if (age > p.Life) { parts[i] = parts[parts.Count - 1]; parts.RemoveAt(parts.Count - 1); continue; }
                if (age < 0f || dt <= 0f) continue;
                float h = Mathf.Min(dt, age);
                p.V *= 1f / (1f + p.Drag * h);
                p.V.y -= p.Grav * h;
                p.P += (p.V + wind * p.Wind) * h;
                if (p.Ground)
                {
                    float gy = GroundY(p.P) + p.S0 * 0.4f;
                    if (p.P.y < gy)
                    {
                        p.P.y = gy;
                        if (p.Grav > 0f) { p.V *= 0.25f; p.V.y = Mathf.Abs(p.V.y) * 0.3f; p.Drag = Mathf.Max(p.Drag, 6f); }
                        else p.V.y = Mathf.Max(0f, p.V.y);
                    }
                }
                parts[i] = p;
            }
        }

        void RenderParticles(float now, Vector3 cr, Vector3 cu, Vector3 cf)
        {
            pb.Clear();
            order.Clear();
            for (int i = 0; i < parts.Count; i++)
            {
                if (now < parts[i].Born) continue;
                order.Add(i); depthKey[i] = Vector3.Dot(parts[i].P - camPos, cf);
            }
            // 먼 것부터 그린다(연기가 겹칠 때 올바르게 섞이도록)
            order.Sort(farFirst);
            for (int n = 0; n < order.Count; n++)
            {
                var p = parts[order[n]];
                float age = now - p.Born, t = Mathf.Clamp01(age / p.Life);
                float grow = 1f - (1f - t) * (1f - t);
                float size = Mathf.Lerp(p.S0, p.S1, grow);
                Color c = Color.Lerp(p.C0, p.C1, t);
                c.a *= Mathf.Clamp01(t / p.FadeIn);
                if (c.a < 0.004f) continue;
                float heat = p.Heat * (1f - t) * (1f - t);
                var u1 = new Vector4(heat, p.Edge, p.SoftD, p.Hard);
                float seed = p.Seed + age * 0.35f;
                Vector3 pos = p.P;
                if (!p.Ground && p.Stretch <= 0f && p.Grav <= 0f)
                {
                    // 연기 덩이의 아래쪽이 땅에 박히지 않게 한다
                    float gy = GroundY(pos) + size * 0.45f;
                    if (pos.y < gy) pos.y = gy;
                }
                if (p.Stretch > 0f && p.V.sqrMagnitude > 0.01f)
                {
                    // 길게 늘인 불티·예광탄: 날아가는 방향으로 꼬리를 끈다
                    Vector3 tail = pos - p.V * p.Stretch;
                    Vector3 side = Vector3.Cross(p.V, cf);
                    if (side.sqrMagnitude < 1e-6f) side = cr;
                    side = side.normalized * size;
                    Emit(tail - side, tail + side, pos + side, pos - side, c, p.Add, seed, u1);
                }
                else
                {
                    Vector3 r = cr * size, u = cu * size;
                    Emit(pos - r - u, pos + r - u, pos + r + u, pos - r + u, c, p.Add, seed, u1);
                }
            }
            RenderWeather(cr, cu, cf);
            pb.Apply(pmesh);
            pmesh.bounds = new Bounds(new Vector3(MapData.SizeX / 2, 0, MapData.SizeY / 2), new Vector3(MapData.SizeX * 2, 400, MapData.SizeY * 2));
        }

        /// <summary>입자 사각형 하나(왼아래, 오른아래, 오른위, 왼위). UV0 = (판 위 좌표 x, y, 더하기 정도, 씨앗), UV1 = (열기, 가장자리 흔들림, 땅과 겹칠 때 흐려지는 깊이, 단단함).</summary>
        void Emit(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color col, float add, float seed, Vector4 u1)
        {
            int i = pb.Verts.Count;
            pb.Verts.Add(a); pb.Verts.Add(b); pb.Verts.Add(c); pb.Verts.Add(d);
            Vector3 n = Vector3.up;
            pb.Normals.Add(n); pb.Normals.Add(n); pb.Normals.Add(n); pb.Normals.Add(n);
            Color32 c32 = new Color32((byte)(Mathf.Clamp01(col.r) * 255f), (byte)(Mathf.Clamp01(col.g) * 255f), (byte)(Mathf.Clamp01(col.b) * 255f), (byte)(Mathf.Clamp01(col.a) * 255f));
            pb.Colors.Add(c32); pb.Colors.Add(c32); pb.Colors.Add(c32); pb.Colors.Add(c32);
            pb.Uv0.Add(new Vector4(-1, -1, add, seed)); pb.Uv0.Add(new Vector4(1, -1, add, seed));
            pb.Uv0.Add(new Vector4(1, 1, add, seed)); pb.Uv0.Add(new Vector4(-1, 1, add, seed));
            pb.Uv1.Add(u1); pb.Uv1.Add(u1); pb.Uv1.Add(u1); pb.Uv1.Add(u1);
            pb.Tris.Add(i); pb.Tris.Add(i + 1); pb.Tris.Add(i + 2); pb.Tris.Add(i); pb.Tris.Add(i + 2); pb.Tris.Add(i + 3);
        }

        /// <summary>가장 센 빛 8개를 셰이더에 넘긴다. 불빛은 일렁인다.</summary>
        void UpdateLights(float now)
        {
            for (int k = 0; k < Lights; k++) { flashPos[k] = new Vector4(0, -1000, 0, 0.01f); flashCol[k] = Vector4.zero; flashScore[k] = 0; }
            for (int i = flashes.Count - 1; i >= 0; i--)
            {
                var f = flashes[i];
                float age = now - f.Born;
                if (age > f.Life) { flashes.RemoveAt(i); continue; }
                if (age < 0) continue;
                float k1 = 1f - age / f.Life;
                float inten = f.Flicker ? (0.75f + 0.25f * Mathf.Sin(now * 23f + f.P.x) * Mathf.Sin(now * 13.7f + f.P.z)) : k1 * k1;
                float score = inten * f.Col.magnitude * f.R / (1f + Mathf.Sqrt(Flat2(f.P, focus)) / 40f);
                int slot = -1; float worst = float.MaxValue;
                for (int k = 0; k < Lights; k++) if (flashScore[k] < worst) { worst = flashScore[k]; slot = k; }
                if (score <= worst) continue;
                flashScore[slot] = score;
                flashPos[slot] = new Vector4(f.P.x, f.P.y, f.P.z, f.R);
                flashCol[slot] = new Vector4(f.Col.x * inten, f.Col.y * inten, f.Col.z * inten, 0);
            }
            for (int i = 0; i < steady.Count; i++)
            {
                var f = steady[i];
                float score = f.Col.magnitude * f.R / (1f + Mathf.Sqrt(Flat2(f.P, focus)) / 40f);
                int slot = -1; float worst = float.MaxValue;
                for (int k = 0; k < Lights; k++) if (flashScore[k] < worst) { worst = flashScore[k]; slot = k; }
                if (score <= worst) continue;
                flashScore[slot] = score;
                flashPos[slot] = new Vector4(f.P.x, f.P.y, f.P.z, f.R);
                flashCol[slot] = new Vector4(f.Col.x, f.Col.y, f.Col.z, 0);
            }
            Shader.SetGlobalVectorArray("_SlFlashPos", flashPos);
            Shader.SetGlobalVectorArray("_SlFlashCol", flashCol);
            // 입자 셰이더가 연기 덩이를 해 쪽은 밝게, 반대쪽은 어둡게 칠하도록 해 방향을 넘긴다
            var sun = RenderSettings.sun;
            Vector3 L = sun != null ? -(sun.transform.rotation * Vector3.forward) : new Vector3(-0.5f, 0.7f, 0.5f).normalized;
            Shader.SetGlobalVector("_SlSunWS", new Vector4(L.x, L.y, L.z, 0));
        }

        void RenderFlat(float now)
        {
            mb.Clear();
            if (Feel && ShowReticle)
            {
                // 조준선: 맞힐 수 있는 적이 원 안에 있으면 붉어진다
                Color c = ReticleHot ? new Color(1f, 0.28f, 0.22f, 0.95f) : new Color(1f, 1f, 1f, 0.75f);
                DrawReticle(Reticle, ReticleHot ? ReticleRadius * 0.88f : ReticleRadius, c);
            }
            // 바퀴 자국은 접지 그늘보다 먼저(아래에) 그린다
            for (int i = tracks.Count - 1; i >= 0; i--)
            {
                if (now - tracks[i].Born > TrackLife) { tracks.RemoveAt(i); continue; }
                if (Flat2(tracks[i].A, focus) > 160f * 160f) continue;
                TrackStrip(tracks[i], now);
            }
            if (Contacts != null)
                for (int i = 0; i < Contacts.Count; i++)
                {
                    var c4 = Contacts[i];
                    SoftDisc(new Vector3(c4.x, c4.y + 0.06f, c4.z), c4.w, 0.55f);
                }
            // 분대원 표시: 발밑의 가는 고리(크고 밝으면 병사 모습을 가려서 작고 옅게)
            // 밝기를 HDR 문턱(0.75) 아래로 두어 빛 번짐을 받지 않게 한다: 굵고 하얗게 번지던 고리 대신 가는 초록 선과 안쪽으로 옅게 번지는 빛
            Color squadCol = new Color(0.30f, 0.74f, 0.40f, 0.92f);
            for (int i = 0; i < SquadMarks.Count; i++) GlowRing(SquadMarks[i], 0.70f, squadCol);
            if (ShowOrder)
            {
                // 찍은 자리: 바깥 고리와 천천히 좁혀 드는 고리
                float pulse = 1f - Mathf.Repeat(now * 0.6f, 1f);
                Ring(OrderPoint + Vector3.up * 0.15f, OrderRadius, 0.22f, new Color(0.42f, 0.74f, 0.48f, 0.75f));
                Ring(OrderPoint + Vector3.up * 0.15f, OrderRadius * (0.3f + 0.7f * pulse), 0.14f, new Color(0.42f, 0.74f, 0.48f, 0.35f + 0.4f * (1f - pulse)));
            }
            for (int i = blasts.Count - 1; i >= 0; i--)
            {
                var b = blasts[i];
                float age = (now - b.Born) / 0.25f;
                if (age > 1f) { blasts.RemoveAt(i); continue; }
                // 충격파: 땅 위로 빠르게 번지는 엷은 고리
                float r = b.Radius * (0.2f + 0.9f * Mathf.Sqrt(Mathf.Max(0f, age)));
                Ring(b.P + Vector3.up * 0.25f, r, 0.20f + 0.45f * age, new Color(0.80f, 0.72f, 0.58f, 0.06f * (1f - age) * (1f - age)));
            }
            for (int i = incoming.Count - 1; i >= 0; i--)
            {
                var s = incoming[i];
                if (now > s.Until) { incoming.RemoveAt(i); continue; }
                // 낙하 직전에만 보이는 그림자: 피할 시간은 1초 남짓
                float left = s.Until - now;
                if (left > 1.2f) continue;
                Disc(s.P, 1.5f + (1.2f - left) * 3f, new Color(0f, 0f, 0f, 0.35f));
            }
            RenderBirds(now);
            RenderSplashes(now);
            mb.Apply(mesh);
            mesh.bounds = new Bounds(new Vector3(MapData.SizeX / 2, 0, MapData.SizeY / 2), new Vector3(MapData.SizeX * 2, 400, MapData.SizeY * 2));
        }

        /// <summary>
        /// 조준선: 땅 높낮이를 따라 휘는 가는 원(네 토막, 사이에 안쪽을 가리키는 눈금)과 가운데 점.
        /// 어두운 테두리를 아래에 깔아 밝은 땅에서도 읽힌다. 땅에 묻혀 한쪽이 잘리지 않도록 마디마다 땅 높이를 다시 잰다.
        /// </summary>
        void DrawReticle(Vector3 c, float r, Color col)
        {
            Color dark = new Color(0f, 0f, 0f, col.a * 0.45f);
            for (int pass = 0; pass < 2; pass++)
            {
                Color cc = pass == 0 ? dark : col;
                float w = pass == 0 ? 0.10f : 0.045f, lift = pass == 0 ? 0.20f : 0.24f;
                const int n = 64;
                for (int k = 0; k < n; k++)
                {
                    float f0 = k / (float)n, f1 = (k + 1) / (float)n;
                    // 네 방향에 틈을 둔다(각 토막의 끝 6% 씩)
                    float q0 = f0 * 4f - Mathf.Floor(f0 * 4f), q1 = f1 * 4f - Mathf.Floor(f1 * 4f - 1e-4f);
                    if (q0 < 0.07f || q1 > 0.93f) continue;
                    float a0 = f0 * Mathf.PI * 2f + Mathf.PI * 0.25f, a1 = f1 * Mathf.PI * 2f + Mathf.PI * 0.25f;
                    Vector3 d0 = new Vector3(Mathf.Cos(a0), 0, Mathf.Sin(a0)), d1 = new Vector3(Mathf.Cos(a1), 0, Mathf.Sin(a1));
                    Vector3 i0 = OnGround(c + d0 * (r - w), lift), o0 = OnGround(c + d0 * (r + w), lift), i1 = OnGround(c + d1 * (r - w), lift), o1 = OnGround(c + d1 * (r + w), lift);
                    mb.Quad(i0, o0, o1, i1, Vector3.up, cc);
                }
                // 틈마다 안쪽을 가리키는 짧은 눈금
                for (int k = 0; k < 4; k++)
                {
                    float a = k * Mathf.PI * 0.5f + Mathf.PI * 0.25f;
                    Vector3 d = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)), sd = new Vector3(-d.z, 0, d.x) * w;
                    Vector3 p0 = c + d * (r * 0.72f), p1 = c + d * (r * 1.02f);
                    mb.Quad(OnGround(p0 - sd, lift), OnGround(p1 - sd, lift), OnGround(p1 + sd, lift), OnGround(p0 + sd, lift), Vector3.up, cc);
                }
                Disc(OnGround(c, lift + 0.01f), pass == 0 ? 0.16f : 0.10f, cc);
            }
        }

        Vector3 OnGround(Vector3 p, float lift) { p.y = GroundY(p) + lift; return p; }

        void Ring(Vector3 c, float r, float w, Color col)
        {
            const int n = 28;
            for (int k = 0; k < n; k++)
            {
                float a0 = k * Mathf.PI * 2 / n, a1 = (k + 1) * Mathf.PI * 2 / n;
                Vector3 d0 = new Vector3(Mathf.Cos(a0), 0, Mathf.Sin(a0)), d1 = new Vector3(Mathf.Cos(a1), 0, Mathf.Sin(a1));
                mb.Quad(c + d0 * (r - w), c + d0 * (r + w), c + d1 * (r + w), c + d1 * (r - w), Vector3.up, col);
            }
        }

        /// <summary>
        /// 선택 고리: 가는 선 하나와, 그 안쪽으로 옅게 번지는 빛 띠, 바깥으로 금세 사라지는 테.
        /// 마디마다 땅 높이를 다시 재서 울퉁불퉁한 땅에 묻혀 끊기지 않게 한다.
        /// </summary>
        readonly float[] ringRad = new float[4], ringIn = new float[3], ringOut = new float[3];
        void GlowRing(Vector3 c, float r, Color col)
        {
            const int n = 32;
            float lineA = col.a * 0.85f;
            var rad = ringRad; var aIn = ringIn; var aOut = ringOut;   // 매 프레임 새 배열을 만들지 않게 미리 둔 것을 쓴다
            rad[0] = r - 0.24f; rad[1] = r - 0.03f; rad[2] = r + 0.03f; rad[3] = r + 0.09f;
            aIn[0] = 0f; aIn[1] = lineA; aIn[2] = lineA;               // 안쪽 빛 띠(옅게), 선, 바깥 테
            aOut[0] = lineA * 0.28f; aOut[1] = lineA; aOut[2] = 0f;
            for (int k = 0; k < n; k++)
            {
                float a0 = k * Mathf.PI * 2 / n, a1 = (k + 1) * Mathf.PI * 2 / n;
                Vector3 d0 = new Vector3(Mathf.Cos(a0), 0, Mathf.Sin(a0)), d1 = new Vector3(Mathf.Cos(a1), 0, Mathf.Sin(a1));
                for (int b = 0; b < 3; b++)
                {
                    int i = mb.Verts.Count;
                    mb.Verts.Add(OnGround(c + d0 * rad[b], 0.08f)); mb.Verts.Add(OnGround(c + d0 * rad[b + 1], 0.08f));
                    mb.Verts.Add(OnGround(c + d1 * rad[b + 1], 0.08f)); mb.Verts.Add(OnGround(c + d1 * rad[b], 0.08f));
                    for (int q = 0; q < 4; q++) mb.Normals.Add(Vector3.up);
                    Color ca = new Color(col.r, col.g, col.b, aIn[b]), cb = new Color(col.r, col.g, col.b, aOut[b]);
                    mb.Colors.Add(ca); mb.Colors.Add(cb); mb.Colors.Add(cb); mb.Colors.Add(ca);
                    mb.Tris.Add(i); mb.Tris.Add(i + 1); mb.Tris.Add(i + 2);
                    mb.Tris.Add(i); mb.Tris.Add(i + 2); mb.Tris.Add(i + 3);
                }
            }
        }

        /// <summary>가운데가 짙고 가장자리로 갈수록 투명해지는 그늘 원.</summary>
        void SoftDisc(Vector3 c, float r, float alpha)
        {
            const int n = 12;
            Color mid = new Color(0.02f, 0.02f, 0.015f, alpha), half = new Color(0.02f, 0.02f, 0.015f, alpha * 0.55f), edge = new Color(0.02f, 0.02f, 0.015f, 0f);
            for (int k = 0; k < n; k++)
            {
                float a0 = k * Mathf.PI * 2 / n, a1 = (k + 1) * Mathf.PI * 2 / n;
                Vector3 d0 = new Vector3(Mathf.Cos(a0), 0, Mathf.Sin(a0)), d1 = new Vector3(Mathf.Cos(a1), 0, Mathf.Sin(a1));
                Vector3 i0 = c + d0 * r * 0.5f, i1 = c + d1 * r * 0.5f, o0 = c + d0 * r, o1 = c + d1 * r;
                int i = mb.Verts.Count;
                mb.Verts.Add(c); mb.Verts.Add(i1); mb.Verts.Add(i0); mb.Verts.Add(o1); mb.Verts.Add(o0);
                for (int q = 0; q < 5; q++) mb.Normals.Add(Vector3.up);
                mb.Colors.Add(mid); mb.Colors.Add(half); mb.Colors.Add(half); mb.Colors.Add(edge); mb.Colors.Add(edge);
                mb.Tris.Add(i); mb.Tris.Add(i + 1); mb.Tris.Add(i + 2);
                mb.Tris.Add(i + 2); mb.Tris.Add(i + 1); mb.Tris.Add(i + 3);
                mb.Tris.Add(i + 2); mb.Tris.Add(i + 3); mb.Tris.Add(i + 4);
            }
        }

        void Disc(Vector3 c, float r, Color col)
        {
            const int n = 10;
            for (int k = 0; k < n; k++)
            {
                float a0 = k * Mathf.PI * 2 / n, a1 = (k + 1) * Mathf.PI * 2 / n;
                Vector3 p0 = c + new Vector3(Mathf.Cos(a0), 0, Mathf.Sin(a0)) * r, p1 = c + new Vector3(Mathf.Cos(a1), 0, Mathf.Sin(a1)) * r;
                int i = mb.Verts.Count;
                mb.Verts.Add(c); mb.Verts.Add(p1); mb.Verts.Add(p0);
                mb.Normals.Add(Vector3.up); mb.Normals.Add(Vector3.up); mb.Normals.Add(Vector3.up);
                mb.Colors.Add(col); mb.Colors.Add(col); mb.Colors.Add(col);
                mb.Tris.Add(i); mb.Tris.Add(i + 1); mb.Tris.Add(i + 2);
            }
        }
    }
}
