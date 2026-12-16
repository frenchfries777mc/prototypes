using UnityEngine;
using Supplyline.Sim;

namespace Supplyline.View
{
    /// <summary>
    /// 병력 500명과 거점 깃발을 메시 하나로 매 프레임 다시 그린다.
    /// 가독성 규칙: 진영색은 철모에만 선명하게, 몸통은 지형에 묻히는 색. 역할은 철모·장비 색으로 구분.
    /// </summary>
    public sealed class UnitView
    {
        readonly Simulation sim;
        readonly TerrainView terrain;
        readonly Mesh mesh;
        readonly MeshBuilder mb = new MeshBuilder();
        readonly Vector2[] prev;
        public int Highlight = -1;

        static readonly Color32 Blue = Lin(0.18f, 0.49f, 0.91f), Orange = Lin(1.00f, 0.48f, 0.12f);
        static readonly Color32 BodyA = Lin(0.30f, 0.33f, 0.38f), BodyB = Lin(0.42f, 0.34f, 0.26f);
        static readonly Color32 White = Lin(0.95f, 0.95f, 0.95f), Yellow = Lin(0.95f, 0.85f, 0.20f);
        static readonly Color32 Steel = Lin(0.20f, 0.20f, 0.22f), Wood = Lin(0.45f, 0.36f, 0.24f), Neutral = Lin(0.75f, 0.75f, 0.72f);

        static Color32 Lin(float r, float g, float b) { return new Color(r, g, b, 1f).linear; }

        public UnitView(Simulation simulation, TerrainView terrainView, Transform parent, Material material)
        {
            sim = simulation; terrain = terrainView;
            var go = new GameObject("Units");
            go.transform.SetParent(parent, false);
            mesh = new Mesh { name = "Units" };
            mesh.MarkDynamic();
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            go.AddComponent<MeshRenderer>().sharedMaterial = material;
            prev = new Vector2[sim.Units.Length];
            FlashUntil = new float[sim.Units.Length];
            Snapshot();
        }

        /// <summary>시뮬레이션 틱 직전에 불러 이전 위치를 기억한다(틱 사이를 부드럽게 잇기 위해).</summary>
        public void Snapshot()
        {
            for (int i = 0; i < sim.Units.Length; i++) prev[i] = new Vector2(sim.Units[i].Pos.X, sim.Units[i].Pos.Y);
        }

        public Vector3 WorldPos(int id, float alpha)
        {
            var u = sim.Units[id];
            var now = new Vector2(u.Pos.X, u.Pos.Y);
            var p = (now - prev[id]).sqrMagnitude > 400f ? now : Vector2.Lerp(prev[id], now, alpha);   // 재투입 순간이동은 잇지 않는다
            return new Vector3(p.x, terrain.HeightAt(new Vec2(p.x, p.y)), p.y);
        }

        public float Zoom = 70f;
        /// <summary>내 병사의 눈. Vision 이 0 이하면 전부 보인다(관전).</summary>
        public Vec2 Eye; public float Vision;
        public int EyeTeam;

        bool Visible(Unit u)
        {
            if (Vision <= 0 || u.Team == EyeTeam) return true;
            // 적은 시야 반경 안에서 시야선이 닿을 때만 보인다. 방금 총을 쏜 적은 조금 더 멀리서도 드러난다.
            float d = Vec2.Dist(u.Pos, Eye);
            float reach = sim.Time - u.LastFired < 1.5f ? Vision * 1.5f : Vision;
            return d <= reach && sim.Terrain.Los(Eye, u.Pos);
        }

        // 화면 모양 B: 몸통이 진영색이고 어깨는 밝은 진영색, 철모는 국방색이다(장난감 병정처럼 멀리서도 편이 읽힌다)
        static readonly Color32 UniformA = Lin(0.18f, 0.49f, 0.91f), UniformB = Lin(1.00f, 0.48f, 0.12f);
        static readonly Color32 ShoulderA = Lin(0.62f, 0.82f, 1.00f), ShoulderB = Lin(1.00f, 0.82f, 0.62f), Helmet = Lin(0.30f, 0.35f, 0.16f);
        static readonly Color32 Skin = Lin(0.82f, 0.64f, 0.50f), Boots = Lin(0.12f, 0.10f, 0.09f), Canvas = Lin(0.40f, 0.42f, 0.30f);
        static readonly Color32 FlameA = Lin(1f, 0.45f, 0.05f), FlameB = Lin(1f, 0.85f, 0.25f), Smoke = Lin(0.16f, 0.15f, 0.15f);
        static readonly Color32 Tyre = Lin(0.07f, 0.07f, 0.07f), Sandbag = Lin(0.60f, 0.54f, 0.40f), Crate = Lin(0.50f, 0.38f, 0.22f);

        /// <summary>손맛 연출: 맞은 병사가 잠깐 하얗게 번쩍이는 시각(Time.time). 0 이면 없음.</summary>
        public float[] FlashUntil;

        void Soldier(Unit u, int id, Vector3 p, Vector3 r, Vector3 f, bool moving, float time)
        {
            Color32 team = u.Team == 0 ? ShoulderA : ShoulderB, cloth = u.Team == 0 ? UniformA : UniformB, helmet = Helmet;
            if (FlashUntil != null && FlashUntil[id] > time) { team = White; cloth = White; helmet = White; }
            const float k = 1.3f;   // 멀리서도 읽히도록 실제보다 조금 크게
            float swing = moving ? Mathf.Sin(time * 11f + id) * 0.24f * k : 0f;
            if (u.Prone)
            {
                // 엎드린 자세: 다리·몸통·머리가 앞으로 길게 눕는다
                float crawl = moving ? Mathf.Sin(time * 6f + id) * 0.08f * k : 0f;
                mb.Box(p - f * (0.75f * k) + r * crawl, r, f, 0.26f * k, 0.55f * k, 0.18f * k, Boots);
                mb.Box(p + Vector3.up * 0.02f, r, f, 0.30f * k, 0.55f * k, 0.24f * k, cloth);
                mb.Box(p + f * 0.15f * k + Vector3.up * 0.20f * k, r, f, 0.34f * k, 0.16f * k, 0.08f * k, team);
                mb.Box(p + f * 0.62f * k + Vector3.up * 0.05f, r, f, 0.12f * k, 0.12f * k, 0.22f * k, Skin);
                Color32 ph = u.Role == Role.Medic ? White : (u.Role == Role.Engineer ? Yellow : helmet);
                mb.Box(p + f * 0.66f * k + Vector3.up * 0.20f * k, r, f, 0.19f * k, 0.20f * k, 0.12f * k, ph);
                if (u.Role == Role.Rifle || u.Role == Role.Mg)
                    mb.Box(p + r * 0.22f * k + f * 0.95f * k + Vector3.up * 0.12f * k, r, f, 0.05f * k, 0.55f * k, 0.06f * k, u.Role == Role.Mg ? Steel : Wood);
            }
            else
            {
            // 다리(걸을 때 앞뒤로 엇갈린다)
            mb.Box(p + r * 0.15f * k + f * swing, r, f, 0.12f * k, 0.13f * k, 0.82f * k, Boots);
            mb.Box(p - r * 0.15f * k - f * swing, r, f, 0.12f * k, 0.13f * k, 0.82f * k, Boots);
            // 몸통, 어깨띠(진영색), 머리, 철모(진영색)
            mb.Box(p + Vector3.up * 0.78f * k, r, f, 0.30f * k, 0.17f * k, 0.52f * k, cloth);
            mb.Box(p + Vector3.up * 1.30f * k, r, f, 0.34f * k, 0.19f * k, 0.14f * k, team);
            mb.Box(p + Vector3.up * 1.44f * k, r, f, 0.12f * k, 0.12f * k, 0.20f * k, Skin);
            Color32 helm = u.Role == Role.Medic ? White : (u.Role == Role.Engineer ? Yellow : helmet);
            mb.Box(p + Vector3.up * 1.62f * k, r, f, 0.19f * k, 0.20f * k, 0.13f * k, helm);
            // 들고 있는 것이 곧 역할
            switch (u.Role)
            {
                case Role.Mg:
                    mb.Box(p + f * 0.55f * k + Vector3.up * 0.95f * k, r, f, 0.07f * k, 0.75f * k, 0.13f * k, Steel);
                    mb.Box(p - f * 0.28f * k + Vector3.up * 0.80f * k, r, f, 0.22f * k, 0.12f * k, 0.36f * k, Steel);
                    break;
                case Role.Medic:
                    mb.Box(p - f * 0.28f * k + Vector3.up * 0.82f * k, r, f, 0.20f * k, 0.10f * k, 0.32f * k, White);
                    break;
                case Role.Engineer:
                    mb.Box(p - f * 0.26f * k + Vector3.up * 0.70f * k, r, f, 0.05f * k, 0.05f * k, 0.95f * k, Wood);
                    break;
                default:
                    mb.Box(p + r * 0.30f * k + f * 0.32f * k + Vector3.up * 1.02f * k, r, f, 0.04f * k, 0.52f * k, 0.07f * k, Wood);
                    break;
            }
            }
            if (u.Carrying >= 0) mb.Box(p - f * 1.1f * k + Vector3.up * 0.7f, r, f, 0.35f, 0.9f, 0.3f, White);
            if (id == Highlight)
            {
                // 내 병사 표시: 발밑의 흰 테두리와 머리 위 표식
                float w = 0.9f * k, th = 0.08f * k;
                mb.Box(p + f * w, r, f, w, th, 0.06f, White); mb.Box(p - f * w, r, f, w, th, 0.06f, White);
                mb.Box(p + r * w, r, f, th, w, 0.06f, White); mb.Box(p - r * w, r, f, th, w, 0.06f, White);
                mb.Box(p + Vector3.up * 2.5f * k, r, f, 0.12f * k, 0.12f * k, 0.3f * k, White);
            }
        }

        public void Render(float alpha)
        {
            mb.Clear();
            float time = Time.time;
            bool far = Zoom > 260f;                 // 멀리서는 기호처럼 단순하게, 대신 크게
            float mark = Mathf.Clamp(Zoom / 110f, 1f, 6f);
            for (int i = 0; i < sim.Units.Length; i++)
            {
                var u = sim.Units[i];
                if (u.State == UState.Dead || u.CarriedBy >= 0 || !Visible(u)) continue;
                Vector3 p = WorldPos(i, alpha);
                Color32 team = u.Team == 0 ? Blue : Orange, cloth = u.Team == 0 ? UniformA : UniformB;
                Vector3 f = new Vector3(u.Facing.X, 0, u.Facing.Y);
                if (f.sqrMagnitude < 0.01f) f = new Vector3(Simulation.Dir(u.Team), 0, 0);
                f.Normalize();
                Vector3 r = new Vector3(f.z, 0, -f.x);
                bool moving = (new Vector2(u.Pos.X, u.Pos.Y) - prev[i]).sqrMagnitude > 0.0004f;

                if (far)
                {
                    float w = (u.Role == Role.Truck ? 1.4f : 0.8f) * mark;
                    mb.Box(p, Vector3.right, Vector3.forward, w, w, u.State == UState.Downed ? 0.4f : 1.6f * mark, u.State == UState.Downed ? White : team);
                    continue;
                }
                if (u.State == UState.Downed)
                {
                    mb.Box(p, r, f, 0.36f, 1.05f, 0.34f, cloth);
                    mb.Box(p + f * 1.2f, r, f, 0.2f, 0.2f, 0.3f, Skin);
                    mb.Box(p + Vector3.up * 0.34f, r, f, 0.38f, 0.25f, 0.06f, White);
                    continue;
                }
                switch (u.Role)
                {
                    case Role.Truck:
                        mb.Box(p + Vector3.up * 0.55f, r, f, 1.05f, 2.9f, 0.4f, Steel);
                        for (int wx = -1; wx <= 1; wx += 2)
                        for (int wz = -1; wz <= 1; wz += 2)
                            mb.Box(p + r * wx * 1.05f + f * wz * 1.9f, r, f, 0.22f, 0.5f, 1.0f, Tyre);
                        mb.Box(p + Vector3.up * 0.95f + f * 2.0f, r, f, 1.0f, 0.85f, 1.35f, cloth);
                        mb.Box(p + Vector3.up * 2.30f + f * 2.0f, r, f, 0.6f, 0.5f, 0.08f, team);
                        if (u.Cargo > 0) mb.Box(p + Vector3.up * 0.95f - f * 0.95f, r, f, 1.08f, 1.9f, 1.55f, Canvas);
                        else
                        {
                            mb.Box(p + Vector3.up * 0.95f - f * 0.95f + r * 1.0f, r, f, 0.07f, 1.9f, 0.55f, Wood);
                            mb.Box(p + Vector3.up * 0.95f - f * 0.95f - r * 1.0f, r, f, 0.07f, 1.9f, 0.55f, Wood);
                            mb.Box(p + Vector3.up * 0.95f - f * 2.8f, r, f, 1.0f, 0.07f, 0.55f, Wood);
                        }
                        break;
                    case Role.Mortar:
                    case Role.Siege:
                        float k = u.Role == Role.Siege ? 1.7f : 1f;
                        mb.Box(p + r * 0.75f * k, r, f, 0.12f * k, 0.5f * k, 1.0f * k, Tyre);
                        mb.Box(p - r * 0.75f * k, r, f, 0.12f * k, 0.5f * k, 1.0f * k, Tyre);
                        mb.Box(p + Vector3.up * 0.45f * k, r, f, 0.6f * k, 0.9f * k, 0.3f * k, Steel);
                        mb.Box(p + Vector3.up * 0.75f * k + f * 0.9f * k, r, f, 0.14f * k, 1.3f * k, 0.26f * k, Steel);
                        mb.Box(p + Vector3.up * 0.3f * k + f * 0.25f * k, r, f, 0.85f * k, 0.05f * k, 0.95f * k, cloth);
                        Soldier(u, i, p - f * 1.7f * k, r, f, moving, time);
                        break;
                    default:
                        Soldier(u, i, p, r, f, moving, time);
                        break;
                }
            }

            // 불: 타는 칸마다 일렁이는 불꽃과 연기 기둥
            if (!far)
            {
                var burning = sim.Terrain.Burning;
                float fr = Zoom * 4f + 60f;
                for (int k = 0; k < burning.Count; k++)
                {
                    var c = sim.Terrain.CellCenter(burning[k]);
                    if (Mathf.Abs(c.X - Eye.X) > fr || Mathf.Abs(c.Y - Eye.Y) > fr) continue;
                    float fl = 0.6f + 0.4f * Mathf.Sin(time * 9f + burning[k] * 1.7f);
                    Vector3 fp = new Vector3(c.X, terrain.HeightAt(c), c.Y);
                    mb.Cone(fp, 0.9f, 1.6f + 1.6f * fl, 4, FlameA);
                    mb.Cone(fp + Vector3.up * 0.4f, 0.5f, 1.2f + 1.2f * fl, 4, FlameB);
                    if ((burning[k] & 3) == 0) mb.Box(fp + Vector3.up * (5f + 2f * fl), Vector3.right, Vector3.forward, 1.6f, 1.6f, 3.5f, Smoke);
                }
            }

            // 거점: 깃대와 깃발(점령 진행도만큼 오르내린다), 천막, 모래주머니, 쌓인 보급 상자
            for (int s = 0; s < sim.Sectors.Length; s++)
            {
                var ss = sim.Sectors[s];
                var sp = sim.Point(s);
                Vector3 p = new Vector3(sp.X, terrain.HeightAt(sp), sp.Y);
                float poleH = (ss.IsHq ? 16f : 11f) * (far ? mark * 0.6f : 1f);
                Color32 col = ss.Owner == 0 ? Blue : (ss.Owner == 1 ? Orange : Neutral);
                mb.Box(p, Vector3.right, Vector3.forward, 0.2f, 0.2f, poleH, Steel);
                float raise = ss.IsHq ? Mathf.Clamp01(ss.HqHp / sim.Cfg.HqHp) : Mathf.Abs(ss.Capture);
                float fw = far ? 2f * mark : 2f;
                mb.Box(p + Vector3.up * (2f + (poleH - 5f) * raise) + Vector3.right * fw, Vector3.right, Vector3.forward, fw, 0.1f, far ? 2.4f * mark * 0.6f : 2.4f, col);
                if (far) continue;
                if (ss.IsHq)
                {
                    mb.Box(p + Vector3.forward * 7f, Vector3.right, Vector3.forward, 7f, 4f, 3.6f, Sandbag);
                    mb.Box(p + Vector3.forward * 7f + Vector3.up * 3.6f, Vector3.right, Vector3.forward, 7.4f, 4.4f, 0.5f, Canvas);
                }
                else if (ss.Owner >= 0)
                {
                    mb.Cone(p + new Vector3(-6f, 0, 4f), 3.2f, 3.0f, 4, Canvas);
                }
                if (ss.Owner >= 0)
                {
                    // 모래주머니 반원(적 방향)
                    float baseAng = ss.Owner == 0 ? 0f : Mathf.PI;
                    for (int kk = -3; kk <= 3; kk++)
                    {
                        float a = baseAng + kk * 0.33f;
                        Vector3 d = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                        mb.Box(p + d * 9f, new Vector3(d.z, 0, -d.x), d, 1.5f, 0.45f, 0.9f, Sandbag);
                    }
                    // 비축 상자: 거점에 쌓인 양이 그대로 보인다
                    int crates = Mathf.Clamp((int)(ss.Stock / 25f), 0, 24);
                    for (int c = 0; c < crates; c++)
                    {
                        int layer = c / 8, slot = c % 8;
                        mb.Box(p + new Vector3(3f + (slot % 4) * 1.3f, layer * 1.0f, -6f + (slot / 4) * 1.3f), Vector3.right, Vector3.forward, 0.55f, 0.55f, 0.95f, Crate);
                    }
                }
            }

            mb.Apply(mesh);
            mesh.bounds = new Bounds(new Vector3(MapData.SizeX / 2, 0, MapData.SizeY / 2), new Vector3(MapData.SizeX * 2, 400, MapData.SizeY * 2));
        }
    }
}
