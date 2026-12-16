// 예광탄·폭발 같은 반투명 효과용. 조명을 받지 않는다.
Shader "Supplyline/VertexColorFx"
{
    SubShader
    {
        Tags { "RenderType" = "Transparent" "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent" }
        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }
            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off
            Cull Off
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            // 밝은 색(예광탄·불꽃·섬광)만 HDR 로 올려 빛 번짐을 받게 한다. Look.cs 가 정한다.
            float _SlFxBoost;

            struct Attributes { float4 positionOS : POSITION; float4 color : COLOR; };
            struct Varyings { float4 positionCS : SV_POSITION; float4 color : COLOR; };

            Varyings vert(Attributes i)
            {
                Varyings o;
                o.positionCS = TransformObjectToHClip(i.positionOS.xyz);
                o.color = i.color;
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                half4 c = i.color;
                half peak = max(c.r, max(c.g, c.b));
                c.rgb *= 1.0 + max(_SlFxBoost - 1.0, 0) * smoothstep(0.75, 1.0, peak);
                return c;
            }
            ENDHLSL
        }
    }
}
