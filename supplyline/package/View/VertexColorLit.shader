// 지형·건물·나무·병사가 함께 쓰는 URP 셰이더.
// 꼭짓점 색을 바탕으로, 해 그림자(받기·드리우기), 하늘빛 간접광, 거리 안개,
// 지면의 잔무늬(절차적 잡음), 물결과 물 반짝임을 더한다.
// 꼭짓점 색의 알파는 "물이 아닌 정도"다(0 = 물).
Shader "Supplyline/VertexColorLit"
{
    Properties
    {
        _Detail ("Ground detail", Range(0, 1)) = 1
    }
    SubShader
    {
        Tags { "RenderType" = "Opaque" "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry" }

        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

        CBUFFER_START(UnityPerMaterial)
            float _Detail;
        CBUFFER_END

        // 내 병사의 위치(xyz)와 시야 반경(w). 반경 밖은 어둡고 흐리게 가라앉는다(전장의 안개).
        float4 _SlEye;
        // 화면 모양(Look.cs 가 정한다): 하늘빛·땅빛 간접광(선형), 채도, 색조
        float4 _SlSky, _SlGround, _SlTint;
        float _SlSat;

        float SlHash(float2 p)
        {
            p = frac(p * float2(0.1031, 0.1030));
            p += dot(p, p.yx + 33.33);
            return frac((p.x + p.y) * p.x);
        }

        float SlNoise(float2 p)
        {
            float2 i = floor(p), f = frac(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = SlHash(i), b = SlHash(i + float2(1, 0)), c = SlHash(i + float2(0, 1)), d = SlHash(i + float2(1, 1));
            return lerp(lerp(a, b, f.x), lerp(c, d, f.x), f.y);
        }
        ENDHLSL

        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #pragma multi_compile_fog

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS : NORMAL;
                float4 color : COLOR;
            };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 normalWS : TEXCOORD0;
                float3 positionWS : TEXCOORD1;
                float fogFactor : TEXCOORD2;
                float4 color : COLOR;
            };

            Varyings vert(Attributes i)
            {
                Varyings o;
                float3 ws = TransformObjectToWorld(i.positionOS.xyz);
                o.positionWS = ws;
                o.positionCS = TransformWorldToHClip(ws);
                o.normalWS = TransformObjectToWorldNormal(i.normalOS);
                o.fogFactor = ComputeFogFactor(o.positionCS.z);
                o.color = i.color;
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float3 n = normalize(i.normalWS);
                float3 albedo = i.color.rgb;
                float water = saturate(1.0 - i.color.a);
                float2 uv = i.positionWS.xz;

                // 지면 잔무늬: 큰 얼룩, 중간 얼룩, 고운 알갱이
                float detail = 0.80 + 0.22 * SlNoise(uv * 0.17) + 0.12 * SlNoise(uv * 1.6) + 0.06 * SlNoise(uv * 6.5);
                albedo *= lerp(1.0, detail, _Detail * (1.0 - water));

                // 물결
                float t = _Time.y;
                float w1 = SlNoise(uv * 0.55 + float2(t * 0.35, t * 0.22));
                float w2 = SlNoise(uv * 1.25 - float2(t * 0.30, t * 0.41));
                float3 wn = normalize(float3((w1 - 0.5) * 0.7, 1.0, (w2 - 0.5) * 0.7));
                n = normalize(lerp(n, wn, water));
                albedo *= lerp(1.0, 0.82 + 0.3 * w1 * w2 * 2.0, water);

                float4 shadowCoord = TransformWorldToShadowCoord(i.positionWS);
                Light l = GetMainLight(shadowCoord);
                half ndl = saturate(dot(n, l.direction));
                half3 direct = l.color * ndl * l.shadowAttenuation;
                // 간접광: 위를 보는 면은 하늘빛, 옆·아래를 보는 면은 땅에서 튀는 따뜻한 빛
                half3 ambient = lerp(_SlGround.rgb, _SlSky.rgb, saturate(n.y * 0.5 + 0.5));
                if (dot(ambient, ambient) < 1e-4) ambient = half3(0.30, 0.31, 0.34);   // Look 이 아직 값을 넣지 않았을 때
                half3 c = albedo * (direct + ambient);

                // 물 반짝임
                float3 v = normalize(_WorldSpaceCameraPos - i.positionWS);
                float3 h = normalize(l.direction + v);
                c += water * l.color * pow(saturate(dot(n, h)), 70.0) * 0.7 * l.shadowAttenuation;

                // 색 보정: 장난감 모형처럼 선명하고 따뜻하게(명암 곡선은 후처리의 ACES 가 맡는다)
                float lum = dot(c, float3(0.30, 0.59, 0.11));
                float sat = _SlSat > 0 ? _SlSat : 1.0;
                float3 tint = dot(_SlTint.rgb, _SlTint.rgb) > 0 ? _SlTint.rgb : float3(1, 1, 1);
                c = max(lerp(float3(lum, lum, lum), c, sat), 0) * tint;
                // 시야 밖
                float outside = saturate((distance(i.positionWS.xz, _SlEye.xz) - _SlEye.w) / max(_SlEye.w * 0.35, 1.0));
                float lum2 = dot(c, float3(0.30, 0.59, 0.11));
                c = lerp(c, float3(lum2, lum2, lum2) * float3(0.50, 0.46, 0.40), outside * 0.80);
                c = MixFog(c, i.fogFactor);
                return half4(c, 1);
            }
            ENDHLSL
        }

        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode" = "ShadowCaster" }
            ZWrite On
            ZTest LEqual
            ColorMask 0
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            float3 _LightDirection;

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS : NORMAL;
            };

            float4 vert(Attributes i) : SV_POSITION
            {
                float3 ws = TransformObjectToWorld(i.positionOS.xyz);
                float3 n = TransformObjectToWorldNormal(i.normalOS);
                float4 cs = TransformWorldToHClip(ApplyShadowBias(ws, n, _LightDirection));
                #if UNITY_REVERSED_Z
                    cs.z = min(cs.z, UNITY_NEAR_CLIP_VALUE);
                #else
                    cs.z = max(cs.z, UNITY_NEAR_CLIP_VALUE);
                #endif
                return cs;
            }

            half4 frag() : SV_Target { return 0; }
            ENDHLSL
        }

        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode" = "DepthOnly" }
            ZWrite On
            ColorMask R
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            float4 vert(float4 positionOS : POSITION) : SV_POSITION
            {
                return TransformObjectToHClip(positionOS.xyz);
            }

            half4 frag() : SV_Target { return 0; }
            ENDHLSL
        }

        Pass
        {
            Name "DepthNormals"
            Tags { "LightMode" = "DepthNormals" }
            ZWrite On
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS : NORMAL;
            };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 normalWS : TEXCOORD0;
            };

            Varyings vert(Attributes i)
            {
                Varyings o;
                o.positionCS = TransformObjectToHClip(i.positionOS.xyz);
                o.normalWS = TransformObjectToWorldNormal(i.normalOS);
                return o;
            }

            half4 frag(Varyings i) : SV_Target { return half4(normalize(i.normalWS), 0); }
            ENDHLSL
        }
    }
}
