// 연기·불꽃·흙먼지·불티 입자(FxView 가 매 프레임 만든 카메라를 보는 사각형).
// 미리 곱한 알파로 섞는다: 알파가 0 인 부분은 빛을 더하기만 하고(불꽃), 1 이면 덮는다(연기).
// UV0 = (판 위 좌표 x, y, 더하기 정도, 씨앗), UV1 = (열기, 가장자리 흔들림, 땅과 겹칠 때 흐려지는 깊이, 단단함).
// 연기 덩이는 공처럼 해 쪽이 밝고, 가장자리는 잡음으로 뭉게뭉게 흔들리며, 땅이나 벽과 만나는 곳은 부드럽게 흐려진다.
Shader "Supplyline/ParticleFx"
{
    SubShader
    {
        Tags { "RenderType" = "Transparent" "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+10" "IgnoreProjector" = "True" }
        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            Blend One OneMinusSrcAlpha
            ZWrite Off
            Cull Off
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"

            float _SlFxBoost;
            float4 _SlSunWS;
            float4 _SlSky;

            struct Attributes
            {
                float4 positionOS : POSITION;
                float4 color : COLOR;
                float4 uv0 : TEXCOORD0;
                float4 uv1 : TEXCOORD1;
            };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float4 color : COLOR;
                float4 q : TEXCOORD0;
                float4 p : TEXCOORD1;
                float4 screen : TEXCOORD2;
                float3 sunV : TEXCOORD3;
            };

            float PHash(float2 p) { p = frac(p * float2(123.34, 456.21)); p += dot(p, p + 45.32); return frac(p.x * p.y); }
            float PNoise(float2 p)
            {
                float2 i = floor(p), f = frac(p);
                float2 u = f * f * (3.0 - 2.0 * f);
                return lerp(lerp(PHash(i), PHash(i + float2(1, 0)), u.x), lerp(PHash(i + float2(0, 1)), PHash(i + float2(1, 1)), u.x), u.y);
            }

            Varyings vert(Attributes i)
            {
                Varyings o;
                float3 ws = TransformObjectToWorld(i.positionOS.xyz);
                o.positionCS = TransformWorldToHClip(ws);
                o.screen = ComputeScreenPos(o.positionCS);
                o.color = i.color;
                o.q = i.uv0;
                o.p = i.uv1;
                // 해 방향을 판(카메라 좌우·위·카메라 쪽) 좌표로 옮긴다
                float3 L = dot(_SlSunWS.xyz, _SlSunWS.xyz) > 0 ? _SlSunWS.xyz : float3(-0.5, 0.7, 0.5);
                float3 r = UNITY_MATRIX_V[0].xyz, u = UNITY_MATRIX_V[1].xyz, b = UNITY_MATRIX_V[2].xyz;
                o.sunV = float3(dot(L, r), dot(L, u), dot(L, b));
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float2 q = i.q.xy;
                float add = i.q.z, seed = i.q.w;
                float heat = i.p.x, edge = i.p.y, softD = i.p.z, hard = i.p.w;
                float r2 = dot(q, q);
                float n = PNoise(q * 1.7 + float2(seed * 13.1, seed * 7.3)) * 0.6 + PNoise(q * 3.9 - float2(seed * 5.7, -seed * 11.9)) * 0.4;
                float r = sqrt(r2) + (n - 0.5) * edge;
                float shape = 1.0 - smoothstep(lerp(0.30, 0.82, hard), 1.0, r);
                // 공 모양 법선으로 해 쪽을 밝게(z = 카메라 쪽)
                float3 nrm = float3(q, sqrt(saturate(1.0 - r2)));
                float lit = saturate(dot(nrm, normalize(i.sunV))) * 0.95 + 0.32 + (n - 0.5) * 0.45;
                // 연기·흙먼지: 안쪽에 작은 뭉게(콜리플라워) 결을 넣고, 아래쪽은 제 그림자로 짙게
                float smokeK = (1.0 - add) * (1.0 - saturate(heat * 2.0));
                float bil = PNoise(q * 5.3 + float2(seed * 3.1, seed * 1.7)) * 0.55 + PNoise(q * 10.7 - float2(seed * 2.3, seed * 4.1)) * 0.45;
                lit += (bil - 0.5) * 0.60 * smokeK;
                lit *= lerp(1.0, lerp(0.72, 1.05, saturate(q.y * 0.5 + 0.5)), smokeK);
                float3 rgb = i.color.rgb * lerp(lit, 1.0, saturate(heat * 1.5 + add));
                // 하늘빛이 그늘진 연기에 살짝 스민다
                rgb += _SlSky.rgb * 0.25 * (1.0 - add) * (1.0 - heat);
                // 열기: 가운데가 희고 뜨겁게 빛나 빛 번짐을 받는다
                // 불길: 같은 뭉게 결로 밝은 노랑과 짙은 주황·붉은 골이 섞여 일렁인다
                float fireK = saturate(heat * 2.0) * (1.0 - add);
                rgb *= lerp(1.0, 0.45 + 0.95 * bil, fireK);
                rgb = lerp(rgb, rgb * float3(1.0, 0.55, 0.35), fireK * (1.0 - bil) * 0.6);
                float core = saturate(1.0 - r * 1.15) * heat;
                rgb = lerp(rgb, float3(1.0, 0.70, 0.30), core * 0.35);
                // 불덩이는 뭉게 마루만 HDR 로 올려 결이 하얗게 뭉개지지 않게 한다
                float boostK = heat * lerp(1.0, bil * bil * 1.7, fireK);
                rgb *= 1.0 + max(_SlFxBoost - 1.0, 0.0) * 0.8 * boostK;
                float a = i.color.a * shape * lerp(1.0, 0.72 + 0.50 * bil, smokeK) * lerp(1.0, 0.6 + 0.6 * bil, fireK);
                // 땅·벽과 만나는 곳은 부드럽게 흐린다
                float2 suv = i.screen.xy / i.screen.w;
                float scene = LinearEyeDepth(SampleSceneDepth(suv), _ZBufferParams);
                a *= saturate((scene - i.screen.w) / max(softD, 0.01));
                return half4(rgb * a, a * (1.0 - add));
            }
            ENDHLSL
        }
    }
}
