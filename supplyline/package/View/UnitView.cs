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

        static readonly Color32 Blue = Lin(0.20f, 0.45f, 0.95f), Orange = Lin(0.98f, 0.52f, 0.12f);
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

        public void Render(float alpha)
        {
            mb.Clear();
            for (int i = 0; i < sim.Units.Length; i++)
            {
                var u = sim.Units[i];
                if (u.State == UState.Dead || u.CarriedBy >= 0) continue;
                Vector3 p = WorldPos(i, alpha);
                Color32 team = u.Team == 0 ? Blue : Orange, body = u.Team == 0 ? BodyA : BodyB;
                Vector3 f = new Vector3(u.Facing.X, 0, u.Facing.Y);
                if (f.sqrMagnitude < 0.01f) f = new Vector3(Simulation.Dir(u.Team), 0, 0);
                f.Normalize();
                Vector3 r = new Vector3(f.z, 0, -f.x);

                if (u.State == UState.Downed)
                {
                    mb.Box(p, r, f, 0.45f, 0.95f, 0.4f, body);
                    mb.Box(p + f * 0.8f + Vector3.up * 0.1f, r, f, 0.3f, 0.3f, 0.45f, White);
                    continue;
                }
                switch (u.Role)
                {
                    case Role.Truck:
                        mb.Box(p, r, f, 1.3f, 3.0f, 1.3f, Steel);
                        mb.Box(p + Vector3.up * 1.3f - f * 0.7f, r, f, 1.25f, 2.1f, 1.1f, u.Cargo > 0 ? Wood : body);
                        mb.Box(p + Vector3.up * 1.3f + f * 2.1f, r, f, 1.2f, 0.8f, 0.9f, team);
                        break;
                    case Role.Mortar:
                    case Role.Siege:
                        float k = u.Role == Role.Siege ? 1.7f : 1f;
                        mb.Box(p, r, f, 0.7f * k, 1.2f * k, 0.6f * k, Steel);
                        mb.Box(p + Vector3.up * 0.6f * k + f * 0.6f * k, r, f, 0.18f * k, 1.1f * k, 0.3f * k, Steel);
                        mb.Box(p - f * 1.4f * k, r, f, 0.45f, 0.45f, 1.5f, body);
                        mb.Box(p - f * 1.4f * k + Vector3.up * 1.5f, r, f, 0.5f, 0.5f, 0.45f, team);
                        break;
                    default:
                        float w = i == Highlight ? 0.6f : 0.48f;
                        mb.Box(p, r, f, w, w, 1.5f, body);
                        Color32 helm = u.Role == Role.Medic ? White : (u.Role == Role.Engineer ? Yellow : team);
                        mb.Box(p + Vector3.up * 1.5f, r, f, w + 0.08f, w + 0.08f, 0.5f, team);
                        if (u.Role == Role.Medic || u.Role == Role.Engineer)
                            mb.Box(p + Vector3.up * 2.0f, r, f, 0.25f, 0.25f, 0.15f, helm);
                        if (u.Role == Role.Mg) mb.Box(p + f * 0.6f + Vector3.up * 0.9f, r, f, 0.12f, 0.9f, 0.2f, Steel);
                        else if (u.Role == Role.Rifle) mb.Box(p + f * 0.5f + r * 0.4f + Vector3.up * 1.0f, r, f, 0.07f, 0.7f, 0.12f, Steel);
                        if (u.Carrying >= 0) mb.Box(p - f * 1.2f + Vector3.up * 0.6f, r, f, 0.4f, 0.9f, 0.35f, White);
                        if (i == Highlight) mb.Box(p + Vector3.up * 2.6f, r, f, 0.2f, 0.2f, 0.5f, White);
                        break;
                }
            }

            // 거점 깃발: 점령 진행도만큼 깃발이 오르내린다
            for (int s = 0; s < sim.Sectors.Length; s++)
            {
                var ss = sim.Sectors[s];
                var sp = sim.Point(s);
                Vector3 p = new Vector3(sp.X, terrain.HeightAt(sp), sp.Y);
                float poleH = ss.IsHq ? 16f : 11f;
                Color32 col = ss.Owner == 0 ? Blue : (ss.Owner == 1 ? Orange : Neutral);
                mb.Box(p, Vector3.right, Vector3.forward, 0.25f, 0.25f, poleH, Steel);
                float raise = ss.IsHq ? Mathf.Clamp01(ss.HqHp / sim.Cfg.HqHp) : Mathf.Abs(ss.Capture);
                mb.Box(p + Vector3.up * (2f + (poleH - 5f) * raise) + Vector3.right * 2f, Vector3.right, Vector3.forward, 2f, 0.12f, 2.4f, col);
                if (ss.IsHq) mb.Box(p + Vector3.forward * 6f, Vector3.right, Vector3.forward, 7f, 4f, 4f, Wood);
                else if (ss.Owner >= 0) mb.Box(p + Vector3.forward * 5f, Vector3.right, Vector3.forward, 3f, 2f, Mathf.Clamp(ss.Stock / 60f, 0.2f, 4f), Wood);
            }

            mb.Apply(mesh);
            mesh.bounds = new Bounds(new Vector3(MapData.SizeX / 2, 0, MapData.SizeY / 2), new Vector3(MapData.SizeX * 2, 400, MapData.SizeY * 2));
        }
    }
}
