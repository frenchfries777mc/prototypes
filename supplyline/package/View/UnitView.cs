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
        static readonly Color32 Tyre = Lin(0.07f, 0.07f, 0.07f), Sandbag = Lin(0.60f, 0.54f, 0.40f), Crate = Lin(0.50f, 0.38f, 0.22f);

        /// <summary>손맛 연출: 맞은 병사가 잠깐 하얗게 번쩍이는 시각(Time.time). 0 이면 없음.</summary>
        public float[] FlashUntil;

        static readonly Color32 Belt = Lin(0.22f, 0.17f, 0.11f), Glass = Lin(0.10f, 0.13f, 0.16f), Red = Lin(0.85f, 0.10f, 0.08f);
        static readonly Color32 Olive = Lin(0.27f, 0.30f, 0.18f), OliveDark = Lin(0.17f, 0.19f, 0.11f), Metal = Lin(0.38f, 0.39f, 0.40f);
        static readonly Color SkinG = new Color(0.80f, 0.62f, 0.48f), HelmetG = new Color(0.34f, 0.38f, 0.20f);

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

        /// <summary>어깨에서 손까지 팔 하나(위팔은 밝은 진영색 소매, 아래팔은 군복색, 손은 살색).</summary>
        void Arm(Vector3 shoulder, Vector3 hand, Vector3 outward, float k, Color32 sleeve, Color32 cloth)
        {
            float l = 0.30f * k;
            var mid = (shoulder + hand) * 0.5f;
            float half = Vector3.Distance(shoulder, hand) * 0.5f;
            float bend = Mathf.Sqrt(Mathf.Max(0f, l * l - half * half));   // 팔 길이가 남는 만큼 팔꿈치가 아래·바깥으로 굽는다
            var elbow = mid + (-Vector3.up * 0.8f + outward * 0.6f).normalized * bend;
            mb.Tube(shoulder, elbow, 0.075f * k, 0.065f * k, 6, sleeve, sleeve, false);
            mb.Tube(elbow, hand, 0.06f * k, 0.05f * k, 6, cloth, cloth, false);
            mb.Blob(hand, new Vector3(0.05f, 0.05f, 0.05f) * k, 4, 2, SkinG, SkinG * 0.8f, 3, 0f);
        }

        /// <summary>엉덩이에서 땅까지 다리 하나. swing 은 앞뒤로 벌어진 각도, bend 는 무릎 굽힘.</summary>
        void Leg(Vector3 hip, Vector3 f, float swing, float bend, float k, Color32 trouser)
        {
            var thighDir = (-Vector3.up * Mathf.Cos(swing) + f * Mathf.Sin(swing));
            var knee = hip + thighDir * 0.44f * k;
            float sa = swing - bend;
            var shinDir = (-Vector3.up * Mathf.Cos(sa) + f * Mathf.Sin(sa));
            var ankle = knee + shinDir * 0.38f * k;
            mb.Tube(hip, knee, 0.09f * k, 0.075f * k, 6, trouser, trouser, false);
            mb.Tube(knee, ankle, 0.075f * k, 0.06f * k, 6, trouser, Mul(trouser, 0.85f), false);
            var r = new Vector3(f.z, 0, -f.x);
            mb.Box(ankle - Vector3.up * 0.08f * k + f * 0.05f * k, r, f, 0.07f * k, 0.13f * k, 0.15f * k, Boots);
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
            Color32 trouser = Mul(cloth, 0.62f), shirt = Mul(cloth, 0.85f);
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
                mb.Frustum(hip, sh, r, Vector3.down, 0.15f * k, 0.10f * k, 0.20f * k, 0.12f * k, shirt, cloth);
                mb.Box(hip + f * 0.30f * k + up * 0.10f * k, r, f, 0.14f * k, 0.16f * k, 0.14f * k, Canvas);   // 등짐
                for (int s = -1; s <= 1; s += 2)
                {
                    var h = hip + r * s * 0.10f * k;
                    float kb = 0.25f + 0.25f * s * crawl;
                    var knee = h - f * 0.42f * k + r * s * 0.08f * k + up * kb * 0.25f * k;
                    var foot = knee - f * 0.36f * k + r * s * 0.04f * k - up * 0.05f * k;
                    mb.Tube(h, knee, 0.09f * k, 0.075f * k, 6, trouser, trouser, false);
                    mb.Tube(knee, foot, 0.075f * k, 0.06f * k, 6, trouser, trouser, false);
                    mb.Box(foot - f * 0.08f * k - up * 0.06f * k, r, f, 0.07f * k, 0.08f * k, 0.13f * k, Boots);
                }
                var headP = sh + f * 0.20f * k + up * 0.06f * k;
                mb.Blob(headP, new Vector3(0.11f, 0.12f, 0.11f) * k, 8, 5, SkinG, SkinG * 0.75f, id, 0f);
                mb.Blob(headP + up * 0.05f * k - f * 0.02f * k, new Vector3(0.15f, 0.09f, 0.16f) * k, 10, 4, helmG, helmG * 0.6f, id, 0f);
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
                Leg(waist + r * s * 0.11f * k, f, sw, bend, k, trouser);
            }
            mb.Frustum(waist - up * 0.05f * k, shoulders, r, f, 0.16f * k, 0.10f * k, 0.21f * k, 0.12f * k, shirt, cloth);
            mb.Frustum(waist - up * 0.03f * k, waist + up * 0.06f * k, r, f, 0.165f * k, 0.105f * k, 0.165f * k, 0.105f * k, Belt, Belt);
            // 등짐과 가방
            var back = waist + up * 0.16f * k - f * (0.17f - lean * 0.3f) * k;
            if (u.Role == Role.Medic)
            {
                mb.Box(back - f * 0.02f * k, r, f, 0.15f * k, 0.08f * k, 0.30f * k, White);
                mb.Box(back - f * 0.10f * k + up * 0.10f * k, r, f, 0.09f * k, 0.01f * k, 0.03f * k, Red);
                mb.Box(back - f * 0.10f * k + up * 0.06f * k, r, f, 0.03f * k, 0.01f * k, 0.11f * k, Red);
            }
            else if (u.Role == Role.Mg) mb.Box(back, r, f, 0.17f * k, 0.09f * k, 0.36f * k, OliveDark);
            else mb.Box(back, r, f, 0.14f * k, 0.07f * k, 0.32f * k, Canvas);
            if (u.Role == Role.Engineer)
            {
                // 등에 멘 삽
                var a0 = back - f * 0.10f * k + r * 0.12f * k - up * 0.05f * k;
                var a1 = back - f * 0.10f * k - r * 0.10f * k + up * 0.62f * k;
                mb.Tube(a0, a1, 0.025f * k, 0.025f * k, 4, Wood, Wood, false);
                mb.Box(a0 - up * 0.22f * k, r, f, 0.09f * k, 0.02f * k, 0.24f * k, Metal);
            }
            // 머리와 철모
            var head = shoulders + up * 0.17f * k + f * 0.03f * k;
            mb.Tube(shoulders, head, 0.06f * k, 0.06f * k, 5, Skin, Skin, false);
            mb.Blob(head, new Vector3(0.11f, 0.13f, 0.11f) * k, 8, 5, SkinG, SkinG * 0.75f, id, 0f);
            mb.Blob(head + up * 0.07f * k - f * 0.01f * k, new Vector3(0.155f, 0.085f, 0.165f) * k, 10, 4, helmG, helmG * 0.55f, id + 5, 0f);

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
                // 업고 가는 부상병
                mb.Frustum(shoulders - f * 0.25f * k - up * 0.25f * k, shoulders - f * 0.25f * k + up * 0.25f * k, r, f, 0.18f * k, 0.12f * k, 0.18f * k, 0.12f * k, Mul(White, 0.8f), White);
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
        void Downed(Unit u, int id, Vector3 p, Vector3 r, Vector3 f, float time, Color32 cloth, bool detail)
        {
            const float k = 1.25f;
            var up = Vector3.up;
            if (detail)
            {
                var hip = p + up * 0.14f * k - f * 0.2f * k;
                var sh = hip + f * 0.58f * k + up * 0.03f * k;
                mb.Frustum(hip, sh, -r, up, 0.15f * k, 0.10f * k, 0.20f * k, 0.11f * k, Mul(cloth, 0.8f), cloth);
                for (int s = -1; s <= 1; s += 2)
                {
                    var h = hip + r * s * 0.1f * k;
                    var knee = h - f * 0.42f * k + r * s * 0.10f * k + up * (s > 0 ? 0.18f : 0.02f) * k;
                    var foot = knee - f * 0.38f * k + r * s * 0.06f * k - up * (s > 0 ? 0.12f : 0f) * k;
                    mb.Tube(h, knee, 0.09f * k, 0.075f * k, 6, Mul(cloth, 0.62f), Mul(cloth, 0.62f), false);
                    mb.Tube(knee, foot, 0.075f * k, 0.06f * k, 6, Mul(cloth, 0.62f), Mul(cloth, 0.55f), false);
                    mb.Box(foot - up * 0.06f * k, r, f, 0.07f * k, 0.08f * k, 0.14f * k, Boots);
                    mb.Tube(sh + r * s * 0.2f * k, sh + r * s * 0.55f * k + f * (s > 0 ? 0.25f : -0.15f) * k, 0.07f * k, 0.05f * k, 6, cloth, cloth, false);
                }
                var head = sh + f * 0.2f * k + up * 0.02f * k;
                mb.Blob(head, new Vector3(0.11f, 0.11f, 0.12f) * k, 8, 5, SkinG, SkinG * 0.7f, id, 0f);
                mb.Blob(head + r * 0.22f * k - up * 0.04f * k, new Vector3(0.15f, 0.08f, 0.16f) * k, 10, 4, HelmetG, HelmetG * 0.55f, id, 0f);   // 굴러떨어진 철모
            }
            else
            {
                mb.Box(p, r, f, 0.36f, 1.05f, 0.34f, cloth);
                mb.Box(p + f * 1.2f, r, f, 0.2f, 0.2f, 0.3f, Skin);
            }
            if (id == Highlight) Mark(p, k, time);
            float pulse = 0.5f + 0.5f * Mathf.Sin(time * 4f + id);
            var c = p + up * (2.0f + 0.1f * pulse);
            Color32 cc = Color32.Lerp(Red, Lin(1f, 0.6f, 0.55f), pulse);
            mb.Box(c, Vector3.right, Vector3.forward, 0.42f, 0.13f, 0.12f, cc);
            mb.Box(c, Vector3.right, Vector3.forward, 0.13f, 0.42f, 0.12f, cc);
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
            float[] axles = { 1.95f, -1.35f, -2.35f };
            foreach (float az in axles)
                for (int s = -1; s <= 1; s += 2)
                {
                    var c = p + up * 0.5f + r * s * 0.98f + f * az;
                    mb.Tube(c - r * 0.18f, c + r * 0.18f, 0.5f, 0.5f, 12, Tyre, Tyre, true);
                    mb.Tube(c + r * s * 0.17f, c + r * s * 0.2f, 0.24f, 0.24f, 8, Metal, Steel, true);
                }
            mb.Box(p + up * 0.55f, r, f, 0.9f, 2.95f, 0.35f, Steel);                           // 차대
            mb.Box(p + up * 0.85f + f * 2.35f, r, f, 0.78f, 0.62f, 0.62f, body);                 // 보닛
            mb.Box(p + up * 0.80f + f * 2.98f, r, f, 0.62f, 0.03f, 0.58f, Steel);                // 그릴
            for (int s = -1; s <= 1; s += 2)
            {
                mb.Box(p + up * 0.95f + f * 1.95f + r * s * 0.98f, r, f, 0.22f, 0.62f, 0.08f, body); // 흙받이
                mb.Blob(p + up * 1.25f + f * 2.98f + r * s * 0.55f, new Vector3(0.12f, 0.12f, 0.06f), 6, 3, new Color(1f, 0.95f, 0.75f), new Color(0.6f, 0.55f, 0.4f), s, 0f);
            }
            mb.Box(p + up * 0.85f + f * 1.30f, r, f, 1.0f, 0.45f, 1.30f, cab);                   // 운전석
            for (int s = -1; s <= 1; s += 2) mb.Box(p + up * 1.05f + f * 1.22f + r * s * 1.0f, r, f, 0.02f, 0.26f, 0.32f, team);
            mb.Box(p + up * 1.50f + f * 1.76f, r, f, 0.86f, 0.02f, 0.55f, Glass);
            for (int s = -1; s <= 1; s += 2) mb.Box(p + up * 1.50f + f * 1.38f + r * s * 1.0f, r, f, 0.02f, 0.30f, 0.50f, Glass);
            mb.Box(p + up * 2.15f + f * 1.30f, r, f, 0.85f, 0.40f, 0.05f, team);
            if (u.Cargo > 0)
            {
                mb.Box(p + up * 0.90f - f * 1.15f, r, f, 1.05f, 1.85f, 0.55f, Wood);
                var a = p + up * 1.45f - f * 3.0f; var b = p + up * 1.45f + f * 0.70f;
                mb.Tube(a, b, 1.0f, 1.0f, 12, Canvas, Canvas, true);
                for (int k = 0; k < 4; k++)
                {
                    var c = Vector3.Lerp(a, b, 0.12f + k * 0.25f);
                    mb.Tube(c - f * 0.05f, c + f * 0.05f, 1.03f, 1.03f, 12, Mul(Canvas, 0.7f), Mul(Canvas, 0.7f), false);
                }
            }
            else
            {
                mb.Box(p + up * 0.90f - f * 1.15f, r, f, 1.05f, 1.85f, 0.10f, Wood);
                mb.Box(p + up * 0.95f - f * 1.15f + r * 1.0f, r, f, 0.06f, 1.85f, 0.55f, Wood);
                mb.Box(p + up * 0.95f - f * 1.15f - r * 1.0f, r, f, 0.06f, 1.85f, 0.55f, Wood);
                mb.Box(p + up * 0.95f - f * 2.95f, r, f, 1.0f, 0.06f, 0.55f, Wood);
            }
        }

        /// <summary>박격포: 받침판, 45도로 선 포신, 두 다리.</summary>
        void Mortar(Vector3 p, Vector3 r, Vector3 f)
        {
            var up = Vector3.up;
            mb.Cylinder(p, 0.48f, 0.42f, 0.07f, 10, Steel, Metal);
            var top = p + up * 1.05f + f * 0.62f;
            mb.Tube(p + up * 0.1f, top, 0.075f, 0.07f, 8, Olive, OliveDark, true);
            var mid = Vector3.Lerp(p, top, 0.6f);
            mb.Tube(mid, p + f * 0.65f + r * 0.38f, 0.025f, 0.025f, 4, Steel, Steel, false);
            mb.Tube(mid, p + f * 0.65f - r * 0.38f, 0.025f, 0.025f, 4, Steel, Steel, false);
            mb.Box(p + r * 0.9f - f * 0.3f, r, f, 0.25f, 0.35f, 0.3f, Crate);
        }

        /// <summary>야포: 큰 나무 바퀴, 방패, 긴 포신과 뒤로 벌어진 다리.</summary>
        void FieldGun(Vector3 p, Vector3 r, Vector3 f, Color32 cloth)
        {
            var up = Vector3.up;
            for (int s = -1; s <= 1; s += 2)
            {
                var c = p + up * 0.72f + r * s * 1.0f;
                mb.Tube(c - r * 0.07f, c + r * 0.07f, 0.72f, 0.72f, 14, Tyre, Tyre, true);
                mb.Tube(c + r * s * 0.07f, c + r * s * 0.12f, 0.2f, 0.2f, 8, Metal, Steel, true);
                mb.Tube(p + up * 0.7f, p - f * 2.6f + r * s * 0.75f + up * 0.06f, 0.09f, 0.07f, 6, Olive, OliveDark, false);
            }
            mb.Tube(p + up * 0.72f - r * 1.0f, p + up * 0.72f + r * 1.0f, 0.06f, 0.06f, 6, Steel, Steel, false);
            mb.Box(p + up * 0.45f + f * 0.45f, r, f, 1.05f, 0.04f, 1.25f, Olive);                // 방패
            mb.Box(p + up * 1.25f + f * 0.50f, r, f, 0.32f, 0.02f, 0.24f, cloth);
            mb.Tube(p + up * 1.05f - f * 0.6f, p + up * 1.25f + f * 3.2f, 0.15f, 0.10f, 10, Olive, OliveDark, true);
            mb.Tube(p + up * 0.88f - f * 0.4f, p + up * 0.98f + f * 1.6f, 0.09f, 0.09f, 8, OliveDark, OliveDark, true);
            mb.Tube(p + up * 1.24f + f * 3.0f, p + up * 1.27f + f * 3.4f, 0.15f, 0.15f, 8, Steel, Steel, true);
        }

        readonly Vector3[,] flagP = new Vector3[9, 5]; readonly Vector3[] flagN = new Vector3[9];

        /// <summary>바람에 펄럭이는 천 깃발(앞뒤 두 면). top 은 깃대 쪽 위 모서리.</summary>
        void Flag(Vector3 top, float w, float h, Color32 col, float time, int seed)
        {
            const int nx = 8, ny = 4;
            var right = Vector3.right; var fw = Vector3.forward; var up = Vector3.up;
            var P = flagP; var N = flagN;
            for (int x = 0; x <= nx; x++)
            {
                float X = x / (float)nx * w, t = X * 2.0f / Mathf.Max(1f, w * 0.5f) - time * 5f + seed;
                float A = 0.32f * X / w * Mathf.Max(1f, w * 0.25f);
                float wave = A * Mathf.Sin(t), dw = 0.32f / w * Mathf.Max(1f, w * 0.25f) * Mathf.Sin(t) + A * Mathf.Cos(t) * 2.0f / Mathf.Max(1f, w * 0.5f);
                N[x] = (fw - right * dw).normalized;
                for (int y = 0; y <= ny; y++) P[x, y] = top + right * X - up * (y / (float)ny * h) + fw * wave - up * 0.04f * X * (y / (float)ny);
            }
            Color32 dark = Mul(col, 0.8f);
            for (int x = 0; x < nx; x++)
                for (int y = 0; y < ny; y++)
                {
                    Vector3 a = P[x, y], b = P[x + 1, y], c = P[x, y + 1], d = P[x + 1, y + 1];
                    Vector3 na = N[x], nb = N[x + 1];
                    Color32 ca = ((x + y) & 1) == 0 ? col : col, cb = y == ny - 1 ? dark : col;
                    // 천은 얇아 빛이 비친다: 양면 모두 법선을 위로 기울여 해를 받게 한다
                    Vector3 fa = (na + up).normalized, fb = (nb + up).normalized, ba = (-na + up).normalized, bb = (-nb + up).normalized;
                    mb.Tri(a, c, b, fa, fa, fb, ca, cb, ca);
                    mb.Tri(b, c, d, fb, fa, fb, ca, cb, cb);
                    mb.Tri(a, b, c, ba, bb, ba, ca, ca, cb);
                    mb.Tri(b, d, c, bb, bb, ba, ca, cb, cb);
                }
        }

        static readonly Color32 TentCloth = Lin(0.56f, 0.55f, 0.40f);

        /// <summary>A자 천막. 용마루가 남북으로 놓여 한쪽 지붕은 해를 받고 한쪽은 그늘진다.</summary>
        void Tent(Vector3 c, float L, float w, float h)
        {
            var up = Vector3.up;
            Vector3 g0 = c + new Vector3(-w, 0, -L), g1 = c + new Vector3(-w, 0, L), g2 = c + new Vector3(w, 0, L), g3 = c + new Vector3(w, 0, -L);
            Vector3 r0 = c + new Vector3(0, h, -L), r1 = c + new Vector3(0, h, L);
            mb.QuadOut(g0, g1, r1, r0, new Vector3(-1f, 0.6f, 0), TentCloth);
            mb.QuadOut(g3, r0, r1, g2, new Vector3(1f, 0.6f, 0), TentCloth);
            mb.TriOut(g0, r0, g3, Vector3.back, Mul(TentCloth, 0.9f));
            mb.TriOut(g1, g2, r1, Vector3.forward, Mul(TentCloth, 0.9f));
            mb.TriOut(c + new Vector3(-w * 0.45f, 0, -L - 0.02f), c + new Vector3(w * 0.45f, 0, -L - 0.02f), c + new Vector3(0, h * 0.55f, -L - 0.02f), Vector3.back, Lin(0.06f, 0.06f, 0.05f));
            mb.Tube(r0 - up * h, r0 + up * 0.25f, 0.05f, 0.05f, 4, Wood, Wood, false);
            mb.Tube(r1 - up * h, r1 + up * 0.25f, 0.05f, 0.05f, 4, Wood, Wood, false);
            // 줄과 말뚝
            for (int s = -1; s <= 1; s += 2)
            {
                mb.Tube(r0 + up * 0.1f, r0 - up * h + new Vector3(0, 0.05f, -1.2f) + Vector3.right * s * 0.6f, 0.015f, 0.015f, 3, Wood, Wood, false);
                mb.Tube(r1 + up * 0.1f, r1 - up * h + new Vector3(0, 0.05f, 1.2f) + Vector3.right * s * 0.6f, 0.015f, 0.015f, 3, Wood, Wood, false);
            }
        }

        /// <summary>둥근 모래주머니를 엇갈려 두 단으로 쌓은 반원.</summary>
        void SandbagArc(Vector3 p, float baseAng, float radius, int seed)
        {
            for (int layer = 0; layer < 2; layer++)
                for (int kk = -6; kk <= 6; kk++)
                {
                    if (layer == 1 && kk == 6) continue;
                    float a = baseAng + (kk + layer * 0.5f) * 0.15f;
                    var d = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                    var q = p + d * radius;
                    float gy = terrain.HeightAt(new Vec2(q.x, q.z));
                    mb.Blob(new Vector3(q.x, gy + 0.2f + layer * 0.36f, q.z), new Vector3(0.64f, 0.21f, 0.64f), 8, 4, SandbagG, SandbagG * 0.68f, seed + kk * 3 + layer, 0.04f);
                }
        }

        static readonly Color EarthTop = new Color(0.50f, 0.54f, 0.27f), EarthLow = new Color(0.52f, 0.41f, 0.26f);
        static readonly Color32 Log = Lin(0.46f, 0.34f, 0.21f), LogEnd = Lin(0.58f, 0.45f, 0.30f), Hole = Lin(0.03f, 0.03f, 0.03f);

        /// <summary>
        /// 본부 벙커: 모래주머니를 세 단 쌓은 벽, 통나무를 나란히 얹은 지붕, 그 위를 덮은 흙과 풀,
        /// 위장망, 남쪽 입구, 연통과 무전 안테나.
        /// </summary>
        void HqBunker(Vector3 c, int seed)
        {
            const float hx = 5.6f, hz = 3.4f;
            float g = c.y;
            // 벽: 둘레를 따라 엇갈려 쌓는다. 남쪽 가운데 2m 는 입구로 비운다.
            for (int layer = 0; layer < 3; layer++)
            {
                float y = g + 0.22f + layer * 0.40f;
                float off = layer * 0.6f;
                for (int side = 0; side < 4; side++)
                {
                    bool alongX = side < 2;
                    float len = alongX ? hx : hz;
                    float fixedC = side == 0 ? -hz : side == 1 ? hz : side == 2 ? -hx : hx;
                    for (float u = -len + 0.6f + off % 1.2f; u <= len - 0.4f; u += 1.2f)
                    {
                        if (side == 0 && Mathf.Abs(u) < 1.1f) continue;
                        var q = alongX ? new Vector3(c.x + u, y, c.z + fixedC) : new Vector3(c.x + fixedC, y, c.z + u);
                        var rad = alongX ? new Vector3(0.66f, 0.22f, 0.42f) : new Vector3(0.42f, 0.22f, 0.66f);
                        int k = seed + layer * 97 + side * 31 + (int)(u * 5f);
                        float tone = 0.90f + 0.16f * Mathf.Repeat(k * 0.618f, 1f);
                        mb.Blob(q, rad, 7, 3, SandbagG * tone, SandbagG * (0.62f * tone), k, 0.05f);
                    }
                }
            }
            // 지붕: 통나무를 동서로 나란히
            float roofY = g + 1.30f;
            for (float z = -hz - 0.1f; z <= hz + 0.1f; z += 0.42f)
            {
                float jit = Mathf.Repeat(z * 7.13f + seed, 1f) * 0.4f;
                mb.Tube(new Vector3(c.x - hx - 0.25f - jit, roofY, c.z + z), new Vector3(c.x + hx + 0.15f + jit, roofY + 0.04f, c.z + z), 0.21f, 0.19f, 6, Log, Log, true);
            }
            // 흙 덮개(가운데가 볼록) + 풀이 자란 윗면
            mb.Blob(new Vector3(c.x, roofY + 0.05f, c.z), new Vector3(hx * 1.02f, 1.15f, hz * 1.05f), 14, 6, EarthTop, EarthLow, seed + 3, 0.08f);
            mb.Blob(new Vector3(c.x + 1.2f, roofY + 0.55f, c.z - 0.6f), new Vector3(hx * 0.55f, 0.85f, hz * 0.6f), 10, 4, EarthTop, EarthLow, seed + 9, 0.10f);
            // 위장망: 군데군데 늘어진 천 덩이
            for (int k = 0; k < 5; k++)
            {
                float a = Mathf.Repeat(k * 0.37f + seed * 0.11f, 1f);
                var q = new Vector3(c.x + (a - 0.5f) * hx * 1.6f, roofY + 0.95f, c.z + ((k & 1) == 0 ? -1f : 1f) * hz * 0.45f);
                mb.Blob(q, new Vector3(1.8f, 0.28f, 1.3f), 8, 3, new Color(0.42f, 0.45f, 0.24f), new Color(0.24f, 0.26f, 0.14f), seed + k * 5, 0.30f);
            }
            // 입구: 어두운 문간과 양옆 기둥, 문 위 가로보
            var door = new Vector3(c.x, g, c.z - hz - 0.05f);
            mb.Box(door, Vector3.right, Vector3.forward, 0.95f, 0.12f, 1.35f, Hole);
            mb.Tube(door + new Vector3(-1.05f, 0, -0.1f), door + new Vector3(-1.05f, 1.5f, -0.1f), 0.13f, 0.12f, 5, Log, LogEnd, true);
            mb.Tube(door + new Vector3(1.05f, 0, -0.1f), door + new Vector3(1.05f, 1.5f, -0.1f), 0.13f, 0.12f, 5, Log, LogEnd, true);
            mb.Tube(door + new Vector3(-1.3f, 1.5f, -0.12f), door + new Vector3(1.3f, 1.5f, -0.12f), 0.15f, 0.15f, 6, Log, Log, true);
            // 연통과 무전 안테나
            var pipe = new Vector3(c.x + hx * 0.55f, roofY + 0.6f, c.z + hz * 0.3f);
            mb.Tube(pipe, pipe + Vector3.up * 1.1f, 0.12f, 0.12f, 6, Steel, Steel, true);
            var ant = new Vector3(c.x - hx * 0.6f, roofY + 0.6f, c.z + hz * 0.4f);
            mb.Tube(ant, ant + Vector3.up * 6.5f, 0.04f, 0.015f, 4, Metal, Metal, false);
            mb.Tube(ant + new Vector3(0, 5.6f, 0), ant + new Vector3(0.9f, 5.0f, 0), 0.012f, 0.012f, 3, Metal, Metal, false);
            mb.Tube(ant + new Vector3(0, 5.6f, 0), ant + new Vector3(-0.9f, 5.0f, 0), 0.012f, 0.012f, 3, Metal, Metal, false);
        }

        public void Render(float alpha)
        {
            mb.Clear();
            float time = Time.time;
            bool far = Zoom > 260f;                 // 멀리서는 기호처럼 단순하게, 대신 크게
            float mark = Mathf.Clamp(Zoom / 110f, 1f, 6f);
            float near = Mathf.Max(60f, Zoom * 3f);   // 이 거리 안의 병사만 관절 있는 몸으로 그린다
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
                bool detail = Mathf.Abs(p.x - Eye.X) < near && Mathf.Abs(p.z - Eye.Y) < near;
                if (u.State == UState.Downed)
                {
                    Downed(u, i, p, r, f, time, cloth, detail);
                    continue;
                }
                switch (u.Role)
                {
                    case Role.Truck:
                        Truck(u, p, r, f, cloth, team, detail);
                        break;
                    case Role.Mortar:
                    case Role.Siege:
                        if (u.Role == Role.Siege) FieldGun(p, r, f, cloth); else Mortar(p, r, f);
                        Soldier(u, i, p - f * (u.Role == Role.Siege ? 2.6f : 1.4f), r, f, moving, time, detail);
                        break;
                    default:
                        Soldier(u, i, p, r, f, moving, time, detail);
                        break;
                }
            }

            // 불꽃과 연기는 FxView 의 입자가 그린다.

            // 거점: 깃대와 깃발(점령 진행도만큼 오르내린다), 천막, 모래주머니, 쌓인 보급 상자
            for (int s = 0; s < sim.Sectors.Length; s++)
            {
                var ss = sim.Sectors[s];
                var sp = sim.Point(s);
                Vector3 p = new Vector3(sp.X, terrain.HeightAt(sp), sp.Y);
                float poleH = (ss.IsHq ? 16f : 11f) * (far ? mark * 0.6f : 1f);
                Color32 col = ss.Owner == 0 ? Blue : (ss.Owner == 1 ? Orange : Neutral);
                mb.Cylinder(p, 0.16f, 0.10f, poleH, 6, Lin(0.45f, 0.45f, 0.46f), Lin(0.62f, 0.62f, 0.64f));
                mb.Blob(p + Vector3.up * poleH, new Vector3(0.22f, 0.22f, 0.22f), 6, 3, new Color(0.85f, 0.75f, 0.35f), new Color(0.45f, 0.38f, 0.15f), s, 0f);
                float raise = ss.IsHq ? Mathf.Clamp01(ss.HqHp / sim.Cfg.HqHp) : Mathf.Abs(ss.Capture);
                float fh = far ? 2.4f * mark * 0.6f : 2.4f, fwid = far ? 4f * mark : 4f;
                Flag(p + Vector3.up * (2f + (poleH - 5f) * raise + fh) + Vector3.right * 0.12f, fwid, fh, col, time, s * 7);
                if (far) continue;
                if (ss.IsHq)
                {
                    HqBunker(p + Vector3.forward * 7f, s * 17);
                    Tent(p + new Vector3(-9f, 0, -5f), 2.6f, 2.1f, 2.4f);
                }
                else if (ss.Owner >= 0)
                {
                    Tent(p + new Vector3(-6f, 0, 4f), 2.4f, 2.0f, 2.2f);
                }
                if (ss.Owner >= 0)
                {
                    // 모래주머니 반원(적 방향)
                    SandbagArc(p, ss.Owner == 0 ? 0f : Mathf.PI, 9f, s * 31);
                    // 비축 상자: 거점에 쌓인 양이 그대로 보인다
                    int crates = Mathf.Clamp((int)(ss.Stock / 25f), 0, 24);
                    for (int c = 0; c < crates; c++)
                    {
                        int layer = c / 8, slot = c % 8;
                        mb.Box(p + new Vector3(3f + (slot % 4) * 1.3f, layer * 1.0f, -6f + (slot / 4) * 1.3f), Vector3.right, Vector3.forward, 0.55f, 0.55f, 0.95f, ((c * 7) % 3) == 0 ? OliveDark : Crate);
                        mb.Box(p + new Vector3(3f + (slot % 4) * 1.3f, layer * 1.0f + 0.95f, -6f + (slot / 4) * 1.3f), Vector3.right, Vector3.forward, 0.45f, 0.45f, 0.03f, Mul(Crate, 1.25f));
                    }
                }
            }

            mb.Apply(mesh);
            mesh.bounds = new Bounds(new Vector3(MapData.SizeX / 2, 0, MapData.SizeY / 2), new Vector3(MapData.SizeX * 2, 400, MapData.SizeY * 2));
        }
    }
}
