using System.Collections.Generic;
using UnityEngine;
using Supplyline.Sim;

namespace Supplyline.View
{
    /// <summary>예광탄, 폭발, 포탄 낙하 예고를 그린다. 시뮬레이션이 내보낸 사건 기록에서 만든다.</summary>
    public sealed class FxView
    {
        struct Tracer { public Vector3 A, B; public float Born; public Color Col; }
        struct Blast { public Vector3 P; public float Radius, Born; }
        struct Incoming { public Vector3 P; public float Born, Until; }

        readonly TerrainView terrain;
        readonly Mesh mesh;
        readonly MeshBuilder mb = new MeshBuilder();
        readonly List<Tracer> tracers = new List<Tracer>();
        readonly List<Blast> blasts = new List<Blast>();
        readonly List<Incoming> incoming = new List<Incoming>();

        public FxView(TerrainView terrainView, Transform parent, Material material)
        {
            terrain = terrainView;
            var go = new GameObject("Fx");
            go.transform.SetParent(parent, false);
            mesh = new Mesh { name = "Fx" };
            mesh.MarkDynamic();
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            go.AddComponent<MeshRenderer>().sharedMaterial = material;
        }

        Vector3 W(Vec2 p, float up) { return new Vector3(p.X, terrain.HeightAt(p) + up, p.Y); }

        public void Consume(List<SimEvent> events, float now)
        {
            for (int i = 0; i < events.Count; i++)
            {
                var e = events[i];
                switch (e.Kind)
                {
                    case EventKind.Shot:
                        if (tracers.Count < 600)
                            tracers.Add(new Tracer { A = W(e.A, 1.4f), B = W(e.B, 1.2f), Born = now, Col = e.Team == 0 ? new Color(0.6f, 0.85f, 1f) : new Color(1f, 0.8f, 0.4f) });
                        break;
                    case EventKind.Explosion:
                        blasts.Add(new Blast { P = W(e.A, 0.3f), Radius = e.B.X, Born = now });
                        break;
                    case EventKind.PlayerHit:
                    case EventKind.PlayerDown:
                    case EventKind.PlayerKill:
                        // 시안: 맞은 자리에 작은 흙먼지
                        if (Feel) blasts.Add(new Blast { P = W(e.A, 1.0f), Radius = e.Kind == EventKind.PlayerHit ? 0.9f : 1.6f, Born = now });
                        break;
                    case EventKind.ShellFired:
                        incoming.Add(new Incoming { P = W(e.B, 0.25f), Born = now, Until = now + 4f });
                        break;
                }
            }
        }

        /// <summary>손맛 연출 시안이 켜져 있는지. 켜져 있으면 조준선과 명중 흙먼지를 그린다.</summary>
        public bool Feel;
        public Vector3 Reticle; public float ReticleRadius; public bool ReticleHot, ShowReticle;
        /// <summary>분대 표시(연출이 아니라 조작에 필요한 표시라 늘 그린다): 분대원 발밑 고리와 "저기로" 찍은 자리.</summary>
        public readonly List<Vector3> SquadMarks = new List<Vector3>();
        public bool ShowOrder; public Vector3 OrderPoint; public float OrderRadius = 9f;

        public void Render(float now, Vector3 cameraRight)
        {
            mb.Clear();
            if (Feel && ShowReticle)
            {
                // 조준선: 맞힐 수 있는 적이 원 안에 있으면 붉어진다
                Color c = ReticleHot ? new Color(1f, 0.25f, 0.2f, 0.95f) : new Color(1f, 1f, 1f, 0.6f);
                Ring(Reticle + Vector3.up * 0.15f, ReticleRadius, ReticleRadius * 0.08f + 0.06f, c);
                Ring(Reticle + Vector3.up * 0.15f, 0.25f, 0.12f, c);
            }
            Color squadCol = new Color(0.45f, 1f, 0.55f, 0.85f);
            for (int i = 0; i < SquadMarks.Count; i++) Ring(SquadMarks[i] + Vector3.up * 0.12f, 1.1f, 0.14f, squadCol);
            if (ShowOrder)
            {
                // 찍은 자리: 바깥 고리와 천천히 좁혀 드는 고리
                float pulse = 1f - Mathf.Repeat(now * 0.6f, 1f);
                Ring(OrderPoint + Vector3.up * 0.15f, OrderRadius, 0.3f, new Color(0.45f, 1f, 0.55f, 0.7f));
                Ring(OrderPoint + Vector3.up * 0.15f, OrderRadius * (0.3f + 0.7f * pulse), 0.18f, new Color(0.45f, 1f, 0.55f, 0.35f + 0.4f * (1f - pulse)));
            }
            for (int i = tracers.Count - 1; i >= 0; i--)
            {
                var t = tracers[i];
                float age = now - t.Born;
                if (age > 0.14f) { tracers.RemoveAt(i); continue; }
                Vector3 dir = (t.B - t.A);
                float len = dir.magnitude;
                if (len < 0.5f) continue;
                dir /= len;
                // 탄이 날아가는 짧은 선분
                float head = Mathf.Min(len, len * (age / 0.14f) + 6f), tail = Mathf.Max(0, head - 14f);
                Vector3 side = Vector3.Cross(dir, Vector3.up).normalized * 0.14f;
                Vector3 a = t.A + dir * tail, b = t.A + dir * head;
                Color c = t.Col; c.a = 0.9f;
                mb.Quad(a - side, a + side, b + side, b - side, Vector3.up, c);
            }
            for (int i = blasts.Count - 1; i >= 0; i--)
            {
                var b = blasts[i];
                float age = (now - b.Born) / 0.9f;
                if (age > 1f) { blasts.RemoveAt(i); continue; }
                // 불꽃(잠깐) → 흙먼지·연기(천천히 퍼짐)
                float r = b.Radius * (0.4f + 0.9f * age);
                Color c = age < 0.15f ? new Color(1f, 0.85f, 0.4f, 0.95f) : new Color(0.32f, 0.28f, 0.24f, 0.7f * (1f - age));
                Disc(b.P + Vector3.up * (0.2f + age * 2.5f), r, c);
                if (age < 0.5f)
                {
                    Vector3 up = Vector3.up * b.Radius * (0.6f + age * 1.6f), rt = cameraRight * r * 0.35f;
                    Color d = new Color(0.30f, 0.25f, 0.20f, 0.75f * (1f - age * 2f));
                    mb.Quad(b.P - rt, b.P - rt + up, b.P + rt + up, b.P + rt, Vector3.up, d);
                }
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
            mb.Apply(mesh);
            mesh.bounds = new Bounds(new Vector3(MapData.SizeX / 2, 0, MapData.SizeY / 2), new Vector3(MapData.SizeX * 2, 400, MapData.SizeY * 2));
        }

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
