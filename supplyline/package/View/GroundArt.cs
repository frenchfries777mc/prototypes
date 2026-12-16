using UnityEngine;

namespace Supplyline.View
{
    /// 바닥의 진짜 사진 재질(CC0, Resources/FFTTArt/Ground)을 불러와 지형 셰이더에 전역으로 넘긴다.
    /// 하나라도 없으면 _SlPbr = 0 으로 두어 예전 절차적 무늬만 그린다.
    public static class GroundArt
    {
        public static bool Ready { get; private set; }

        // 재질마다: 셰이더 이름 앞부분, 파일 이름, 사진의 평균 선형 색(proc_ground.py 가 잰 값).
        // 셰이더는 이 평균이 꼭짓점 색(풀빛·흙빛)이 되도록 색을 맞춘다.
        static readonly (string id, string file, Vector3 mean, bool normal)[] Sets =
        {
            ("Grass", "grass", new Vector3(0.1050f, 0.1327f, 0.0290f), true),
            ("Soil",  "soil",  new Vector3(0.0643f, 0.0508f, 0.0340f), true),
            ("Mud",   "mud",   new Vector3(0.0758f, 0.0596f, 0.0394f), true),
            ("Burn",  "burn",  new Vector3(0.0999f, 0.0751f, 0.0544f), false),
            ("Bank",  "bank",  new Vector3(0.1254f, 0.0631f, 0.0205f), true),
        };

        public static void Load()
        {
            bool ok = true;
            foreach (var s in Sets)
            {
                var alb = Resources.Load<Texture2D>("FFTTArt/Ground/" + s.file + "_albedo");
                var nrm = s.normal ? Resources.Load<Texture2D>("FFTTArt/Ground/" + s.file + "_normal") : null;
                if (alb == null || (s.normal && nrm == null)) { ok = false; break; }
                alb.anisoLevel = 4;
                Shader.SetGlobalTexture("_Sl" + s.id + "Alb", alb);
                if (nrm != null) { nrm.anisoLevel = 4; Shader.SetGlobalTexture("_Sl" + s.id + "Nrm", nrm); }
                Shader.SetGlobalVector("_SlMean" + s.id, new Vector4(s.mean.x, s.mean.y, s.mean.z, 0f));
            }
            Ready = ok;
            Shader.SetGlobalFloat("_SlPbr", ok ? 1f : 0f);
            Debug.Log("[FFTT art] ground: " + (ok ? "on (grass, soil, mud, burn, bank)" : "off (textures missing)"));
        }
    }
}
