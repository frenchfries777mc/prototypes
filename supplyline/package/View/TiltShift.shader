// 틸트시프트(장난감 모형 느낌): 카메라 바로 앞 화면을 덮는 판 하나가 불투명 물체까지 그려진 화면(_CameraOpaqueTexture)을 읽어,
// 초점(화면 가운데 땅)에서 멀거나 가까운 곳일수록 둥글게 흐린다. 위쪽(먼 곳)과 아래쪽(가까운 곳)이 흐려지고 가운데 띠는 또렷하다.
// URP 의 피사계 심도는 이 카메라 거리(40m 남짓)에선 흐림이 거의 생기지 않아 직접 만든다.
// 투명 물체(연기·예광탄)보다 먼저 그려지므로 효과는 흐려지지 않고 또렷하게 남는다.
// _SlTilt = (초점 거리, 또렷한 띠의 반폭 m, 흐림이 다 차는 거리 m, 최대 흐림 반지름 화소@1080p)
Shader "Supplyline/TiltShift"
{
    SubShader
    {
        Tags { "RenderType" = "Transparent" "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent-499" "IgnoreProjector" = "True" }
        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            Blend Off
            ZWrite Off
            ZTest Always
            Cull Off
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareOpaqueTexture.hlsl"

            float4 _SlTilt;

            struct Attributes { float4 positionOS : POSITION; };
            struct Varyings { float4 positionCS : SV_POSITION; float4 screen : TEXCOORD0; };

            Varyings vert(Attributes i)
            {
                Varyings o;
                o.positionCS = TransformObjectToHClip(i.positionOS.xyz);
                o.screen = ComputeScreenPos(o.positionCS);
                return o;
            }

            float Coc(float2 uv)
            {
                float d = LinearEyeDepth(SampleSceneDepth(uv), _ZBufferParams);
                return saturate((abs(d - _SlTilt.x) - _SlTilt.y) / max(_SlTilt.z, 0.01));
            }

            half4 frag(Varyings i) : SV_Target
            {
                float2 uv = i.screen.xy / i.screen.w;
                float coc = Coc(uv);
                float3 c0 = SampleSceneColor(uv);
                if (coc < 0.02) return half4(c0, 1);
                // 화면 높이 1080 기준 최대 반지름을 지금 화면 크기에 맞춘다
                float rpx = _SlTilt.w * coc * (_ScreenParams.y / 1080.0);
                float2 px = rpx / _ScreenParams.xy;
                float3 acc = c0; float wsum = 1.0;
                // 보겔 원반: 20개 점을 해바라기 씨처럼 고르게 흩어 둥근 흐림을 만든다
                [unroll] for (int k = 0; k < 20; k++)
                {
                    float r = sqrt((k + 0.5) / 20.0);
                    float a = k * 2.39996;
                    float2 suv = uv + float2(cos(a), sin(a)) * r * px;
                    // 또렷한 곳(초점 띠)의 색이 흐린 곳으로 번지지 않게, 흐린 점일수록 더 받는다
                    float w = 0.25 + 0.75 * Coc(suv);
                    acc += SampleSceneColor(suv) * w; wsum += w;
                }
                return half4(acc / wsum, 1);
            }
            ENDHLSL
        }
    }
}
