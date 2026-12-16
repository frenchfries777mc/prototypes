using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Supplyline.View
{
    /// 진짜 3D 소품(CC0, Resources/FFTTArt/Props)을 한 번에 여러 개 그린다.
    /// 지금은 병사 손의 소총(Poly Haven bolt_action_rifle_7_62, 모신나강 모양) 하나.
    /// 모델 파일의 총은 개머리 끝이 원점, 총구가 +z, 가늠쇠가 +y 다(gltf2obj.py 가 맞춰 둠).
    public sealed class PropModels
    {
        public bool Ready { get; private set; }
        public string Status { get; private set; } = "not loaded";
        public const float RifleLength = 1.231f;   // 모델 총 길이(m)

        Mesh rifle;
        Material rifleMat;
        readonly List<Matrix4x4> rifles = new List<Matrix4x4>(256);

        public PropModels()
        {
            try { Load(); }
            catch (System.Exception e) { Ready = false; Status = "load failed: " + e.Message; }
            Debug.Log("[FFTT art] props: " + Status);
        }

        void Load()
        {
            var lit = Shader.Find("Universal Render Pipeline/Lit");
            if (lit == null) { Status = "URP Lit shader not found"; return; }
            var go = Resources.Load<GameObject>("FFTTArt/Props/rifle");
            var mf = go != null ? go.GetComponentInChildren<MeshFilter>() : null;
            if (mf == null || mf.sharedMesh == null) { Status = "rifle model missing"; return; }
            rifle = mf.sharedMesh;
            var alb = Resources.Load<Texture2D>("FFTTArt/Props/rifle_albedo");
            var nrm = Resources.Load<Texture2D>("FFTTArt/Props/rifle_normal");
            var msk = Resources.Load<Texture2D>("FFTTArt/Props/rifle_mask");
            rifleMat = new Material(lit) { name = "FFTT rifle", enableInstancing = true };
            if (alb != null) rifleMat.SetTexture("_BaseMap", alb);
            if (nrm != null) { rifleMat.SetTexture("_BumpMap", nrm); rifleMat.EnableKeyword("_NORMALMAP"); }
            if (msk != null)
            {
                // 쇠(R)와 매끄러움(A): 기름 먹인 나무 개머리는 은은하게, 총열은 쇠빛으로
                rifleMat.SetTexture("_MetallicGlossMap", msk);
                rifleMat.EnableKeyword("_METALLICSPECGLOSSMAP");
                rifleMat.SetFloat("_Smoothness", 0.85f);
            }
            else rifleMat.SetFloat("_Smoothness", 0.35f);
            Ready = true;
            Status = "on (rifle)";
        }

        public void Begin() { rifles.Clear(); }

        /// 소총 한 자루: 개머리 끝 butt 에서 dir(총구 쪽)으로, up 은 가늠쇠 쪽. len = 그릴 길이(m).
        public void Rifle(Vector3 butt, Vector3 dir, Vector3 up, float len)
        {
            if (!Ready) return;
            if (dir.sqrMagnitude < 1e-6f) return;
            var rot = Quaternion.LookRotation(dir, Vector3.Cross(dir, Vector3.Cross(up, dir)).sqrMagnitude < 1e-6f ? Vector3.up : up);
            rifles.Add(Matrix4x4.TRS(butt, rot, Vector3.one * (len / RifleLength)));
        }

        public void End()
        {
            if (!Ready || rifles.Count == 0) return;
            var rp = new RenderParams(rifleMat) { shadowCastingMode = ShadowCastingMode.On, receiveShadows = true, worldBounds = new Bounds(Vector3.zero, Vector3.one * 100000f) };
            Graphics.RenderMeshInstanced(rp, rifle, 0, rifles);
        }
    }
}
