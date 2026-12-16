using UnityEngine;

namespace Supplyline.View
{
    /// 바닥, 집(벽·기와), 판자, 차량 칠, 나무껍질의 진짜 사진 재질(CC0, Resources/FFTTArt/Ground, Build)을 불러와 지형 셰이더에 전역으로 넘긴다.
    /// 하나라도 없으면 _SlPbr = 0 으로 두어 예전 절차적 무늬만 그린다.
    public static class GroundArt
    {
        public static bool Ready { get; private set; }

        // 재질마다: 셰이더 이름 앞부분, 파일 이름, 사진의 평균 선형 색(proc_ground.py 가 잰 값).
        // 셰이더는 이 평균이 꼭짓점 색(풀빛·흙빛)이 되도록 색을 맞춘다.
        static readonly (string id, string file, Vector3 mean, bool normal)[] Sets =
        {
            ("Grass", "Ground/grass", new Vector3(0.1050f, 0.1327f, 0.0290f), true),
            ("Soil",  "Ground/soil",  new Vector3(0.0643f, 0.0508f, 0.0340f), true),
            ("Mud",   "Ground/mud",   new Vector3(0.0758f, 0.0596f, 0.0394f), true),
            ("Burn",  "Ground/burn",  new Vector3(0.0999f, 0.0751f, 0.0544f), false),
            ("Bank",  "Ground/bank",  new Vector3(0.1254f, 0.0631f, 0.0205f), true),
            ("Plaster", "Build/plaster", new Vector3(0.1888f, 0.1549f, 0.0916f), true),
            ("Brick", "Build/brick", new Vector3(0.1206f, 0.0754f, 0.0626f), false),
            ("Roof",  "Build/roof",  new Vector3(0.1400f, 0.0480f, 0.0225f), true),
            ("Wood",  "Build/wood",  new Vector3(0.1059f, 0.0789f, 0.0553f), true),
            ("Paint", "Build/paint", new Vector3(0.0440f, 0.0649f, 0.0303f), true),
            ("BarkOak",  "Build/bark_oak",  new Vector3(0.2285f, 0.2208f, 0.2026f), true),
            ("BarkPine", "Build/bark_pine", new Vector3(0.2907f, 0.2485f, 0.2202f), true),
            ("Burlap", "Build/burlap", new Vector3(0.4144f, 0.2683f, 0.1411f), true),
        };

        public static void Load()
        {
            bool ok = true;
            foreach (var s in Sets)
            {
                var alb = Resources.Load<Texture2D>("FFTTArt/" + s.file + "_albedo");
                var nrm = s.normal ? Resources.Load<Texture2D>("FFTTArt/" + s.file + "_normal") : null;
                if (alb == null || (s.normal && nrm == null)) { ok = false; break; }
                alb.anisoLevel = 4;
                Shader.SetGlobalTexture("_Sl" + s.id + "Alb", alb);
                if (nrm != null) { nrm.anisoLevel = 4; Shader.SetGlobalTexture("_Sl" + s.id + "Nrm", nrm); }
                Shader.SetGlobalVector("_SlMean" + s.id, new Vector4(s.mean.x, s.mean.y, s.mean.z, 0f));
            }
            Ready = ok;
            Shader.SetGlobalFloat("_SlPbr", ok ? 1f : 0f);
            Debug.Log("[FFTT art] ground: " + (ok ? "on (grass, soil, mud, burn, bank, plaster, brick, roof tiles, wood, vehicle paint, bark, burlap)" : "off (textures missing)"));
        }
    }
}
