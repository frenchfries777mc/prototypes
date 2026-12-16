using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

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

        public Look(Camera cam)
        {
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
            Shader.SetGlobalFloat("_SlFxBoost", 2.2f);   // 예광탄·불꽃·총구 섬광을 HDR 로 올려 빛 번짐을 받게 한다

            RenderSettings.fogColor = FogClear;

            cam.allowHDR = true;
            cam.backgroundColor = FogClear;
            var data = cam.GetUniversalAdditionalCameraData();
            if (data != null)
            {
                data.renderPostProcessing = true;
                data.antialiasing = AntialiasingMode.FastApproximateAntialiasing;
                data.requiresDepthTexture = true;   // 연기·먼지가 땅과 만나는 곳을 부드럽게 흐린다(ParticleFx)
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

            var color = profile.Add<ColorAdjustments>(true);
            color.postExposure.Override(0.0f);
            color.contrast.Override(6f);
            color.saturation.Override(8f);
            color.colorFilter.Override(new Color(1.00f, 0.98f, 0.95f));

            var bloom = profile.Add<Bloom>(true);
            bloom.threshold.Override(1.0f);
            bloom.intensity.Override(0.55f);
            bloom.scatter.Override(0.62f);
            bloom.tint.Override(new Color(1.00f, 0.86f, 0.66f));

            var vig = profile.Add<Vignette>(true);
            vig.color.Override(new Color(0.30f, 0.15f, 0.04f));
            vig.intensity.Override(0.30f);
            vig.smoothness.Override(0.45f);

            // 틸트시프트: 초점을 화면 가운데 땅에 맞추면 기울어진 카메라라서 화면 위(먼 쪽)와 아래(가까운 쪽)가 흐려진다
            dof = profile.Add<DepthOfField>(true);
            dof.mode.Override(DepthOfFieldMode.Bokeh);
            dof.focalLength.Override(300f);
            dof.aperture.Override(4f);
            dof.focusDistance.Override(50f);
        }

        /// <summary>매 프레임: 초점을 카메라에서 화면 가운데 땅까지의 거리에 맞춘다. 멀리 볼수록 흐림이 저절로 줄어든다.</summary>
        public void Update(float focusDistance)
        {
            dof.focusDistance.Override(Mathf.Max(2f, focusDistance));
        }
    }
}
