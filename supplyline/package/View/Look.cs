using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using Supplyline.Sim;

namespace Supplyline.View
{
    /// <summary>
    /// 화면 모양 B "낮은 해 디오라마": 책상 위 장난감 병정 모형을 늦은 오후의 해가 비추는 느낌.
    /// 따뜻하고 낮은 해와 긴 그림자, 하늘빛·땅빛 간접광, 선명한 색,
    /// 화면 후처리(빛 번짐, ACES 색 곡선, 위아래가 흐린 틸트시프트, 가장자리 어둡게)를 한곳에서 정한다.
    /// 값을 바꿔 보고 싶으면 이 파일의 숫자만 고치면 된다.
    /// </summary>
    public sealed class Look
    {
        // 해: 화면 왼쪽 위에서 비춰 그림자가 오른쪽 아래로 길게 눕는다(카메라는 +Z 를 본다)
        static readonly Quaternion SunRot = Quaternion.Euler(42f, 135f, 0f);
        static readonly Color SunColor = new Color(1.00f, 0.85f, 0.66f);
        const float SunIntensity = 1.8f;

        // 셰이더가 쓰는 간접광(선형 값): 위를 보는 면은 하늘빛, 아래를 보는 면은 땅에서 튀는 빛
        static readonly Vector4 Sky = new Vector4(0.20f, 0.23f, 0.30f, 0f);
        static readonly Vector4 Ground = new Vector4(0.15f, 0.11f, 0.06f, 0f);
        // 셰이더 색 보정: 채도(1 = 그대로), 따뜻한 색조
        const float Saturation = 1.0f;
        static readonly Vector4 Tint = new Vector4(1.03f, 1.00f, 0.95f, 0f);

        public static readonly Color FogClear = new Color(0.86f, 0.78f, 0.64f);
        public static readonly Color FogMist = new Color(0.78f, 0.74f, 0.66f);
        public static readonly Color FogFrost = new Color(0.86f, 0.88f, 0.90f);

        readonly Light sun;
        readonly DepthOfField dof;
        readonly ColorAdjustments color;
        readonly Bloom bloom;
        readonly Vignette vig;
        readonly Camera cam;
        readonly Transform tiltQuad;
        float bloomThreshold = 1.1f;

        public Look(Camera cam)
        {
            this.cam = cam;
            sun = RenderSettings.sun;
            if (sun == null)
            {
                sun = new GameObject("Sun").AddComponent<Light>();
                sun.type = LightType.Directional;
                RenderSettings.sun = sun;
            }
            sun.transform.rotation = SunRot;
            sun.color = SunColor;
            sun.intensity = SunIntensity;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = 0.82f;   // 그림자 속에도 하늘빛이 조금 들어 새까맣지 않다

            Shader.SetGlobalVector("_SlSky", Sky);
            Shader.SetGlobalVector("_SlGround", Ground);
            Shader.SetGlobalFloat("_SlSat", Saturation);
            Shader.SetGlobalVector("_SlTint", Tint);
            Shader.SetGlobalFloat("_SlFxBoost", 3.0f);   // 예광탄·불꽃·총구 섬광을 HDR 로 올려 빛 번짐을 받게 한다

            RenderSettings.fogColor = FogClear;

            cam.allowHDR = true;
            cam.backgroundColor = FogClear;
            var data = cam.GetUniversalAdditionalCameraData();
            if (data != null)
            {
                data.renderPostProcessing = true;
                data.antialiasing = AntialiasingMode.FastApproximateAntialiasing;
                data.requiresDepthTexture = true;   // 연기·먼지가 땅과 만나는 곳을 부드럽게 흐린다(ParticleFx)
                data.requiresColorOption = CameraOverrideOption.On;   // 틸트시프트 판이 불투명 물체까지 그린 화면을 읽는다
            }

            // 다른 전역 볼륨(예: 기본 장면의 Global Volume)보다 앞서도록 우선순위를 높인다
            var go = new GameObject("Look B (post)");
            var vol = go.AddComponent<Volume>();
            vol.isGlobal = true;
            vol.priority = 100f;
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            vol.sharedProfile = profile;

            var tone = profile.Add<Tonemapping>(true);
            tone.mode.Override(TonemappingMode.ACES);

            color = profile.Add<ColorAdjustments>(true);
            color.postExposure.Override(0.0f);
            color.contrast.Override(6f);
            color.saturation.Override(8f);
            color.colorFilter.Override(new Color(1.00f, 0.98f, 0.95f));

            bloom = profile.Add<Bloom>(true);
            // 예광탄·불꽃·섬광만 번지게: 문턱은 햇빛 받은 밝은 땅보다 조금 위, 세기와 퍼짐은 넉넉히
            bloom.threshold.Override(bloomThreshold);
            bloom.intensity.Override(1.05f);
            bloom.scatter.Override(0.74f);
            bloom.tint.Override(new Color(1.00f, 0.86f, 0.66f));

            vig = profile.Add<Vignette>(true);
            vig.color.Override(new Color(0.30f, 0.15f, 0.04f));
            vig.intensity.Override(0.30f);
            vig.smoothness.Override(0.45f);

            // 틸트시프트: 초점을 화면 가운데 땅에 맞추면 기울어진 카메라라서 화면 위(먼 쪽)와 아래(가까운 쪽)가 흐려진다
            // URP 의 피사계 심도는 이 거리에선 흐림이 거의 안 생겨 끄고, 대신 직접 만든 틸트시프트 판(TiltShift.shader)을 쓴다
            dof = profile.Add<DepthOfField>(true);
            dof.mode.Override(DepthOfFieldMode.Off);
            dof.focalLength.Override(300f);
            dof.aperture.Override(4f);
            dof.focusDistance.Override(50f);

            tiltQuad = MakeTiltQuad(cam);
        }

        /// <summary>카메라 바로 앞에 화면을 덮는 판을 하나 둔다. 판의 셰이더가 화면을 읽어 초점 밖을 흐린다.</summary>
        static Transform MakeTiltQuad(Camera cam)
        {
            var shader = Shader.Find("Supplyline/TiltShift");
            if (shader == null) return null;
            var go = new GameObject("Tilt-shift");
            go.transform.SetParent(cam.transform, false);
            var mesh = new Mesh { name = "tilt quad" };
            mesh.vertices = new[] { new Vector3(-0.5f, -0.5f, 0), new Vector3(0.5f, -0.5f, 0), new Vector3(0.5f, 0.5f, 0), new Vector3(-0.5f, 0.5f, 0) };
            mesh.triangles = new[] { 0, 2, 1, 0, 3, 2 };
            mesh.bounds = new Bounds(Vector3.zero, Vector3.one * 2f);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = new Material(shader);
            mr.shadowCastingMode = ShadowCastingMode.Off;
            mr.receiveShadows = false;
            return go.transform;
        }

        /// <summary>
        /// 철마다 빛을 바꾼다. 우기: 구름 낀 하늘이라 해가 약하고 그림자가 옅으며 빛이 차고 축축하다.
        /// 혹한: 희고 차가운 해, 푸른 하늘빛. 안개: 해가 흐릿하고 그림자가 거의 없으며 색이 바랜다. 건기는 처음 값 그대로.
        /// </summary>
        public void SetSeason(Season season)
        {
            Color sunC = SunColor; float sunI = SunIntensity, shadow = 0.82f, sat = 8f, contrast = 6f, exposure = 0f;
            Vector4 sky = Sky, ground = Ground, tint = Tint; Color filter = new Color(1.00f, 0.98f, 0.95f), bloomT = new Color(1.00f, 0.86f, 0.66f), vigC = new Color(0.30f, 0.15f, 0.04f);
            float wet = 0f;
            switch (season)
            {
                case Season.Rain:
                    sunC = new Color(0.86f, 0.89f, 0.96f); sunI = 1.15f; shadow = 0.50f;
                    sky = new Vector4(0.27f, 0.29f, 0.33f, 0f); ground = new Vector4(0.10f, 0.09f, 0.07f, 0f);
                    tint = new Vector4(0.97f, 0.99f, 1.03f, 0f); filter = new Color(0.94f, 0.97f, 1.00f);
                    sat = -6f; contrast = 12f; exposure = -0.22f; bloomT = new Color(0.86f, 0.90f, 1.00f); vigC = new Color(0.08f, 0.09f, 0.12f);
                    wet = 0.90f;
                    break;
                case Season.Frost:
                    sunC = new Color(1.00f, 0.95f, 0.88f); sunI = 1.65f; shadow = 0.74f;
                    sky = new Vector4(0.24f, 0.28f, 0.36f, 0f);
                    tint = new Vector4(0.98f, 1.00f, 1.04f, 0f); filter = new Color(0.97f, 0.99f, 1.02f);
                    sat = 0f; bloomT = new Color(0.92f, 0.95f, 1.00f); vigC = new Color(0.10f, 0.12f, 0.18f);
                    break;
                case Season.Fog:
                    sunC = new Color(0.98f, 0.93f, 0.84f); sunI = 1.30f; shadow = 0.45f;
                    sky = new Vector4(0.27f, 0.27f, 0.27f, 0f); ground = new Vector4(0.14f, 0.12f, 0.09f, 0f);
                    sat = -10f; contrast = 2f; filter = new Color(0.98f, 0.98f, 0.97f); vigC = new Color(0.20f, 0.18f, 0.15f);
                    break;
            }
            sun.color = sunC; sun.intensity = sunI; sun.shadowStrength = shadow;
            Shader.SetGlobalVector("_SlSky", sky);
            Shader.SetGlobalVector("_SlGround", ground);
            Shader.SetGlobalVector("_SlTint", tint);
            Shader.SetGlobalFloat("_SlRain", wet);   // 비 오는 철: 땅이 젖어 짙고 웅덩이가 는다
            Shader.SetGlobalFloat("_SlSnow", season == Season.Frost ? 1f : 0f);   // 혹한: 눈이 하얗게 덮인다
            color.saturation.Override(sat); color.contrast.Override(contrast); color.postExposure.Override(exposure); color.colorFilter.Override(filter);
            bloom.tint.Override(bloomT);
            bloom.threshold.Override(season == Season.Frost ? 1.45f : bloomThreshold);   // 햇빛 받은 눈밭이 번져 뿌옇게 되지 않게
            vig.color.Override(vigC);
        }

        /// <summary>매 프레임: 초점을 카메라에서 화면 가운데 땅까지의 거리에 맞춘다. 멀리 볼수록 흐림이 저절로 줄어든다.</summary>
        public void Update(float focusDistance)
        {
            dof.focusDistance.Override(Mathf.Max(2f, focusDistance));
            // 틸트시프트: 초점 둘레 띠는 또렷하고, 화면 위(먼 땅)와 아래(가까운 땅)로 갈수록 흐리다. 줌에 비례해 같은 느낌을 낸다.
            Shader.SetGlobalVector("_SlTilt", new Vector4(focusDistance, focusDistance * 0.05f, focusDistance * 0.12f, 7f));
            if (tiltQuad != null && cam != null)
            {
                float d = Mathf.Max(cam.nearClipPlane * 1.5f, 0.05f);
                float h = 2f * d * Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad) * 1.02f;
                tiltQuad.localPosition = new Vector3(0, 0, d);
                tiltQuad.localRotation = Quaternion.identity;
                tiltQuad.localScale = new Vector3(h * cam.aspect, h, 1f);
            }
        }
    }
}
