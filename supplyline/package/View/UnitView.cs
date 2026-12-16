using System.Collections.Generic;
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
        /// <summary>발밑 접지 그늘(x,y,z = 자리, w = 반지름). FxView 가 부드러운 어두운 원으로 그린다.</summary>
        public readonly List<Vector4> Contacts = new List<Vector4>();
        /// <summary>움직이는 것들(FxView 가 흙먼지·배기 연기·바퀴 자국을 낸다). Kind 0 병사, 1 트럭, 2 끄는 포.</summary>
        public struct Mover { public Vector3 P, F; public float Speed; public int Id; public byte Kind; }
        public readonly List<Mover> Movers = new List<Mover>();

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
            sep = new Vector2[sim.Units.Length]; sepGoal = new Vector2[sim.Units.Length];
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
            p += sep[id];   // 화면에서만 붙은 병사를 살짝 떼어 놓는다(시뮬레이션 위치는 그대로)
            return new Vector3(p.x, terrain.HeightAt(new Vec2(p.x, p.y)), p.y);
        }

        // 큰 전투에서 병사들이 한 점에 겹쳐 한 덩어리로 보이지 않도록, 그리기용 위치만 서로 밀어낸다.
        readonly Vector2[] sep, sepGoal;
        readonly Dictionary<long, int> cellHead = new Dictionary<long, int>();
        int[] cellNext;
        const float SepR = 0.95f, SepMax = 0.7f, SepDown = 1.55f, SepCell = 1.6f;

        static bool Spreads(Unit u)
        {
            return u.State != UState.Dead && u.CarriedBy < 0 && (u.Role != Role.Truck && u.Role != Role.Mortar && u.Role != Role.Siege);
        }

        void Spread(float alpha, float dt)
        {
            int n = sim.Units.Length;
            if (cellNext == null || cellNext.Length != n) cellNext = new int[n];
            cellHead.Clear();
            for (int i = 0; i < n; i++)
            {
                sepGoal[i] = Vector2.zero;
                var u = sim.Units[i];
                if (!Spreads(u)) { cellNext[i] = -1; continue; }
                long key = ((long)Mathf.FloorToInt(u.Pos.X / SepCell) << 32) ^ (uint)Mathf.FloorToInt(u.Pos.Y / SepCell);
                cellNext[i] = cellHead.TryGetValue(key, out int h) ? h : -1;
                cellHead[key] = i;
            }
            for (int i = 0; i < n; i++)
            {
                var u = sim.Units[i];
                if (!Spreads(u)) continue;
                int cx = Mathf.FloorToInt(u.Pos.X / SepCell), cy = Mathf.FloorToInt(u.Pos.Y / SepCell);
                for (int dx = -1; dx <= 1; dx++)
                for (int dy = -1; dy <= 1; dy++)
                {
                    long key = ((long)(cx + dx) << 32) ^ (uint)(cy + dy);
                    if (!cellHead.TryGetValue(key, out int j)) continue;
                    for (; j >= 0; j = cellNext[j])
                    {
                        if (j <= i) continue;
                        var v = sim.Units[j];
                        var d = new Vector2(u.Pos.X - v.Pos.X, u.Pos.Y - v.Pos.Y);
                        float m = d.magnitude;
                        // 쓰러진 병사는 몸이 길게 누우므로 더 넓게 떼어 놓는다
                        float rad = (u.State == UState.Downed || v.State == UState.Downed) ? SepDown : SepR;
                        if (m >= rad) continue;
                        // 완전히 겹친 둘은 번호로 정한 방향으로 갈라 놓는다
                        if (m < 1e-3f) { float a = (i * 2.39996f + j * 0.7f); d = new Vector2(Mathf.Cos(a), Mathf.Sin(a)); m = 1e-3f; }
                        var push = d / m * (rad - m) * 0.5f;
                        sepGoal[i] += push; sepGoal[j] -= push;
                    }
                }
            }
            float k = 1f - Mathf.Exp(-dt * 6f);
            for (int i = 0; i < n; i++)
            {
                var g = Vector2.ClampMagnitude(sepGoal[i], sim.Units[i].State == UState.Downed ? 1.6f : SepMax);
                sep[i] = Spreads(sim.Units[i]) ? Vector2.Lerp(sep[i], g, k) : Vector2.zero;
            }
        }

        float lastSpread;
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
        static readonly Color32 Tyre = Lin(0.07f, 0.07f, 0.07f), Sandbag = Lin(0.60f, 0.54f, 0.40f), Crate = Lin(0.50f, 0.38f, 0.22f);

        /// <summary>손맛 연출: 맞은 병사가 잠깐 하얗게 번쩍이는 시각(Time.time). 0 이면 없음.</summary>
        public float[] FlashUntil;

        static readonly Color32 Belt = Lin(0.22f, 0.17f, 0.11f), Glass = Lin(0.10f, 0.13f, 0.16f), Red = Lin(0.85f, 0.10f, 0.08f);
        static readonly Color32 Olive = Lin(0.27f, 0.30f, 0.18f), OliveDark = Lin(0.17f, 0.19f, 0.11f), Metal = Lin(0.38f, 0.39f, 0.40f);
        static readonly Color SkinG = new Color(0.80f, 0.62f, 0.48f), HelmetG = new Color(0.34f, 0.38f, 0.20f);
        static readonly Color32 Mud = Lin(0.30f, 0.24f, 0.16f), PutteeK = Lin(0.40f, 0.36f, 0.26f), BootTop = Lin(0.26f, 0.18f, 0.12f), Sole = Lin(0.07f, 0.06f, 0.05f);
        static readonly Color32 SkinD = Lin(0.68f, 0.48f, 0.36f), Strap = Lin(0.26f, 0.20f, 0.13f);

        static float Hash01(int n)
        {
            uint h = (uint)n * 0x9E3779B1u; h ^= h >> 15; h *= 0x85EBCA77u; h ^= h >> 13;
            return (h & 0xFFFF) / 65535f;
        }

        static Color32 Mul(Color32 c, float m)
        {
            return new Color32((byte)Mathf.Min(255, c.r * m), (byte)Mathf.Min(255, c.g * m), (byte)Mathf.Min(255, c.b * m), 255);
        }

        /// <summary>소총·기관총 한 자루: 개머리(나무) → 몸통(쇠) → 총열. butt 에서 dir 쪽으로 뻗는다.</summary>
        void Gun(Vector3 butt, Vector3 dir, float k, bool mg)
        {
            float len = (mg ? 1.25f : 1.0f) * k;
            Vector3 a = butt, b = butt + dir * len * 0.34f, c = butt + dir * len * 0.70f, d = butt + dir * len;
            mb.Tube(a, b, 0.05f * k, 0.04f * k, 6, Mul(Wood, 0.8f), Wood, true);
            mb.Tube(b, c, (mg ? 0.06f : 0.04f) * k, (mg ? 0.055f : 0.035f) * k, 6, Steel, Steel, false);
            mb.Tube(c, d, (mg ? 0.028f : 0.018f) * k, (mg ? 0.024f : 0.016f) * k, 5, Steel, Metal, true);
            if (mg)
            {
                // 탄통과 양각대
                mb.Box(b + (c - b) * 0.4f - Vector3.up * 0.16f * k, Vector3.Cross(Vector3.up, dir).normalized, dir, 0.06f * k, 0.09f * k, 0.13f * k, OliveDark);
                var side = Vector3.Cross(Vector3.up, dir).normalized;
                mb.Tube(c + dir * 0.1f * k, c + dir * 0.18f * k - Vector3.up * 0.32f * k + side * 0.12f * k, 0.012f * k, 0.012f * k, 4, Steel, Steel, false);
                mb.Tube(c + dir * 0.1f * k, c + dir * 0.18f * k - Vector3.up * 0.32f * k - side * 0.12f * k, 0.012f * k, 0.012f * k, 4, Steel, Steel, false);
            }
        }

        /// <summary>철모 챙: 둥근 정수리 아래로 납작하게 퍼진 테(위에서 보면 철모가 접시처럼 읽힌다).</summary>
        void HelmetBrim(Vector3 c, float k, Color helmG)
        {
            Color32 rim = (Color32)(helmG * 0.72f).linear, top = (Color32)(helmG * 0.9f).linear;
            mb.Tube(c - Vector3.up * 0.010f * k, c + Vector3.up * 0.008f * k, 0.205f * k, 0.190f * k, 14, rim, top, true);
        }

        /// <summary>어깨에서 손까지 팔 하나(위팔은 밝은 진영색 소매, 둥근 팔꿈치, 아래팔은 군복색과 접힌 소맷부리, 손은 살색).</summary>
        void Arm(Vector3 shoulder, Vector3 hand, Vector3 outward, float k, Color32 sleeve, Color32 cloth)
        {
            float l = 0.30f * k;
            var mid = (shoulder + hand) * 0.5f;
            float half = Vector3.Distance(shoulder, hand) * 0.5f;
            float bend = Mathf.Sqrt(Mathf.Max(0f, l * l - half * half));   // 팔 길이가 남는 만큼 팔꿈치가 아래·바깥으로 굽는다
            var elbow = mid + (-Vector3.up * 0.8f + outward * 0.6f).normalized * bend;
            ArmJ(shoulder, elbow, hand, k, sleeve, cloth);
        }

        /// <summary>팔꿈치 자리를 직접 정한 팔(누운 병사·업힌 병사).</summary>
        void ArmJ(Vector3 shoulder, Vector3 elbow, Vector3 hand, float k, Color32 sleeve, Color32 cloth)
        {
            mb.Tube(shoulder, elbow, 0.070f * k, 0.062f * k, 7, sleeve, Mul(sleeve, 0.86f), false);
            mb.Ellipsoid(elbow, Vector3.right * 0.066f * k, Vector3.up * 0.066f * k, Vector3.forward * 0.066f * k, 6, 3, cloth, Mul(cloth, 0.8f));
            mb.Tube(elbow, hand, 0.062f * k, 0.052f * k, 7, cloth, Mul(cloth, 0.9f), false);
            // 걷어 접은 소맷부리
            mb.Tube(Vector3.Lerp(elbow, hand, 0.74f), Vector3.Lerp(elbow, hand, 0.86f), 0.060f * k, 0.058f * k, 7, Mul(cloth, 0.78f), Mul(cloth, 0.95f), false);
            mb.Blob(hand, new Vector3(0.055f, 0.05f, 0.055f) * k, 6, 3, SkinG, SkinG * 0.75f, 3, 0f);
        }

        /// <summary>a 에서 c 까지 길이 l1, l2 인 두 마디. 꺾이는 관절이 hint 쪽으로 나간다.</summary>
        static Vector3 Joint(Vector3 a, Vector3 c, float l1, float l2, Vector3 hint)
        {
            var d = c - a; float L = d.magnitude;
            if (L < 1e-4f) return a + hint.normalized * l1;
            var dn = d / L;
            L = Mathf.Min(L, l1 + l2 - 1e-3f);
            float x = (l1 * l1 - l2 * l2 + L * L) / (2f * L);
            float h = Mathf.Sqrt(Mathf.Max(0f, l1 * l1 - x * x));
            var hp = hint - dn * Vector3.Dot(hint, dn);
            hp = hp.sqrMagnitude < 1e-6f ? Vector3.up : hp.normalized;
            return a + dn * x + hp * h;
        }

        /// <summary>
        /// 누운 다리 하나: 엉덩이·무릎·발목을 직접 정한다. toe 는 발끝이 향하는 쪽(정강이와 수직이 되게 맞춘다).
        /// </summary>
        void LegJ(Vector3 hip, Vector3 knee, Vector3 ankle, Vector3 toe, float k, Color32 trouser, Color32 puttee)
        {
            Color32 low = Color32.Lerp(trouser, Mud, 0.22f);
            mb.Tube(hip, knee, 0.095f * k, 0.078f * k, 8, trouser, low, false);
            mb.Ellipsoid(knee, Vector3.right * 0.080f * k, Vector3.up * 0.078f * k, Vector3.forward * 0.080f * k, 7, 3, low, Mul(low, 0.85f));
            var shinDir = (ankle - knee).normalized;
            var pt = knee + shinDir * 0.09f * k;
            mb.Tube(knee, pt, 0.080f * k, 0.074f * k, 8, low, low, false);
            Color32 pm = Color32.Lerp(puttee, Mud, 0.5f);
            mb.Tube(pt, ankle, 0.066f * k, 0.058f * k, 8, puttee, pm, false);
            for (int w = 1; w <= 3; w++)
            {
                float t = w / 4f;
                var q = Vector3.Lerp(pt, ankle, t);
                float rr = Mathf.Lerp(0.066f, 0.058f, t) * k + 0.005f * k;
                Color32 band = Mul(Color32.Lerp(puttee, Mud, t * 0.5f), 0.78f);
                mb.Tube(q - shinDir * 0.014f * k, q + shinDir * 0.014f * k, rr, rr, 8, band, band, false);
            }
            var fu = -shinDir;   // 밑창에서 발목 쪽
            var ff = toe - fu * Vector3.Dot(toe, fu); ff = ff.sqrMagnitude < 1e-5f ? Vector3.Cross(fu, Vector3.right).normalized : ff.normalized;
            var fr = Vector3.Cross(fu, ff);
            var bc = ankle - fu * 0.075f * k + ff * 0.05f * k;
            mb.Ellipsoid(bc, fr * 0.074f * k, fu * 0.072f * k, ff * 0.150f * k, 8, 4, BootTop, Boots);
            mb.Ellipsoid(bc - fu * 0.07f * k + ff * 0.01f * k, fr * 0.070f * k, fu * 0.022f * k, ff * 0.152f * k, 8, 2, Sole, Sole);
        }

        /// <summary>
        /// 엉덩이에서 땅까지 다리 하나. swing 은 앞뒤로 벌어진 각도, bend 는 무릎 굽힘.
        /// 넓적다리는 군복 바지(무릎 쪽으로 흙물이 든다), 정강이는 감아 올린 각반(감은 띠 자국), 발은 둥근 가죽 군화와 두툼한 밑창.
        /// </summary>
        void Leg(Vector3 hip, Vector3 f, float swing, float bend, float k, Color32 trouser, Color32 puttee)
        {
            var up = Vector3.up;
            var thighDir = (-up * Mathf.Cos(swing) + f * Mathf.Sin(swing));
            var knee = hip + thighDir * 0.44f * k;
            float sa = swing - bend;
            var shinDir = (-up * Mathf.Cos(sa) + f * Mathf.Sin(sa));
            var ankle = knee + shinDir * 0.38f * k;
            var r = new Vector3(f.z, 0, -f.x);
            Color32 low = Color32.Lerp(trouser, Mud, 0.22f);
            mb.Tube(hip, knee, 0.095f * k, 0.078f * k, 8, trouser, low, false);
            mb.Ellipsoid(knee, r * 0.080f * k, up * 0.072f * k, f * 0.084f * k, 7, 3, low, Mul(low, 0.85f));
            var pt = knee + shinDir * 0.09f * k;
            mb.Tube(knee, pt, 0.080f * k, 0.074f * k, 8, low, low, false);   // 각반 위로 불룩하게 접힌 바짓단
            Color32 pm = Color32.Lerp(puttee, Mud, 0.5f);
            mb.Tube(pt, ankle, 0.066f * k, 0.058f * k, 8, puttee, pm, false);
            for (int w = 1; w <= 3; w++)
            {
                float t = w / 4f;
                var q = Vector3.Lerp(pt, ankle, t);
                float rr = Mathf.Lerp(0.066f, 0.058f, t) * k + 0.005f * k;
                Color32 band = Mul(Color32.Lerp(puttee, Mud, t * 0.5f), 0.78f);
                mb.Tube(q - shinDir * 0.014f * k, q + shinDir * 0.014f * k, rr, rr, 8, band, band, false);
            }
            // 군화: 둥근 가죽 덩어리 + 밑창과 굽
            var bc = ankle - up * 0.075f * k + f * 0.05f * k;
            mb.Ellipsoid(bc, r * 0.074f * k, up * 0.072f * k, f * 0.150f * k, 8, 4, BootTop, Boots);
            mb.Box(bc - up * 0.085f * k + f * 0.01f * k, r, f, 0.070f * k, 0.150f * k, 0.03f * k, Sole);
        }

        /// <summary>
        /// 몸통: 엉덩이, 허리 아래로 처진 상의 자락, 배, 가슴(타원 덩어리를 겹쳐 둥글게), 가죽 허리띠와 놋쇠 버클,
        /// 가슴 주머니 둘, 진영색 어깨. waist→shoulders 축이 앞으로 숙으면 몸통도 같이 숙는다.
        /// </summary>
        void Torso(Vector3 waist, Vector3 shoulders, Vector3 r, Vector3 f, float k, Color32 shirt, Color32 cloth, Color32 team, Color32 trouser)
        {
            var tu = (shoulders - waist).normalized;
            var tf = Vector3.Cross(r, tu).normalized;
            if (Vector3.Dot(tf, f) < 0f) tf = -tf;
            mb.Ellipsoid(waist - tu * 0.04f * k, r * 0.165f * k, tu * 0.12f * k, tf * 0.116f * k, 10, 5, trouser, Mul(trouser, 0.75f));
            mb.Ellipsoid(waist - tu * 0.035f * k, r * 0.178f * k, tu * 0.075f * k, tf * 0.124f * k, 10, 4, shirt, Mul(shirt, 0.66f));   // 허리띠 아래로 처진 자락
            mb.Ellipsoid(waist + tu * 0.17f * k, r * 0.170f * k, tu * 0.24f * k, tf * 0.113f * k, 10, 6, shirt, Mul(shirt, 0.74f));
            var chest = shoulders - tu * 0.17f * k + tf * 0.012f * k;
            mb.Ellipsoid(chest, r * 0.205f * k, tu * 0.19f * k, tf * 0.128f * k, 12, 6, cloth, shirt);
            mb.Ellipsoid(waist + tu * 0.035f * k, r * 0.183f * k, tu * 0.036f * k, tf * 0.127f * k, 12, 3, Belt, Mul(Belt, 0.7f));
            mb.BevelBox(waist + tu * 0.012f * k + tf * 0.124f * k, r, tf, 0.032f * k, 0.012f * k, 0.048f * k, 0.006f * k, Mul(Brass, 0.8f), Brass);
            for (int s = -1; s <= 1; s += 2)
            {
                // 가슴 주머니: 덮개가 조금 더 짙다
                var pc = chest + r * s * 0.092f * k + tf * 0.112f * k - tu * 0.02f * k;
                mb.BevelBox(pc, r, tf, 0.050f * k, 0.016f * k, 0.075f * k, 0.010f * k, Mul(cloth, 0.86f), Mul(cloth, 0.94f));
                mb.BevelBox(pc + tu * 0.062f * k + tf * 0.004f * k, r, tf, 0.054f * k, 0.018f * k, 0.022f * k, 0.006f * k, Mul(cloth, 0.72f), Mul(cloth, 0.82f));
                // 어깨: 밝은 진영색(멀리서도 편이 읽힌다)
                mb.Ellipsoid(shoulders + r * s * 0.185f * k - tu * 0.05f * k, r * 0.088f * k, tu * 0.078f * k, tf * 0.094f * k, 8, 4, team, Mul(team, 0.78f));
            }
        }

        /// <summary>
        /// 병사 한 명. 가까이에서는 관절이 있는 몸(다리·팔이 걸음에 맞춰 움직이고, 쏠 때는 총을 어깨에 견준다),
        /// 멀리서는 상자 몇 개로 그린다. 소매와 몸통은 진영색이라 멀리서도 편이 읽힌다.
        /// </summary>
        void Soldier(Unit u, int id, Vector3 p, Vector3 r, Vector3 f, bool moving, float time, bool detail)
        {
            Color32 team = u.Team == 0 ? ShoulderA : ShoulderB, cloth = u.Team == 0 ? UniformA : UniformB;
            Color helmG = u.Role == Role.Medic ? new Color(0.92f, 0.92f, 0.90f) : (u.Role == Role.Engineer ? new Color(0.92f, 0.78f, 0.20f) : HelmetG);
            bool flash = FlashUntil != null && FlashUntil[id] > time;
            if (flash) { team = White; cloth = White; helmG = Color.white; }
            if (!detail) { SoldierLow(u, id, p, r, f, moving, time, team, cloth, (Color32)helmG.linear); return; }

            const float k = 1.25f;   // 멀리서도 읽히도록 실제보다 조금 크게
            Color32 trouser = Mul(cloth, 0.62f), shirt = Mul(cloth, 0.85f), puttee = Color32.Lerp(Mul(cloth, 0.5f), PutteeK, 0.6f);
            float ph = time * 9f + id * 1.7f;
            bool aiming = sim.Time - u.LastFired < 1.0f && u.Role != Role.Medic && u.Role != Role.Engineer;
            float recoil = sim.Time - u.LastFired < 0.12f ? 0.07f * k : 0f;
            var up = Vector3.up;

            if (u.Prone)
            {
                // 엎드린 자세: 몸이 앞쪽으로 길게 눕고, 기어갈 때 다리가 번갈아 굽는다
                float crawl = moving ? Mathf.Sin(ph * 0.6f) : 0f;
                var hip = p + up * 0.17f * k;
                var sh = p + f * 0.58f * k + up * 0.22f * k;
                {
                    var ta = (sh - hip).normalized;
                    mb.Ellipsoid(hip, r * 0.165f * k, ta * 0.13f * k, up * 0.11f * k, 10, 5, trouser, Mul(trouser, 0.8f));
                    mb.Ellipsoid(Vector3.Lerp(hip, sh, 0.55f), r * 0.195f * k, ta * 0.36f * k, up * 0.125f * k, 12, 6, cloth, shirt);
                    mb.Ellipsoid(sh - ta * 0.02f * k, r * 0.20f * k, ta * 0.09f * k, up * 0.10f * k, 8, 4, team, Mul(team, 0.8f));
                    mb.Pillow(hip + f * 0.24f * k + up * 0.17f * k, -r, f, 0.14f * k, 0.17f * k, 0.15f * k, CanvasG * 0.72f, CanvasG * 1.05f, 8, 4);   // 등짐
                }
                for (int s = -1; s <= 1; s += 2)
                {
                    var h = hip + r * s * 0.10f * k;
                    float kb = 0.25f + 0.25f * s * crawl;
                    var knee = h - f * 0.42f * k + r * s * 0.08f * k + up * kb * 0.25f * k;
                    var foot = knee - f * 0.36f * k + r * s * 0.04f * k - up * 0.05f * k;
                    mb.Tube(h, knee, 0.095f * k, 0.078f * k, 8, trouser, Color32.Lerp(trouser, Mud, 0.25f), false);
                    mb.Tube(knee, foot, 0.070f * k, 0.058f * k, 8, puttee, Color32.Lerp(puttee, Mud, 0.5f), false);
                    // 엎드리면 군화 바닥이 하늘을 본다
                    mb.Ellipsoid(foot - f * 0.06f * k, r * 0.072f * k, f * 0.07f * k, -up * 0.14f * k, 8, 4, BootTop, Boots);
                    mb.Ellipsoid(foot - f * 0.13f * k, r * 0.066f * k, f * 0.018f * k, -up * 0.13f * k, 8, 3, Sole, Sole);
                }
                var headP = sh + f * 0.20f * k + up * 0.06f * k;
                mb.Blob(headP, new Vector3(0.11f, 0.12f, 0.11f) * k, 8, 5, SkinG, SkinG * 0.75f, id, 0f);
                mb.Blob(headP + up * 0.05f * k - f * 0.02f * k, new Vector3(0.15f, 0.09f, 0.16f) * k, 10, 4, helmG, helmG * 0.6f, id, 0f);
                HelmetBrim(headP + up * 0.04f * k - f * 0.02f * k, k, helmG);
                var butt = sh + r * 0.10f * k + up * 0.02f * k - f * 0.05f * k;
                if (u.Role == Role.Rifle || u.Role == Role.Mg) Gun(butt - f * recoil, f, k, u.Role == Role.Mg);
                Arm(sh + r * 0.18f * k, butt + f * 0.25f * k, r, k, team, cloth);
                Arm(sh - r * 0.18f * k, butt + f * 0.60f * k - r * 0.04f * k, -r, k, team, cloth);
                if (id == Highlight) Mark(p, k, time);
                return;
            }

            // 서 있거나 걷는 자세
            float stride = moving ? Mathf.Sin(ph) : 0f;
            float hipY = 0.90f * k - (moving ? 0.03f * k - Mathf.Abs(Mathf.Cos(ph)) * 0.04f * k : 0f);
            var waist = p + up * hipY;
            float lean = moving ? 0.14f : (aiming ? 0.08f : 0.03f);
            var shoulders = waist + up * 0.56f * k + f * lean * 0.56f * k;
            for (int s = -1; s <= 1; s += 2)
            {
                float sw = 0.42f * stride * s;
                float bend = moving ? 0.15f + 0.45f * Mathf.Max(0f, -Mathf.Cos(ph + (s > 0 ? 0f : Mathf.PI))) : 0.05f;
                Leg(waist + r * s * 0.11f * k, f, sw, bend, k, trouser, puttee);
            }
            Torso(waist, shoulders, r, f, k, shirt, cloth, team, trouser);
            // 장구: 허리 앞 탄약 주머니에서 가슴을 지나 어깨로 오르는 멜빵 두 줄, 왼 허리 수통, 칼집
            Color32 web = Lin(0.36f, 0.33f, 0.22f), webD = Lin(0.24f, 0.22f, 0.15f);
            var tu = (shoulders - waist).normalized;
            var tf = Vector3.Cross(r, tu).normalized; if (Vector3.Dot(tf, f) < 0f) tf = -tf;
            for (int s = -1; s <= 1; s += 2)
            {
                var w0 = waist + tu * 0.06f * k + tf * 0.122f * k + r * s * 0.085f * k;
                var w1 = shoulders - tu * 0.17f * k + tf * 0.150f * k + r * s * 0.105f * k;
                var w2 = shoulders + tu * 0.01f * k + tf * 0.045f * k + r * s * 0.125f * k;
                var w3 = shoulders - tu * 0.12f * k - tf * 0.125f * k + r * s * 0.10f * k;
                mb.Tube(w0, w1, 0.021f * k, 0.021f * k, 4, webD, web, false);
                mb.Tube(w1, w2, 0.021f * k, 0.021f * k, 4, web, web, false);
                mb.Tube(w2, w3, 0.021f * k, 0.021f * k, 4, web, webD, false);
                // 탄약 주머니 둘씩(덮개와 똑딱단추)
                for (int q = 0; q < 2; q++)
                {
                    var pc = waist + tf * 0.132f * k + r * s * (0.055f + q * 0.065f) * k - tu * 0.015f * k;
                    mb.BevelBox(pc, r, tf, 0.030f * k, 0.026f * k, 0.072f * k, 0.010f * k, webD, web);
                    mb.Box(pc + up * 0.074f * k + tf * 0.004f * k, r, tf, 0.031f * k, 0.027f * k, 0.012f * k, Mul(web, 1.1f));
                }
            }
            mb.Tube(waist - r * 0.185f * k - f * 0.03f * k - up * 0.11f * k, waist - r * 0.185f * k - f * 0.03f * k + up * 0.01f * k, 0.055f * k, 0.055f * k, 8, OliveDark, Olive, true);
            mb.Tube(waist - r * 0.185f * k - f * 0.03f * k + up * 0.01f * k, waist - r * 0.185f * k - f * 0.03f * k + up * 0.035f * k, 0.018f * k, 0.018f * k, 5, Metal, Metal, true);   // 수통 마개
            mb.Tube(waist + r * 0.18f * k - f * 0.06f * k, waist + r * 0.16f * k - f * 0.16f * k - up * 0.30f * k, 0.018f * k, 0.014f * k, 4, Belt, Belt, true);
            // 옷깃
            mb.Tube(shoulders - up * 0.03f * k, shoulders + up * 0.045f * k, 0.090f * k, 0.072f * k, 8, shirt, cloth, true);
            // 등짐과 가방
            var back = waist + up * 0.16f * k - f * (0.17f - lean * 0.3f) * k;
            if (u.Role == Role.Medic)
            {
                mb.Box(back - f * 0.02f * k, r, f, 0.15f * k, 0.08f * k, 0.30f * k, White);
                mb.Box(back - f * 0.10f * k + up * 0.10f * k, r, f, 0.09f * k, 0.01f * k, 0.03f * k, Red);
                mb.Box(back - f * 0.10f * k + up * 0.06f * k, r, f, 0.03f * k, 0.01f * k, 0.11f * k, Red);
            }
            else if (u.Role == Role.Mg) mb.Box(back, r, f, 0.17f * k, 0.09f * k, 0.36f * k, OliveDark);
            else
            {
                // 불룩한 천 배낭(덮개 끈 두 줄, 옆 주머니)
                mb.Pillow(back - f * 0.01f * k, -r, f, 0.15f * k, 0.085f * k, 0.36f * k, CanvasG * 0.72f, CanvasG * 1.05f, 8, 5);
                for (int s = -1; s <= 1; s += 2)
                {
                    mb.Box(back - f * 0.098f * k + r * s * 0.06f * k + up * 0.04f * k, r, f, 0.014f * k, 0.008f * k, 0.30f * k, Strap);
                    mb.Pillow(back - f * 0.02f * k + r * s * 0.155f * k + up * 0.02f * k, f * s, r * s, 0.055f * k, 0.035f * k, 0.15f * k, CanvasG * 0.62f, CanvasG * 0.9f, 6, 3);
                }
            }
            if (u.Role != Role.Medic)
            {
                // 등짐 위에 말아 얹은 담요
                var roll = back + up * 0.36f * k - f * 0.01f * k;
                mb.Tube(roll - r * 0.17f * k, roll + r * 0.17f * k, 0.065f * k, 0.065f * k, 8, Lin(0.40f, 0.34f, 0.24f), Lin(0.48f, 0.41f, 0.30f), true);
                mb.Tube(roll - r * 0.07f * k, roll - r * 0.05f * k, 0.069f * k, 0.069f * k, 8, Belt, Belt, false);
                mb.Tube(roll + r * 0.05f * k, roll + r * 0.07f * k, 0.069f * k, 0.069f * k, 8, Belt, Belt, false);
            }
            if (u.Role == Role.Engineer)
            {
                // 등에 멘 삽
                var a0 = back - f * 0.10f * k + r * 0.12f * k - up * 0.05f * k;
                var a1 = back - f * 0.10f * k - r * 0.10f * k + up * 0.62f * k;
                mb.Tube(a0, a1, 0.025f * k, 0.025f * k, 4, Wood, Wood, false);
                mb.Box(a0 - up * 0.22f * k, r, f, 0.09f * k, 0.02f * k, 0.24f * k, Metal);
            }
            // 머리와 철모: 코와 귀, 턱끈, 철모 덮개 끈(병사마다 철모 색이 조금씩 다르다)
            var head = shoulders + up * 0.17f * k + f * 0.03f * k;
            mb.Tube(shoulders, head, 0.06f * k, 0.06f * k, 6, SkinD, Skin, false);
            mb.Blob(head, new Vector3(0.11f, 0.13f, 0.11f) * k, 10, 6, SkinG, SkinG * 0.72f, id, 0f);
            mb.Ellipsoid(head + f * 0.105f * k - up * 0.01f * k, r * 0.020f * k, up * 0.032f * k, f * 0.028f * k, 6, 3, Skin, SkinD);
            for (int s = -1; s <= 1; s += 2)
                mb.Ellipsoid(head + r * s * 0.108f * k + up * 0.005f * k, r * 0.016f * k, up * 0.034f * k, f * 0.024f * k, 6, 3, Skin, SkinD);
            float hv = 0.90f + 0.18f * Hash01(id * 7 + 3);
            Color hg = helmG * hv; hg.a = 1f;
            var hc = head + up * 0.07f * k - f * 0.01f * k;
            mb.Blob(hc, new Vector3(0.150f, 0.098f, 0.160f) * k, 12, 5, hg, hg * 0.55f, id + 5, 0f);
            HelmetBrim(head + up * 0.055f * k - f * 0.01f * k, k, hg);
            Color32 band = (Color32)(hg * 0.55f).linear;
            mb.Tube(hc + up * 0.010f * k, hc + up * 0.032f * k, 0.150f * k, 0.143f * k, 12, band, band, false);
            for (int s = -1; s <= 1; s += 2)
                mb.Tube(head + up * 0.05f * k + r * s * 0.13f * k, head - up * 0.09f * k + f * 0.06f * k + r * s * 0.06f * k, 0.008f * k, 0.008f * k, 3, Strap, Strap, false);

            // 팔과 손에 든 것
            var shR = shoulders + r * 0.21f * k - up * 0.04f * k;
            var shL = shoulders - r * 0.21f * k - up * 0.04f * k;
            bool gun = u.Role == Role.Rifle || u.Role == Role.Mg;
            if (gun && aiming)
            {
                // 견착: 개머리를 오른 어깨에 대고 앞을 겨눈다
                var butt = shoulders + r * 0.12f * k - up * 0.02f * k - f * recoil;
                Gun(butt, f, k, u.Role == Role.Mg);
                Arm(shR, butt + f * 0.26f * k - up * 0.03f * k, r, k, team, cloth);
                Arm(shL, butt + f * 0.62f * k - r * 0.05f * k - up * 0.04f * k, -r, k, team, cloth);
            }
            else if (gun)
            {
                // 앞에 비스듬히 든 총(허리 오른쪽에서 왼 어깨 쪽으로)
                var butt = waist + r * 0.20f * k + f * 0.18f * k + up * 0.06f * k;
                var dir = (-r * 0.45f + up * 0.75f + f * 0.25f).normalized;
                Gun(butt, dir, k, u.Role == Role.Mg);
                Arm(shR, butt + dir * 0.18f * k + f * 0.04f * k, r, k, team, cloth);
                Arm(shL, butt + dir * 0.55f * k + f * 0.05f * k, -r, k, team, cloth);
            }
            else
            {
                // 빈손: 걸음에 맞춰 팔을 흔든다
                float aw = moving ? 0.30f * stride : 0f;
                Arm(shR, shR + (-up * 0.52f + f * aw + r * 0.06f) * k, r, k, team, cloth);
                Arm(shL, shL + (-up * 0.52f - f * aw - r * 0.06f) * k, -r, k, team, cloth);
            }
            if (u.Carrying >= 0)
            {
                Carried(sim.Units[u.Carrying], u.Carrying, shoulders, r, f, k, time);
            }
            if (id == Highlight) Mark(p, k, time);
        }

        /// <summary>내 병사 표시: 발밑의 흰 고리와 머리 위에서 천천히 오르내리는 마름모.</summary>
        void Mark(Vector3 p, float k, float time)
        {
            mb.Ring(p + Vector3.up * 0.06f, 0.78f * k, 0.92f * k, 24, White);
            float bob = Mathf.Sin(time * 3f) * 0.12f;
            mb.Blob(p + Vector3.up * (2.55f + bob) * k, new Vector3(0.17f, 0.26f, 0.17f) * k, 4, 2, Color.white, new Color(0.75f, 0.85f, 1f), 1, 0f);
        }

        /// <summary>먼 병사: 상자 몇 개(꼭짓점 수를 아낀다).</summary>
        void SoldierLow(Unit u, int id, Vector3 p, Vector3 r, Vector3 f, bool moving, float time, Color32 team, Color32 cloth, Color32 helm)
        {
            const float k = 1.3f;
            float swing = moving ? Mathf.Sin(time * 11f + id) * 0.24f * k : 0f;
            if (u.Prone)
            {
                mb.Box(p - f * (0.75f * k), r, f, 0.26f * k, 0.55f * k, 0.18f * k, Boots);
                mb.Box(p + Vector3.up * 0.02f, r, f, 0.30f * k, 0.55f * k, 0.24f * k, cloth);
                mb.Box(p + f * 0.66f * k + Vector3.up * 0.10f * k, r, f, 0.19f * k, 0.20f * k, 0.18f * k, helm);
            }
            else
            {
                mb.Box(p + r * 0.15f * k + f * swing, r, f, 0.12f * k, 0.13f * k, 0.82f * k, Mul(cloth, 0.6f));
                mb.Box(p - r * 0.15f * k - f * swing, r, f, 0.12f * k, 0.13f * k, 0.82f * k, Mul(cloth, 0.6f));
                mb.Box(p + Vector3.up * 0.78f * k, r, f, 0.30f * k, 0.17f * k, 0.52f * k, cloth);
                mb.Box(p + Vector3.up * 1.30f * k, r, f, 0.34f * k, 0.19f * k, 0.14f * k, team);
                mb.Box(p + Vector3.up * 1.44f * k, r, f, 0.19f * k, 0.20f * k, 0.30f * k, helm);
            }
            if (id == Highlight) Mark(p, k, time);
        }

        static readonly Color SandbagG = new Color(0.74f, 0.67f, 0.50f), CanvasG = new Color(0.40f, 0.42f, 0.30f);

        /// <summary>쓰러진 병사: 등을 대고 누워 있고, 머리 위에 빨간 십자가 숨 쉬듯 깜빡인다(살릴 수 있다는 표시).</summary>
        static readonly Color32 BloodT = Lin(0.34f, 0.025f, 0.02f), BloodE = Lin(0.20f, 0.02f, 0.015f), Hair = Lin(0.17f, 0.11f, 0.07f), Liner = Lin(0.10f, 0.09f, 0.07f);

        /// <summary>
        /// 쓰러진 병사. 병사마다 셋 중 한 자세로 눕는다(반듯이 누워 배를 움켜쥠, 옆으로 웅크림, 엎어져 손을 뻗음).
        /// 철모와 총이 곁에 떨어져 있고, 몸 아래로 피가 번진다. 숨을 가쁘게 쉬고, 도와줄 의무병이 오지 않으면 손을 들어 부른다.
        /// 피를 흘린 시간이 길수록 얼굴이 창백해진다. 머리 위 표시는 둥근 판의 적십자와 남은 시간을 보여 주는 고리.
        /// </summary>
        void Downed(Unit u, int id, Vector3 p, Vector3 r0, Vector3 f0, float time, Color32 cloth, bool detail, bool bodyless = false)
        {
            const float k = 1.25f;
            var up = Vector3.up;
            Color32 team = u.Team == 0 ? ShoulderA : ShoulderB;
            Color32 trouser = Mul(cloth, 0.62f), shirt = Mul(cloth, 0.85f), puttee = Color32.Lerp(Mul(cloth, 0.5f), PutteeK, 0.6f);
            // 쓰러진 방향은 병사마다 흩는다(줄지어 가다 쓰러져도 나란히 눕지 않게)
            float ang = (Hash01(id * 13 + 5) - 0.5f) * 2.6f;
            var b = (f0 * Mathf.Cos(ang) + r0 * Mathf.Sin(ang)).normalized;   // 엉덩이 → 머리
            var r = new Vector3(b.z, 0, -b.x);
            float bleed = Mathf.Max(1f, sim.Cfg.BleedOutSeconds);
            float left = Mathf.Clamp01((u.BleedAt - sim.Time) / bleed);   // 1 = 막 쓰러짐, 0 = 숨이 넘어가기 직전
            bool help = u.ReservedBy >= 0;
            int pose = Mathf.Min(2, (int)(Hash01(id * 31 + 9) * 3f));
            float side = Hash01(id * 5 + 1) < 0.5f ? -1f : 1f;

            // 몸 아래로 번지는 피(쓰러진 뒤 시간이 갈수록 넓어진다): 땅에 납작하게 스민 얼룩 둘
            {
                float pool = Mathf.Lerp(0.20f, 0.50f, Mathf.Sqrt(1f - left)) * k;
                var pc = p - b * 0.05f * k + r * side * 0.08f * k;
                Splat(pc + Vector3.up * 0.014f, b, r, pool, id, BloodE, BloodE);
                Splat(pc + Vector3.up * 0.017f + b * 0.06f * k, b, r, pool * 0.72f, id + 7, BloodT, Mul(BloodT, 0.8f));
            }

            if (!detail || bodyless)
            {
                // bodyless: 몸은 3D 모델이 쓰러진 동작으로 그리고, 여기서는 피와 표시만
                if (!bodyless)
                {
                    mb.Box(p - b * 0.2f, r, b, 0.30f, 0.55f, 0.26f, cloth);
                    mb.Box(p + b * 0.55f, r, b, 0.14f, 0.14f, 0.24f, Skin);
                }
                else if (id == Highlight) Mark(p, k, time);
                DownedMark(u, id, p, time, left, help);
                return;
            }

            // 피가 빠질수록 핏기 없는 얼굴
            Color skin = Color.Lerp(SkinG, new Color(0.66f, 0.64f, 0.60f), (1f - left) * 0.8f);
            float breath = Mathf.Sin(time * (2.4f + 2.2f * (1f - left)) + id) * 0.014f * k * (0.3f + 0.7f * left);
            // 의무병이 오지 않으면 가끔 손을 들어 부른다
            float call = (!help && left > 0.15f) ? Mathf.Pow(Mathf.Max(0f, Mathf.Sin(time * 1.1f + id * 1.7f)), 3f) : 0f;
            bool gun = u.Role == Role.Rifle || u.Role == Role.Mg;
            Vector3 headP, hipP;

            if (pose == 0)
            {
                // 반듯이 누워 한 무릎을 세우고, 한 손으로 배를 움켜쥔다
                var hip = p - b * 0.30f * k + up * 0.13f * k;
                var sh = hip + b * 0.56f * k + up * (0.05f * k + breath);
                hipP = hip;
                Torso(hip, sh, r, up, k, shirt, cloth, team, trouser);
                var neck = sh + b * 0.04f * k;
                var head = sh + b * 0.21f * k - up * 0.02f * k + r * side * 0.03f * k;
                headP = head;
                mb.Tube(neck, head, 0.06f * k, 0.06f * k, 6, SkinD, (Color32)skin.linear, false);
                DownedHead(head, up * 0.85f + r * side * 0.5f, b, k, skin, id, false);
                // 다리: 한쪽은 뻗고 한쪽은 무릎을 세운다
                for (int s = -1; s <= 1; s += 2)
                {
                    var h = hip + r * s * 0.10f * k - b * 0.02f * k;
                    if (s == (int)side)
                    {
                        var ankle = h - b * 0.62f * k + r * s * 0.06f * k + up * 0.0f;
                        ankle.y = p.y + 0.15f * k;
                        var knee = Joint(h, ankle, 0.44f * k, 0.38f * k, up + r * s * 0.15f);
                        LegJ(h, knee, ankle, -b, k, trouser, puttee);
                    }
                    else
                    {
                        var ankle = h - b * 0.80f * k + r * s * 0.12f * k; ankle.y = p.y + 0.09f * k;
                        var knee = Joint(h, ankle, 0.44f * k, 0.38f * k, up);
                        LegJ(h, knee, ankle, up * 0.8f + r * s * 0.6f, k, trouser, puttee);
                    }
                }
                // 팔: 한 손은 배 위 상처를 누르고, 다른 팔은 옆으로 떨어져 있다가 가끔 들어 올린다
                var shA = sh + r * side * 0.21f * k - up * 0.03f * k;
                var wound = hip + b * 0.22f * k + up * 0.13f * k + r * side * 0.03f * k;
                mb.Ellipsoid(wound - up * 0.005f * k, r * 0.10f * k, up * 0.012f * k, b * 0.12f * k, 8, 2, BloodT, BloodE);
                ArmJ(shA, Joint(shA, wound + up * 0.04f * k, 0.30f * k, 0.30f * k, r * side + up * 0.3f), wound + up * 0.04f * k, k, team, cloth);
                var shB = sh - r * side * 0.21f * k - up * 0.03f * k;
                var rest = shB - r * side * 0.50f * k - b * 0.10f * k; rest.y = p.y + 0.06f * k;
                var lift = shB - r * side * 0.20f * k + b * 0.10f * k + up * 0.50f * k;
                var hand = Vector3.Lerp(rest, lift, call);
                ArmJ(shB, Joint(shB, hand, 0.30f * k, 0.30f * k, -r * side - up * 0.2f), hand, k, team, cloth);
            }
            else if (pose == 1)
            {
                // 옆으로 누워 웅크린다: 무릎을 끌어당기고 두 손으로 가슴을 감싼다
                var fs = r * side;   // 몸 앞이 향한 쪽
                var hip = p - b * 0.28f * k + up * 0.16f * k;
                var sh = hip + b * 0.54f * k + up * 0.03f * k + fs * (0.03f * k + breath);
                hipP = hip;
                // 등짐은 땅 반대쪽 등에
                mb.Ellipsoid(Vector3.Lerp(hip, sh, 0.55f) - fs * 0.17f * k + up * 0.02f * k, b * 0.20f * k, up * 0.14f * k, fs * 0.09f * k, 8, 4, (Color32)(CanvasG * 1.05f).linear, (Color32)(CanvasG * 0.7f).linear);
                Torso(hip, sh, up, fs, k, shirt, cloth, team, trouser);
                var head = sh + b * 0.20f * k + fs * 0.06f * k - up * 0.01f * k;
                headP = head;
                mb.Tube(sh + b * 0.04f * k, head, 0.06f * k, 0.06f * k, 6, SkinD, (Color32)skin.linear, false);
                DownedHead(head, fs * 0.9f + up * 0.35f, b, k, skin, id, false);
                for (int s = -1; s <= 1; s += 2)
                {
                    var h = hip + up * s * 0.08f * k;
                    var knee = h - b * (0.20f + 0.04f * s) * k + fs * 0.36f * k; knee.y = Mathf.Max(knee.y, p.y + 0.10f * k);
                    var ankle = knee - b * 0.36f * k - fs * 0.06f * k + up * (s > 0 ? 0.02f : -0.02f) * k; ankle.y = Mathf.Max(ankle.y, p.y + 0.08f * k);
                    LegJ(h, knee, ankle, fs * 0.7f - b * 0.3f, k, trouser, puttee);
                }
                var chest = Vector3.Lerp(hip, sh, 0.72f) + fs * 0.16f * k;
                for (int s = -1; s <= 1; s += 2)
                {
                    var shs = sh + up * s * 0.17f * k;
                    var hand = chest + up * s * 0.05f * k + b * 0.04f * k * s;
                    if (s < 0 && call > 0f) hand = Vector3.Lerp(hand, shs + fs * 0.25f * k + b * 0.45f * k, call);
                    ArmJ(shs, Joint(shs, hand, 0.30f * k, 0.30f * k, fs + b * 0.3f), hand, k, team, cloth);
                }
            }
            else
            {
                // 엎어져 쓰러졌다: 고개를 옆으로 돌리고 한 팔을 앞으로 뻗는다
                var hip = p - b * 0.30f * k + up * 0.15f * k;
                var sh = hip + b * 0.58f * k + up * (0.04f * k + breath);
                hipP = hip;
                Torso(hip, sh, r, -up, k, shirt, cloth, team, trouser);
                mb.Pillow(hip + b * 0.26f * k + up * 0.16f * k, -r, b, 0.14f * k, 0.17f * k, 0.13f * k, CanvasG * 0.72f, CanvasG * 1.05f, 8, 4);   // 등짐
                var head = sh + b * 0.20f * k + up * 0.0f;
                headP = head;
                mb.Tube(sh + b * 0.03f * k, head, 0.06f * k, 0.06f * k, 6, SkinD, (Color32)skin.linear, false);
                DownedHead(head, r * side * 0.9f - up * 0.2f, b, k, skin, id, true);
                for (int s = -1; s <= 1; s += 2)
                {
                    var h = hip + r * s * 0.10f * k;
                    bool bent = s == (int)side;
                    var ankle = h - b * (bent ? 0.55f : 0.80f) * k + r * s * (bent ? 0.38f : 0.08f) * k; ankle.y = p.y + 0.10f * k;
                    var knee = Joint(h, ankle, 0.44f * k, 0.38f * k, bent ? r * s : -up * 0.2f + r * s * 0.2f);
                    knee.y = Mathf.Max(knee.y, p.y + 0.09f * k);
                    LegJ(h, knee, ankle, -up, k, trouser, puttee);
                }
                // 한 팔은 앞으로 뻗어 땅을 짚고(가끔 끌어당기려 움찔한다), 다른 팔은 몸 곁에
                float claw = Mathf.Max(0f, Mathf.Sin(time * 0.9f + id)) * left;
                var shA = sh + r * side * 0.21f * k;
                var reach = shA + b * (0.52f - 0.10f * claw) * k + r * side * 0.10f * k; reach.y = p.y + 0.07f * k + call * 0.30f * k;
                ArmJ(shA, Joint(shA, reach, 0.30f * k, 0.30f * k, r * side + up * 0.5f), reach, k, team, cloth);
                var shB = sh - r * side * 0.21f * k;
                var hb = shB - b * 0.42f * k - r * side * 0.12f * k; hb.y = p.y + 0.07f * k;
                ArmJ(shB, Joint(shB, hb, 0.30f * k, 0.30f * k, -r * side + up * 0.3f), hb, k, team, cloth);
            }

            // 곁에 떨어진 것: 철모(엎어진 자세는 아직 쓰고 있다)와 총(또는 의무 가방·삽)
            if (pose != 2)
            {
                var hc = headP + r * side * 0.42f * k + b * (0.10f + 0.2f * Hash01(id * 3)) * k; hc.y = p.y;
                float hv = 0.90f + 0.18f * Hash01(id * 7 + 3);
                Color hg = (u.Role == Role.Medic ? new Color(0.92f, 0.92f, 0.90f) : u.Role == Role.Engineer ? new Color(0.92f, 0.78f, 0.20f) : HelmetG) * hv; hg.a = 1f;
                mb.Blob(hc + up * 0.07f * k, new Vector3(0.15f, 0.075f, 0.16f) * k, 12, 4, hg * 0.6f, hg * 0.45f, id + 5, 0f);   // 뒤집힌 철모
                HelmetBrim(hc + up * 0.115f * k, k, hg);
                mb.Tube(hc + up * 0.118f * k, hc + up * 0.124f * k, 0.135f * k, 0.135f * k, 12, Liner, Liner, true);
                mb.Tube(hc + up * 0.124f * k - r * 0.13f * k, hc + up * 0.124f * k + r * 0.13f * k, 0.008f * k, 0.008f * k, 3, Strap, Strap, false);
            }
            var gp = hipP + r * -side * 0.45f * k + b * 0.05f * k; gp.y = p.y + 0.05f * k;
            float ga = Hash01(id * 11 + 2) * 0.9f - 0.45f;
            var gd = (b * Mathf.Cos(ga) - r * side * Mathf.Sin(ga)).normalized;
            if (gun) Gun(gp - gd * 0.3f * k, gd, k, u.Role == Role.Mg);
            else if (u.Role == Role.Medic)
            {
                mb.BevelBox(gp, r, b, 0.15f * k, 0.11f * k, 0.16f * k, 0.03f * k, Mul(White, 0.8f), White);
                mb.Box(gp + up * 0.16f * k, r, b, 0.09f * k, 0.025f * k, 0.008f * k, Red);
                mb.Box(gp + up * 0.16f * k, r, b, 0.025f * k, 0.09f * k, 0.008f * k, Red);
            }
            else if (u.Role == Role.Engineer)
            {
                mb.Tube(gp - gd * 0.30f * k, gp + gd * 0.25f * k, 0.025f * k, 0.025f * k, 4, Wood, Wood, false);
                mb.Box(gp + gd * 0.36f * k - up * 0.03f * k, r, gd, 0.11f * k, 0.13f * k, 0.03f * k, Metal);
            }
            if (id == Highlight) Mark(p, k, time);
            DownedMark(u, id, p, time, left, help);
        }

        /// <summary>
        /// 어깨에 둘러멘 부상병(소방관 들쳐업기): 배를 어깨에 걸치고 상체와 팔은 왼쪽 등 뒤로, 다리는 오른쪽 앞으로 늘어진다.
        /// 걸음에 맞춰 팔다리가 흔들린다.
        /// </summary>
        void Carried(Unit c, int id, Vector3 shoulders, Vector3 r, Vector3 f, float k, float time)
        {
            var up = Vector3.up;
            Color32 cloth = c.Team == 0 ? UniformA : UniformB, team = c.Team == 0 ? ShoulderA : ShoulderB;
            Color32 trouser = Mul(cloth, 0.62f), shirt = Mul(cloth, 0.85f), puttee = Color32.Lerp(Mul(cloth, 0.5f), PutteeK, 0.6f);
            float sway = Mathf.Sin(time * 9f + id) * 0.05f * k;
            var hip = shoulders + up * 0.16f * k + r * 0.16f * k - f * 0.02f * k;
            var sh = hip - r * 0.50f * k - up * 0.20f * k - f * 0.08f * k;
            Torso(hip, sh, f, -up, k, shirt, cloth, team, trouser);
            var dn = (sh - hip).normalized;
            var head = sh + dn * 0.20f * k - up * 0.05f * k + f * sway;
            mb.Tube(sh + dn * 0.03f * k, head, 0.06f * k, 0.06f * k, 6, SkinD, Skin, false);
            DownedHead(head, -f * 0.6f - up * 0.6f, dn, k, Color.Lerp(SkinG, new Color(0.66f, 0.64f, 0.60f), 0.4f), id, false);
            for (int s = -1; s <= 1; s += 2)
            {
                var shs = sh + f * s * 0.18f * k;
                var hand = shs - up * 0.50f * k - r * 0.06f * k + f * (s * 0.06f * k + sway);
                ArmJ(shs, Joint(shs, hand, 0.30f * k, 0.30f * k, -r + f * s * 0.3f), hand, k, team, cloth);
                var h = hip + f * s * 0.09f * k;
                var knee = h + r * 0.22f * k + f * 0.22f * k - up * 0.08f * k;
                var ankle = knee - up * 0.36f * k + f * (0.06f * k - sway) + r * 0.04f * k;
                LegJ(h, knee, ankle, -r * 0.3f - up * 0.5f + f * 0.3f, k, trouser, puttee);
            }
        }

        /// <summary>쓰러진 병사의 머리: 얼굴이 face 쪽을 본다. 철모가 벗겨졌으면 머리카락, 엎어졌으면 비뚤어진 철모.</summary>
        void DownedHead(Vector3 head, Vector3 face, Vector3 b, float k, Color skin, int id, bool helmet)
        {
            face.Normalize();
            mb.Blob(head, new Vector3(0.11f, 0.12f, 0.12f) * k, 10, 6, skin, skin * 0.72f, id, 0f);
            Color32 sk = (Color32)skin.linear, skd = (Color32)(skin * 0.8f).linear;
            mb.Ellipsoid(head + face * 0.105f * k, Vector3.Cross(face, b).normalized * 0.020f * k, b * 0.032f * k, face * 0.026f * k, 6, 3, sk, skd);   // 코
            if (helmet)
            {
                var hc = head - face * 0.05f * k + b * 0.06f * k;
                Color hg = HelmetG * (0.90f + 0.18f * Hash01(id * 7 + 3)); hg.a = 1f;
                mb.Ellipsoid(hc, Vector3.Cross(face, b).normalized * 0.150f * k, -face * 0.10f * k, b * 0.16f * k, 12, 5, (Color32)hg.linear, (Color32)(hg * 0.55f).linear);
            }
            else
            {
                // 짧게 깎은 머리카락이 뒤통수를 덮는다
                mb.Ellipsoid(head - face * 0.03f * k + b * 0.025f * k, Vector3.Cross(face, b).normalized * 0.118f * k, -face * 0.10f * k, b * 0.118f * k, 10, 5, Hair, Mul(Hair, 0.7f));
            }
        }

        /// <summary>
        /// 쓰러진 병사 머리 위 표시: 흰 둥근 판의 적십자(의무병이 오는 중이면 초록 십자)와
        /// 숨이 넘어가기까지 남은 시간을 보여 주는 고리. 시간이 얼마 남지 않으면 붉게 빨리 깜박인다.
        /// </summary>
        void DownedMark(Unit u, int id, Vector3 p, float time, float left, bool help)
        {
            var up = Vector3.up;
            float urgent = left < 0.3f ? 1f : 0f;
            float pulse = 0.5f + 0.5f * Mathf.Sin(time * (urgent > 0f ? 9f : 3f) + id);
            var c = p + up * (1.85f + 0.06f * Mathf.Sin(time * 2.5f + id));
            Color32 plate = Lin(0.94f, 0.94f, 0.92f), rim = Lin(0.55f, 0.55f, 0.53f);
            mb.Tube(c, c + up * 0.05f, 0.27f, 0.25f, 18, rim, plate, true);
            Color32 cross = help ? Color32.Lerp(Lin(0.12f, 0.62f, 0.25f), Lin(0.30f, 0.85f, 0.40f), pulse)
                                 : Color32.Lerp(Lin(0.80f, 0.06f, 0.05f), Lin(1.00f, 0.32f, 0.26f), pulse * (0.4f + 0.6f * urgent));
            mb.Box(c + up * 0.05f, Vector3.right, Vector3.forward, 0.17f, 0.055f, 0.015f, cross);
            mb.Box(c + up * 0.05f, Vector3.right, Vector3.forward, 0.055f, 0.17f, 0.015f, cross);
            // 남은 시간 고리: 어두운 바탕 고리 위에 남은 만큼 밝은 호
            var rc = c + up * 0.02f;
            mb.Ring(rc, 0.31f, 0.38f, 28, Lin(0.12f, 0.12f, 0.12f));
            Color32 arc = urgent > 0f ? Color32.Lerp(Lin(0.85f, 0.10f, 0.08f), Lin(1f, 0.55f, 0.45f), pulse) : Lin(0.95f, 0.95f, 0.93f);
            Arc(rc + up * 0.004f, 0.32f, 0.37f, Mathf.Max(0.02f, left), 28, arc);
        }

        // 얼룩 가장자리 굴곡: 이웃 값과 섞어 부드럽게
        static float Wob(int seed, int q, int n)
        {
            float a = Hash01(seed * 37 + ((q - 1) % n + n) % n), b = Hash01(seed * 37 + q % n), c = Hash01(seed * 37 + (q + 1) % n);
            return 0.82f + 0.30f * (a * 0.25f + b * 0.5f + c * 0.25f);
        }

        /// <summary>땅에 납작하게 깔린 얼룩(가장자리가 들쭉날쭉한 원판, 법선은 위).</summary>
        void Splat(Vector3 c, Vector3 b, Vector3 r, float rad, int seed, Color32 mid, Color32 edge)
        {
            const int n = 24;
            untag.Add((mb.Verts.Count, mb.Verts.Count + n * 3));   // 피 웅덩이는 흙먼지를 덮어쓰지 않는다
            for (int q = 0; q < n; q++)
            {
                float t0 = q * Mathf.PI * 2f / n, t1 = (q + 1) * Mathf.PI * 2f / n;
                float w0 = Wob(seed, q, n), w1 = Wob(seed, q + 1, n);
                var p0 = c + (b * Mathf.Cos(t0) * 1.2f + r * Mathf.Sin(t0)) * rad * w0;
                var p1 = c + (b * Mathf.Cos(t1) * 1.2f + r * Mathf.Sin(t1)) * rad * w1;
                var nu = Vector3.up;
                // 고리(Ring)와 같은 감김: 두 변의 외적이 위를 보게
                if (Vector3.Dot(Vector3.Cross(p0 - c, p1 - c), nu) > 0f) mb.Tri(c, p0, p1, nu, nu, nu, mid, edge, edge);
                else mb.Tri(c, p1, p0, nu, nu, nu, mid, edge, edge);
            }
        }

        /// <summary>땅에 눕힌 고리의 일부(12시 방향에서 시계 방향으로 frac 만큼).</summary>
        void Arc(Vector3 c, float r0, float r1, float frac, int segs, Color32 col)
        {
            int n = Mathf.Max(1, Mathf.CeilToInt(segs * frac));
            float a0 = Mathf.PI * 0.5f, span = Mathf.PI * 2f * frac;
            for (int q = 0; q < n; q++)
            {
                float t0 = a0 - span * q / n, t1 = a0 - span * (q + 1) / n;
                var d0 = new Vector3(Mathf.Cos(t0), 0, Mathf.Sin(t0)); var d1 = new Vector3(Mathf.Cos(t1), 0, Mathf.Sin(t1));
                mb.QuadOut(c + d0 * r0, c + d0 * r1, c + d1 * r1, c + d1 * r0, Vector3.up, col);
            }
        }

        /// <summary>보급 트럭: 둥근 바퀴, 보닛과 운전석(유리창), 짐칸. 짐을 실으면 둥근 천 덮개가 씌워진다.</summary>
        void Truck(Unit u, Vector3 p, Vector3 r, Vector3 f, Color32 cloth, Color32 team, bool detail)
        {
            var up = Vector3.up;
            // 군용 트럭은 국방색, 진영은 지붕·문의 진영색 판으로 읽힌다
            Color32 body = Lin(0.34f, 0.37f, 0.22f), cab = Lin(0.44f, 0.48f, 0.29f);
            if (!detail)
            {
                mb.Box(p + up * 0.55f, r, f, 1.05f, 2.9f, 0.4f, Steel);
                mb.Box(p + up * 0.95f + f * 2.0f, r, f, 1.0f, 0.85f, 1.35f, cloth);
                if (u.Cargo > 0) mb.Box(p + up * 0.95f - f * 0.95f, r, f, 1.08f, 1.9f, 1.55f, Canvas);
                return;
            }
            Color32 mud = Lin(0.30f, 0.25f, 0.18f), dark = Mul(body, 0.55f), plank = Lin(0.52f, 0.40f, 0.26f), plankD = Lin(0.40f, 0.30f, 0.19f);
            float[] axles = { 1.95f, -1.35f, -2.35f };
            foreach (float az in axles)
                for (int s = -1; s <= 1; s += 2)
                {
                    var c = p + up * 0.5f + r * s * 0.98f + f * az;
                    mb.Tube(c - r * 0.18f, c + r * 0.18f, 0.5f, 0.5f, 14, Tyre, Tyre, true);
                    mb.Tube(c - r * 0.20f, c + r * 0.20f, 0.47f, 0.47f, 14, Mul(Tyre, 1.6f), Mul(Tyre, 1.6f), false);   // 바퀴 무늬 줄
                    mb.Tube(c + r * s * 0.17f, c + r * s * 0.22f, 0.27f, 0.27f, 10, mud, Metal, true);
                    mb.Tube(c + r * s * 0.22f, c + r * s * 0.26f, 0.09f, 0.09f, 6, Steel, Steel, true);
                }
            // 차대: 긴 쇠 들보 둘과 앞 범퍼
            for (int s = -1; s <= 1; s += 2) mb.Box(p + up * 0.42f + r * s * 0.52f, r, f, 0.08f, 3.0f, 0.24f, Steel);
            mb.Tube(p + up * 0.62f + f * 3.08f - r * 0.98f, p + up * 0.62f + f * 3.08f + r * 0.98f, 0.075f, 0.075f, 8, Steel, Metal, true);
            // 보닛: 앞으로 살짝 좁아지는 둥근 상자, 옆구리 환기창
            mb.Frustum(p + up * 1.0f + f * 1.62f, p + up * 0.98f + f * 2.95f, r, up, 0.60f, 0.30f, 0.52f, 0.27f, body, body);
            mb.Box(p + up * 1.27f + f * 2.28f, r, f, 0.05f, 0.66f, 0.03f, dark);
            for (int s = -1; s <= 1; s += 2)
                for (int k = 0; k < 4; k++)
                    mb.Box(p + up * 0.92f + f * (2.0f + k * 0.17f) + r * s * 0.60f, r, f, 0.015f, 0.04f, 0.22f, dark);
            // 라디에이터 그릴과 세로 살
            mb.BevelBox(p + up * 0.70f + f * 2.99f, r, f, 0.50f, 0.04f, 0.58f, 0.05f, Steel, Metal);
            for (int k = -3; k <= 3; k++) mb.Box(p + up * 0.76f + f * 3.04f + r * k * 0.12f, r, f, 0.02f, 0.02f, 0.46f, Mul(Metal, 1.3f));
            // 전조등: 둥근 통과 밝은 유리
            for (int s = -1; s <= 1; s += 2)
            {
                var hl = p + up * 1.30f + f * 2.78f + r * s * 0.70f;
                mb.Tube(hl, hl + f * 0.22f, 0.13f, 0.14f, 10, Steel, Steel, true);
                mb.Blob(hl + f * 0.23f, new Vector3(0.11f, 0.11f, 0.04f), 8, 3, new Color(1f, 0.96f, 0.80f), new Color(0.75f, 0.70f, 0.55f), s, 0f);
            }
            // 앞바퀴 흙받이: 바퀴를 감싸는 둥근 판, 발판
            for (int s = -1; s <= 1; s += 2)
            {
                var wc = p + up * 0.5f + r * s * 0.98f + f * 1.95f;
                Vector3 prev = Vector3.zero;
                for (int k = 0; k <= 6; k++)
                {
                    float a = Mathf.Lerp(0.12f, 0.95f, k / 6f) * Mathf.PI;
                    var q = wc + f * Mathf.Cos(a) * 0.66f + up * Mathf.Sin(a) * 0.66f;
                    if (k > 0) mb.Frustum(prev, q, r, (prev + q) * 0.5f - wc, 0.22f, 0.025f, 0.22f, 0.025f, body, body);
                    prev = q;
                }
                mb.Box(p + up * 0.62f + r * s * 0.96f + f * 1.05f, r, f, 0.20f, 0.42f, 0.05f, dark);   // 발판
            }
            // 운전석: 모서리 깎은 상자, 앞유리, 옆창, 진영색 문 표시와 지붕
            mb.BevelBox(p + up * 0.72f + f * 1.20f, r, f, 0.98f, 0.44f, 1.42f, 0.10f, cab, cab);
            mb.Box(p + up * 1.46f + f * 1.645f, r, f, 0.84f, 0.02f, 0.50f, Glass);
            mb.Box(p + up * 1.46f + f * 1.66f, r, f, 0.03f, 0.02f, 0.50f, dark);
            for (int s = -1; s <= 1; s += 2)
            {
                mb.Box(p + up * 1.46f + f * 1.32f + r * s * 0.985f, r, f, 0.02f, 0.26f, 0.44f, Glass);
                mb.Box(p + up * 0.92f + f * 1.10f + r * s * 0.985f, r, f, 0.02f, 0.30f, 0.34f, team);
                mb.Tube(p + up * 1.62f + f * 1.62f + r * s * 0.98f, p + up * 1.62f + f * 1.66f + r * s * 1.18f, 0.02f, 0.02f, 4, Steel, Steel, false);
                mb.Box(p + up * 1.50f + f * 1.66f + r * s * 1.20f, r, f, 0.03f, 0.05f, 0.20f, Steel);   // 거울
            }
            mb.BevelBox(p + up * 2.14f + f * 1.20f, r, f, 0.86f, 0.36f, 0.06f, 0.03f, cab, Mul(cab, 1.08f));
            // 지붕 위 아군 식별 원(위에서 보면 편이 바로 읽힌다): 흰 테 + 진영색
            mb.Tube(p + up * 2.20f + f * 1.20f, p + up * 2.208f + f * 1.20f, 0.31f, 0.31f, 16, White, White, true);
            mb.Tube(p + up * 2.208f + f * 1.20f, p + up * 2.216f + f * 1.20f, 0.25f, 0.25f, 16, team, team, true);
            // 운전석 뒤: 예비 바퀴, 연료통, 배기관
            mb.Tube(p + up * 1.05f + f * 0.58f - r * 0.82f, p + up * 1.05f + f * 0.58f - r * 1.10f, 0.46f, 0.46f, 14, Tyre, Tyre, true);
            mb.Tube(p + up * 1.05f + f * 0.58f - r * 1.10f, p + up * 1.05f + f * 0.58f - r * 1.13f, 0.22f, 0.22f, 8, Metal, Metal, true);
            mb.Tube(p + up * 0.62f + f * 0.25f + r * 0.78f, p + up * 0.62f + f * 0.95f + r * 0.78f, 0.19f, 0.19f, 10, dark, body, true);
            mb.Tube(p + up * 0.80f + f * 0.62f + r * 0.92f, p + up * 2.35f + f * 0.62f + r * 0.92f, 0.05f, 0.045f, 6, Steel, Mul(Steel, 0.6f), true);
            // 짐칸: 널판 바닥, 살 사이가 뜬 옆판, 기둥
            mb.Box(p + up * 0.78f - f * 1.15f, r, f, 1.05f, 1.88f, 0.12f, plankD);
            for (int k = -3; k <= 3; k++) mb.Box(p + up * 0.90f - f * 1.15f + r * k * 0.28f, r, f, 0.12f, 1.84f, 0.01f, (k & 1) == 0 ? plank : plankD);
            if (u.Cargo > 0)
            {
                // 덮개 친 짐칸: 천막이 뼈대 위로 늘어져 처지고 끈으로 묶였다
                var a = p + up * 1.42f - f * 3.0f; var b = p + up * 1.42f + f * 0.70f;
                mb.Box(p + up * 0.90f - f * 1.15f, r, f, 1.06f, 1.86f, 0.55f, Mul(Canvas, 0.85f));
                // 천막: 다섯 뼈대 사이마다 천이 처져 골이 지고, 잔주름과 얼룩, 아래쪽엔 튄 흙
                const float th0 = 1.78f;
                Color cv = new Color(0.40f, 0.42f, 0.30f), mudC = new Color(0.33f, 0.28f, 0.20f);
                float Sag(float uu, float th)
                {
                    float ph = Mathf.Repeat((uu - 0.06f) / 0.22f, 1f);
                    float bay = (1f - Mathf.Cos(ph * 6.2832f)) * 0.5f;
                    if (uu < 0.06f || uu > 0.94f) bay *= 0.4f;
                    return bay * (0.05f + 0.07f * Mathf.Max(0f, Mathf.Cos(th)));
                }
                Vector3 TarpAt(float uu, float th, float rr)
                {
                    var c = Vector3.Lerp(a, b, uu);
                    float wr = Mathf.Sin(uu * 47f + th * 3.1f) * Mathf.Sin(uu * 13f - th * 5.3f) * 0.012f;
                    float R = (1.0f - Sag(uu, th) + wr) * rr;
                    return c + up * (Mathf.Cos(th) * R) + r * (Mathf.Sin(th) * R);
                }
                Color TarpCol(float uu, float th)
                {
                    float sg = Sag(uu, th) / 0.12f;
                    float blot = Hn(Mathf.Floor(uu * 9f), Mathf.Floor(th * 2.5f) + 31f);
                    Color c = cv * (0.86f + 0.22f * (1f - sg) + (blot - 0.5f) * 0.10f);
                    float low = Mathf.Clamp01((Mathf.Abs(th) - 1.15f) / 0.6f);
                    c = Color.Lerp(c, mudC, low * 0.55f * (0.6f + 0.4f * Hn(Mathf.Floor(uu * 23f), th > 0 ? 1f : 2f)));
                    c.a = 1f;
                    return c;
                }
                mb.Patch(36, 16, (uu, vv) => TarpAt(uu, Mathf.Lerp(-th0, th0, vv), 1f), (uu, vv, n) => TarpCol(uu, Mathf.Lerp(-th0, th0, vv)), up);
                for (int e = 0; e <= 1; e++)
                {
                    float ue = e;
                    mb.Patch(4, 16, (uu, vv) => Vector3.Lerp(Vector3.Lerp(a, b, ue) + up * 0.05f, TarpAt(ue, Mathf.Lerp(-th0, th0, vv), 1f), uu),
                        (uu, vv, n) => cv * (0.80f + 0.06f * e) + new Color(0, 0, 0, 1f - (0.80f + 0.06f * e)), e == 0 ? -f : f);
                }
                for (int k = 0; k < 5; k++)
                {
                    var c = Vector3.Lerp(a, b, 0.06f + k * 0.22f);
                    mb.Tube(c - f * 0.04f, c + f * 0.04f, 1.02f, 1.02f, 14, Mul(Canvas, 0.68f), Mul(Canvas, 0.68f), false);
                }
                for (int s = -1; s <= 1; s += 2)
                    for (int k = 0; k < 4; k++)
                        mb.Box(p + up * 0.95f - f * (0.2f + k * 0.62f) + r * s * 1.07f, r, f, 0.015f, 0.03f, 0.42f, Belt);
            }
            else
            {
                for (int s = -1; s <= 1; s += 2)
                {
                    for (int k = 0; k < 2; k++) mb.Box(p + up * (1.0f + k * 0.26f) - f * 1.15f + r * s * 1.0f, r, f, 0.05f, 1.86f, 0.16f, k == 0 ? plankD : plank);
                    for (int k = 0; k < 5; k++) mb.Box(p + up * 0.88f - f * (2.95f - k * 0.92f) + r * s * 1.02f, r, f, 0.05f, 0.05f, 0.60f, plankD);
                }
                for (int k = 0; k < 2; k++) mb.Box(p + up * (1.0f + k * 0.26f) - f * 2.98f, r, f, 1.0f, 0.05f, 0.16f, k == 0 ? plankD : plank);
                mb.Box(p + up * 0.90f - f * 2.2f + r * 0.3f, r, f, 0.30f, 0.25f, 0.40f, Crate);   // 빈 짐칸에 남은 상자
            }
            // 짐칸 옆 기름통과 연장통
            mb.BevelBox(p + up * 0.52f - f * 0.55f + r * 1.0f, r, f, 0.09f, 0.18f, 0.40f, 0.03f, Olive, Olive);
            mb.BevelBox(p + up * 0.50f - f * 1.6f - r * 0.92f, r, f, 0.12f, 0.35f, 0.22f, 0.03f, dark, body);
            // 흙탕물 자국: 바퀴가 튀긴 진흙이 운전석 문 아래와 짐칸 옆에 들쭉날쭉 말라붙었다. 뒷바퀴 뒤 흙받이 고무판.
            Color32 mudA = Lin(0.27f, 0.22f, 0.16f), mudB = Lin(0.36f, 0.30f, 0.21f);
            for (int s = -1; s <= 1; s += 2)
            {
                for (int k = 0; k < 6; k++)
                {
                    float hz = Hn(k * 3.1f + s, 7.7f);
                    mb.Box(p + up * 0.73f + f * (0.82f + k * 0.15f) + r * s * 0.992f, r, f, 0.006f, 0.08f, 0.10f + 0.20f * hz, hz > 0.5f ? mudA : mudB);
                }
                float bedX = u.Cargo > 0 ? 1.072f : 1.075f;
                for (int k = 0; k < 13; k++)
                {
                    float hz = Hn(k * 1.7f + s * 5f, 3.3f);
                    mb.Box(p + up * 0.86f - f * (2.95f - k * 0.30f) + r * s * bedX, r, f, 0.006f, 0.16f, 0.06f + 0.22f * hz, hz > 0.45f ? mudA : mudB);
                }
                mb.Box(p + up * 0.22f + r * s * 0.98f - f * 2.95f, r, f, 0.20f, 0.012f, 0.42f, Mul(Tyre, 1.4f));
                mb.Box(p + up * 0.62f + r * s * 0.98f - f * 2.95f, r, f, 0.22f, 0.02f, 0.03f, Steel);
            }
        }

        static readonly Color32 Brass = Lin(0.62f, 0.48f, 0.20f), Iron = Lin(0.13f, 0.13f, 0.14f);

        /// <summary>포탄 한 발: 몸통 b→b+dir*len, 끝은 뾰족한 탄두. fins 이면 박격포탄처럼 꼬리 날개를 단다.</summary>
        void Round(Vector3 b, Vector3 dir, float len, float rad, Color32 body, Color32 tip, bool fins)
        {
            dir.Normalize();
            var nose = b + dir * len;
            mb.Tube(b, b + dir * len * 0.62f, rad * (fins ? 0.75f : 1f), rad, 7, body, body, true);
            mb.Tube(b + dir * len * 0.62f, nose, rad, rad * 0.18f, 7, body, tip, true);
            if (!fins) { mb.Tube(b - dir * 0.01f, b + dir * len * 0.12f, rad * 1.02f, rad * 1.02f, 7, Brass, Brass, true); return; }
            var side = Mathf.Abs(dir.y) < 0.9f ? Vector3.Cross(dir, Vector3.up).normalized : Vector3.right;
            var side2 = Vector3.Cross(dir, side);
            mb.Tube(b - dir * len * 0.22f, b, rad * 0.35f, rad * 0.45f, 5, Steel, Steel, true);
            mb.Slab(b - dir * len * 0.24f - side * rad * 1.1f, b - dir * len * 0.24f + side * rad * 1.1f, b - dir * len * 0.08f + side * rad * 1.1f, b - dir * len * 0.08f - side * rad * 1.1f, side2, 0.006f, Steel, Steel);
            mb.Slab(b - dir * len * 0.24f - side2 * rad * 1.1f, b - dir * len * 0.24f + side2 * rad * 1.1f, b - dir * len * 0.08f + side2 * rad * 1.1f, b - dir * len * 0.08f - side2 * rad * 1.1f, side, 0.006f, Steel, Steel);
        }

        /// <summary>뚜껑이 열린 탄약 상자. 안에 포탄이 나란히 누워 있다.</summary>
        void AmmoCrate(Vector3 c, Vector3 r, Vector3 f, float halfW, float halfL, int rounds, bool fins)
        {
            var up = Vector3.up;
            float h = 0.24f;
            mb.BevelBox(c, r, f, halfW, halfL, h, 0.015f, Crate, Lin(0.30f, 0.22f, 0.12f));
            // 옆판 띠(나무 판자 이음새)와 손잡이
            mb.Box(c + up * 0.10f, r, f, halfW + 0.006f, halfL + 0.006f, 0.02f, Lin(0.36f, 0.27f, 0.15f));
            mb.Box(c + up * 0.14f + r * (halfW + 0.01f), r, f, 0.012f, 0.08f, 0.03f, Belt);
            mb.Box(c + up * 0.14f - r * (halfW + 0.01f), r, f, 0.012f, 0.08f, 0.03f, Belt);
            float sp = halfW * 2f / (rounds + 1);
            for (int k = 0; k < rounds; k++)
            {
                var b = c + up * (h - 0.015f) - r * halfW + r * sp * (k + 1) - f * halfL * 0.8f;
                Round(b, f, halfL * 1.55f, Mathf.Min(0.05f, sp * 0.42f), fins ? OliveDark : Brass, fins ? Yellow : Lin(0.30f, 0.30f, 0.26f), false);
            }
            // 열린 뚜껑: 뒤쪽 모서리에 기대 세움
            var hb = c + up * h - f * halfL;
            mb.Slab(hb - r * halfW, hb + r * halfW, hb + r * halfW - f * 0.10f + up * halfL * 1.7f, hb - r * halfW - f * 0.10f + up * halfL * 1.7f, -f + up * 0.06f, 0.025f, Crate, Lin(0.30f, 0.22f, 0.12f));
        }

        /// <summary>박격포: 갈비 달린 받침판, 굵은 포신과 포구 테, 양각대·고저 나사·조준경, 옆에 열린 탄약 상자.</summary>
        void Mortar(Vector3 p, Vector3 r, Vector3 f, bool detail)
        {
            var up = Vector3.up;
            if (!detail)
            {
                mb.Tube(p, p + up * 0.07f, 0.48f, 0.42f, 10, Steel, Metal, true);
                var tp = p + up * 1.05f + f * 0.62f;
                mb.Tube(p + up * 0.1f, tp, 0.075f, 0.07f, 8, Olive, OliveDark, true);
                mb.Box(p + r * 0.9f - f * 0.3f, r, f, 0.25f, 0.35f, 0.3f, Crate);
                return;
            }
            // 받침판: 팔각 판 + 방사형 갈비 + 가운데 공 받이
            mb.Tube(p, p + up * 0.06f, 0.50f, 0.44f, 8, Lin(0.20f, 0.21f, 0.16f), Lin(0.30f, 0.31f, 0.24f), true);
            for (int k = 0; k < 6; k++)
            {
                float a = k * Mathf.PI / 3f + 0.26f;
                var d = r * Mathf.Cos(a) + f * Mathf.Sin(a); var dp = Vector3.Cross(up, d);
                mb.Frustum(p + up * 0.06f + d * 0.25f, p + up * 0.10f + d * 0.25f, dp, d, 0.018f, 0.20f, 0.014f, 0.16f, Steel, Metal);
            }
            mb.Blob(p + up * 0.12f, new Vector3(0.10f, 0.07f, 0.10f), 8, 4, new Color(0.30f, 0.30f, 0.32f), new Color(0.12f, 0.12f, 0.13f), 3, 0f);
            // 포신
            var bot = p + up * 0.12f;
            var top = p + up * 1.10f + f * 0.66f;
            var ax = (top - bot).normalized;
            mb.Tube(bot, bot + ax * 0.16f, 0.085f, 0.085f, 10, OliveDark, OliveDark, true);
            mb.Tube(bot + ax * 0.16f, top, 0.068f, 0.064f, 12, Olive, Olive, false);
            mb.Tube(top - ax * 0.06f, top, 0.076f, 0.076f, 12, OliveDark, OliveDark, true);
            mb.Tube(top - ax * 0.001f, top + ax * 0.003f, 0.056f, 0.056f, 10, Hole, Hole, true);
            // 몸통 띠(조임쇠)와 양각대
            var col = bot + ax * 0.78f;
            mb.Tube(col - ax * 0.06f, col + ax * 0.06f, 0.098f, 0.098f, 10, Steel, Metal, true);
            var footL = p + f * 0.78f - r * 0.46f + up * 0.02f; var footR = p + f * 0.78f + r * 0.46f + up * 0.02f;
            var yoke = p + f * 0.66f + up * 0.40f;
            mb.Tube(col - r * 0.06f, yoke - r * 0.05f, 0.022f, 0.022f, 6, Steel, Steel, true);
            mb.Tube(yoke - r * 0.05f, footL, 0.024f, 0.020f, 6, Olive, OliveDark, true);
            mb.Tube(yoke + r * 0.05f, footR, 0.024f, 0.020f, 6, Olive, OliveDark, true);
            mb.Tube(col + r * 0.06f, yoke + r * 0.05f, 0.022f, 0.022f, 6, Steel, Steel, true);
            mb.Box(footL, r, f, 0.05f, 0.04f, 0.025f, Iron);
            mb.Box(footR, r, f, 0.05f, 0.04f, 0.025f, Iron);
            mb.Tube(Vector3.Lerp(yoke, footL, 0.55f), Vector3.Lerp(yoke, footR, 0.55f), 0.007f, 0.007f, 4, Metal, Metal, false);
            // 고저 나사 상자와 손잡이, 좌우 회전 나사
            mb.BevelBox(yoke - up * 0.06f, r, f, 0.07f, 0.06f, 0.13f, 0.02f, OliveDark, Olive);
            mb.Tube(yoke - up * 0.25f, yoke, 0.020f, 0.020f, 6, Metal, Metal, true);
            mb.Tube(yoke + r * 0.07f, yoke + r * 0.15f, 0.012f, 0.012f, 4, Metal, Metal, true);
            mb.WheelRim(yoke + r * 0.16f, r, 0.055f, 0.042f, 0.010f, 10, Steel, Metal);
            mb.Tube(col + r * 0.09f, col + r * 0.20f, 0.014f, 0.014f, 4, Metal, Metal, true);
            // 조준경(왼쪽)
            var sb = col - r * 0.13f + up * 0.02f;
            mb.BevelBox(sb, r, f, 0.035f, 0.05f, 0.07f, 0.012f, OliveDark, Olive);
            mb.Tube(sb + up * 0.06f, sb + up * 0.16f - f * 0.03f, 0.018f, 0.018f, 6, Iron, Iron, true);
            mb.Tube(sb + up * 0.16f - f * 0.03f, sb + up * 0.16f - f * 0.07f, 0.02f, 0.02f, 6, Iron, Glass, true);
            // 탄약: 열린 상자 둘과 세워 둔 포탄 몇 발
            AmmoCrate(p + r * 0.95f - f * 0.15f, r, f, 0.20f, 0.30f, 3, true);
            AmmoCrate(p + r * 0.98f - f * 0.82f, r, f, 0.20f, 0.30f, 3, true);
            for (int k = 0; k < 3; k++)
            {
                var sp = p - r * (0.62f + k * 0.10f) - f * (0.25f + (k & 1) * 0.08f) + up * 0.08f;
                Round(sp, up, 0.30f, 0.04f, OliveDark, Yellow, true);
            }
        }

        /// <summary>야포: 쇠테 두른 나무 바퀴(바큇살), 비스듬한 방패와 날개, 주퇴기 위 긴 포신과 포구 제퇴기, 갈라진 다리와 삽.</summary>
        void FieldGun(Vector3 p, Vector3 r, Vector3 f, Color32 cloth, bool detail)
        {
            var up = Vector3.up;
            if (!detail)
            {
                for (int s = -1; s <= 1; s += 2)
                {
                    var c = p + up * 0.72f + r * s * 1.0f;
                    mb.Tube(c - r * 0.07f, c + r * 0.07f, 0.72f, 0.72f, 14, Tyre, Tyre, true);
                    mb.Tube(p + up * 0.7f, p - f * 2.6f + r * s * 0.75f + up * 0.06f, 0.09f, 0.07f, 6, Olive, OliveDark, false);
                }
                mb.Box(p + up * 0.45f + f * 0.45f, r, f, 1.05f, 0.04f, 1.25f, Olive);
                mb.Tube(p + up * 1.05f - f * 0.6f, p + up * 1.25f + f * 3.2f, 0.15f, 0.10f, 10, Olive, OliveDark, true);
                return;
            }
            Color32 woodDark = Lin(0.30f, 0.22f, 0.13f), shieldEdge = Lin(0.20f, 0.22f, 0.13f);
            // 바퀴: 쇠 테 + 나무 테 + 바큇살 12개 + 굴대통
            for (int s = -1; s <= 1; s += 2)
            {
                var c = p + up * 0.72f + r * s * 1.02f;
                mb.WheelRim(c, r, 0.72f, 0.665f, 0.065f, 24, Metal, Iron);
                mb.WheelRim(c, r, 0.665f, 0.585f, 0.058f, 24, Wood, woodDark);
                for (int k = 0; k < 12; k++)
                {
                    float a = k * Mathf.PI / 6f + 0.13f;
                    var d = f * Mathf.Cos(a) + up * Mathf.Sin(a);
                    mb.Tube(c + d * 0.13f, c + d * 0.60f, 0.034f, 0.024f, 5, woodDark, Wood, false);
                }
                mb.Tube(c - r * s * 0.10f, c + r * s * 0.17f, 0.15f, 0.12f, 10, Olive, OliveDark, true);
                mb.Tube(c + r * s * 0.17f, c + r * s * 0.21f, 0.07f, 0.07f, 6, Steel, Metal, true);
                for (int k = 0; k < 6; k++)
                {
                    float a = k * Mathf.PI / 3f;
                    var d = f * Mathf.Cos(a) + up * Mathf.Sin(a);
                    mb.Box(c + r * s * 0.105f + d * 0.10f - up * 0.015f, r, f, 0.02f, 0.02f, 0.03f, Metal);
                }
            }
            mb.Tube(p + up * 0.72f - r * 0.95f, p + up * 0.72f + r * 0.95f, 0.07f, 0.07f, 8, OliveDark, OliveDark, false);
            // 포가(바퀴 사이 받침)
            mb.BevelBox(p + up * 0.55f - f * 0.15f, r, f, 0.34f, 0.55f, 0.42f, 0.06f, Olive, Olive);
            mb.BevelBox(p + up * 0.94f - f * 0.30f, r, f, 0.20f, 0.70f, 0.14f, 0.04f, OliveDark, Olive);
            // 갈라진 다리(상자형 단면) + 가로대 + 삽 + 손잡이
            Vector3 trailA = default, trailB = default;
            for (int s = -1; s <= 1; s += 2)
            {
                var a = p + up * 0.62f - f * 0.55f + r * s * 0.24f;
                var b = p + up * 0.14f - f * 2.85f + r * s * 0.95f;
                var dir = (b - a).normalized; var side = Vector3.Cross(up, dir).normalized; var upp = Vector3.Cross(dir, side);
                mb.Frustum(a, b, side, upp, 0.085f, 0.12f, 0.065f, 0.085f, Olive, OliveDark);
                // 삽: 뒤를 보고 땅에 박힌 판
                var sc = b - dir * 0.05f;
                mb.Slab(sc - side * 0.22f - up * 0.16f, sc + side * 0.22f - up * 0.16f, sc + side * 0.24f + up * 0.24f - dir * 0.06f, sc - side * 0.24f + up * 0.24f - dir * 0.06f, -dir, 0.035f, OliveDark, Iron);
                // 다리 끝 손잡이 고리
                var hp = Vector3.Lerp(a, b, 0.82f) + upp * 0.08f;
                mb.Tube(hp - dir * 0.12f, hp - dir * 0.12f + upp * 0.12f, 0.016f, 0.016f, 5, Steel, Steel, true);
                mb.Tube(hp + dir * 0.12f, hp + dir * 0.12f + upp * 0.12f, 0.016f, 0.016f, 5, Steel, Steel, true);
                mb.Tube(hp - dir * 0.12f + upp * 0.12f, hp + dir * 0.12f + upp * 0.12f, 0.016f, 0.016f, 5, Steel, Steel, true);
                if (s < 0) trailA = Vector3.Lerp(a, b, 0.42f); else trailB = Vector3.Lerp(a, b, 0.42f);
            }
            mb.Tube(trailA, trailB, 0.04f, 0.04f, 6, OliveDark, OliveDark, true);
            // 방패: 위가 살짝 뒤로 누운 판, 양 옆 날개, 굴대 아래 앞치마, 위 테두리 리벳
            Vector3 sc0 = p + f * 0.42f + up * 0.52f, sc1 = p + f * 0.30f + up * 1.62f;
            var sn = (f + up * 0.11f).normalized;
            mb.Slab(sc0 - r * 0.92f, sc0 + r * 0.92f, sc1 + r * 0.86f, sc1 - r * 0.86f, sn, 0.04f, Olive, shieldEdge);
            for (int s = -1; s <= 1; s += 2)
            {
                var w0 = sc0 + r * s * 0.92f; var w1 = sc1 + r * s * 0.86f;
                var o0 = w0 + r * s * 0.26f - f * 0.22f; var o1 = w1 + r * s * 0.22f - f * 0.24f - up * 0.10f;
                mb.Slab(w0, o0, o1, w1, (f + r * s * 0.9f).normalized, 0.035f, Olive, shieldEdge);
            }
            var ap = p + f * 0.46f;
            mb.Slab(ap + up * 0.12f - r * 0.62f, ap + up * 0.12f + r * 0.62f, ap + up * 0.52f + r * 0.70f, ap + up * 0.52f - r * 0.70f, f, 0.03f, Olive, shieldEdge);
            for (int k = 0; k < 11; k++)
            {
                var rp = Vector3.Lerp(sc1 - r * 0.80f, sc1 + r * 0.80f, k / 10f) + sn * 0.025f - up * 0.04f;
                mb.Box(rp, r, f, 0.014f, 0.01f, 0.025f, shieldEdge);
            }
            // 방패 위 팀 띠(멀리서도 편이 보이게)
            mb.Slab(sc1 - r * 0.40f - up * 0.10f + sn * 0.022f, sc1 + r * 0.40f - up * 0.10f + sn * 0.022f, sc1 + r * 0.40f - up * 0.26f + f * 0.016f + sn * 0.022f, sc1 - r * 0.40f - up * 0.26f + f * 0.016f + sn * 0.022f, sn, 0.006f, cloth, cloth);
            // 주퇴기(아래 굵은 통)와 포신
            var br = p + up * 1.20f - f * 0.95f;      // 포미
            var mz = p + up * 1.40f + f * 3.25f;      // 포구
            var bx = (mz - br).normalized;
            mb.Tube(br + bx * 0.25f - up * 0.17f, br + bx * 2.0f - up * 0.13f, 0.12f, 0.11f, 12, OliveDark, Olive, true);
            mb.Tube(br + bx * 1.95f - up * 0.13f, br + bx * 2.05f - up * 0.13f, 0.13f, 0.13f, 10, Steel, Steel, true);
            mb.Tube(br, br + bx * 1.3f, 0.135f, 0.125f, 14, Olive, Olive, true);
            mb.Tube(br + bx * 1.3f, mz - bx * 0.32f, 0.10f, 0.082f, 14, Olive, OliveDark, false);
            mb.Tube(br + bx * 1.28f, br + bx * 1.36f, 0.14f, 0.14f, 12, Steel, Steel, true);
            // 포구 제퇴기: 통 + 옆 구멍 두 줄
            mb.Tube(mz - bx * 0.32f, mz, 0.12f, 0.12f, 12, OliveDark, OliveDark, true);
            mb.Tube(mz - bx * 0.001f, mz + bx * 0.003f, 0.07f, 0.07f, 10, Hole, Hole, true);
            for (int s = -1; s <= 1; s += 2)
                for (int k = 0; k < 2; k++)
                    mb.Box(mz - bx * (0.08f + k * 0.12f) + r * s * 0.118f - up * 0.035f, r, bx, 0.006f, 0.04f, 0.07f, Hole);
            // 포미 덩어리와 손잡이
            mb.BevelBox(br - bx * 0.18f - up * 0.16f, r, bx, 0.17f, 0.17f, 0.32f, 0.04f, Steel, Metal);
            mb.Tube(br - bx * 0.22f + r * 0.17f + up * 0.06f, br - bx * 0.22f + r * 0.36f + up * 0.02f, 0.02f, 0.02f, 5, Metal, Metal, true);
            mb.Blob(br - bx * 0.22f + r * 0.38f + up * 0.02f, new Vector3(0.035f, 0.035f, 0.035f), 6, 3, new Color(0.45f, 0.45f, 0.47f), new Color(0.2f, 0.2f, 0.21f), 1, 0f);
            // 고저 핸들 바퀴와 조준경(왼쪽)
            var hw = p + up * 0.92f - f * 0.45f - r * 0.40f;
            mb.WheelRim(hw, r, 0.15f, 0.125f, 0.014f, 14, Steel, Metal);
            for (int k = 0; k < 4; k++) { float a = k * Mathf.PI / 2f; var d = f * Mathf.Cos(a) + up * Mathf.Sin(a); mb.Tube(hw, hw + d * 0.13f, 0.01f, 0.01f, 4, Metal, Metal, false); }
            mb.Tube(hw, hw + r * 0.18f, 0.025f, 0.025f, 6, Metal, Metal, true);
            var sg = p + up * 1.22f - f * 0.25f - r * 0.30f;
            mb.BevelBox(sg - up * 0.08f, r, f, 0.05f, 0.08f, 0.12f, 0.015f, OliveDark, Olive);
            mb.Tube(sg + up * 0.02f, sg + up * 0.10f - f * 0.18f, 0.03f, 0.03f, 8, Iron, Iron, true);
            mb.Tube(sg + up * 0.10f - f * 0.18f, sg + up * 0.10f - f * 0.22f, 0.034f, 0.034f, 8, Iron, Glass, true);
            // 탄약 상자(왼쪽 다리 옆)
            AmmoCrate(p - f * 1.8f - r * 1.55f, r, f, 0.24f, 0.42f, 3, false);
        }

        const int FlagNx = 14, FlagNy = 8;
        readonly Vector3[,] flagP = new Vector3[FlagNx + 1, FlagNy + 1], flagN = new Vector3[FlagNx + 1, FlagNy + 1]; readonly float[,] flagS = new float[FlagNx + 1, FlagNy + 1];

        /// <summary>
        /// 바람에 펄럭이는 천 깃발(앞뒤 두 면). top 은 깃대 쪽 위 모서리.
        /// 물결이 깃대에서 끝으로 흘러가고, 끝으로 갈수록 크게 접히며 아래로 처진다.
        /// 깃대 쪽에 짙은 띠, 가운데 밝은 가로띠(문장 띠), 접힌 골은 어둡게.
        /// tatter 가 크면 끝단이 찢어져 들쭉날쭉하다(중립·부서진 본부).
        /// </summary>
        void Flag(Vector3 top, float w, float h, Color32 col, float time, int seed, float tatter = 0f, bool emblem = true)
        {
            const int nx = FlagNx, ny = FlagNy;
            int fv = mb.Verts.Count;
            var right = Vector3.right; var fw = Vector3.forward; var up = Vector3.up;
            var P = flagP; var S = flagS;
            float sd = seed * 1.37f;
            for (int x = 0; x <= nx; x++)
            {
                float u = x / (float)nx, X = u * w;
                for (int y = 0; y <= ny; y++)
                {
                    float v = y / (float)ny;
                    // 두 물결을 겹친다: 긴 물결(흐름)과 짧은 물결(잔주름), 둘 다 끝으로 갈수록 커진다
                    float t1 = u * 5.2f - time * 5.5f + sd + v * 0.9f;
                    float t2 = u * 11f - time * 8.3f + sd * 2f - v * 1.7f;
                    float amp = u * (0.36f + 0.10f * Mathf.Sin(time * 1.3f + sd));
                    float wave = amp * Mathf.Sin(t1) + amp * 0.28f * Mathf.Sin(t2);
                    // 바람 방향(+x)으로 되밀려 들어오는 양: 깊이 접힌 곳은 천이 짧아 보인다
                    float pull = u * u * 0.10f * w * (0.5f + 0.5f * Mathf.Cos(t1));
                    float droop = u * u * 0.22f * h * (0.6f + 0.4f * Mathf.Sin(time * 0.7f + sd));
                    P[x, y] = top + right * (X - pull) - up * (v * h + droop * (0.4f + 0.6f * v)) + fw * wave;
                    // 접힘 그늘: 물결의 기울기가 볼록한 쪽은 밝게, 골은 어둡게
                    S[x, y] = 0.95f + 0.30f * Mathf.Cos(t1) * Mathf.Min(1f, u * 3f) + 0.08f * Mathf.Cos(t2);
                }
            }
            // 꼭짓점마다 둘레 점으로 천의 실제 휜 방향(앞면 법선)을 구한다: 접힌 골과 마루가 해를 다르게 받아 천이 부드럽게 굽어 보인다
            var N = flagN;
            for (int x = 0; x <= nx; x++)
                for (int y = 0; y <= ny; y++)
                {
                    Vector3 du = P[Mathf.Min(x + 1, nx), y] - P[Mathf.Max(x - 1, 0), y];
                    Vector3 dv = P[x, Mathf.Min(y + 1, ny)] - P[x, Mathf.Max(y - 1, 0)];
                    Vector3 nn = Vector3.Cross(dv, du);
                    if (nn.z > 0) nn = -nn;
                    N[x, y] = nn.sqrMagnitude > 1e-8f ? nn.normalized : Vector3.back;
                }
            Color32 hoist = Mul(col, 0.70f), band = Color32.Lerp(col, new Color32(240, 236, 220, 255), 0.72f), seam = Mul(col, 0.78f);
            for (int x = 0; x < nx; x++)
            {
                // 찢어진 끝: 행마다 길이가 다르다
                for (int y = 0; y < ny; y++)
                {
                    if (tatter > 0f)
                    {
                        float hsh = Mathf.Repeat(Mathf.Sin((y + 1) * 12.9898f + seed * 78.233f) * 43758.55f, 1f);
                        if (x >= nx - Mathf.RoundToInt(tatter * nx * (0.15f + 0.85f * hsh))) continue;
                    }
                    Color32 c = col;
                    if (x == 0) c = hoist;                                  // 깃대에 감는 통(두 겹 천)
                    else if (emblem && (y == 3 || y == 4) && x >= 2) c = band;  // 가운데 밝은 띠
                    else if (emblem && (y == 2 || y == 5) && x >= 2) c = seam;  // 띠 테두리
                    else if (y == ny - 1 || y == 0) c = seam;               // 위아래 단 바느질
                    Vector3 a = P[x, y], b = P[x + 1, y], cc = P[x, y + 1], d = P[x + 1, y + 1];
                    // 천은 얇아 빛이 비친다: 법선을 위로 조금만 기울여(예전 0.45 대 1 → 이제 1 대 1.6, 꼭짓점마다 따로) 접힌 결이 살아 있게 한다
                    Vector3 fa = (N[x, y] + up * 1.6f).normalized, fb = (N[x + 1, y] + up * 1.6f).normalized, fc = (N[x, y + 1] + up * 1.6f).normalized, fd = (N[x + 1, y + 1] + up * 1.6f).normalized;
                    Vector3 ba = (-N[x, y] + up * 1.6f).normalized, bb = (-N[x + 1, y] + up * 1.6f).normalized, bc = (-N[x, y + 1] + up * 1.6f).normalized, bd = (-N[x + 1, y + 1] + up * 1.6f).normalized;
                    Color32 ka = Mul(c, S[x, y]), kb = Mul(c, S[x + 1, y]), kc = Mul(c, S[x, y + 1]), kd = Mul(c, S[x + 1, y + 1]);
                    mb.Tri(a, b, cc, fa, fb, fc, ka, kb, kc);
                    mb.Tri(b, d, cc, fb, fd, fc, kb, kd, kc);
                    mb.Tri(a, cc, b, ba, bc, bb, ka, kc, kb);
                    mb.Tri(b, cc, d, bb, bc, bd, kb, kc, kd);
                }
            }
            // 천막 천처럼 굵은 올·바랜 얼룩·빗물 자국이 비친다(땅은 한참 아래라 흙 튐은 없다)
            TagCloth(fv, top.y - 30f, 1f);
        }

        static readonly Color32 Concrete = Lin(0.50f, 0.49f, 0.46f), ConcreteTop = Lin(0.58f, 0.57f, 0.53f), PoleSteel = Lin(0.34f, 0.35f, 0.37f), FinialBrass = Lin(0.80f, 0.64f, 0.28f), Rope = Lin(0.62f, 0.56f, 0.42f);

        /// <summary>
        /// 깃대 한 벌: 두 단 콘크리트 받침과 둘레 돌, 가늘어지는 강철 깃대(이음 고리), 꼭대기 황동 공과 창끝,
        /// 깃발 끈과 감는 고리, 세 방향 버팀줄과 말뚝.
        /// </summary>
        void FlagPole(Vector3 p, float poleH, int seed, bool detail)
        {
            var up = Vector3.up;
            if (detail)
            {
                // 받침: 마름돌을 쌓은 두 단(셰이더가 돌 줄눈·돌마다 다른 빛·빗물 얼룩·밑동 이끼를 그린다)
                int sv0 = mb.Verts.Count;
                mb.BevelBox(p - up * 0.15f, Vector3.right, Vector3.forward, 1.25f, 1.25f, 0.45f, 0.08f, Concrete, ConcreteTop);
                mb.BevelBox(p + up * 0.30f, Vector3.right, Vector3.forward, 0.62f, 0.62f, 0.38f, 0.06f, Concrete, ConcreteTop);
                // 윗단 머릿돌: 조금 내민 얇은 갓돌
                mb.BevelBox(p + up * 0.52f, Vector3.right, Vector3.forward, 0.70f, 0.70f, 0.08f, 0.03f, ConcreteTop, ConcreteTop);
                TagStone(sv0, p.y, 0f);
                int sv1 = mb.Verts.Count;
                // 받침 둘레의 돌(흰 칠이 벗겨진 경계석)
                for (int k = 0; k < 10; k++)
                {
                    float a = k / 10f * Mathf.PI * 2f + seed * 0.3f;
                    var q = p + new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)) * 2.3f;
                    q.y = terrain.HeightAt(new Vec2(q.x, q.z));
                    float t = 0.78f + 0.22f * Mathf.Repeat(k * 0.618f + seed * 0.1f, 1f);
                    // 반쯤 땅에 묻힌 둥근 돌에 회칠: 크기와 눕힌 정도가 돌마다 조금씩 다르다
                    float sz = 0.85f + 0.3f * Mathf.Repeat(k * 0.381f + seed * 0.07f, 1f);
                    mb.Blob(q + up * 0.03f, new Vector3(0.36f, 0.22f, 0.28f) * sz, 9, 5, new Color(0.55f * t, 0.54f * t, 0.50f * t), new Color(0.30f, 0.29f, 0.26f), seed * 13 + k, 0.22f);
                }
                TagStone(sv1, p.y, 2f);
            }
            // 깃대: 아래가 굵고 위가 가늘다. 이음매마다 고리.
            Vector3 b0 = p + up * (detail ? 0.68f : 0f), b1 = p + up * poleH;
            mb.Tube(b0, b1, detail ? 0.14f : 0.16f, 0.07f, 8, PoleSteel, Lin(0.55f, 0.56f, 0.58f), false);
            if (detail)
                for (float y = 2.6f; y < poleH - 1f; y += 2.8f)
                {
                    float r = Mathf.Lerp(0.14f, 0.07f, (y - 0.68f) / (poleH - 0.68f)) + 0.03f;
                    mb.Tube(p + up * y, p + up * (y + 0.12f), r, r, 8, Lin(0.24f, 0.24f, 0.26f), Lin(0.24f, 0.24f, 0.26f), true);
                }
            // 꼭대기: 황동 공과 짧은 창끝
            mb.Blob(b1 + up * 0.14f, new Vector3(0.22f, 0.20f, 0.22f), 8, 4, new Color(0.95f, 0.80f, 0.40f), new Color(0.45f, 0.34f, 0.12f), seed, 0f);
            mb.ConeSmooth(b1 + up * 0.30f, 0.07f, 0.45f, 6, FinialBrass, Lin(0.95f, 0.85f, 0.55f), 0f);
            if (!detail) return;
            // 깃발 끈: 꼭대기 도르래에서 아래 감는 고리까지
            Vector3 cleat = p + up * 1.35f + Vector3.right * 0.17f;
            mb.Tube(b1 - up * 0.1f + Vector3.right * 0.09f, cleat + up * 0.08f, 0.012f, 0.012f, 3, Rope, Rope, false);
            mb.Box(cleat, Vector3.right, Vector3.forward, 0.05f, 0.03f, 0.16f, Lin(0.20f, 0.20f, 0.21f));
            // 버팀줄 세 개와 말뚝
            for (int k = 0; k < 3; k++)
            {
                float a = (k / 3f + 0.08f) * Mathf.PI * 2f + seed * 0.21f;
                var d = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                var g = p + d * (poleH * 0.42f);
                g.y = terrain.HeightAt(new Vec2(g.x, g.z));
                mb.Tube(p + up * (poleH * 0.62f), g + up * 0.25f, 0.014f, 0.014f, 3, Lin(0.30f, 0.30f, 0.30f), Lin(0.30f, 0.30f, 0.30f), false);
                mb.Tube(g - up * 0.05f, g + up * 0.32f, 0.045f, 0.035f, 4, Wood, Mul(Wood, 1.2f), true);
            }
        }

        /// <summary>
        /// 점령 구역 경계: 반지름 R 둘레에 말뚝을 박고 위에 진영 색 천 조각을 묶었다.
        /// 물·건물 칸에는 박지 않는다. 멀리서도 구역이 어디까지인지 읽힌다.
        /// </summary>
        void CaptureRing(Vector3 p, float R, Color32 col, float time, int seed)
        {
            var T = sim.Terrain; var up = Vector3.up;
            int n = Mathf.Max(16, Mathf.RoundToInt(R * Mathf.PI * 2f / 4.6f));
            Color32 tape = Color32.Lerp(col, new Color32(230, 226, 210, 255), 0.10f), white = Lin(0.82f, 0.80f, 0.74f);
            for (int k = 0; k < n; k++)
            {
                float a = (k + 0.5f) / n * Mathf.PI * 2f + seed * 0.05f;
                var q = p + new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)) * R;
                int cx = T.CellX(q.x), cy = T.CellY(q.z);
                var m = (Mat)T.Material[cy * T.W + cx];
                if (m == Mat.Deep || m == Mat.Shallow || m == Mat.Building || m == Mat.Bridge || m == Mat.Road) continue;
                q.y = terrain.HeightAt(new Vec2(q.x, q.z));
                float tilt = (Mathf.Repeat(k * 0.733f + seed, 1f) - 0.5f) * 0.22f;
                var topP = q + new Vector3(tilt, 1.45f, tilt * 0.6f);
                var mid = Vector3.Lerp(q, topP, 0.62f);
                // 말뚝: 아래는 흙 묻은 나무, 위 1/3 은 흰 칠, 맨 위에 진영 색 띠
                mb.Tube(q - up * 0.1f, mid, 0.09f, 0.085f, 5, Mul(Wood, 0.7f), Wood, false);
                mb.Tube(mid, topP - up * 0.18f, 0.085f, 0.08f, 5, white, white, false);
                mb.Tube(topP - up * 0.18f, topP, 0.08f, 0.078f, 5, tape, tape, true);
                // 묶은 천 조각: 바람에 흔들리는 삼각기
                float sw = Mathf.Sin(time * 4.3f + k * 1.7f) * 0.18f;
                var t0 = topP - up * 0.02f; var t1 = topP - up * 0.48f; var tip = topP - up * 0.25f + new Vector3(0.95f, -0.08f, sw);
                Vector3 nb = (Vector3.back + up).normalized, nf = (Vector3.forward + up).normalized;
                mb.Tri(t0, tip, t1, nb, nb, nb, tape, Mul(tape, 0.8f), tape);
                mb.Tri(t0, t1, tip, nf, nf, nf, tape, tape, Mul(tape, 0.8f));
            }
        }

        static readonly Color32 BarrelRust = Lin(0.36f, 0.20f, 0.11f), BarrelGreen = Lin(0.22f, 0.27f, 0.16f);

        /// <summary>쇠 드럼통. 위아래 테와 뚜껑. tipped 면 옆으로 누워 있다.</summary>
        void Barrel(Vector3 g, float yaw, bool tipped, Color32 body)
        {
            // 진짜 드럼통(CC0 모델)이 있으면 그것으로. 국방색 칠과 녹슨 칠 두 가지.
            if (Props != null && Props.BarrelReady) { Props.Barrel(g, yaw, tipped, body.g > body.r); return; }
            var up = Vector3.up; var d = new Vector3(Mathf.Cos(yaw), 0, Mathf.Sin(yaw));
            Vector3 a = tipped ? g + up * 0.30f - d * 0.45f : g, b = tipped ? g + up * 0.30f + d * 0.45f : g + up * 0.9f;
            var ax = (b - a).normalized;
            mb.Tube(a, b, 0.30f, 0.30f, 10, Mul(body, 0.85f), body, true);
            mb.Tube(a + ax * 0.28f, a + ax * 0.34f, 0.315f, 0.315f, 10, Mul(body, 0.7f), Mul(body, 0.7f), false);
            mb.Tube(b - ax * 0.34f, b - ax * 0.28f, 0.315f, 0.315f, 10, Mul(body, 0.7f), Mul(body, 0.7f), false);
            mb.Tube(b - ax * 0.01f, b + ax * 0.015f, 0.27f, 0.27f, 10, Mul(body, 1.15f), Mul(body, 1.15f), true);
        }

        /// <summary>
        /// 아무도 차지하지 않은 거점: 버려진 검문소. 무너진 모래주머니 몇 개, 드럼통, 쓰러진 바리케이드 기둥,
        /// 방향 표지판.
        /// </summary>
        void AbandonedPost(Vector3 p, int seed)
        {
            var up = Vector3.up;
            float h(float x, float z) => terrain.HeightAt(new Vec2(x, z));
            float r(int k) => Mathf.Repeat(Mathf.Sin(k * 12.9898f + seed * 4.1f) * 43758.55f, 1f);
            // 흩어진 모래주머니(한 단, 군데군데 빠짐)
            for (int k = 0; k < 9; k++)
            {
                if (r(k) < 0.3f) continue;
                float a = 0.6f + k * 0.16f + seed * 0.4f;
                var q = p + new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)) * 6.5f;
                var dd = new Vector3(-Mathf.Sin(a), 0, Mathf.Cos(a));
                var tw = Quaternion.AngleAxis((r(k + 50) - 0.5f) * 50f, Vector3.up) * dd;   // 흐트러져 비뚤게 놓였다
                Bag(new Vector3(q.x, h(q.x, q.z) - 0.02f, q.z), tw, 0.66f, 0.30f, seed + k * 7);
            }
            // 드럼통 셋(하나는 누움)
            var bq = p + new Vector3(-4.2f, 0, -3.0f);
            Barrel(new Vector3(bq.x, h(bq.x, bq.z), bq.z), 0.3f, false, BarrelRust);
            Barrel(new Vector3(bq.x + 0.68f, h(bq.x + 0.68f, bq.z + 0.2f), bq.z + 0.2f), 0f, false, BarrelGreen);
            Barrel(new Vector3(bq.x + 0.5f, h(bq.x + 0.5f, bq.z - 1.0f), bq.z - 1.0f), 0.9f + seed, true, BarrelRust);
            // 쓰러진 바리케이드: 줄무늬 칠한 가로대
            var s0 = p + new Vector3(3.6f, 0, -4.0f);
            float g0 = h(s0.x, s0.z);
            mb.Tube(new Vector3(s0.x, g0, s0.z), new Vector3(s0.x, g0 + 1.0f, s0.z), 0.07f, 0.06f, 5, Wood, Wood, true);
            for (int k = 0; k < 6; k++)
            {
                var c0 = new Vector3(s0.x + 0.1f + k * 0.55f, g0 + 0.14f + k * 0.02f, s0.z - 0.25f - k * 0.18f);
                var c1 = new Vector3(s0.x + 0.1f + (k + 1) * 0.55f, g0 + 0.14f + (k + 1) * 0.02f, s0.z - 0.25f - (k + 1) * 0.18f);
                var stripe = (k & 1) == 0 ? Lin(0.78f, 0.76f, 0.70f) : Lin(0.55f, 0.12f, 0.08f);
                mb.Tube(c0, c1, 0.075f, 0.075f, 6, stripe, stripe, k == 0 || k == 5);
            }
            // 표지판: 기둥 하나에 화살표 판 둘
            var sg = p + new Vector3(-2.2f, 0, 3.4f); float gs = h(sg.x, sg.z);
            mb.Tube(new Vector3(sg.x, gs, sg.z), new Vector3(sg.x, gs + 2.2f, sg.z), 0.06f, 0.05f, 5, Wood, Wood, true);
            mb.Box(new Vector3(sg.x + 0.55f, gs + 1.75f, sg.z), Vector3.right, Vector3.forward, 0.55f, 0.03f, 0.26f, Lin(0.70f, 0.66f, 0.55f));
            var dr = new Vector3(Mathf.Cos(2.4f), 0, Mathf.Sin(2.4f)); var dl = Vector3.Cross(up, dr);
            mb.Box(new Vector3(sg.x, gs + 1.35f, sg.z) + dr * 0.5f, dr, dl, 0.5f, 0.03f, 0.24f, Lin(0.58f, 0.52f, 0.40f));
        }

        static readonly Color32 TentCloth = Lin(0.48f, 0.47f, 0.35f);

        /// <summary>A자 천막. 용마루가 남북으로 놓여 한쪽 지붕은 해를 받고 한쪽은 그늘진다.</summary>
        void Tent(Vector3 c, float L, float w, float h)
        {
            var up = Vector3.up;
            int tv = mb.Verts.Count;
            // 비바람에 바랜 국방색 천: 위는 햇볕에 바래 잿빛이 돌고 아래는 흙물이 들었다
            Color top = new Color(0.52f, 0.51f, 0.39f), low = new Color(0.34f, 0.33f, 0.23f);
            // 옆면 두 장: 기둥 사이 천이 안으로 처지고, 용마루 양 끝에서 아래 가운데로 당김 주름이 비스듬히 진다.
            // 위는 햇빛에 바래 밝고 아래는 흙물이 들었으며, 용마루에서 빗물 자국이 세로로 흘러내렸다.
            const int nu = 12, nv = 5;
            for (int side = -1; side <= 1; side += 2)
            {
                Vector3 outN = new Vector3(side * h, w, 0).normalized;
                float seed = c.x * 0.37f + c.z * 0.71f + side * 3.3f;
                // 천 위 한 점(u: 용마루 방향 0..1, v: 용마루 0 → 땅 1)
                Vector3 S(float u, float v)
                {
                    var q = c + new Vector3(side * w * v, h * (1f - v), -L + 2f * L * u);
                    float sag = Mathf.Sin(Mathf.PI * u) * Mathf.Sin(Mathf.PI * Mathf.Min(1f, v * 1.15f)) * 0.22f;
                    // 당김 주름: 양 끝 기둥 꼭대기에서 아래 가운데로 비스듬한 골. 끝과 땅 가까이서 잦아든다
                    float diag = u - 0.5f, along = Mathf.Abs(diag) * 2f;
                    float fold = Mathf.Sin((along - v * 0.55f) * 15f + seed) * 0.065f * Mathf.Sin(Mathf.PI * v) * (0.35f + 0.65f * along);
                    return q - outN * (sag + fold) + new Vector3(side * 0.08f * Mathf.Max(0f, v - 0.8f) * 5f, 0, 0);
                }
                Vector3 Nrm(float u, float v)
                {
                    const float e = 0.02f;
                    var du = S(Mathf.Min(1f, u + e), v) - S(Mathf.Max(0f, u - e), v);
                    var dv = S(u, Mathf.Min(1f, v + e)) - S(u, Mathf.Max(0f, v - e));
                    var n = Vector3.Cross(du, dv).normalized; if (Vector3.Dot(n, outN) < 0) n = -n;
                    return (n * 0.85f + outN * 0.15f).normalized;
                }
                Color32 Cv(float u, float v)
                {
                    // 바랜 정도: 위 밝게, 아래 흙물. 큰 얼룩과 세로 빗물 자국
                    var k = Color.Lerp(top, low, Mathf.SmoothStep(0f, 1f, v) * v);
                    float blot = Mathf.Sin(u * 7.3f + seed * 1.7f) * Mathf.Sin(v * 5.1f + seed) * 0.5f + 0.5f;
                    float streak = Mathf.Pow(Mathf.Abs(Mathf.Sin(u * 23f + seed * 2.3f)), 6f) * (0.4f + 0.6f * v);
                    k *= 0.93f + 0.10f * blot - 0.14f * streak;
                    // 주름 골은 살짝 어둡다(먼지가 앉고 그늘진다)
                    float diag = Mathf.Abs(u - 0.5f) * 2f;
                    float fold = Mathf.Sin((diag - v * 0.55f) * 15f + seed) * Mathf.Sin(Mathf.PI * v);
                    k *= 1f - 0.08f * Mathf.Max(0f, fold);
                    k.a = 1f;
                    return k.linear;
                }
                for (int i = 0; i < nu; i++)
                    for (int j = 0; j < nv; j++)
                    {
                        float u0 = i / (float)nu, u1 = (i + 1) / (float)nu, v0 = j / (float)nv, v1 = (j + 1) / (float)nv;
                        Vector3 a0 = S(u0, v0), a1 = S(u1, v0), a2 = S(u1, v1), a3 = S(u0, v1);
                        Vector3 n0 = Nrm(u0, v0), n1 = Nrm(u1, v0), n2 = Nrm(u1, v1), n3 = Nrm(u0, v1);
                        Color32 c0 = Cv(u0, v0), c1 = Cv(u1, v0), c2 = Cv(u1, v1), c3 = Cv(u0, v1);
                        if (Vector3.Dot(Vector3.Cross(a1 - a0, a2 - a0), outN) > 0)
                        { mb.Tri(a0, a1, a2, n0, n1, n2, c0, c1, c2); mb.Tri(a0, a2, a3, n0, n2, n3, c0, c2, c3); }
                        else
                        { mb.Tri(a0, a2, a1, n0, n2, n1, c0, c2, c1); mb.Tri(a0, a3, a2, n0, n3, n2, c0, c3, c2); }
                    }
                // 천 폭 이음매: 용마루에서 땅까지 세로로 박은 솔기 두 줄(겹친 천이라 살짝 도톰하고 짙다)
                for (int sm = 1; sm <= 2; sm++)
                {
                    float su = sm / 3f;
                    for (int j = 0; j < nv; j++)
                    {
                        float v0 = j / (float)nv, v1 = (j + 1) / (float)nv;
                        Vector3 b0 = S(su, v0) + outN * 0.02f, b1 = S(su, v1) + outN * 0.02f;
                        var along = Vector3.Cross(outN, (b1 - b0).normalized) * 0.045f;
                        mb.QuadOut(b0 - along, b0 + along, b1 + along, b1 - along, Nrm(su, (v0 + v1) * 0.5f), Lin(0.40f, 0.39f, 0.28f));
                    }
                }
                // 아랫단 흙받이 천(짙은 띠)
                mb.QuadOut(c + new Vector3(side * w * 0.97f, 0.02f, -L), c + new Vector3(side * w * 0.97f, 0.02f, L), c + new Vector3(side * w * 0.86f, h * 0.11f, L), c + new Vector3(side * w * 0.86f, h * 0.11f, -L), new Vector3(side, 0.5f, 0), Lin(0.26f, 0.25f, 0.17f));
            }
            Vector3 r0 = c + new Vector3(0, h, -L), r1 = c + new Vector3(0, h, L);
            // 뒷면 삼각형
            mb.TriOut(c + new Vector3(-w, 0, L), c + new Vector3(w, 0, L), r1, Vector3.forward, Lin(0.42f, 0.42f, 0.29f));
            // 앞면(카메라 쪽): 가운데가 열린 문, 양쪽 문자락은 걷어 묶었다. 안은 어둡고 바닥에 깔개.
            mb.TriOut(c + new Vector3(-w * 0.62f, 0, -L + 0.25f), c + new Vector3(w * 0.62f, 0, -L + 0.25f), c + new Vector3(0, h * 0.62f, -L + 0.25f), Vector3.back, Lin(0.035f, 0.035f, 0.03f));
            mb.Box(c + new Vector3(0, 0.01f, -L + 0.9f), Vector3.right, Vector3.forward, w * 0.55f, 0.7f, 0.04f, Lin(0.22f, 0.18f, 0.12f));
            for (int side = -1; side <= 1; side += 2)
            {
                mb.TriOut(c + new Vector3(side * w, 0, -L), c + new Vector3(side * w * 0.55f, 0, -L), r0, Vector3.back, Lin(0.47f, 0.46f, 0.32f));
                mb.TriOut(c + new Vector3(side * w * 0.55f, 0, -L), c + new Vector3(side * w * 0.14f, h * 0.62f, -L - 0.01f), r0, Vector3.back, Lin(0.47f, 0.46f, 0.32f));
                // 걷어 올린 문자락: 둘둘 만 천 뭉치와 묶은 끈
                var roll0 = c + new Vector3(side * w * 0.20f, h * 0.70f, -L - 0.06f); var roll1 = c + new Vector3(side * w * 0.62f, h * 0.30f, -L - 0.06f);
                mb.Tube(roll0, roll1, 0.10f, 0.12f, 6, Lin(0.50f, 0.49f, 0.35f), Lin(0.44f, 0.43f, 0.30f), true);
            }
            // 기운 천 조각: 옆면에 덧댄 짙은 헝겊 두어 장
            for (int side = -1; side <= 1; side += 2)
            {
                float pu = side < 0 ? 0.30f : -0.45f, pv = side < 0 ? 0.42f : 0.58f, ps = side < 0 ? 0.42f : 0.32f;
                var pn = new Vector3(side * h, w, 0).normalized;
                Vector3 P(float du, float dv)
                {
                    float v = pv + dv, uu = (pu + du + 1f) * 0.5f;
                    float sg = Mathf.Sin(Mathf.PI * uu) * Mathf.Sin(Mathf.PI * Mathf.Min(1f, v * 1.15f)) * 0.22f;
                    return c + new Vector3(side * w * v, h * (1f - v), L * (pu + du)) - pn * (sg - 0.06f);
                }
                mb.QuadOut(P(-ps * 0.5f, -0.10f), P(ps * 0.5f, -0.10f), P(ps * 0.5f, 0.10f), P(-ps * 0.5f, 0.10f), pn, Lin(0.40f, 0.39f, 0.27f));
            }
            TagCloth(tv, c.y, 1f);
            // 천막 밑 땅 그늘: 긴 몸을 따라 부드러운 그늘 셋(가장자리가 천막 밖으로 조금 나와 땅에 붙어 보인다)
            for (int k = -1; k <= 1; k++) Contacts.Add(new Vector4(c.x, c.y, c.z + k * L * 0.62f, w * 1.22f));
            // 용마루 장대와 양 끝 기둥(기둥은 천 위로 솟는다)
            mb.Tube(r0 + up * 0.04f - Vector3.forward * 0.1f, r1 + up * 0.04f + Vector3.forward * 0.1f, 0.045f, 0.045f, 5, Mul(Wood, 0.9f), Mul(Wood, 0.9f), true);
            mb.Tube(r0 - up * h, r0 + up * 0.28f, 0.05f, 0.05f, 5, Wood, Wood, true);
            mb.Tube(r1 - up * h, r1 + up * 0.28f, 0.05f, 0.05f, 5, Wood, Wood, true);
            // 줄과 말뚝: 양 끝에서 비스듬히, 옆면 가운데에서 하나씩
            for (int s = -1; s <= 1; s += 2)
            {
                mb.Tube(r0 + up * 0.2f, r0 - up * h + new Vector3(s * 0.7f, 0.05f, -1.4f), 0.015f, 0.015f, 3, Rope, Rope, false);
                mb.Tube(r1 + up * 0.2f, r1 - up * h + new Vector3(s * 0.7f, 0.05f, 1.4f), 0.015f, 0.015f, 3, Rope, Rope, false);
                var mid = c + new Vector3(s * w * 0.5f, h * 0.5f, 0); var stake = c + new Vector3(s * (w + 1.1f), 0.05f, 0);
                mb.Tube(mid, stake, 0.014f, 0.014f, 3, Rope, Rope, false);
                mb.Tube(stake - up * 0.05f, stake + up * 0.22f, 0.035f, 0.03f, 4, Wood, Wood, true);
            }
        }

        /// <summary>보급 상자 한 개: 판자 몸통, 모서리 덧대, 두 줄 쇠띠, 뚜껑, 앞면 흰 표식.</summary>
        void SupplyCrate(Vector3 g, float yaw, float s, Color32 body, int seed)
        {
            var r = new Vector3(Mathf.Cos(yaw), 0, Mathf.Sin(yaw)); var f = new Vector3(-r.z, 0, r.x); var up = Vector3.up;
            float hw = 0.48f * s, hh = 0.82f * s;
            float t = 0.88f + 0.2f * Mathf.Repeat(seed * 0.618f, 1f);
            var b = Mul(body, t);
            mb.BevelBox(g, r, f, hw, hw, hh, 0.035f * s, b, Mul(b, 1.18f));
            var dk = Mul(b, 0.62f);
            for (int i = -1; i <= 1; i += 2)
                for (int j = -1; j <= 1; j += 2)
                    mb.Box(g + r * (i * (hw - 0.03f * s)) + f * (j * (hw - 0.03f * s)), r, f, 0.05f * s, 0.05f * s, hh, dk);
            for (int k = 0; k < 2; k++)
                mb.Box(g + up * (hh * (k == 0 ? 0.18f : 0.72f)), r, f, hw + 0.012f, hw + 0.012f, 0.05f * s, Lin(0.18f, 0.18f, 0.19f));
            // 앞면(카메라 쪽 -z 에 가까운 면) 흰 표식
            var fr = Mathf.Abs(f.z) > Mathf.Abs(r.z) ? (f.z < 0 ? f : -f) : (r.z < 0 ? r : -r);
            var side = Vector3.Cross(up, fr);
            mb.Box(g + fr * (hw + 0.005f) + up * hh * 0.36f, side, fr, 0.22f * s, 0.006f, 0.18f * s, Lin(0.80f, 0.78f, 0.70f));
            mb.Box(g + fr * (hw + 0.011f) + up * hh * 0.40f, side, fr, 0.15f * s, 0.006f, 0.05f * s, Lin(0.10f, 0.10f, 0.09f));
        }

        /// <summary>나무 팔레트: 깔판 다섯 장과 받침목 셋.</summary>
        void Pallet(Vector3 g, float half)
        {
            var dk = Mul(Wood, 0.75f);
            for (int k = -1; k <= 1; k++) mb.Box(g + new Vector3(k * (half - 0.08f), 0, 0), Vector3.right, Vector3.forward, 0.06f, half, 0.10f, dk);
            for (int k = 0; k < 5; k++) mb.Box(g + new Vector3(0, 0.10f, -half + 0.1f + k * (2f * half - 0.2f) / 4f), Vector3.right, Vector3.forward, half, 0.08f, 0.035f, Mul(Wood, 1.05f + 0.05f * (k & 1)));
        }

        /// <summary>
        /// 자리 잡은 포 둘레의 진지. 박격포: 뒤쪽(사수가 서는 쪽)만 터 둔 모래주머니 고리 두 단과
        /// 뚜껑 연 포탄 상자. 야포: 앞쪽을 막는 낮은 모래주머니 반원과 포미 뒤에 흩어진 빈 탄피.
        /// </summary>
        void GunPit(bool field, Vector3 p, Vector3 r, Vector3 f, int seed)
        {
            var up = Vector3.up;
            float R = field ? 3.0f : 1.45f, span = field ? 1.25f : 5.0f;
            float face = Mathf.Atan2(f.z, f.x);
            int n = Mathf.RoundToInt(span * R / 0.68f);
            for (int layer = 0; layer < 2; layer++)
                for (int k = 0; k < n; k++)
                {
                    float hsh = Hn(seed * 0.37f + k, layer * 3.3f + 1.1f);
                    if (layer == 1 && hsh < 0.18f) continue;
                    float a = face - span * 0.5f + (k + 0.5f + layer * 0.5f) / n * span;
                    if (layer == 1 && (k + 0.5f + layer * 0.5f) / n > 0.98f) continue;
                    var dir = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)); var tan = new Vector3(-dir.z, 0, dir.x);
                    var q = p + dir * (R - layer * 0.07f);
                    float gy = terrain.HeightAt(new Vec2(q.x, q.z));
                    Color bc = BagColor(hsh, Hn(seed * 0.53f + k, layer * 5.1f + 2.7f), layer);
                    int bv = mb.Verts.Count;
                    mb.Sack(new Vector3(q.x, gy + 0.11f + layer * 0.21f, q.z), tan, dir, 0.36f, 0.23f, 0.23f, bc * 0.62f, bc * 1.05f, (int)(hsh * 9973f) + k * 17 + layer * 131);
                    TagCloth(bv, gy, 0f, tan);
                }
            if (!field)
            {
                // 뚜껑 연 포탄 상자: 나무 상자 안에 꼬리 날개 달린 포탄 넷이 누워 있다
                var c = p + r * 0.95f - f * 0.35f;
                float gy = terrain.HeightAt(new Vec2(c.x, c.z));
                c.y = gy;
                mb.BevelBox(c, r, f, 0.22f, 0.32f, 0.20f, 0.02f, Crate, Mul(Crate, 1.1f));
                mb.Box(c + r * 0.25f, r, f, 0.012f, 0.32f, 0.36f, Mul(Crate, 0.8f));   // 세워 둔 뚜껑
                for (int k = 0; k < 4; k++)
                {
                    var sc = c + up * 0.19f + r * (-0.15f + k * 0.10f);
                    mb.Tube(sc - f * 0.25f, sc + f * 0.12f, 0.042f, 0.042f, 8, Olive, Olive, true);
                    mb.Tube(sc + f * 0.12f, sc + f * 0.25f, 0.042f, 0.012f, 8, Olive, Mul(Olive, 1.2f), true);
                    mb.Tube(sc - f * 0.30f, sc - f * 0.25f, 0.03f, 0.03f, 6, Brass, Brass, true);
                }
            }
            else
            {
                // 포미 뒤에 흩어진 빈 탄피
                for (int k = 0; k < 7; k++)
                {
                    float h1 = Hn(seed + k * 1.3f, 9.1f), h2 = Hn(seed + k * 2.7f, 4.4f);
                    float a = h1 * 6.283f;
                    var dd = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                    var c = p - f * (1.4f + h2 * 1.2f) + r * ((h1 - 0.5f) * 2.4f);
                    c.y = terrain.HeightAt(new Vec2(c.x, c.z)) + 0.06f;
                    mb.Tube(c - dd * 0.20f, c + dd * 0.20f, 0.06f, 0.055f, 8, Brass, Mul(Brass, 0.75f), true);
                }
            }
        }

        /// <summary>
        /// 모래주머니를 벽돌처럼 엇갈려 세 단 쌓은 반원. 주머니마다 둥글린 상자를 둘레 방향으로 눕히고,
        /// 색과 높이를 조금씩 흩는다. 맨 윗단은 군데군데 비어 있다.
        /// </summary>
        void SandbagArc(Vector3 p, float baseAng, float radius, int seed)
        {
            const float span = 1.9f, bagL = 0.62f;
            int n = Mathf.RoundToInt(span * radius / bagL);
            // 단마다 줄 수: 아래 두 줄, 가운데 두 줄(조금 안쪽으로), 맨 위 한 줄 → 사다리꼴 단면
            float[][] rows = { new[] { -0.30f, 0.30f }, new[] { -0.20f, 0.24f }, new[] { 0.02f } };
            for (int layer = 0; layer < 3; layer++)
                foreach (float off in rows[layer])
                for (int k = 0; k < n; k++)
                {
                    float hsh = Mathf.Repeat(Mathf.Sin(k * 12.9898f + layer * 78.233f + off * 31.7f + seed) * 43758.55f, 1f);
                    if (layer == 2 && hsh < 0.3f) continue;
                    float a = baseAng - span * 0.5f + (k + 0.5f + ((layer + (off > 0 ? 1 : 0)) & 1) * 0.5f) / n * span;
                    var d = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)); var tng = new Vector3(-d.z, 0, d.x);
                    float rr = radius + off;
                    var q = p + d * rr;
                    float gy = terrain.HeightAt(new Vec2(q.x, q.z));
                    float h2 = Mathf.Repeat(hsh * 7.31f + layer * 0.37f, 1f);
                    Color bc = BagColor(hsh, h2, layer);
                    // 자루마다 조금씩 비뚤게 놓이고 채운 양이 다르다
                    float yaw = (h2 - 0.5f) * 0.18f;
                    var al = Quaternion.Euler(0, yaw * Mathf.Rad2Deg, 0) * tng; var ac = Vector3.Cross(Vector3.up, al);
                    int bv = mb.Verts.Count;
                    mb.Sack(new Vector3(q.x, gy + 0.11f + layer * 0.23f + hsh * 0.02f, q.z), al, ac, bagL * 0.5f + 0.04f - 0.04f * h2, 0.27f + 0.02f * hsh, 0.22f + 0.05f * hsh, bc * 0.62f, bc * 1.05f, (int)(hsh * 9973f) + layer * 131);
                    TagCloth(bv, gy, 0f, al);
                }
        }

        static readonly Color EarthTop = new Color(0.50f, 0.54f, 0.27f), EarthLow = new Color(0.52f, 0.41f, 0.26f);
        static readonly Color32 Log = Lin(0.46f, 0.34f, 0.21f), LogEnd = Lin(0.58f, 0.45f, 0.30f), Hole = Lin(0.03f, 0.03f, 0.03f);

        static float Hn(float x, float y) { return Mathf.Repeat(Mathf.Sin(x * 12.9898f + y * 78.233f) * 43758.55f, 1f); }
        static float VNoise(float x, float y)
        {
            int ix = Mathf.FloorToInt(x), iy = Mathf.FloorToInt(y); float fx = x - ix, fy = y - iy;
            fx = fx * fx * (3f - 2f * fx); fy = fy * fy * (3f - 2f * fy);
            return Mathf.Lerp(Mathf.Lerp(Hn(ix, iy), Hn(ix + 1, iy), fx), Mathf.Lerp(Hn(ix, iy + 1), Hn(ix + 1, iy + 1), fx), fy);
        }

        /// <summary>둘레 방향으로 눕힌 모래주머니 하나(둥글린 상자). 색과 높이를 조금씩 흩는다.</summary>
        void Bag(Vector3 q, Vector3 along, float len, float depth, int k)
        {
            float hsh = Hn(k * 0.37f, k * 1.13f);
            float tone = 0.84f + 0.24f * hsh;
            var col = Lin(0.55f * tone, 0.50f * tone, 0.36f * tone);
            var across = Vector3.Cross(Vector3.up, along);
            mb.BevelBox(q + Vector3.up * (hsh * 0.03f), along, across, len * 0.5f, depth, 0.27f, 0.10f, Mul(col, 0.86f), col);
        }

        /// <summary>
        /// 본부 벙커: 벽돌처럼 엇갈려 쌓은 모래주머니 벽(세 단, 양옆 관측 틈), 통나무를 나란히 얹은 지붕,
        /// 그 위를 매끈하게 덮은 흙 둔덕(위는 풀, 비탈은 흙), 기둥에 걸쳐 처진 위장망, 남쪽 계단 입구(날개 벽과 걷어 묶은 천),
        /// 연통과 무전 안테나.
        /// </summary>
        void HqBunker(Vector3 c, int seed)
        {
            const float hx = 5.6f, hz = 3.4f, bagL = 0.66f;
            float g = c.y;
            var up = Vector3.up;
            // 벽: 둘레를 따라 엇갈려 쌓는다. 남쪽 가운데 2.2m 는 입구로 비운다. 동서 벽 가운데 맨 윗단은 관측 틈.
            for (int layer = 0; layer < 3; layer++)
            {
                float y = g - 0.02f + layer * 0.25f;
                for (int side = 0; side < 4; side++)
                {
                    bool alongX = side < 2;
                    float len = alongX ? hx : hz;
                    float fixedC = side == 0 ? -hz : side == 1 ? hz : side == 2 ? -hx : hx;
                    var along = alongX ? Vector3.right : Vector3.forward;
                    for (float u = -len + bagL * 0.5f + (layer & 1) * bagL * 0.5f; u <= len - bagL * 0.4f; u += bagL)
                    {
                        if (side == 0 && Mathf.Abs(u) < 1.15f) continue;
                        if (side >= 2 && layer == 2 && Mathf.Abs(u) < 0.8f) continue;
                        var q = alongX ? new Vector3(c.x + u, y, c.z + fixedC) : new Vector3(c.x + fixedC, y, c.z + u);
                        Bag(q, along, bagL, 0.30f, seed + layer * 97 + side * 31 + (int)(u * 5f));
                    }
                }
            }
            // 관측 틈 안쪽은 어둡다
            for (int s2 = -1; s2 <= 1; s2 += 2)
                mb.Box(new Vector3(c.x + s2 * (hx - 0.05f), g + 0.50f, c.z), Vector3.forward, Vector3.right, 0.75f, 0.2f, 0.24f, Hole);
            // 지붕: 통나무를 동서로 나란히. 끝이 벽 밖으로 삐져나온다.
            float roofY = g + 0.98f;
            for (float z = -hz - 0.2f; z <= hz + 0.2f; z += 0.40f)
            {
                float jit = Hn(z * 7.13f, seed) * 0.4f;
                mb.Tube(new Vector3(c.x - hx - 0.35f - jit, roofY, c.z + z), new Vector3(c.x + hx + 0.25f + jit, roofY + 0.04f, c.z + z), 0.20f, 0.18f, 6, Log, LogEnd, true);
            }
            // 흙 둔덕: 가운데가 볼록하고 가장자리가 통나무 끝 안쪽으로 흘러내린다. 위는 풀, 비탈은 흙, 군데군데 맨흙.
            float mx = hx + 0.1f, mz = hz + 0.25f, mh = 1.5f, sx = seed * 0.7f;
            Vector3 MoundP(float u, float v)
            {
                float a = u * 2f - 1f, b = v * 2f - 1f;
                float d = Mathf.Pow(Mathf.Pow(Mathf.Abs(a), 3f) + Mathf.Pow(Mathf.Abs(b), 3f), 1f / 3f);
                float hgt = mh * Mathf.Pow(Mathf.Clamp01(1f - d * d), 0.55f);
                hgt *= 0.82f + 0.36f * VNoise(a * 2.3f + sx, b * 2.3f);
                hgt += 0.12f * (VNoise(a * 6f + sx, b * 6f + 3f) - 0.5f) * Mathf.Clamp01(1f - d);
                return new Vector3(c.x + a * mx, roofY + 0.12f + hgt, c.z + b * mz);
            }
            mb.Patch(18, 12, MoundP, (u, v, n) =>
            {
                float a = u * 2f - 1f, b = v * 2f - 1f;
                float grass = Mathf.Clamp01((n.y - 0.72f) * 4f) * (0.55f + 0.6f * VNoise(a * 4f + sx, b * 4f));
                float bare = VNoise(a * 3f + 9f, b * 3f + sx) > 0.72f ? 0.75f : 0f;
                grass *= 1f - bare;
                var earth = Color.Lerp(new Color(0.40f, 0.31f, 0.20f), new Color(0.50f, 0.40f, 0.27f), VNoise(a * 7f, b * 7f + sx));
                var green = Color.Lerp(new Color(0.33f, 0.42f, 0.17f), new Color(0.46f, 0.52f, 0.22f), VNoise(a * 5f + sx, b * 5f));
                return Color.Lerp(earth, green, Mathf.Clamp01(grass));
            }, up);
            // 풀 포기
            for (int k = 0; k < 16; k++)
            {
                float u = 0.15f + 0.7f * Hn(k, seed), v = 0.2f + 0.6f * Hn(k + 40, seed);
                var q = MoundP(u, v);
                mb.ConeSmooth(q - up * 0.05f, 0.22f + 0.1f * Hn(k, 3), 0.40f + 0.25f * Hn(k, 7), 5, Lin(0.20f, 0.27f, 0.09f), Lin(0.50f, 0.56f, 0.24f), 0.15f);
            }
            // 위장망: 네 기둥에 걸쳐 뒤쪽 3/5 를 덮는다. 기둥 사이가 처지고, 끝자락은 땅으로 흘러내린다. 그물코는 군데군데 빈다.
            float nx0 = c.x - hx - 1.2f, nx1 = c.x + hx + 1.4f, nz0 = c.z - hz * 0.2f, nz1 = c.z + hz + 1.6f;
            float topY = roofY + 0.12f + mh + 0.55f;
            Vector3[] poles = { new Vector3(c.x - hx * 0.5f, 0, c.z + hz * 0.45f), new Vector3(c.x + hx * 0.5f, 0, c.z + hz * 0.45f), new Vector3(c.x - hx * 0.05f, 0, c.z + hz * 0.05f), new Vector3(c.x + hx * 0.8f, 0, c.z + hz * 0.9f) };
            Vector3 NetP(float u, float v)
            {
                float x = Mathf.Lerp(nx0, nx1, u), z = Mathf.Lerp(nz0, nz1, v);
                float lift = 0f;
                foreach (var pp in poles) { float dx = x - pp.x, dz = z - pp.z; lift = Mathf.Max(lift, Mathf.Exp(-(dx * dx + dz * dz) / 3.2f)); }
                float edge = Mathf.Min(Mathf.Min(u, 1f - u) * (nx1 - nx0), (1f - v) * (nz1 - nz0));
                float hgt = Mathf.Lerp(topY - 1.1f, topY, lift) - 0.15f * VNoise(x * 0.9f, z * 0.9f + sx);
                // 아래에 둔덕이 있으면 그 위에 얹힌다(뚫고 나오지 않게)
                float um = (x - (c.x - mx)) / (2f * mx), vm = (z - (c.z - mz)) / (2f * mz);
                float floor = terrain.HeightAt(new Vec2(x, z)) + 0.1f;
                if (um > 0f && um < 1f && vm > 0f && vm < 1f) floor = Mathf.Max(floor, MoundP(um, vm).y + 0.25f);
                else if (Mathf.Abs(x - c.x) < hx + 0.6f && Mathf.Abs(z - c.z) < hz + 0.5f) floor = Mathf.Max(floor, roofY + 0.35f);
                hgt = Mathf.Max(hgt, floor);
                hgt = Mathf.Lerp(floor, hgt, Mathf.Clamp01(edge / 1.6f));
                return new Vector3(x, hgt, z);
            }
            mb.Patch(22, 12, NetP, (u, v, n) =>
            {
                float t = VNoise(u * 9f + sx, v * 6f);
                var k = t < 0.35f ? new Color(0.44f, 0.46f, 0.26f) : t < 0.62f ? new Color(0.58f, 0.55f, 0.36f) : new Color(0.36f, 0.32f, 0.20f);
                return k * (0.88f + 0.24f * Hn(u * 31f, v * 17f));
            }, up, true, (i, j) => Hn(i * 1.7f + seed, j * 2.3f) < 0.16f);
            // 망에 꽂은 나뭇잎 조각
            for (int k = 0; k < 24; k++)
            {
                var q = NetP(Hn(k, seed + 5), Hn(k + 70, seed + 5));
                var lc = Hn(k, 9) < 0.5f ? new Color(0.40f, 0.50f, 0.20f) : new Color(0.55f, 0.50f, 0.28f);
                mb.Blob(q + up * 0.03f, new Vector3(0.42f, 0.06f, 0.32f), 6, 2, lc, lc * 0.75f, seed + k, 0.35f);
            }
            foreach (var pp in poles)
            {
                var b0 = new Vector3(pp.x, terrain.HeightAt(new Vec2(pp.x, pp.z)), pp.z);
                if (b0.y < roofY) b0.y = roofY + 0.5f;  // 둔덕 위 기둥은 흙에 꽂혀 있다
                mb.Tube(b0, NetP((pp.x - nx0) / (nx1 - nx0), (pp.z - nz0) / (nz1 - nz0)) - up * 0.05f, 0.05f, 0.04f, 4, Wood, Wood, false);
            }
            // 입구: 계단 세 칸, 양옆 기둥과 가로보, 어두운 문간, 걷어 묶은 천, 비스듬히 벌린 날개 벽
            var door = new Vector3(c.x, g, c.z - hz);
            mb.Box(door + new Vector3(0, -0.02f, 0.25f), Vector3.right, Vector3.forward, 1.0f, 0.35f, 0.9f, Hole);
            for (int st = 0; st < 3; st++)
                mb.Box(door + new Vector3(0, -0.12f - st * 0.18f, -0.15f + st * 0.32f), Vector3.right, Vector3.forward, 0.95f, 0.16f, 0.16f, Lin(0.28f - st * 0.07f, 0.22f - st * 0.06f, 0.15f - st * 0.04f));
            mb.Tube(door + new Vector3(-1.1f, -0.3f, -0.1f), door + new Vector3(-1.1f, 1.05f, -0.1f), 0.13f, 0.12f, 6, Log, LogEnd, true);
            mb.Tube(door + new Vector3(1.1f, -0.3f, -0.1f), door + new Vector3(1.1f, 1.05f, -0.1f), 0.13f, 0.12f, 6, Log, LogEnd, true);
            mb.Tube(door + new Vector3(-1.4f, 1.0f, -0.14f), door + new Vector3(1.4f, 1.0f, -0.14f), 0.15f, 0.15f, 6, Log, LogEnd, true);
            mb.Tube(door + new Vector3(-0.92f, 0.86f, -0.24f), door + new Vector3(-0.70f, 0.08f, -0.24f), 0.11f, 0.15f, 6, Lin(0.40f, 0.40f, 0.26f), Lin(0.34f, 0.34f, 0.22f), true);
            for (int s2 = -1; s2 <= 1; s2 += 2)
            {
                var wd = new Vector3(s2 * 0.45f, 0, -1f).normalized;
                var w0 = door + new Vector3(s2 * 1.45f, 0, 0);
                for (int layer = 0; layer < 2; layer++)
                    for (int k = 0; k < 3 - layer; k++)
                    {
                        var q = w0 + wd * (0.36f + k * bagL + layer * bagL * 0.5f);
                        q.y = terrain.HeightAt(new Vec2(q.x, q.z)) - 0.02f + layer * 0.25f;
                        Bag(q, wd, bagL, 0.28f, seed + 500 + s2 * 13 + layer * 7 + k);
                    }
            }
            // 연통(빗물 갓)과 무전 안테나(버팀줄 둘)
            var pipe = MoundP(0.78f, 0.62f);
            mb.Tube(pipe - up * 0.2f, pipe + up * 1.1f, 0.11f, 0.11f, 7, Steel, Steel, false);
            mb.Tube(pipe + up * 1.1f, pipe + up * 1.24f, 0.2f, 0.03f, 7, Lin(0.16f, 0.16f, 0.17f), Lin(0.16f, 0.16f, 0.17f), true);
            var ant = MoundP(0.2f, 0.7f);
            mb.Tube(ant - up * 0.1f, ant + up * 6.5f, 0.045f, 0.015f, 5, Metal, Metal, false);
            mb.Tube(ant + new Vector3(0, 5.6f, 0), ant + new Vector3(0.9f, 5.0f, 0), 0.012f, 0.012f, 3, Metal, Metal, false);
            mb.Tube(ant + new Vector3(0, 5.6f, 0), ant + new Vector3(-0.9f, 5.0f, 0), 0.012f, 0.012f, 3, Metal, Metal, false);
            mb.Tube(ant + up * 4.5f, ant + new Vector3(-2.2f, -0.4f, -1.0f), 0.01f, 0.01f, 3, Lin(0.3f, 0.3f, 0.3f), Lin(0.3f, 0.3f, 0.3f), false);
            mb.Tube(ant + up * 4.5f, ant + new Vector3(1.6f, -0.4f, 1.6f), 0.01f, 0.01f, 3, Lin(0.3f, 0.3f, 0.3f), Lin(0.3f, 0.3f, 0.3f), false);
        }

        /// <summary>
        /// 거점 소품 자리 찾기: want(거점 기준 위치)에서 시작해 거점을 중심으로 조금씩 돌리고 멀리 밀어 보며,
        /// 반지름 r 안에 길·물·건물·다리 칸이 없는 첫 자리를 고른다(병사가 다니는 길 위에 천막이 서지 않게).
        /// 못 찾으면 원래 자리. y 는 그 자리 땅 높이.
        /// </summary>
        Vector3 PropSpot(Vector3 p, Vector3 want, float r)
        {
            var T = sim.Terrain;
            bool Clear(Vector3 q)
            {
                for (float dz = -r; dz <= r + 0.01f; dz += 1f)
                    for (float dx = -r; dx <= r + 0.01f; dx += 1f)
                    {
                        if (dx * dx + dz * dz > r * r + 0.5f) continue;
                        var m = (Mat)T.Material[T.CellY(q.z + dz) * T.W + T.CellX(q.x + dx)];
                        if (m == Mat.Road || m == Mat.Deep || m == Mat.Shallow || m == Mat.Building || m == Mat.Bridge) return false;
                    }
                return true;
            }
            float[] turns = { 0f, 0.5f, -0.5f, 1.0f, -1.0f, 1.5f, -1.5f, 2.1f, -2.1f, 2.7f, -2.7f };
            float[] pushes = { 1f, 1.35f, 1.7f };
            foreach (float k in pushes)
                foreach (float a in turns)
                {
                    var o = Quaternion.AngleAxis(a * Mathf.Rad2Deg, Vector3.up) * new Vector3(want.x, 0, want.z) * k;
                    var q = p + o;
                    if (!Clear(q)) continue;
                    q.y = terrain.HeightAt(new Vec2(q.x, q.z));
                    return q;
                }
            var d = p + new Vector3(want.x, 0, want.z); d.y = terrain.HeightAt(new Vec2(d.x, d.z));
            return d;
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

        /// <summary>마대·천막 천: from 부터 지금까지의 꼭짓점에 UV1.x = -5 를 단다(y = 땅 높이, z = 0 마대 / 1 천막).
        /// 병사·차량 표시가 열려 있으면 그 앞 꼭짓점은 그 표시로 채운다.</summary>
        void TagCloth(int from, float groundY, float kind, Vector3 axis = default)
        {
            while (mb.Uv1.Count < from) mb.Uv1.Add(tagFrom >= 0 && mb.Uv1.Count >= tagFrom ? new Vector4(0f, tagGround, tagKind, 0f) : Vector4.zero);
            // w = 1 + 자루 길이 방향의 각(0..π), 0 이면 방향 없음(천막)
            float aw = 0f;
            if (axis.sqrMagnitude > 1e-4f) aw = 1f + Mathf.Repeat(Mathf.Atan2(axis.z, axis.x), Mathf.PI);
            var cloth = new Vector4(-5f, groundY, kind, aw);
            for (int k = mb.Uv1.Count; k < mb.Verts.Count; k++) mb.Uv1.Add(cloth);
        }

        /// <summary>돌: from 부터 지금까지의 꼭짓점에 UV1.x = -9 를 단다(y = 땅 높이, z = 0 쌓은 마름돌 / 1 막돌).</summary>
        void TagStone(int from, float groundY, float kind)
        {
            while (mb.Uv1.Count < from) mb.Uv1.Add(tagFrom >= 0 && mb.Uv1.Count >= tagFrom ? new Vector4(0f, tagGround, tagKind, 0f) : Vector4.zero);
            var stone = new Vector4(-9f, groundY, kind, 0f);
            for (int k = mb.Uv1.Count; k < mb.Verts.Count; k++) mb.Uv1.Add(stone);
        }

        // 병사·차량 겉면 표시(uv1): y = 발밑 땅 높이, z = 1 병사 / 2 차량·포. 셰이더가 이것으로 발치 흙먼지·진흙과 땅 닿는 그늘을 칠한다.
        int tagFrom = -1; float tagGround, tagKind;
        readonly List<(int a, int b)> untag = new List<(int a, int b)>();
        void BeginTag(float groundY, float kind) { FlushTag(); tagFrom = mb.Verts.Count; tagGround = groundY; tagKind = kind; }
        void FlushTag()
        {
            if (tagFrom < 0) { untag.Clear(); return; }
            while (mb.Uv1.Count < tagFrom) mb.Uv1.Add(Vector4.zero);
            var tag = new Vector4(0f, tagGround, tagKind, 0f);
            for (int k = mb.Uv1.Count; k < mb.Verts.Count; k++) mb.Uv1.Add(tag);
            foreach (var rg in untag)
                for (int k = Mathf.Max(rg.a, tagFrom); k < Mathf.Min(rg.b, mb.Uv1.Count); k++) mb.Uv1[k] = Vector4.zero;
            untag.Clear(); tagFrom = -1;
        }

        /// <summary>진짜 3D 병사(있으면). UnitView 가 코드로 그리던 몸 대신 모델을 세우고, 소총·표시만 여기서 덧그린다.</summary>
        public ModelSoldiers Models;
        public PropModels Props;   // 진짜 3D 소총 등(없으면 코드로 그린 총)

        bool ModelBody(Unit u, int i, Vector3 p, Vector3 r, Vector3 f, bool moving, float time)
        {
            if (u.Carrying >= 0) return false;   // 부상병을 둘러멘 병사는 코드 몸(멘 자세 동작이 없다)
            const float k = 1.25f;
            bool down = u.State == UState.Downed;
            var face = f;
            if (down)
            {
                // Downed() 와 같은 흩음: 엉덩이→머리 방향 b. 모델은 뒤로 넘어지므로 b 의 반대를 바라보게 세운다
                float ang = (Hash01(i * 13 + 5) - 0.5f) * 2.6f;
                var b = (f * Mathf.Cos(ang) + r * Mathf.Sin(ang)).normalized;
                face = -b;
            }
            bool gun = u.Role == Role.Rifle || u.Role == Role.Mg;
            bool aiming = gun && sim.Time - u.LastFired < 1.0f;
            float spd = (new Vector2(u.Pos.X, u.Pos.Y) - prev[i]).magnitude / Mathf.Max(sim.Cfg.Dt, 1e-3f);
            Color helm = u.Role == Role.Medic ? new Color(0.92f, 0.92f, 0.90f) : (u.Role == Role.Engineer ? new Color(0.92f, 0.78f, 0.20f) : HelmetG);
            var pose = new ModelSoldiers.Pose
            {
                P = p, F = face, Speed = spd, Moving = moving, Prone = u.Prone, Aiming = aiming, Down = down,
                LastFired = u.LastFired, SimTime = sim.Time, Team = u.Team, Helmet = helm,
                Flash = FlashUntil != null && FlashUntil[i] > time,
            };
            if (!Models.Place(i, pose, Time.deltaTime)) return false;
            if (down)
            {
                Downed(u, i, p, r, f, time, u.Team == 0 ? UniformA : UniformB, true, bodyless: true);
                return true;
            }
            if (gun && Models.Hands(i, out var rh, out var lh, out var chest, out var head))
            {
                bool mg = u.Role == Role.Mg;
                float len = (mg ? 1.25f : 1.0f) * k;
                if (!mg && Props != null && Props.Ready)
                {
                    // 진짜 소총 모델(모신나강 모양). 몸 모델이 2.1 m 라 총도 같은 비율로 키운다
                    const float rl = 1.44f;
                    float grip = 0.36f * rl / PropModels.RifleLength;   // 개머리 끝에서 손목(방아쇠 뒤)까지
                    if (u.Prone)
                    {
                        var butt = head + r * 0.14f * k - f * 0.22f * k;
                        butt.y = Mathf.Max(p.y + 0.14f, head.y - 0.06f);
                        Props.Rifle(butt, f, Vector3.up, rl);
                    }
                    else if (aiming && !moving)
                    {
                        var dir = (f + Vector3.down * 0.04f).normalized;
                        float kick = sim.Time - u.LastFired < 0.12f ? 0.07f * k : 0f;
                        Props.Rifle(rh - dir * (grip + kick), dir, Vector3.up, rl);
                    }
                    else
                    {
                        // 등에 비스듬히 멘 총: 오른쪽 어깨 위로 총구, 가늠쇠는 등 바깥쪽
                        var dir = (Vector3.up * 0.85f + r * 0.45f - f * 0.12f).normalized;
                        var back = chest - f * 0.19f * k;
                        Props.Rifle(back - dir * rl * 0.5f, dir, -f, rl);
                    }
                }
                else if (u.Prone)
                {
                    // 엎드려 머리 옆으로 총을 앞으로 내민다
                    var butt = head + r * 0.14f * k - f * 0.25f * k;
                    butt.y = Mathf.Max(p.y + 0.12f, head.y - 0.08f);
                    Gun(butt, f, k, mg);
                }
                else if (aiming && !moving)
                {
                    // 두 손 앞으로: 총구는 바라보는 쪽, 개머리는 오른손 뒤 어깨 쪽
                    var grip = (rh + lh) * 0.5f;
                    var dir = (f + Vector3.down * 0.04f).normalized;
                    float kick = sim.Time - u.LastFired < 0.12f ? 0.07f * k : 0f;
                    Gun(grip - dir * (len * 0.42f + kick), dir, k, mg);
                }
                else
                {
                    // 등에 비스듬히 멘 총: 오른쪽 어깨 위로 총구
                    var dir = (Vector3.up * 0.85f + r * 0.45f - f * 0.12f).normalized;
                    var back = chest - f * 0.17f * k;
                    Gun(back - dir * len * 0.55f, dir, k, mg);
                }
            }
            if (i == Highlight) Mark(p, k, time);
            return true;
        }

        public void Render(float alpha)
        {
            mb.Clear();
            Contacts.Clear();
            Movers.Clear();
            float time = Time.time;
            Spread(alpha, lastSpread == 0f ? 10f : Mathf.Clamp(time - lastSpread, 0f, 0.1f)); lastSpread = time == 0f ? 1e-4f : time;
            bool far = Zoom > 260f;                 // 멀리서는 기호처럼 단순하게, 대신 크게
            float mark = Mathf.Clamp(Zoom / 110f, 1f, 6f);
            float near = Mathf.Max(60f, Zoom * 3f);   // 이 거리 안의 병사만 관절 있는 몸으로 그린다
            float modelNear = Mathf.Max(45f, Zoom * 1.6f);   // 이 거리 안은 진짜 3D 모델(자리가 남는 만큼)
            if (Models != null && !far) Models.Begin();
            if (Props != null) Props.Begin();
            for (int i = 0; i < sim.Units.Length; i++)
            {
                FlushTag();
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
                bool detail = Mathf.Abs(p.x - Eye.X) < near && Mathf.Abs(p.z - Eye.Y) < near;
                BeginTag(p.y, u.Role == Role.Truck || u.Role == Role.Mortar || u.Role == Role.Siege ? 2f : 1f);
                if (detail && u.State != UState.Downed && (u.Role == Role.Truck || moving))
                {
                    float spd = (new Vector2(u.Pos.X, u.Pos.Y) - prev[i]).magnitude / Mathf.Max(sim.Cfg.Dt, 1e-3f);
                    Movers.Add(new Mover { P = p, F = f, Speed = spd, Id = i, Kind = (byte)(u.Role == Role.Truck ? 1 : u.Role == Role.Siege ? 2 : 0) });
                }
                if (u.State == UState.Downed) Contacts.Add(new Vector4(p.x, p.y, p.z, 1.0f));
                else if (u.Role == Role.Truck)
                {
                    var a = p + f * 1.5f; var b = p - f * 1.6f;
                    Contacts.Add(new Vector4(a.x, a.y, a.z, 2.0f)); Contacts.Add(new Vector4(b.x, b.y, b.z, 2.1f)); Contacts.Add(new Vector4(p.x, p.y, p.z, 2.2f));
                }
                else if (u.Role == Role.Mortar || u.Role == Role.Siege)
                {
                    var s0 = p - f * (u.Role == Role.Siege ? 2.6f : 1.4f);
                    Contacts.Add(new Vector4(p.x, p.y, p.z, u.Role == Role.Siege ? 2.3f : 1.1f)); Contacts.Add(new Vector4(s0.x, s0.y, s0.z, 0.62f));
                }
                else Contacts.Add(new Vector4(p.x, p.y, p.z, u.Prone ? 0.85f : 0.62f));
                bool model = detail && Models != null && Models.Ready && Mathf.Abs(p.x - Eye.X) < modelNear && Mathf.Abs(p.z - Eye.Y) < modelNear;
                if (u.State == UState.Downed)
                {
                    if (!(model && ModelBody(u, i, p, r, f, moving, time))) Downed(u, i, p, r, f, time, cloth, detail);
                    continue;
                }
                switch (u.Role)
                {
                    case Role.Truck:
                        Truck(u, p, r, f, cloth, team, detail);
                        break;
                    case Role.Mortar:
                    case Role.Siege:
                        if (u.Role == Role.Siege) FieldGun(p, r, f, cloth, detail); else Mortar(p, r, f, detail);
                        if (detail && !moving) GunPit(u.Role == Role.Siege, p, r, f, i);
                        {
                            var crew = p - f * (u.Role == Role.Siege ? 2.6f : 1.4f);
                            if (!(model && ModelBody(u, i, crew, r, f, moving, time))) Soldier(u, i, crew, r, f, moving, time, detail);
                        }
                        break;
                    default:
                        if (!(model && ModelBody(u, i, p, r, f, moving, time))) Soldier(u, i, p, r, f, moving, time, detail);
                        break;
                }
            }

            FlushTag();
            if (Models != null && !far) Models.End();
            else if (Models != null && far) { Models.Begin(); Models.End(); }   // 멀리 보면 모델은 모두 숨긴다
            // 불꽃과 연기는 FxView 의 입자가 그린다.

            // 거점: 깃대와 깃발(점령 진행도만큼 오르내린다), 천막, 모래주머니, 쌓인 보급 상자
            for (int s = 0; s < sim.Sectors.Length; s++)
            {
                var ss = sim.Sectors[s];
                var sp = sim.Point(s);
                Vector3 p = new Vector3(sp.X, terrain.HeightAt(sp), sp.Y);
                float poleH = (ss.IsHq ? 16f : 11f) * (far ? mark * 0.6f : 1f);
                Color32 col = ss.Owner == 0 ? Blue : (ss.Owner == 1 ? Orange : Neutral);
                // 눈에서 먼 거점은 깃대와 깃발만: 매 프레임 다시 짓는 메시라 정점 수를 아낀다
                float ex = sp.X - Eye.X, ey = sp.Y - Eye.Y;
                bool closeUp = !far && ex * ex + ey * ey < 170f * 170f;
                FlagPole(p, poleH, s, closeUp);
                float raise = ss.IsHq ? Mathf.Clamp01(ss.HqHp / sim.Cfg.HqHp) : Mathf.Abs(ss.Capture);
                float fh = far ? 2.4f * mark * 0.6f : 2.4f, fwid = far ? 4f * mark : 4.2f;
                // 중립 깃발은 바랜 흰 천에 끝이 찢겼다. 본부 깃발은 체력이 줄수록 찢긴다.
                float tatter = ss.Owner < 0 ? 0.35f : (ss.IsHq ? 0.5f * (1f - raise) : 0f);
                Flag(p + Vector3.up * (2.4f + (poleH - 5.2f) * raise + fh) + Vector3.right * 0.13f, fwid, fh, col, time, s * 7, tatter, ss.Owner >= 0);
                if (!closeUp) continue;
                CaptureRing(p, ss.IsHq ? 22f : sim.Cfg.CaptureRadius, col, time, s);
                if (ss.IsHq)
                {
                    HqBunker(p + Vector3.forward * 7f, s * 17);
                    Tent(PropSpot(p, new Vector3(ss.Owner == 1 ? -13.5f : -9f, 0, -5f), 3.6f), 2.6f, 2.1f, 2.4f);
                }
                else if (ss.Owner >= 0)
                {
                    Tent(PropSpot(p, new Vector3(ss.Owner == 1 ? -4.4f : -6f, 0, 4.6f), 3.4f), 2.4f, 2.0f, 2.2f);
                }
                else AbandonedPost(p, s * 11);
                if (ss.Owner >= 0)
                {
                    // 모래주머니 반원(적 방향)
                    SandbagArc(p, ss.Owner == 0 ? 0f : Mathf.PI, 9f, s * 31);
                    // 비축 상자: 거점에 쌓인 양이 그대로 보인다
                    int crates = Mathf.Clamp((int)(ss.Stock / 25f), 0, 24);
                    // 팔레트 하나에 2×2×2 단으로 쌓고, 팔레트는 한 줄로 놓는다. 가득 찬 팔레트 하나는 방수포를 덮었다.
                    int npal = (crates + 7) / 8;
                    var stack = npal > 0 ? PropSpot(p, new Vector3(3.4f + (npal - 1) * 1.3f, 0, -6.2f), npal * 1.3f + 0.6f) : p;
                    for (int pal = 0; pal < npal; pal++)
                    {
                        var g = stack + new Vector3((pal - (npal - 1) * 0.5f) * 2.6f, 0, (pal & 1) * 0.3f);
                        g.y = terrain.HeightAt(new Vec2(g.x, g.z));
                        Pallet(g, 1.1f);
                        int here = Mathf.Min(8, crates - pal * 8);
                        bool tarp = here == 8 && ((pal + s) % 3) == 1;
                        for (int c = 0; c < here; c++)
                        {
                            int layer = c / 4, slot = c % 4;
                            var q = g + new Vector3(-0.52f + (slot & 1) * 1.04f, 0.135f + layer * 0.83f, -0.52f + (slot >> 1) * 1.04f);
                            if (tarp) continue;
                            if (Props != null && Props.CrateReady)
                            {
                                // 진짜 상자(CC0 모델) 넷: 칸마다 두 줄로 놓고 두 단 쌓는다. 단마다 조금씩 비뚤다.
                                const float cs = 1.1f;
                                for (int k = 0; k < 4; k++)
                                {
                                    float jit = Hn(c * 3.1f + k + pal * 7.7f, s * 1.3f) - 0.5f;
                                    var cq = new Vector3(q.x + jit * 0.04f, g.y + 0.135f + (layer * 2 + (k >> 1)) * PropModels.CrateHeight * cs,
                                                         q.z + ((k & 1) - 0.5f) * PropModels.CrateDepth * cs * 1.02f);
                                    Props.Crate(cq, (c * 37 % 7 - 3) * 0.03f + jit * 0.06f, cs);
                                }
                                continue;
                            }
                            SupplyCrate(q, (c * 37 % 7 - 3) * 0.03f, 1f, ((c * 7 + pal) % 4) == 0 ? Olive : Crate, c + pal * 9 + s);
                        }
                        if (tarp)
                        {
                            // 방수포: 상자 더미 위로 덮어 모서리가 둥글게 진다. 아랫단은 바람에 조금 들떴다.
                            mb.BevelBox(g + Vector3.up * 0.13f, Vector3.right, Vector3.forward, 1.12f, 1.12f, 1.74f, 0.28f, Lin(0.22f, 0.25f, 0.14f), Lin(0.30f, 0.33f, 0.19f));
                            mb.Box(g + Vector3.up * 0.13f + Vector3.back * 1.13f, Vector3.right, Vector3.forward, 1.0f, 0.02f, 0.30f, Lin(0.18f, 0.20f, 0.11f));
                            for (int k = -1; k <= 1; k += 2) mb.Tube(g + new Vector3(k * 0.6f, 1.84f, -1.2f), g + new Vector3(k * 0.6f, 0.05f, -1.45f), 0.02f, 0.02f, 3, Rope, Rope, false);
                        }
                    }
                }
            }

            if (Props != null) Props.End();   // 손의 소총, 거점의 보급 상자와 드럼통
            mb.Apply(mesh);
            mesh.bounds = new Bounds(new Vector3(MapData.SizeX / 2, 0, MapData.SizeY / 2), new Vector3(MapData.SizeX * 2, 400, MapData.SizeY * 2));
        }
    }
}
