using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Supplyline.View
{
    /// 진짜 3D 소품(CC0, Resources/FFTTArt/Props)을 한 번에 여러 개 그린다.
    /// 소총(Poly Haven bolt_action_rifle_7_62, 모신나강 모양), 보급 상자(old_military_crate),
    /// 쇠 드럼통(barrel_03, 칠을 녹슨 갈색·국방색 둘로 다시 칠함).
    /// 모델 파일의 총은 개머리 끝이 원점, 총구가 +z, 가늠쇠가 +y 다(gltf2obj.py 가 맞춰 둠).
    /// 상자와 드럼통은 바닥 가운데가 원점이다.
    public sealed class PropModels
    {
        public bool Ready { get; private set; }          // 소총
        public bool CrateReady { get; private set; }
        public bool BarrelReady { get; private set; }
        public string Status { get; private set; } = "not loaded";
        public const float RifleLength = 1.231f;   // 모델 총 길이(m)
        public const float CrateLength = 0.804f, CrateHeight = 0.301f, CrateDepth = 0.466f;   // 모델 상자 크기(m)
        public const float BarrelHeight = 0.930f;

        /// 메시 하나와 재질 하나, 이번 프레임에 그릴 자리들.
        sealed class Kind
        {
            public Mesh Mesh;
            public Material Mat;
            public readonly List<Matrix4x4> List = new List<Matrix4x4>(256);
        }

        Kind rifle, crate, barrelRust, barrelGreen;

        public PropModels()
        {
            var on = new List<string>();
            try
            {
                var lit = Shader.Find("Universal Render Pipeline/Lit");
                if (lit == null) Status = "URP Lit shader not found";
                else
                {
                    rifle = Load(lit, "rifle", "rifle", 0.85f);
                    Ready = rifle != null; if (Ready) on.Add("rifle");
                    crate = Load(lit, "crate", "crate", 1f);
                    CrateReady = crate != null; if (CrateReady) on.Add("supply crates");
                    barrelRust = Load(lit, "barrel", "barrel_rust", 1f, "barrel");
                    barrelGreen = Load(lit, "barrel", "barrel_green", 1f, "barrel");
                    BarrelReady = barrelRust != null && barrelGreen != null; if (BarrelReady) on.Add("drums");
                    Status = on.Count > 0 ? "on (" + string.Join(", ", on) + ")" : "models missing";
                }
            }
            catch (System.Exception e) { Ready = CrateReady = BarrelReady = false; Status = "load failed: " + e.Message; }
            Debug.Log("[FFTT art] props: " + Status);
        }

        /// 모델 mesh 와 {tex}_albedo, {maps}_normal, {maps}_mask 로 URP Lit 재질을 만든다. 없으면 null.
        static Kind Load(Shader lit, string mesh, string tex, float smooth, string maps = null)
        {
            maps = maps ?? tex;
            var go = Resources.Load<GameObject>("FFTTArt/Props/" + mesh);
            var mf = go != null ? go.GetComponentInChildren<MeshFilter>() : null;
            if (mf == null || mf.sharedMesh == null) return null;
            var alb = Resources.Load<Texture2D>("FFTTArt/Props/" + tex + "_albedo");
            var nrm = Resources.Load<Texture2D>("FFTTArt/Props/" + maps + "_normal");
            var msk = Resources.Load<Texture2D>("FFTTArt/Props/" + maps + "_mask");
            var m = new Material(lit) { name = "FFTT " + tex, enableInstancing = true };
            if (alb != null) m.SetTexture("_BaseMap", alb);
            if (nrm != null) { m.SetTexture("_BumpMap", nrm); m.EnableKeyword("_NORMALMAP"); }
            if (msk != null)
            {
                // 쇠(R)와 매끄러움(A): 사진에서 뽑은 그대로
                m.SetTexture("_MetallicGlossMap", msk);
                m.EnableKeyword("_METALLICSPECGLOSSMAP");
                m.SetFloat("_Smoothness", smooth);
            }
            else m.SetFloat("_Smoothness", 0.35f);
            return new Kind { Mesh = mf.sharedMesh, Mat = m };
        }

        public void Begin()
        {
            foreach (var k in new[] { rifle, crate, barrelRust, barrelGreen }) if (k != null) k.List.Clear();
        }

        /// 소총 한 자루: 개머리 끝 butt 에서 dir(총구 쪽)으로, up 은 가늠쇠 쪽. len = 그릴 길이(m).
        public void Rifle(Vector3 butt, Vector3 dir, Vector3 up, float len)
        {
            if (!Ready) return;
            if (dir.sqrMagnitude < 1e-6f) return;
            var rot = Quaternion.LookRotation(dir, Vector3.Cross(dir, Vector3.Cross(up, dir)).sqrMagnitude < 1e-6f ? Vector3.up : up);
            rifle.List.Add(Matrix4x4.TRS(butt, rot, Vector3.one * (len / RifleLength)));
        }

        /// 보급 상자 한 개: 바닥 가운데 g, 긴 변이 yaw 방향(라디안, x 축에서 z 쪽으로), 크기 배율 s.
        public void Crate(Vector3 g, float yaw, float s)
        {
            if (!CrateReady) return;
            crate.List.Add(Matrix4x4.TRS(g, Quaternion.Euler(0f, -yaw * Mathf.Rad2Deg, 0f), Vector3.one * s));
        }

        /// 쇠 드럼통: 바닥 가운데 g. tipped 면 yaw 방향으로 누워 있고 g 는 몸통 가운데 아래 땅이다.
        public void Barrel(Vector3 g, float yaw, bool tipped, bool green)
        {
            if (!BarrelReady) return;
            var k = green ? barrelGreen : barrelRust;
            var spin = Quaternion.Euler(0f, -yaw * Mathf.Rad2Deg + 37f, 0f);
            if (!tipped) { k.List.Add(Matrix4x4.TRS(g, spin, Vector3.one)); return; }
            var d = new Vector3(Mathf.Cos(yaw), 0, Mathf.Sin(yaw));
            var rot = Quaternion.FromToRotation(Vector3.up, d);
            k.List.Add(Matrix4x4.TRS(g + Vector3.up * 0.318f - d * (BarrelHeight * 0.5f), rot, Vector3.one));
        }

        public void End()
        {
            foreach (var k in new[] { rifle, crate, barrelRust, barrelGreen })
            {
                if (k == null || k.List.Count == 0) continue;
                var rp = new RenderParams(k.Mat) { shadowCastingMode = ShadowCastingMode.On, receiveShadows = true, worldBounds = new Bounds(Vector3.zero, Vector3.one * 100000f) };
                Graphics.RenderMeshInstanced(rp, k.Mesh, 0, k.List);
            }
        }
    }
}
