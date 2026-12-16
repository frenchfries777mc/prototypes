// 지형·건물·나무·병사가 함께 쓰는 URP 셰이더.
// 꼭짓점 색을 바탕으로, 해 그림자(받기·드리우기), 하늘빛 간접광, 거리 안개,
// 지면의 잔무늬(절차적 잡음), 물결과 물 반짝임을 더한다.
// 꼭짓점 색의 알파는 "물이 아닌 정도"다(0 = 물).
// 지형은 두 겹으로 그린다: 꼭짓점 색 = 풀 겹, UV0 = 맨흙 겹(rgb, 비율), UV1 = (땅 표시, 그늘, 깊은 물, 젖은 땅).
// 두 겹의 경계는 잡음으로 흔들어 칸 모양이 아니라 자연스러운 들쭉날쭉한 선이 된다.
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
        // 비 오는 철(0~1): 땅 전체가 젖고, 웅덩이와 물 위에 빗방울 동그라미가 퍼진다
        float _SlRain;
        float _SlNight;   // 0 낮, 0.35 해 질 녘, 1 밤: 창문 불빛
        // 혹한(0~1): 평평한 땅·지붕·나뭇잎 위에 눈이 덮인다. 길과 많이 밟힌 땅은 질척한 눈.
        float _SlSnow;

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

        // 격자 방향이 드러나지 않게 두 방향으로 돌린 잡음을 섞는다
        float SlNoiseR(float2 p)
        {
            float2 a = float2(p.x * 0.80 - p.y * 0.60, p.x * 0.60 + p.y * 0.80);
            float2 b = float2(p.x * 0.31 + p.y * 0.95, -p.x * 0.95 + p.y * 0.31) * 1.73 + 4.7;
            return SlNoise(a) * 0.6 + SlNoise(b) * 0.4;
        }

        float SlFbm(float2 p)
        {
            return (SlNoise(p) * 0.5 + SlNoise(p * 2.03 + 7.1) * 0.25 + SlNoise(p * 4.01 + 3.7) * 0.125 + SlNoise(p * 8.07 + 1.3) * 0.0625) / 0.9375;
        }

        // 진짜 사진 재질(PBR, CC0): GroundArt.cs 가 불러와 전역으로 넘긴다. _SlPbr = 0 이면 예전 절차적 무늬만 쓴다.
        // 재질의 색은 평균색(_SlMean*)으로 나눠 꼭짓점 색(풀빛·흙빛)을 곱한다. 그래서 철·지역마다 정한 색은 그대로이고 결만 사진이 된다.
        float _SlPbr;
        float4 _SlMeanGrass, _SlMeanSoil, _SlMeanMud, _SlMeanBurn, _SlMeanBank, _SlMeanPlaster, _SlMeanBrick, _SlMeanRoof;
        float4 _SlMeanWood, _SlMeanPaint, _SlMeanBarkOak, _SlMeanBarkPine, _SlMeanBurlap;
        TEXTURE2D(_SlGrassAlb); TEXTURE2D(_SlGrassNrm);
        TEXTURE2D(_SlSoilAlb);  TEXTURE2D(_SlSoilNrm);
        TEXTURE2D(_SlMudAlb);   TEXTURE2D(_SlMudNrm);
        TEXTURE2D(_SlBurnAlb);
        TEXTURE2D(_SlBankAlb);  TEXTURE2D(_SlBankNrm);
        TEXTURE2D(_SlPlasterAlb); TEXTURE2D(_SlPlasterNrm);   // 집 벽: 거친 회반죽
        TEXTURE2D(_SlBrickAlb);                               // 회반죽이 떨어진 자리의 붉은 벽돌
        TEXTURE2D(_SlRoofAlb);  TEXTURE2D(_SlRoofNrm);        // 붉은 기와
        TEXTURE2D(_SlWoodAlb);  TEXTURE2D(_SlWoodNrm);        // 비바람에 바랜 판자(울타리·다리·팔레트·통나무)
        TEXTURE2D(_SlPaintAlb); TEXTURE2D(_SlPaintNrm);       // 녹이 슨 칠한 쇠(차량·포)
        TEXTURE2D(_SlBarkOakAlb);  TEXTURE2D(_SlBarkOakNrm);  // 활엽수 껍질
        TEXTURE2D(_SlBarkPineAlb); TEXTURE2D(_SlBarkPineNrm); // 전나무 껍질
        TEXTURE2D(_SlBurlapAlb); TEXTURE2D(_SlBurlapNrm);     // 마대·천막 올
        SAMPLER(sampler_SlGrassAlb);   // 모든 바닥 사진이 풀 사진의 표본기(반복·삼선형·비등방 4)를 함께 쓴다

        // 같은 사진을 두 크기·두 방향으로 깔고 잡음으로 섞어 바둑판처럼 되풀이되는 티가 안 나게 한다.
        // alb = 색, nxy = 법선의 (월드 x, 월드 z) 기울기.
        void SlPbrSample(TEXTURE2D_PARAM(ta, sa), TEXTURE2D_PARAM(tn, sn), float2 p, float size, out float3 alb, out float2 nxy)
        {
            const float2x2 R = float2x2(0.799, -0.602, 0.602, 0.799);
            float2 u1 = p / size;
            float2 u2 = mul(R, p) / (size * 2.63) + float2(0.37, 0.71);
            float w = smoothstep(0.28, 0.72, SlNoiseR(p / (size * 3.7) + 1.9));
            float3 a1 = SAMPLE_TEXTURE2D(ta, sa, u1).rgb, a2 = SAMPLE_TEXTURE2D(ta, sa, u2).rgb;
            alb = lerp(a1, a2, w);
            float2 n1 = UnpackNormal(SAMPLE_TEXTURE2D(tn, sn, u1)).xy;
            float2 n2 = UnpackNormal(SAMPLE_TEXTURE2D(tn, sn, u2)).xy;
            n2 = mul(n2, R);   // 돌려 깐 겹의 기울기를 월드 방향으로 되돌린다
            nxy = lerp(n1, n2, w);
        }
        // 사진 색을 지형 색에 맞춘다: 평균이 꼭짓점 색이 되도록 채널마다 곱한다
        float3 SlPbrTint(float3 alb, float3 mean, float3 target)
        {
            return alb * clamp(target / max(mean, 1e-3), 0.15, 6.0);
        }


        // 풀 포기: UV1.x 가 -1 인 꼭짓점. UV0.xyz = 다발의 뿌리(월드), UV1.y = 뿌리에서 잎끝까지 높이(m, 뿌리는 0).
        // 바람(느린 큰 물결 + 지나가는 돌풍)에 흔들리고, 풀을 심은 둘레(_SlGrass.xz, 반지름 w)의 가장자리에서는
        // 땅으로 줄어들어 경계가 보이지 않는다.
        // 번쩍이는 빛 16개(FxView 가 정한다): 폭발·총구 섬광·불이 주변을 잠깐 물들인다. Pos.w = 닿는 거리, Col.rgb = 세기를 곱한 색.
        float4 _SlFlashPos[16];
        float4 _SlFlashCol[16];
        float3 SlFlashLight(float3 p, float3 n)
        {
            float3 acc = 0;
            [unroll] for (int k = 0; k < 16; k++)
            {
                float3 d = _SlFlashPos[k].xyz - p;
                float r = max(_SlFlashPos[k].w, 0.01);
                float d2 = dot(d, d);
                float att = saturate(1.0 - d2 / (r * r));
                att *= att;
                float ndl = saturate(dot(n, d * rsqrt(max(d2, 1e-4))) * 0.75 + 0.25);
                acc += _SlFlashCol[k].rgb * att * ndl;
            }
            return acc;
        }
        float4 _SlGrass;
        float3 SlGrassVert(float3 ws, float4 uv0, float4 uv1)
        {
            if (uv1.x < -1.5 && uv1.x > -2.5)
            {
                // 나무·덤불: UV1.y = 이 높이에서 휘는 폭(m), UV1.z = 잎 떨림. 뿌리는 그대로 두고 위쪽만 바람에 휜다.
                float3 tr = uv0.xyz;
                float tt = _Time.y;
                float tg = SlNoise(tr.xz * 0.03 + float2(tt * 0.35, tt * 0.12));
                float tsw = sin(tt * 1.25 + tr.x * 0.11 + tr.z * 0.07) * 0.6 + sin(tt * 2.3 + tr.x * 0.31 - tr.z * 0.17) * 0.25;
                float3 tw = ws;
                tw.xz += float2(0.94, 0.34) * (tsw * 0.45 + tg * 1.0) * uv1.y;
                tw.y -= tg * 0.25 * uv1.y;
                float fl = sin(tt * 7.3 + ws.x * 2.1 + ws.z * 1.7) * 0.6 + sin(tt * 11.1 - ws.x * 1.3 + ws.y * 2.9) * 0.4;
                tw += float3(0.7, 0.4, 0.6) * fl * uv1.z * (0.5 + tg);
                if (uv0.w > 0.5)
                {
                    // 가까운 잔 장식 층의 고사리: 풀처럼 둘레 가장자리에서 땅으로 줄어든다
                    float tfade = saturate((_SlGrass.w - distance(tr.xz, _SlGrass.xz)) / max(_SlGrass.w * 0.3, 0.001));
                    tw = tr + (tw - tr) * tfade;
                }
                return tw;
            }
            if (uv1.x > -0.5 || uv1.x < -1.5) return ws;   // -3 지붕, -4 벽은 움직이지 않는다
            float3 root = uv0.xyz;
            float d = distance(root.xz, _SlGrass.xz);
            float fade = saturate((_SlGrass.w - d) / max(_SlGrass.w * 0.3, 0.001));
            float t = _Time.y;
            float gust = SlNoise(root.xz * 0.05 + float2(t * 0.40, t * 0.15));
            float sway = sin(t * 2.2 + root.x * 0.35 + root.z * 0.21) * 0.55 + sin(t * 4.1 + root.x * 1.3 - root.z * 0.9) * 0.20;
            float3 o = ws - root;
            o.xz += float2(0.94, 0.34) * (sway * 0.5 + gust * 1.1) * 0.32 * uv1.y;
            o.y -= gust * 0.10 * uv1.y;
            return root + o * fade;
        }

        // 자갈: 칸마다 하나씩 놓인 작은 둥근 점
        float SlPebbles(float2 p)
        {
            float2 i = floor(p), f = frac(p);
            float best = 0;
            for (int y = -1; y <= 1; y++)
            for (int x = -1; x <= 1; x++)
            {
                float2 d = float2(x, y);
                float2 c = i + d;
                if (SlHash(c + 5.3) < 0.45) continue;
                float2 o = float2(SlHash(c), SlHash(c + 17.7));
                float r = 0.18 + 0.22 * SlHash(c + 3.1);
                float k = 1.0 - saturate(length(d + o - f) / r);
                best = max(best, k);
            }
            return smoothstep(0.0, 0.5, best);
        }

        // 기와 지붕: 엇갈린 기와 줄, 윗 기와가 드리운 그늘, 기와마다 다른 색, 이끼와 깨진 기와.
        // tu = (처마를 따라 m, 비탈을 따라 m, 씨앗). n 은 기와 굴곡만큼 살짝 기운다.
        // 기와 지붕: 줄마다 엇갈린 기와, 기와마다 다른 색(가끔 새로 갈아 끼운 밝은 기와·그을린 기와),
        // 비탈을 따라 흘러내린 빗물 줄, 처마 쪽에 짙은 이끼, 둥근 기와의 그늘.
        // tu = (처마를 따라 m, 비탈을 따라 m, 씨앗, 처마 길이: 0 이 아니면 가끔 포탄에 뚫린 구멍과 드러난 서까래).
        float3 SlRoof(float4 tu, float3 col, inout float3 n)
        {
            // 기와 줄이 자로 잰 듯 곧지 않고 조금씩 물결친다
            float rowF = tu.y * 3.3 + (SlNoise(float2(tu.x * 0.9, tu.z * 3.0)) - 0.5) * 0.12, row = floor(rowF), fy = frac(rowF);
            float colF = tu.x * 4.2 + row * 0.5, cid = floor(colF), fx = frac(colF);
            float h = SlHash(float2(cid, row) + tu.z * 7.31);
            float h2 = SlHash(float2(row, cid) * 1.37 + tu.z * 3.1);
            float3 c = col * (0.78 + 0.34 * h);
            c = h2 > 0.94 ? col * float3(1.20, 1.08, 0.98) : c;
            c = h2 < 0.015 ? c * 0.55 : c;
            float streak = SlNoise(float2(tu.x * 3.0, tu.y * 0.25) + tu.z);
            c *= 0.88 + 0.18 * streak;
            float moss = smoothstep(0.50, 0.82, SlNoise(tu.xy * 0.45 + tu.z * 3.1) * 0.7 + SlNoise(tu.xy * 2.1) * 0.3);
            moss = saturate(moss + (1.0 - smoothstep(0.0, 1.3, tu.y)) * 0.45 * smoothstep(0.35, 0.7, SlNoise(tu.xy * 1.7 + 5.0)));
            c = lerp(c, c * float3(0.52, 0.60, 0.40), moss * 0.80);
            // 해마다 갈아 끼운 기와 무리: 오래돼 잿빛 갈색으로 바랜 판과 새로 얹어 붉은 판이 얼룩덜룩 섞인다
            float patch = SlNoise(tu.xy * float2(0.32, 0.55) + tu.z * 5.3) * 0.75 + SlNoise(float2(cid, row) * 0.37 + tu.z) * 0.25;
            c = lerp(c, c * float3(0.80, 0.72, 0.66) + 0.015, smoothstep(0.56, 0.76, patch) * 0.60);
            c = lerp(c, c * float3(1.12, 0.98, 0.88), (1.0 - smoothstep(0.12, 0.30, patch)) * 0.45);
            float lumR = dot(c, float3(0.30, 0.55, 0.15));
            c = lerp(c, lumR.xxx * float3(1.02, 0.98, 0.92), 0.14);   // 먼지 앉아 쨍한 주황이 아니게
            // 지의류: 기와 위에 핀 잿빛·누런 동전 얼룩(무리 지어 핀다)
            float lich = smoothstep(0.74, 0.86, SlNoise(tu.xy * 8.5 + tu.z * 1.7)) * smoothstep(0.35, 0.65, SlNoise(tu.xy * 0.8 + tu.z + 2.0));
            c = lerp(c, float3(0.62, 0.60, 0.46), lich * 0.55);
            // 처마 쪽은 빗물 자국과 그늘로 짙다
            c *= lerp(0.78, 1.0, smoothstep(0.0, 0.7, tu.y));
            float lip = smoothstep(0.0, 0.35, fy - (h - 0.5) * 0.12);   // 장마다 조금씩 어긋나 얹힌다
            float barrel = sin(fx * 3.14159);
            c *= lerp(0.42, 1.0, lip) * (0.86 + 0.18 * fy) * (0.62 + 0.42 * barrel);
            // 기와 골의 굴곡을 빛에도 준다: 볼록한 등은 햇빛을 받아 반짝이고 골과 아랫단 그늘은 짙다(가까이서만)
            float fineR = 1.0 - smoothstep(0.15, 0.45, fwidth(tu.x) * 4.2);
            float3 eave = cross(float3(0.0, 1.0, 0.0), n);
            if (dot(eave, eave) > 1e-4)
            {
                eave = normalize(eave);
                float3 upS = cross(n, eave);
                n = normalize(n + (eave * cos(fx * 3.14159) * 0.55 - upS * (1.0 - lip) * 0.45) * fineR * (1.0 - _SlPbr));   // 사진 기와가 있으면 그 법선을 쓴다
            }
            if (_SlPbr > 0.001)
            {
                // 사진 기와(CC0): 결은 사진, 지붕마다 정한 색·이끼·바랜 판·처마 그늘은 예전 그대로
                float2 ru = tu.xy / 2.4 + tu.z * 0.37;
                float3 cp = SlPbrTint(SAMPLE_TEXTURE2D(_SlRoofAlb, sampler_SlGrassAlb, ru).rgb, _SlMeanRoof.rgb, col * 0.92);
                cp = lerp(cp, cp * float3(0.80, 0.72, 0.66) + 0.015, smoothstep(0.56, 0.76, patch) * 0.50);
                cp = lerp(cp, cp * float3(0.52, 0.60, 0.40), moss * 0.70);
                cp = lerp(cp, float3(0.62, 0.60, 0.46), lich * 0.40);
                cp *= lerp(0.80, 1.0, smoothstep(0.0, 0.7, tu.y));
                c = lerp(c, cp, _SlPbr);
                float3 ev = cross(float3(0.0, 1.0, 0.0), n);
                if (dot(ev, ev) > 1e-4)
                {
                    ev = normalize(ev);
                    float2 rn = UnpackNormal(SAMPLE_TEXTURE2D(_SlRoofNrm, sampler_SlGrassAlb, ru)).xy;
                    n = normalize(n + (ev * rn.x + cross(n, ev) * rn.y) * 0.9 * _SlPbr);
                }
            }
            c *= h > 0.996 ? 0.22 : 1.0;
            if (tu.w > 3.0 && SlHash(float2(tu.z * 1.31, 4.7)) > 0.76)
            {
                float2 hc = float2(tu.w * (0.2 + 0.6 * SlHash(float2(tu.z, 8.1))), 0.9 + 1.1 * SlHash(float2(tu.z, 2.3)));
                float2 hr = float2(1.0 + 0.8 * SlHash(float2(tu.z, 5.5)), 0.7 + 0.4 * SlHash(float2(tu.z, 6.6)));
                float r = length((tu.xy - hc) / hr) + (SlNoise(tu.xy * 2.2 + tu.z) - 0.5) * 0.55 + (SlNoise(tu.xy * 7.0) - 0.5) * 0.25;
                float3 wood = float3(0.20, 0.14, 0.09);
                float raf = 1.0 - smoothstep(0.035, 0.06, abs(frac(tu.x / 0.6) - 0.5) * 0.6);
                float bat = (1.0 - smoothstep(0.02, 0.035, abs(frac(tu.y / 0.33) - 0.5) * 0.33)) * step(0.62, r);
                float3 inside = float3(0.05, 0.045, 0.04);
                inside = lerp(inside, wood * 0.75, bat);
                inside = lerp(inside, wood, raf);
                float soot = 1.0 - smoothstep(1.0, 2.2, r);
                float rim = smoothstep(0.90, 1.0, r) * (1.0 - smoothstep(1.0, 1.12, r));
                c *= 1.0 - 0.55 * soot;
                c = lerp(c, c * 0.35, rim);
                c = r < 1.0 ? inside : c;
            }
            return c;
        }

        // 가파른 물가 비탈: 가로로 쌓인 흙켜(짙은 진흙 층과 밝은 모래 층), 박힌 자갈, 위에서 늘어진 풀.
        // 비탈이 보는 쪽에 따라 (x, y) 와 (z, y) 무늬를 섞는다(늘어진 무늬가 생기지 않게).
        float3 SlBankPat(float2 q, float3 bare, float3 veg)
        {
            float sN = SlNoise(float2(q.x * 0.18, q.y * 2.8)) * 0.65 + SlNoise(float2(q.x * 0.6, q.y * 7.0)) * 0.35;
            float3 c = bare * (0.58 + 0.42 * sN);
            // 흙켜: 크게 휘고 군데군데 끊겨 위에서 봐도 등고선처럼 줄지어 보이지 않게 한다
            float layerF = frac(q.y * 0.85 + SlNoise(q * 0.22) * 1.6 + SlNoise(q * 0.9) * 0.3);
            float clay = smoothstep(0.55, 0.62, layerF) * (1.0 - smoothstep(0.80, 0.88, layerF));
            clay *= smoothstep(0.35, 0.65, SlNoise(q * 0.4 + 9.0));
            c = lerp(c, c * float3(0.62, 0.52, 0.44), clay * 0.45);
            float peb = SlPebbles(q * 3.2);
            c = lerp(c, bare * 1.25 + 0.03, smoothstep(0.55, 0.85, peb) * 0.45);
            float tuft = smoothstep(0.58, 0.80, SlNoise(q * 0.9 + 3.0) * 0.7 + SlNoise(q * 3.5) * 0.3);
            c = lerp(c, veg * 0.75, tuft * 0.55);
            return c;
        }
        float3 SlBank(float3 wp, float3 n, float3 bare, float3 veg)
        {
            float wx = n.z * n.z, wz = n.x * n.x;
            float3 a = SlBankPat(wp.xy, bare, veg), b = SlBankPat(wp.zy + 17.0, bare, veg);
            float3 c = (a * wx + b * wz) / max(wx + wz, 1e-3);
            if (_SlPbr > 0.001)
            {
                // 사진 재질: 파낸 흙벽(세로로 긁힌 결)을 두 방향에서 비춰 섞는다
                float3 pa = SAMPLE_TEXTURE2D(_SlBankAlb, sampler_SlGrassAlb, wp.xy / 2.6).rgb;
                float3 pb = SAMPLE_TEXTURE2D(_SlBankAlb, sampler_SlGrassAlb, (wp.zy + 17.0) / 2.6).rgb;
                float3 pc = SlPbrTint((pa * wx + pb * wz) / max(wx + wz, 1e-3), _SlMeanBank.rgb, bare * 0.85);
                c = lerp(c, pc, _SlPbr * 0.85);
            }
            // 물가 띠: 물 높이(1.5 m) 바로 위는 물이 스며 짙고 차가운 진흙
            float wetK = 1.0 - smoothstep(1.5, 1.95 + SlNoise(wp.xz * 0.6) * 0.35, wp.y);
            return lerp(c, c * float3(0.58, 0.56, 0.54), wetK * 0.65);
        }

        // 평지붕: 1 m 폭으로 겹쳐 깐 방수포 줄(겹친 자리의 그늘과 밝은 턱), 줄마다 다른 이음매,
        // 흩뿌린 자갈, 고인 물이 마른 얼룩, 새로 덧댄 짙은 조각, 이끼. tu = (월드 x m, 월드 z m, 씨앗).
        float3 SlFlatRoof(float3 tu, float3 col)
        {
            float sy = tu.y, row = floor(sy), fy = frac(sy);
            float h = SlHash(float2(row, tu.z));
            float3 c = col * (0.90 + 0.16 * h);
            c *= lerp(0.66, 1.0, smoothstep(0.0, 0.05, fy));
            c *= 1.0 + 0.10 * (1.0 - smoothstep(0.05, 0.11, fy)) * smoothstep(0.0, 0.05, fy);
            float fx = frac((tu.x + h * 5.0) / 4.5);
            c *= lerp(0.72, 1.0, smoothstep(0.0, 0.012, fx));
            float g = SlPebbles(tu.xy * 7.0);
            c *= 0.90 + 0.18 * g;
            float st = smoothstep(0.55, 0.82, SlNoise(tu.xy * 0.28 + tu.z) * 0.7 + SlNoise(tu.xy * 1.1) * 0.3);
            c *= 1.0 - 0.28 * st;
            float2 pc = floor(tu.xy / 3.0), pf = frac(tu.xy / 3.0);
            float ph = SlHash(pc + tu.z * 1.7);
            float inP = step(0.78, ph) * step(0.18, pf.x) * step(pf.x, 0.74) * step(0.25, pf.y) * step(pf.y, 0.68);
            c *= lerp(1.0, 0.70, inP);
            float moss = smoothstep(0.70, 0.92, SlNoise(tu.xy * 0.6 + tu.z * 2.3 + 9.0) * 0.6 + SlNoise(tu.xy * 3.0) * 0.4);
            c = lerp(c, float3(0.20, 0.22, 0.12), moss * 0.55);
            return c;
        }

        // 회칠 벽: 얼룩, 아래쪽 흙탕, 빗물 줄, 회칠이 떨어져 드러난 벽돌. wu = (벽을 따라 m, 땅에서 높이 m, 씨앗).
        float3 SlWall(float3 wu, float3 col, inout float3 n)
        {
            float3 c = col;
            float mott = SlNoise(wu.xy * 1.3 + wu.z) * 0.6 + SlNoise(wu.xy * 5.0 + wu.z) * 0.4;
            c *= 0.90 + 0.14 * mott;
            // 석회 칠을 여러 번 덧바른 자리: 누렇게 바랜 곳과 새로 칠해 희푸른 곳이 수 m 단위로 번갈아
            float lw = SlNoise(wu.xy * 0.35 + wu.z * 3.0);
            c *= lerp(float3(0.97, 0.98, 1.00), float3(1.05, 1.00, 0.89), lw);
            // 밑동 걸레받이: 땅에서 45cm 쯤 짙게 칠하거나 거친 돌로 두른 띠, 위쪽 경계엔 짧은 그늘
            float plY = 0.45 + (SlNoise(float2(wu.x * 3.0, wu.z)) - 0.5) * 0.02;
            float pl = 1.0 - smoothstep(plY - 0.015, plY, wu.y);
            c = lerp(c, col * float3(0.60, 0.57, 0.53) * (0.86 + 0.26 * mott), pl * 0.85);
            c *= 1.0 - 0.22 * (smoothstep(plY - 0.01, plY + 0.005, wu.y) * (1.0 - smoothstep(plY + 0.005, plY + 0.06, wu.y)));
            float grime = saturate(1.0 - wu.y / 1.4);
            c *= 1.0 - 0.30 * grime * (0.6 + 0.4 * SlNoise(wu.xy * float2(3.0, 1.0)));
            float streak = smoothstep(0.62, 0.95, SlNoise(float2(wu.x * 2.2, wu.y * 0.15 + wu.z)));
            c *= 1.0 - 0.14 * streak;
            float chip = smoothstep(0.80, 0.83, SlNoise(wu.xy * 1.6 + wu.z * 1.7 + 11.0) * 0.7 + SlNoise(wu.xy * 4.3) * 0.3) * smoothstep(0.3, 0.8, wu.y);
            float by = wu.y * 6.0, bx = wu.x * 2.5 + floor(by) * 0.5;
            float3 brick = float3(0.50, 0.22, 0.14) * (0.78 + 0.34 * SlHash(floor(float2(bx, by))));
            brick *= lerp(0.50, 1.0, smoothstep(0.0, 0.12, frac(by)) * smoothstep(0.0, 0.05, frac(bx)));
            if (_SlPbr > 0.001)
            {
                // 사진 회반죽(CC0): 집마다 정한 칠 색에 맞추고, 얼룩·걸레받이·빗물 줄은 예전 무늬의 밝기 비율로 얹는다.
                // 회반죽이 떨어진 자리는 사진 벽돌이 드러난다(전쟁터라 예전보다 조금 더 많이).
                float2 wuv = float2(wu.x, wu.y) / 2.2 + wu.z * 0.53;
                float3 mod = c / max(col, 1e-3);
                float3 cp = SlPbrTint(SAMPLE_TEXTURE2D(_SlPlasterAlb, sampler_SlGrassAlb, wuv).rgb, _SlMeanPlaster.rgb, col) * mod;
                float3 bp = SAMPLE_TEXTURE2D(_SlBrickAlb, sampler_SlGrassAlb, float2(wu.x, wu.y) / 1.6 + wu.z).rgb * 0.95;
                float chip2 = smoothstep(0.74, 0.80, SlNoise(wu.xy * 0.9 + wu.z * 1.7 + 11.0) * 0.6 + SlNoise(wu.xy * 3.1) * 0.4) * smoothstep(0.3, 0.8, wu.y);
                float ch = max(chip, chip2);
                c = lerp(c, cp, _SlPbr);
                brick = lerp(brick, bp, _SlPbr);
                chip = lerp(chip, ch, _SlPbr);
                float3 ev = cross(float3(0.0, 1.0, 0.0), n);
                if (dot(ev, ev) > 1e-4)
                {
                    ev = normalize(ev);
                    float2 wn = UnpackNormal(SAMPLE_TEXTURE2D(_SlPlasterNrm, sampler_SlGrassAlb, wuv)).xy * (1.0 - ch);
                    n = normalize(n + (ev * wn.x + float3(0.0, 1.0, 0.0) * wn.y) * 0.8 * _SlPbr);
                }
            }
            return lerp(c, brick, chip);
        }

        // 구름 그림자(해가 가려지는 정도 0..1)
        float SlCloud(float2 xz)
        {
            float t = _Time.y;
            return smoothstep(0.46, 0.72, SlFbm(xz * 0.0065 + float2(t * 0.0045, t * 0.0028)));
        }

        float SlBumpH(float2 uv, float m)
        {
            float grass = SlNoise(uv * 3.1) * 0.5 + SlNoise(uv * 11.0) * 0.5;
            float patch = smoothstep(0.48, 0.72, SlNoise(uv * 0.25 + 4.0));
            float soil = SlNoise(uv * 1.3) * 0.55 + SlNoise(uv * 4.1) * 0.30 + SlNoise(uv * 9.0) * 0.12 + SlPebbles(uv * 2.4) * 0.45 * patch;   // 흙덩이 결 + 군데군데 자갈
            return lerp(grass * 0.5, soil, m);
        }

        // 팬 구멍: 4m 칸 가운데 넷에 하나꼴로 둥글거나 길쭉한 구멍(1 = 한가운데, 0 = 밖)
        float SlHoles(float2 p)
        {
            float2 i = floor(p), f = frac(p);
            float best = 0;
            for (int y = -1; y <= 1; y++)
            for (int x = -1; x <= 1; x++)
            {
                float2 c = i + float2(x, y);
                if (SlHash(c + 2.9) < 0.72) continue;
                float2 dd = float2(x, y) + float2(SlHash(c + 4.1), SlHash(c + 8.3)) * 0.6 + 0.2 - f;
                dd.x *= 1.0 + 0.6 * SlHash(c + 1.1);
                float r = 0.20 + 0.20 * SlHash(c + 6.6);
                best = max(best, 1.0 - saturate(length(dd) / r));
            }
            return best;
        }

        // 잎뭉치: 칸마다 흩어 놓은 점까지의 가장 가까운 거리로 만든 둥근 덩이 무늬(1 = 덩이 한가운데)
        float SlLeafCells(float2 p)
        {
            float2 i = floor(p), f = frac(p);
            float best = 9.0;
            for (int y = -1; y <= 1; y++)
            for (int x = -1; x <= 1; x++)
            {
                float2 d = float2(x, y);
                float2 o = float2(SlHash(i + d), SlHash(i + d + 17.7)) * 0.8 + 0.1;
                best = min(best, length(d + o - f));
            }
            return 1.0 - saturate(best * 1.35);
        }

        // 잎 한 장 한 장: 가장 가까운 칸까지 거리(x), 둘째 칸과의 차(y, 0 이면 잎 사이 틈), 그 잎의 난수 둘(zw)
        float4 SlLeafTile(float2 p)
        {
            float2 i = floor(p), f = frac(p);
            float b1 = 9.0, b2 = 9.0;
            float2 id = i;
            for (int y = -1; y <= 1; y++)
            for (int x = -1; x <= 1; x++)
            {
                float2 d = float2(x, y);
                float2 o = float2(SlHash(i + d), SlHash(i + d + 17.7)) * 0.8 + 0.1;
                float l = length(d + o - f);
                if (l < b1) { b2 = b1; b1 = l; id = i + d; }
                else if (l < b2) b2 = l;
            }
            return float4(b1, b2 - b1, SlHash(id + 3.3), SlHash(id + 41.9));
        }

        float SlLeafPat(float3 ws)
        {
            return SlLeafCells(float2(ws.x + ws.y * 0.7, ws.z - ws.y * 0.6) * 1.6);
        }

        // 바늘잎: 가지 방향(법선의 수평 성분)을 따라 뻗은 가는 줄 무늬(1 = 바늘 뭉치 한가운데)
        float SlNeedle(float3 ws, float3 n)
        {
            float2 r = n.xz + float2(1e-4, 0.0);
            r = normalize(r);
            float2 t = float2(-r.y, r.x);
            float s = dot(ws.xz, t) * 6.0 + SlNoise(ws.xz * 2.3 + ws.y) * 2.2 + ws.y * 1.7;
            float along = dot(ws.xz, r) * 1.6 + ws.y * 0.8;
            float stripe = saturate(1.0 - abs(frac(s) - 0.5) * 2.3);
            return stripe * (0.55 + 0.45 * SlNoise(float2(along, floor(s) * 3.1)));
        }

        // 잎 달린 부분인가: 나무 흔들림 표시(-2)이면서 잎 떨림 값이 있는 꼭짓점
        bool SlIsLeaf(float4 uv1) { return uv1.x < -1.5 && uv1.x > -2.5 && uv1.z > 0.001; }
        bool SlIsBlade(float4 uv1) { return uv1.x < -0.5 && uv1.x > -1.5; }

        // 잎 덩어리 가장자리(카메라를 비스듬히 보는 면)를 잎뭉치 모양으로 뜯어내 매끈한 공 윤곽을 없앤다
        void SlLeafClip(float3 ws, float3 n, float4 uv1)
        {
            if (SlIsLeaf(uv1))
            {
                float ndv = abs(dot(normalize(n), normalize(_WorldSpaceCameraPos - ws)));
                float pat = uv1.w > 0.5 ? SlNeedle(ws, n) * 0.9 + 0.05 : SlLeafPat(ws);
                clip(pat + 0.25 - (1.0 - ndv) * 1.25);
            }
        }

        // 밭 배치: 살짝 돌린 격자를 줄마다 엇갈리게 놓는다(TerrainView.FieldAt 과 같은 계산).
        // 돌려주는 값 = (종류 0 풀밭·1 밀밭·2 갈아엎은 밭·3 묵정밭·4 줄 작물, 밭 가장자리까지 m, 고랑을 가로지르는 좌표 m, 씨앗)
        // dir = 고랑을 가로지르는 좌표가 커지는 땅 위 방향
        float4 SlFieldAt(float2 p, out float2 dir)
        {
            const float ca = 0.94604, sa = 0.32404;   // 0.33 rad
            float2 q = float2(ca * p.x + sa * p.y, -sa * p.x + ca * p.y);
            float j = floor(q.y / 36.0);
            float qx = q.x + SlHash(float2(j, 7.0)) * 48.0;
            float i = floor(qx / 48.0);
            float lx = qx - i * 48.0, ly = q.y - j * 36.0;
            float2 id = float2(i, j);
            float h = SlHash(id + float2(3.1, 5.7));
            float kind = h < 0.40 ? 0.0 : (h < 0.55 ? 1.0 : (h < 0.70 ? 2.0 : (h < 0.84 ? 3.0 : 4.0)));
            float edge = min(min(lx, 48.0 - lx), min(ly, 36.0 - ly));
            bool alongX = SlHash(id + float2(11.0, 2.0)) > 0.5;
            dir = alongX ? float2(ca, sa) : float2(-sa, ca);
            return float4(kind, edge, alongX ? lx : ly, SlHash(id + float2(1.7, 9.2)));
        }

        // 밭 겉면. fw = 밭으로 써도 되는 땅 정도(TerrainView 가 풀밭 한가운데만 1 로 준다).
        // 빗방울 동그라미: 칸마다 한 방울씩 떨어져 동그라미가 퍼지며 옅어진다(웅덩이·물 위)
        float SlRainRings(float2 uv, float t)
        {
            float r = 0;
            for (int k = 0; k < 2; k++)
            {
                float2 q = uv * 1.7 + k * 0.37;
                float2 id = floor(q);
                float2 f = frac(q);
                float h = SlHash(id + k * 13.1);
                float ph = frac(t * 1.1 + h);
                float2 c = float2(0.2 + 0.6 * SlHash(id + 3.7 + floor(t * 1.1 + h)), 0.2 + 0.6 * SlHash(id + 8.1 + floor(t * 1.1 + h)));
                float d = length(f - c);
                float rad = ph * 0.38;
                r += saturate(1.0 - abs(d - rad) / 0.035) * (1.0 - ph) * (1.0 - ph);
            }
            return r;
        }

        // 눈 덮인 땅 색(선형): 햇빛 쪽은 흰데 아주 살짝 푸르고, 바람 자국 따라 결이 진다
        float3 SlSnowCol(float2 uv)
        {
            float drift = SlNoise(uv * 0.18) * 0.6 + SlNoise(uv * 0.9) * 0.3 + SlNoise(uv * 4.0) * 0.1;
            return float3(0.74, 0.77, 0.83) * (0.84 + 0.22 * drift);
        }

        // 줄 작물 포기 하나: along = 줄 따라 m, across = 두둑 한가운데에서 가로 m.
        // 돌려주는 값 = (덮인 정도 0..1(1 = 포기 한가운데), 포기 중심에서 본 방향(줄 따라, 가로; 반지름으로 나눔), 포기 난수)
        float4 SlCrop(float along, float across, float rowI, float seed)
        {
            const float sp = 0.48;
            float j = floor(along / sp);
            float4 best = float4(0, 0, 0, 0);
            for (int t = -1; t <= 1; t++)
            {
                float c = j + t;
                float2 id = float2(c, rowI) + seed * 31.0;
                float h = SlHash(id);
                if (h < 0.08) continue;   // 군데군데 빈 자리(죽었거나 뽑혔다)
                float2 ctr = float2((c + 0.5) * sp + (SlHash(id + 3.3) - 0.5) * 0.12, (SlHash(id + 5.1) - 0.5) * 0.07);
                float R = 0.19 + 0.11 * SlHash(id + 7.7);
                float2 d = float2(along, across) - ctr;
                float ang = atan2(d.y, d.x);
                float lob = 0.80 + 0.20 * cos(ang * 5.0 + h * 20.0);   // 잎 다섯 장이 둥글게 펼쳐진 테두리
                float q = length(d) / (R * lob);
                float cover = 1.0 - q;
                if (cover > best.x) best = float4(cover, d / R, h);
            }
            return best;
        }

        float3 SlField(float2 uv, float3 grass, float3 veg, float3 bare, float wet, float fw, inout float3 n)
        {
            float2 fd;
            float4 f = SlFieldAt(uv, fd);
            float k = fw * smoothstep(1.5, 2.0, f.y);
            if (k < 0.001 || f.x < 0.5) return grass;
            float r = f.z;
            float3 fc = grass;
            if (f.x > 3.5)
            {
                // 줄 작물: 북돋운 두둑 위에 양배추·사탕무 포기가 한 줄로 난다.
                // 가까이서는 포기마다 잎 다섯 장이 둥글게 펼쳐져 볕을 받고, 해 반대쪽 흙에 그늘을 드리운다. 멀면 줄무늬로 잦아든다
                float row = 1.0 - smoothstep(0.10, 0.26, abs(frac(r / 0.9) - 0.5) * 0.9);
                float ac = frac(r / 0.9) - 0.5;
                float3 soilF = bare * (0.66 + 0.20 * SlNoise(uv * 1.7) + 0.08 * SlNoise(uv * 6.0)) * (1.0 - 0.3 * wet);
                soilF *= 0.90 + 0.14 * cos(ac * 6.2832);   // 두둑 위는 마르고 밝고, 고랑은 축축하고 짙다
                float plant = smoothstep(0.30, 0.60, SlNoise(uv * 2.4 + f.w * 40.0));
                float3 leafBase = veg * float3(0.72, 0.88, 0.62);
                float3 farC = lerp(soilF, leafBase * (0.80 + 0.35 * SlNoise(uv * 3.3)), row * (0.35 + 0.65 * plant));
                float fine = 1.0 - smoothstep(0.035, 0.08, fwidth(uv.x));
                float3 nearC = farC;
                if (fine > 0.001)
                {
                    float2 ad = float2(-fd.y, fd.x);
                    float along = dot(uv, ad), rowI = floor(r / 0.9);
                    float4 pc = SlCrop(along, ac * 0.9, rowI, f.w);
                    float leaf = smoothstep(0.0, 0.06, pc.x);
                    // 잎: 포기마다 빛깔이 조금 다르고(푸른 양배추, 붉은 줄기 사탕무), 가운데 속잎은 연하다
                    float3 lc = leafBase * (0.82 + 0.30 * pc.w);
                    lc = lerp(lc, lc * float3(1.25, 0.70, 0.75), step(0.82, frac(f.w * 7.0 + 0.3)) * 0.6);
                    float rr = saturate(1.0 - pc.x);
                    lc = lerp(lc * 1.22 + 0.01, lc, smoothstep(0.15, 0.45, rr));
                    // 잎 사이 갈피는 그늘지고, 잎맥 쪽은 살짝 밝다
                    float ang = atan2(pc.z, pc.y);
                    float gap = smoothstep(-0.55, -0.95, cos(ang * 5.0 + pc.w * 20.0)) * smoothstep(0.15, 0.5, rr);
                    lc *= 1.0 - 0.35 * gap;
                    lc *= 0.92 + 0.12 * SlNoise(uv * 18.0);
                    // 흙: 해 쪽에 포기가 있으면 그늘
                    float2 sunXZ = normalize(_MainLightPosition.xz + float2(1e-4, 0.0));
                    float4 ps = SlCrop(along + dot(sunXZ, ad) * 0.16, ac * 0.9 + dot(sunXZ, fd) * 0.16, rowI, f.w);
                    float sh = smoothstep(0.0, 0.10, ps.x) * (1.0 - leaf);
                    nearC = lerp(soilF * (1.0 - 0.45 * sh), lc, leaf);
                    // 둥근 포기 모양이 볕을 받게 법선을 바깥으로 기울이고, 두둑 비탈도 법선에 넣는다
                    float2 dw = ad * pc.y + fd * pc.z;
                    n = normalize(n + float3(dw.x, 0, dw.y) * 0.75 * leaf * fine * k + float3(fd.x, 0, fd.y) * sin(ac * 6.2832) * 0.30 * (1.0 - leaf) * fine * k);
                }
                fc = lerp(farC, nearC, fine);
            }
            else if (f.x > 2.5)
            {
                // 묵정밭: 누렇게 바랜 풀, 군데군데 푸른 얼룩
                float3 straw = float3(0.34, 0.33, 0.11) * (0.85 + 0.30 * SlNoise(uv * 0.7));
                fc = lerp(grass, straw, 0.50 + 0.35 * SlNoise(uv * 0.15 + f.w * 9.0));
                // 묵은 풀포기: 포기 하나하나가 둥글게 솟고 포기 사이 밑동은 그늘져 매끈한 노란 판이 아니라 거친 풀밭으로 읽힌다
                float2 wq = float2(dot(uv, float2(0.8, 0.6)), dot(uv, float2(-0.6, 0.8)));
                float tus = SlLeafCells(uv * 1.7 + f.w * 7.0 + float2(SlNoise(uv * 0.9), SlNoise(uv * 0.9 + 5.0)) * 0.6);
                float tfine = 1.0 - smoothstep(0.30, 0.70, fwidth(uv.x) * 1.7);
                fc *= lerp(1.0, 0.66 + 0.44 * tus, tfine);
                // 누운 마른 잎 결(가까이서만)
                float efine = 1.0 - smoothstep(0.35, 0.80, fwidth(uv.x) * 9.0);
                fc *= lerp(1.0, 0.80 + 0.32 * SlNoise(float2(wq.x * 3.0, wq.y * 16.0)), efine);
                // 새로 돋은 푸른 풀이 군데군데, 흰 씨앗 머리, 드문드문 개양귀비·수레국화
                fc = lerp(fc, grass * 0.92, smoothstep(0.55, 0.75, SlNoiseR(uv * 0.35 + f.w * 3.0)) * 0.55);
                fc = lerp(fc, float3(0.74, 0.70, 0.55), SlPebbles(uv * 9.0 + f.w * 11.0) * efine * tus * 0.22);
                float wf = SlPebbles(uv * 5.5 + 23.0) * step(0.72, SlNoise(uv * 0.4 + f.w * 6.0)) * (1.0 - smoothstep(0.3, 0.8, fwidth(uv.x) * 5.5));
                fc = lerp(fc, lerp(float3(0.62, 0.07, 0.04), float3(0.22, 0.30, 0.62), step(0.65, SlNoise(uv * 1.1 + 40.0))), wf * 0.8);
            }
            else if (f.x > 1.5)
            {
                // 갈아엎은 밭: 볕 받은 이랑과 그늘진 고랑, 흙덩이
                float ph = r / 0.75 * 6.2832;
                float rid = sin(ph);
                fc = bare * float3(0.92, 0.84, 0.78) * (0.68 + 0.16 * rid + 0.10 * SlNoise(uv * 2.5) + 0.08 * SlNoise(uv * 0.3)) * (1.0 - 0.35 * wet);
                n = normalize(n + float3(fd.x, 0, fd.y) * cos(ph) * 0.40 * k);
            }
            else
            {
                // 밀밭: 금빛, 기계가 지나간 두 줄 자국, 바람에 이삭이 물결친다
                float t = _Time.y;
                float d = abs(frac(r / 12.0) - 0.5) * 12.0;
                float tram = 1.0 - smoothstep(0.10, 0.28, abs(d - 0.9));
                float wave = SlNoise(uv * 0.07 + float2(t * 0.30, t * 0.11)) * 0.6 + SlNoise(uv * 0.19 + float2(t * 0.55, t * 0.2)) * 0.4;
                float3 gold = lerp(float3(0.60, 0.40, 0.10), float3(0.50, 0.42, 0.13), SlNoise(uv * 0.05 + f.w * 7.0));
                gold = lerp(gold, float3(0.42, 0.42, 0.14), smoothstep(0.55, 0.85, f.w));   // 덜 익은 보리밭은 푸르스름하다
                fc = gold * (0.78 + 0.06 * sin(r * 25.0) + 0.32 * wave + 0.10 * SlNoise(uv * 1.3)) * (0.90 + 0.18 * SlNoise(uv * 0.45));
                // 이삭 결: 바람 쪽으로 기운 잔 결과 이삭 알갱이(가까이서만, 멀면 흐려진다)
                float2 wq = float2(dot(uv, float2(0.8, 0.6)), dot(uv, float2(-0.6, 0.8)));
                float efine = 1.0 - smoothstep(0.35, 0.80, fwidth(uv.x) * 9.0);
                float ears = SlNoise(float2(wq.x * 5.0, wq.y * 24.0)) * 0.6 + SlPebbles(uv * 9.0 + f.w * 13.0) * 0.4;
                fc *= lerp(1.0, 0.74 + 0.40 * ears, efine);
                // 비바람에 쓰러진 자리: 누운 줄기가 볕을 되비쳐 밝다
                float lodge = smoothstep(0.74, 0.86, SlNoiseR(uv * 0.21 + f.w * 5.0));
                fc = lerp(fc, fc * 1.18 + 0.015, lodge * 0.7);
                // 밭머리: 가장자리 몇 m 는 이삭이 성기고 풀과 개양귀비가 섞인다
                float head = 1.0 - smoothstep(2.0, 3.4, f.y + (SlNoise(uv * 0.8) - 0.5) * 0.8);
                fc = lerp(fc, lerp(fc * 0.80, grass, 0.35), head * 0.6);
                float poppy = SlPebbles(uv * 5.0 + 17.0) * head * step(0.55, SlNoise(uv * 0.5 + 3.0)) * (1.0 - smoothstep(0.3, 0.8, fwidth(uv.x) * 5.0));
                fc = lerp(fc, float3(0.62, 0.07, 0.04), poppy * 0.85);
                fc = lerp(fc, bare * 0.75, tram * 0.55);
            }
            return lerp(grass, fc, k);
        }

        // 땅 겹 섞기. 돌려주는 값: 바탕색. m = 맨흙 정도(경계 포함).
        float3 SlGround(float2 uv, float3 veg, float3 bare, float bareW, float wet, float fw, inout float3 n, out float m)
        {
            float e = SlFbm(uv * 0.45) * 0.6 + SlNoiseR(uv * 0.11) * 0.4;
            float base = bareW + (e - 0.5) * 0.95;
            // 길섶: 경계 띠 안에서만 잔 얼룩으로 흔들어 풀 다발이 흙 쪽으로 삐져나오고 흙이 풀 사이로 파고든다
            float band = 1.0 - saturate(abs(base - 0.5) / 0.24);
            float tuft = SlNoise(uv * 2.3 + 3.7) * 0.62 + SlNoise(uv * 6.1 + 1.3) * 0.38;
            // 풀포기: 경계 가까이선 풀이 둥근 포기로 끊겨 포기 사이로 흙이 드러나고, 흙 쪽엔 외딴 풀포기가 남는다(물감 칠한 듯 매끈한 경계 대신)
            float2 tw = uv + float2(SlNoise(uv * 1.7 + 2.0), SlNoise(uv * 1.7 + 9.0)) * 0.55;   // 포기 모양이 동글동글하지 않게 비튼다
            float tc = SlLeafCells(tw * 2.6 + 1.1) * 0.6 + SlLeafCells(tw * 6.1 + 4.2) * 0.25 + SlNoise(uv * 9.0) * 0.15;
            float bandW = 1.0 - saturate(abs(base - 0.5) / 0.30);
            float tg = 0.42 - tc;
            // 풀 가장자리 털: 잔 풀잎이 흙 쪽으로 삐죽삐죽 나와 물감 칠한 매끈한 테두리가 안 되게(가까이서만)
            float frF = 1.0 - smoothstep(0.35, 0.80, fwidth(uv.x) * 17.0);
            float fr = SlNoise(uv * 17.0 + 2.0) * 0.6 + SlNoise(uv * 34.0 + 5.0) * 0.4;
            float mv = base + (tuft - 0.5) * 0.30 * band + (tg > 0.0 ? tg * 0.60 : tg * 0.28) * bandW + (fr - 0.5) * 0.18 * bandW * frF;
            m = smoothstep(0.43, 0.57, mv);
            float tEdge = (1.0 - abs(m * 2.0 - 1.0)) * bandW;   // 풀포기 가장자리

            float g1 = SlNoise(uv * 0.08), g2 = SlNoise(uv * 0.6), g3 = SlNoise(uv * 3.1), g4 = SlNoise(uv * 11.0);
            float3 grass = veg * (0.78 + 0.30 * g1 + 0.14 * SlNoiseR(uv * 0.6)) * (0.90 + 0.10 * g3) * (0.90 + 0.20 * g4);
            float dry = smoothstep(0.50, 0.75, SlNoiseR(uv * 0.05 + 13.1));
            grass = lerp(grass, grass * float3(1.20, 1.02, 0.60), dry * 0.65);
            // 아주 큰 얼룩(수십 m): 짙고 푸른 풀밭과 볕에 누렇게 바랜 풀밭이 번갈아 넓은 들판에 결을 준다
            float big = SlNoiseR(uv * 0.022 + 7.7);
            grass *= lerp(float3(0.84, 0.94, 0.92), float3(1.10, 1.03, 0.84), big);
            float clump = smoothstep(0.50, 0.78, SlNoiseR(uv * 0.9 + 5.3));
            grass *= 1.0 - 0.22 * clump;
            // 풀잎 결: 포기마다 누운 방향으로 가는 줄이 나 있어 가까이서 매끈한 칠이 아니라 풀밭으로 읽힌다(멀면 흐려진다)
            float bA = SlNoise(float2(uv.x * 2.0, uv.y * 12.0)), bB = SlNoise(float2(uv.y * 2.0 + 9.0, uv.x * 12.0 + 3.0));
            float bC = SlNoise(float2((uv.x + uv.y) * 1.4 + 4.0, (uv.x - uv.y) * 8.5));
            float bsel = SlNoise(uv * 0.55 + 6.0);
            float blades = lerp(lerp(bA, bB, smoothstep(0.35, 0.50, bsel)), bC, smoothstep(0.55, 0.70, bsel));
            float bfine = 1.0 - smoothstep(0.35, 0.80, fwidth(uv.x) * 12.0);
            grass *= lerp(1.0, 0.84 + 0.28 * blades, bfine);
            // 바람 결: 바람에 눕은 풀이 볕을 되비쳐 밝은 띠가 들판을 천천히 지나간다
            float windB = SlNoise(float2(dot(uv, float2(0.8, 0.6)) * 0.10 - _Time.y * 0.12, dot(uv, float2(-0.6, 0.8)) * 0.04 + 2.0));
            grass *= 1.0 + 0.10 * smoothstep(0.55, 0.85, windB);
            // 들꽃: 드문드문 노랑·흰 점
            // 꽃송이는 작게(지름 10~15cm): 멀리서는 점이 뭉개지기 전에 옅어진다
            float fl = SlPebbles(uv * 4.5 + 31.0) * step(0.80, SlNoiseR(uv * 0.12 + 9.0)) * (1.0 - smoothstep(0.3, 0.8, fwidth(uv.x) * 4.5));
            grass = lerp(grass, lerp(float3(0.95, 0.80, 0.20), float3(0.92, 0.92, 0.88), step(0.5, SlNoise(uv * 0.9 + 31.0))), fl * 0.8);
            float2 gN = 0, sN = 0;
            if (_SlPbr > 0.001)
            {
                // 사진 재질 풀밭: 결은 사진, 색과 큰 얼룩(마른 풀·누런 들판)은 예전 그대로
                float3 ga;
                SlPbrSample(TEXTURE2D_ARGS(_SlGrassAlb, sampler_SlGrassAlb), TEXTURE2D_ARGS(_SlGrassNrm, sampler_SlGrassAlb), uv, 2.2, ga, gN);
                float3 gp = SlPbrTint(ga, _SlMeanGrass.rgb, veg) * (0.86 + 0.26 * g1);
                gp = lerp(gp, gp * float3(1.20, 1.02, 0.60), dry * 0.65);
                gp *= lerp(float3(0.84, 0.94, 0.92), float3(1.10, 1.03, 0.84), big);
                gp *= 1.0 - 0.18 * clump;
                grass = lerp(grass, gp, _SlPbr * (1.0 - fl * 0.8));   // 들꽃 점은 남긴다
            }
            grass = SlField(uv, grass, veg, bare, wet, fw, n);

            float s1 = SlNoiseR(uv * 0.3), s2 = SlNoise(uv * 2.2), s3 = SlNoise(uv * 7.5);
            float3 soil = bare * (0.80 + 0.26 * s1 + 0.10 * s2 + 0.08 * s3);
            // 바퀴 자국 같은 결: 한 방향으로 길쭉한 줄무늬
            soil *= 0.94 + 0.08 * SlNoise(float2(uv.x * 0.25, uv.y * 3.0));
            float peb = SlPebbles(uv * 2.4) * smoothstep(0.48, 0.72, SlNoise(uv * 0.25 + 4.0));
            soil = lerp(soil, bare * (1.25 + 0.3 * SlHash(floor(uv * 2.4))) + 0.02, peb * 0.40);
            // 흙빛을 조금 가라앉혀 주황 판처럼 보이지 않게, 군데군데 짙은 진흙빛과 회색 흙이 섞인다
            float sl = dot(soil, float3(0.30, 0.59, 0.11));
            soil = lerp(soil, sl * float3(1.06, 0.98, 0.86), 0.22 + 0.18 * smoothstep(0.45, 0.75, SlNoise(uv * 0.21 + 6.0)));
            soil *= 0.90 + 0.14 * SlNoiseR(uv * 0.07 + 2.0);
            // 흙덩이: 볕 받은 윗면과 반대쪽 짧은 그늘(가까이서만)
            float cF = 1.0 - smoothstep(0.30, 0.70, fwidth(uv.x) * 5.2);
            float2 cq = uv * 5.2 + 11.0;
            float cp = SlPebbles(cq), cs2 = SlPebbles(cq + float2(0.06, 0.06));
            float cm = smoothstep(0.35, 0.70, SlNoise(uv * 0.6 + 8.0));
            soil = lerp(soil, soil * 1.16, cp * 0.40 * cF * cm);
            soil *= 1.0 - 0.40 * saturate(cs2 - cp) * cF * cm;
            soil *= 1.0 - 0.35 * wet;
            if (_SlPbr > 0.001)
            {
                // 사진 재질 흙: 밟혀 다져진 흙, 젖으면 발자국 팬 진창으로 넘어간다
                float3 sa, ma;
                float2 mN;
                SlPbrSample(TEXTURE2D_ARGS(_SlSoilAlb, sampler_SlGrassAlb), TEXTURE2D_ARGS(_SlSoilNrm, sampler_SlGrassAlb), uv, 3.0, sa, sN);
                SlPbrSample(TEXTURE2D_ARGS(_SlMudAlb, sampler_SlGrassAlb), TEXTURE2D_ARGS(_SlMudNrm, sampler_SlGrassAlb), uv + 31.7, 2.6, ma, mN);
                float3 sp = SlPbrTint(sa, _SlMeanSoil.rgb, bare);
                float3 mp = SlPbrTint(ma, _SlMeanMud.rgb, bare * 0.78);
                float wk = smoothstep(0.25, 0.85, wet + (SlNoise(uv * 0.4) - 0.5) * 0.3);
                sp = lerp(sp, mp, wk);
                sN = lerp(sN, mN, wk);
                sp *= (0.88 + 0.24 * s1) * (1.0 - 0.22 * wet);
                soil = lerp(soil, sp, _SlPbr);
            }
            // 풀포기 밑동 그늘: 풀 바로 바깥 흙에 얕은 그늘이 져 풀밭이 흙 위로 도톰하게 솟아 보인다
            float gsh = m * (1.0 - smoothstep(0.57, 0.68, mv)) * bandW;
            soil *= 1.0 - 0.20 * gsh;

            // 풀 쪽 길섶은 밟히고 먼지 앉아 누렇게 바래고, 흙 쪽 길섶은 썩은 풀이 섞여 거무스름하다(검은 테두리 대신)
            float vg = smoothstep(0.16, 0.50, base) * (1.0 - m);
            float vs = (1.0 - smoothstep(0.50, 0.80, base)) * m;
            grass = lerp(grass, grass * float3(1.10, 0.98, 0.66) * 0.96 + bare * 0.10, vg * 0.55);
            soil = lerp(soil, soil * float3(0.80, 0.77, 0.72), vs * 0.55);
            // 풀포기 둘레: 포기 밑동 그늘이 흙에 살짝 지고, 포기 끝은 볕에 바래 밝다
            grass *= 1.0 + 0.12 * tEdge * (1.0 - m);
            if (_SlPbr > 0.001)
            {
                float2 pn = lerp(gN, sN, m) * _SlPbr;
                n = normalize(n + float3(pn.x, 0.0, pn.y) * 0.9);
            }
            return lerp(grass, soil, m) * (1.0 - 0.12 * tEdge * m);
        }

        // 도로 바퀴 자국 깊이 0..1. a = 중심선에서 가로 거리(m). 차선 둘에 자국 두 줄씩, 살짝 구불구불하다.
        float SlRutDepth(float a, float along)
        {
            // 바퀴 자국은 길 따라 크게·잘게 굽이치고, 다른 차가 조금 비켜 지나간 두 번째 자국이 엇갈린다.
            // 깊이는 길 따라 짙어졌다 옅어진다(곧은 철길처럼 보이지 않게).
            float aa = abs(a + (SlNoise(float2(along * 0.05, 3.1)) - 0.5) * 0.8 + (SlNoise(float2(along * 0.21, 5.3)) - 0.5) * 0.22);
            float r1 = 1.0 - smoothstep(0.10, 0.36, abs(aa - 0.85));
            float r1b = (1.0 - smoothstep(0.08, 0.28, abs(aa - 1.22 - (SlNoise(float2(along * 0.13, 8.1)) - 0.5) * 0.35))) * smoothstep(0.35, 0.65, SlNoise(float2(along * 0.07, 4.4)));
            float r2 = 1.0 - smoothstep(0.12, 0.40, abs(aa - 2.60));
            float fade = 0.55 + 0.45 * SlNoise(float2(along * 0.09, 2.2));
            return max(max(r1, r1b * 0.7), r2 * 0.55) * fade;
        }

        // 도로 겉면: 자갈 알갱이, 차선 가운데 풀 띠, 눌려 짙은 바퀴 자국(법선까지), 자국에 고인 물웅덩이 비율.
        // road = (가로 거리 m, 자국 세기, 가로 방향 x, z)
        float3 SlRoad(float2 uv, float4 road, float3 veg, float3 bare, float3 albedo, float m, inout float3 n, out float puddle)
        {
            float k = road.y * m;
            float2 perp = road.zw;
            float along = dot(uv, float2(perp.y, -perp.x));
            float a = road.x;
            float rutRaw = SlRutDepth(a, along);
            float rut = rutRaw * k;
            // 다져진 길: 흙덩이 무늬를 누르고 고운 자갈 알갱이만 남긴다
            float grit = SlPebbles(uv * 7.0) * 0.6 + SlNoise(uv * 15.0) * 0.4;
            float3 packed = lerp(bare, dot(bare, float3(0.3, 0.59, 0.11)) * float3(1.02, 0.98, 0.92), 0.45) * (0.90 + 0.10 * SlNoise(uv * 0.6) + 0.06 * SlNoise(float2(along * 0.4, a * 4.0)) + 0.10 * grit);
            // 먼지 얼룩: 희뿌연 마른 흙먼지와 다져져 짙은 곳이 수 m 단위로 번갈아(한 가지 주황빛으로 밋밋하지 않게)
            float dust = SlNoiseR(uv * 0.18 + 3.0) * 0.6 + SlNoise(uv * 0.9 + 1.7) * 0.4;
            packed *= lerp(0.84, 1.10, dust);
            packed = lerp(packed, dot(packed, float3(0.3, 0.59, 0.11)) * float3(1.04, 1.02, 0.97), smoothstep(0.55, 0.80, dust) * 0.40);
            float3 col = lerp(albedo, packed, 0.88 * k);
            float aa = abs(a + (SlNoise(float2(along * 0.05, 3.1)) - 0.5) * 0.8);
            float strip = (1.0 - smoothstep(0.20, 0.42, abs(aa - 1.72))) * smoothstep(0.52, 0.70, SlNoise(float2(along * 0.05, 7.7))) * k;
            col = lerp(col, veg * (0.80 + 0.30 * SlNoise(uv * 4.0)), strip * 0.6 * (0.55 + 0.45 * SlNoise(uv * 2.5)));
            // 바퀴 자국: 눌려서 짙고 축축하다. 자국 사이 둔덕은 볕에 말라 밝다.
            col *= 1.0 + 0.07 * k * (1.0 - rutRaw);
            col = lerp(col, col * float3(0.64, 0.59, 0.54), rut * 0.80);
            // 바퀴 자국 바닥의 타이어 무늬: 자국을 가로지르는 짧은 빗금(갓 지나간 자국에만, 멀리선 흐려 반짝이지 않게)
            float treadAA = saturate(1.5 - fwidth(along * 2.6) * 3.0);
            float tread = abs(frac(along * 2.6 + abs(frac(a * 0.9) - 0.5) * 1.4 + SlNoise(float2(along * 0.3, a)) * 0.6) - 0.5);
            float tk = smoothstep(0.30, 0.42, tread) * rutRaw * k * smoothstep(0.45, 0.70, SlNoise(float2(along * 0.06, a * 0.3 + 2.0)));
            col *= 1.0 - 0.10 * tk * treadAA;
            // 팬 구멍: 드문드문 둥글게 꺼진 곳. 가장자리는 부서진 밝은 흙, 바닥은 짙고 비 오면 물이 고인다
            // 가장자리를 잘게 흔들어 동그란 렌즈 모양이 아니라 흙이 부서져 나간 들쭉날쭉한 구멍으로
            float2 hq = uv * 0.25 + 9.0 + (SlNoise(uv * 0.9) - 0.5) * 0.12 + (SlNoise(uv * 3.1 + 4.0) - 0.5) * 0.07;
            float cells = SlHoles(hq);
            float hm = k * (1.0 - smoothstep(2.6, 3.6, abs(a)));
            // 벽은 가파르고 바닥은 평평하게: 좁은 띠에서 확 꺼진다
            float hole = smoothstep(0.05, 0.20, cells) * hm;
            float crumb = smoothstep(0.40, 0.75, SlPebbles(uv * 3.6 + 5.0));   // 가장자리 흙덩이는 끊겨서 붙어 있다
            float hrim = smoothstep(0.0, 0.05, cells) * (1.0 - smoothstep(0.06, 0.14, cells)) * hm * crumb;
            // 바닥: 짙은 젖은 흙에 굴러 들어간 자갈과 흙덩이, 한가운데가 가장 짙다
            float3 floorC = col * float3(0.66, 0.61, 0.56) * (0.84 + 0.26 * SlNoise(uv * 5.5 + 2.0));
            floorC *= 1.0 - 0.16 * smoothstep(0.35, 0.85, cells);
            col = lerp(col, floorC, hole * 0.92);
            // 구멍 벽: 해 쪽 벽은 그늘, 반대 벽은 볕을 받아 꺼진 모양이 읽힌다(잡음으로 끊어 매끈한 그릇이 안 되게)
            float hgx = smoothstep(0.03, 0.18, SlHoles(hq + float2(0.03, 0))) - smoothstep(0.03, 0.18, SlHoles(hq - float2(0.03, 0)));
            float hgz = smoothstep(0.03, 0.18, SlHoles(hq + float2(0, 0.03))) - smoothstep(0.03, 0.18, SlHoles(hq - float2(0, 0.03)));
            float wallN = 0.30 * (0.55 + 0.90 * SlNoise(uv * 2.3 + 7.0));
            n = normalize(n + float3(hgx, 0, hgz) * wallN * hm * (1.0 - 0.75 * saturate(_SlSnow)));   // 눈이 구멍을 메운다
            col *= 1.0 - 0.22 * hole * SlPebbles(uv * 5.0 + 3.0);   // 바닥에 드러난 자갈 그늘
            // 해 쪽 벽이 구멍 바닥에 드리운 그늘: 해 쪽으로 조금만 가도 구멍 밖인 곳(해 쪽 가장자리 띠)이 그늘져 꺼진 깊이가 읽힌다
            float2 sunXZ = normalize(_MainLightPosition.xz + float2(1e-4, 0.0));
            float hsh = hole * (1.0 - smoothstep(0.05, 0.20, SlHoles(hq + sunXZ * 0.10)));
            col *= 1.0 - 0.55 * hsh * (1.0 - 0.7 * saturate(_SlSnow));
            col = lerp(col, col * 1.08 + 0.008, hrim * 0.45);
            // 자갈: 바퀴 자국 사이 둔덕과 길가에 굵은 자갈이 박혀, 해 쪽은 볕을 받고 반대쪽엔 짧은 그늘이 진다
            float gz = smoothstep(0.45, 0.80, SlNoise(uv * 0.35 + 21.0)) * (1.0 - rutRaw) * k * (1.0 - hole) * (1.0 - saturate(_SlSnow * 2.0));
            float2 gq = uv * 6.5 + 17.0;
            float gp = SlPebbles(gq), gs = SlPebbles(gq + float2(0.07, 0.07));
            float gAA = 1.0 - smoothstep(0.25, 0.60, fwidth(uv.x) * 6.5);
            col = lerp(col, lerp(bare, float3(0.46, 0.45, 0.43), 0.55) * (0.70 + 0.55 * SlHash(floor(gq))), gp * gz * 0.40 * gAA);
            col *= 1.0 - 0.45 * saturate(gs - gp) * gz * gAA;
            // 마른 철 바퀴 자국 바닥: 진흙이 말라 껍질처럼 갈라졌다
            float crk = smoothstep(0.80, 0.95, 1.0 - SlLeafCells(uv * 1.6 + 5.0)) * smoothstep(0.35, 0.80, rutRaw) * k * (1.0 - saturate(_SlRain * 2.0)) * (1.0 - saturate(_SlSnow * 2.0));
            col *= 1.0 - 0.35 * crk * (1.0 - smoothstep(0.30, 0.70, fwidth(uv.x) * 6.4));
            float pn = SlNoise(float2(along * 0.33, a * 0.8 + 11.0)) * 0.75 + SlNoise(uv * 1.7) * 0.25;
            puddle = smoothstep(0.48, 0.80, rutRaw * (pn * 1.7 - 0.30)) * k;
            puddle = max(puddle, smoothstep(0.30, 0.65, cells) * hm * saturate(_SlRain * 1.5));   // 마른 철엔 구멍에 물이 없다(유리처럼 번들거리지 않게)
            float e = 0.08;
            float d = (SlRutDepth(a + e, along) - SlRutDepth(a - e, along)) / (2.0 * e) * 0.10 * k;
            n = normalize(n + float3(perp.x * d, 0, perp.y * d));
            return col;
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
                float4 uv0 : TEXCOORD0;
                float4 uv1 : TEXCOORD1;
                float4 uv2 : TEXCOORD2;
            };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 normalWS : TEXCOORD0;
                float3 positionWS : TEXCOORD1;
                float fogFactor : TEXCOORD2;
                float4 bare : TEXCOORD3;
                float4 layer : TEXCOORD4;
                float4 road : TEXCOORD5;
                float4 color : COLOR;
            };

            Varyings vert(Attributes i)
            {
                Varyings o;
                float3 ws = SlGrassVert(TransformObjectToWorld(i.positionOS.xyz), i.uv0, i.uv1);
                o.positionWS = ws;
                o.positionCS = TransformWorldToHClip(ws);
                o.normalWS = TransformObjectToWorldNormal(i.normalOS);
                o.fogFactor = ComputeFogFactor(o.positionCS.z);
                o.color = i.color;
                o.bare = i.uv0;
                o.layer = i.uv1;
                o.road = i.uv2;
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                SlLeafClip(i.positionWS, i.normalWS, i.layer);
                float3 n = normalize(i.normalWS);
                float ny0 = n.y;
                // 건물 창유리는 꼭짓점 알파를 0.5 로 표시한다(물은 땅에만 있으므로 물체의 알파는 원래 1)
                float lampK = (1.0 - step(0.5, i.layer.x)) * step(abs(i.color.a - 0.5), 0.2);
                float water = saturate(1.0 - i.color.a) * (1.0 - lampK);
                float2 uv = i.positionWS.xz;
                float t = _Time.y;
                float ground = step(0.5, i.layer.x);
                float ao = lerp(1.0, i.layer.y, ground);
                float metalK = 0.0, mudK = 0.0;   // 병사·차량의 쇠붙이, 젖은 진흙
                float wet = max(max(0.0, i.layer.w), _SlRain * (0.72 + 0.30 * SlNoise(i.positionWS.xz * 0.12))) * ground;   // 비 오는 철엔 땅 전체가 젖는다
                float burn = saturate(-i.layer.w) * ground;   // 불타는 땅
                float3 albedo;
                float m = 0, pk = 0;
                float canopy = (ground > 0.5 && i.road.y < 0.001) ? saturate(i.road.w) : 0.0;   // 숲 지붕 아래 정도(길이 없는 땅만)
                if (ground > 0.5)
                {
                    albedo = SlGround(uv, i.color.rgb, i.bare.rgb, i.bare.w, wet, smoothstep(0.3, 0.7, saturate(i.layer.z - 1.0) + (SlNoise(uv * 0.3) - 0.5) * 0.5), n, m);   // 밭 경계가 칸 계단 모양으로 보이지 않게 흔든다
                    float flatK = saturate((n.y - 0.55) / 0.35);
                    albedo = lerp(SlBank(i.positionWS, n, i.bare.rgb, i.color.rgb), albedo, flatK);   // 가파른 비탈은 흙켜 무늬
                    if (i.layer.z < -0.5)
                    {
                        // 다리 널판: 다니는 방향에 수직인 줄
                        float along = i.layer.z < -1.5 ? uv.y : uv.x;
                        float across = i.layer.z < -1.5 ? uv.x : uv.y;
                        float plank = frac(along * 1.1);
                        float id = floor(along * 1.1);
                        float3 wood = i.bare.rgb * (0.82 + 0.30 * SlHash(float2(id, 3.0))) * (0.92 + 0.08 * SlNoise(float2(id * 7.0, across * 2.0)));
                        wood *= 1.0 - 0.55 * smoothstep(0.86, 0.97, plank);
                        if (_SlPbr > 0.001)
                        {
                            // 사진 판자: 사진 가로가 널판을 건너는 방향, 세로가 결. 널판마다 밝기는 조금씩 다르게 둔다.
                            float2 duv = float2(along * 1.1 / 6.5, across / 1.9);
                            float3 dp = SlPbrTint(SAMPLE_TEXTURE2D(_SlWoodAlb, sampler_SlGrassAlb, duv).rgb, _SlMeanWood.rgb, i.bare.rgb) * (0.88 + 0.24 * SlHash(float2(id, 3.0)));
                            wood = lerp(wood, dp, _SlPbr);
                            float2 dn = UnpackNormal(SAMPLE_TEXTURE2D(_SlWoodNrm, sampler_SlGrassAlb, duv)).xy;
                            float3 tA = i.layer.z < -1.5 ? float3(0, 0, 1) : float3(1, 0, 0);
                            float3 tC = i.layer.z < -1.5 ? float3(1, 0, 0) : float3(0, 0, 1);
                            n = normalize(n + (tA * dn.x + tC * dn.y) * 0.7 * _SlPbr);
                        }
                        albedo = wood; m = 1;
                    }
                    // 잔무늬 높이로 법선을 살짝 흔든다(흙덩이, 자갈, 풀 결)
                    float e = 0.12;
                    float h0 = SlBumpH(uv, m), hx = SlBumpH(uv + float2(e, 0), m), hz = SlBumpH(uv + float2(0, e), m);
                    float k = lerp(0.9, 1.25, m) * (1.0 - water) * flatK * (i.layer.z < -0.5 ? 0.0 : 1.0);
                    k *= 1.0 - 0.75 * _SlPbr;   // 사진 재질이 있으면 그 법선이 요철을 맡는다
                    k *= 1.0 - 0.75 * saturate(i.road.y) * m;   // 다져진 길은 흙덩이 요철이 거의 없다
                    n = normalize(n + float3(-(hx - h0) / e, 0, -(hz - h0) / e) * k * 0.12);
                    // 포탄이 떨어진 자리는 다져진 길이 부서져 없어진다: 구덩이 안은 길 무늬 대신 뒤집힌 흙
                    float4 roadC = i.road;
                    roadC.y *= 1.0 - smoothstep(0.03, 0.22, saturate(i.layer.x - 1.0) + (SlNoise(uv * 1.3 + 2.0) - 0.5) * 0.08);
                    if (roadC.y > 0.001 && i.layer.z > -0.5) { albedo = SlRoad(uv, roadC, i.color.rgb, i.bare.rgb, albedo, m, n, pk); pk *= lerp(0.25, 1.0, saturate(wet * 1.4)); }   // 마른 철엔 바퀴 자국에 물기만 비친다
                    if (canopy > 0.001)
                    {
                        // 숲 바닥: 썩은 잎과 솔잎이 깔린 밤빛 얼룩, 그 사이 이끼 낀 땅
                        float lt = SlNoise(uv * 0.7 + 21.0) * 0.6 + SlNoise(uv * 2.9) * 0.4;
                        float3 litter = lerp(float3(0.045, 0.028, 0.012), float3(0.10, 0.060, 0.022), SlNoise(uv * 5.3 + 2.0)) * (0.80 + 0.40 * SlPebbles(uv * 3.3 + 7.0));
                        float3 mossC = albedo * float3(0.82, 1.0, 0.68);
                        float3 floorC = lerp(mossC, litter, smoothstep(0.36, 0.62, lt));
                        albedo = lerp(albedo, floorC, canopy * 0.78 * (1.0 - 0.5 * m));
                    }
                    // 눈: 평평한 곳에 쌓이고, 길과 밟힌 땅은 눈이 녹아 흙과 섞인 질척한 자국이 된다
                    if (_SlSnow > 0.001)
                    {
                        float sn = SlNoise(uv * 0.21) * 0.55 + SlNoise(uv * 1.1) * 0.30 + SlNoise(uv * 3.7) * 0.15;
                        float worn = saturate(i.road.y) * 0.9 + i.bare.w * 0.22;   // 길은 녹은 눈, 맨흙은 군데군데 드러난다
                        float cover = smoothstep(0.62, 0.88, n.y) * smoothstep(0.15, 0.35, sn + 0.55 - worn) * (1.0 - water) * (i.layer.z < -0.5 ? 0.6 : 1.0);
                        // 참호 바닥(옴폭해 AO 가 0.5 안팎): 병사들이 밟고 다녀 눈이 흙과 섞인 진창이 된다
                        float inTr = 1.0 - smoothstep(0.52, 0.66, i.layer.y);
                        cover *= 1.0 - inTr * 0.65;
                        float slush = max(saturate(i.road.y * 2.5), inTr * 0.85) * smoothstep(0.62, 0.88, n.y);
                        // 길: 다져진 잿빛 눈과 녹은 바퀴 자국. 원래 길 무늬의 밝고 어두움은 남긴다
                        float rel = saturate(dot(albedo, float3(0.333, 0.333, 0.333)) / 0.30);
                        float3 packed = SlSnowCol(uv) * float3(0.66, 0.64, 0.62) * (0.55 + 0.45 * rel);
                        albedo = lerp(albedo, packed, slush * 0.75 * _SlSnow);
                        albedo = lerp(albedo, SlSnowCol(uv), cover * _SlSnow);
                        m *= 1.0 - cover * _SlSnow;
                        // 눈 덮인 밭: 갈아엎은 이랑 마루와 작물 줄은 검은 흙이 드러나고, 밀 그루터기·묵은 풀포기는 눈 위로 삐죽 솟는다
                        float fwS = smoothstep(0.3, 0.7, saturate(i.layer.z / 0.3 - 1.0) + (SlNoise(uv * 0.3) - 0.5) * 0.5);
                        float2 sfd;
                        float4 sf = SlFieldAt(uv, sfd);
                        float fk = fwS * smoothstep(1.5, 2.0, sf.y) * step(0.5, sf.x) * cover * _SlSnow;
                        if (fk > 0.001)
                        {
                            float brk = 0.55 + 0.45 * smoothstep(0.30, 0.65, SlNoise(uv * 0.8 + sf.w * 17.0));   // 바람에 눈이 덜 쌓인 곳
                            float peek, avgP; float3 peekC;
                            if (sf.x > 3.5)
                            {
                                peek = 1.0 - smoothstep(0.08, 0.22, abs(frac(sf.z / 0.9) - 0.5) * 0.9); avgP = 0.30;
                                peekC = i.bare.rgb * 0.50 + float3(0.05, 0.05, 0.02);
                            }
                            else if (sf.x > 1.5 && sf.x < 2.5)
                            {
                                float ph = sf.z / 0.75 * 6.2832;
                                peek = smoothstep(0.30, 0.95, sin(ph)); avgP = 0.30;
                                peekC = i.bare.rgb * float3(0.92, 0.84, 0.78) * 0.58;
                                n = normalize(n + float3(sfd.x, 0, sfd.y) * cos(ph) * 0.30 * fk);
                            }
                            else
                            {
                                peek = SlPebbles(uv * 7.0 + sf.w * 9.0) * 0.85; avgP = 0.18;
                                peekC = sf.x < 1.5 ? float3(0.40, 0.34, 0.17) : float3(0.30, 0.28, 0.14);
                            }
                            float ffine = 1.0 - smoothstep(0.25, 0.70, fwidth(uv.x) * 3.0);
                            peek = lerp(avgP, peek, ffine) * brk * fk;
                            albedo = lerp(albedo, peekC, peek * 0.85);
                            m = max(m, peek * 0.6);
                        }
                    }
                    // 비에 젖은 땅: 흙은 짙게, 풀은 조금 짙고 촉촉하게
                    albedo *= 1.0 - _SlRain * lerp(0.10, 0.30, m);
                    // 비 오는 날 풀: 흐린 하늘 아래 빛을 잃어 짙고 칙칙한 초록(형광 초록이 되지 않게)
                    albedo = lerp(albedo, dot(albedo, float3(0.30, 0.55, 0.15)) * float3(0.92, 1.0, 0.86), _SlRain * 0.35 * (1.0 - m));
                    albedo *= 1.0 - _SlRain * 0.12 * (1.0 - m);
                    albedo *= lerp(float3(1, 1, 1), float3(0.86, 0.74, 0.58), _SlRain * m);   // 젖은 흙은 잿빛이 아니라 짙고 진한 밤빛
                    // 질척한 진흙 얼룩: 물을 머금어 더 검고 번들거린다
                    float slick = smoothstep(0.52, 0.72, SlNoise(uv * 0.45 + 13.0) * 0.7 + SlNoise(uv * 1.9 + 4.0) * 0.3) * m * saturate(_SlRain * 1.5) * (1.0 - water);
                    albedo *= lerp(float3(1, 1, 1), float3(0.78, 0.70, 0.60), slick);
                    mudK = max(mudK, slick * 0.9);
                    // 포탄 구덩이: 가장자리엔 갓 뒤집혀 밝은 흙과 흙덩이, 안쪽은 그늘지고 바닥엔 흙탕물이 고인다
                    float cd = saturate(i.layer.x - 1.0);
                    if (cd > 0.001)
                    {
                        float cn = (SlNoise(uv * 0.8) - 0.5) * 0.22 + (SlNoise(uv * 3.0) - 0.5) * 0.08;
                        float rim = smoothstep(0.02, 0.08, cd + cn) * (1.0 - smoothstep(0.12, 0.30, cd + cn));
                        float clod = SlPebbles(uv * 2.2 + 5.0) * rim;
                        albedo = lerp(albedo, albedo * 1.25 + 0.015, rim * 0.6);
                        albedo *= 1.0 - 0.18 * clod * step(0.4, SlNoise(uv * 1.1 + 3.0));
                        // 안쪽: 갓 뒤집힌 축축한 흙. 깊을수록 짙고 그을음 얼룩이 진다
                        float bowl = smoothstep(0.08, 0.38, cd + cn * 0.5);
                        float soot = smoothstep(0.45, 0.75, SlNoise(uv * 0.9 + 7.0)) * bowl;
                        albedo = lerp(albedo, albedo * float3(0.62, 0.57, 0.54), bowl * 0.85);
                        albedo *= 1.0 - 0.30 * soot;
                        ao *= 1.0 - 0.30 * bowl;
                        pk = max(pk, smoothstep(0.60, 0.80, cd + cn));
                    }
                    float3 charC = float3(0.05, 0.045, 0.04);
                    if (_SlPbr > 0.001) charC = lerp(charC, SAMPLE_TEXTURE2D(_SlBurnAlb, sampler_SlGrassAlb, uv / 2.8).rgb * 0.55, _SlPbr);   // 사진 재질: 타고 남은 풀과 재
                    albedo = lerp(albedo, charC, smoothstep(0.05, 0.5, burn) * 0.85);   // 숯
                    pk *= 1.0 - saturate(burn * 4.0);
                    // 젖은 땅(진흙, 깊은 구덩이 바닥)의 물웅덩이
                    float pudN = SlNoise(uv * 0.35) * 0.6 + SlNoise(uv * 1.3) * 0.4 + (SlNoise(uv * 5.0 + 3.0) - 0.5) * 0.05;   // 물가가 매끈한 곡선이 아니라 들쭉날쭉하게
                    float pud = smoothstep(0.58, 0.71, pudN) * smoothstep(0.55, 0.9, wet) * m;
                    // 비 오는 철: 참호 바닥(그늘값을 0.56 으로 눌러 둔 곳)엔 빗물이 고여 깔판 사이로 하늘이 비친다
                    pud = max(pud, smoothstep(0.40, 0.58, pudN) * (1.0 - smoothstep(0.52, 0.66, i.layer.y)) * saturate(_SlRain * 1.5));
                    // 물가 바깥으로 물이 스며 짙게 젖은 띠
                    float damp = smoothstep(0.50, 0.60, pudN) * (1.0 - smoothstep(0.60, 0.68, pudN)) * smoothstep(0.55, 0.9, wet) * m;
                    albedo *= 1.0 - 0.32 * damp;
                    mudK = max(mudK, damp * 0.8);
                    pk = max(pk, pud) * (1.0 - water);
                    // 흙탕물: 짙고 매끈하며 바람에 잔물결
                    float rip = SlNoiseR(uv * 3.0 + float2(t * 0.3, -t * 0.2));
                    albedo = lerp(albedo, albedo * float3(0.36, 0.33, 0.30), pk);
                    n = normalize(lerp(n, normalize(float3((rip - 0.5) * 0.08, 1.0, (SlNoiseR(uv * 3.0 - float2(t * 0.25, t * 0.3)) - 0.5) * 0.08)), smoothstep(0.32, 0.66, pk)));
                }
                else if (i.layer.x < -2.5 && i.layer.x > -3.5)
                {
                    albedo = i.layer.y > 0.5 ? SlFlatRoof(i.bare.xyz, i.color.rgb) : SlRoof(i.bare, i.color.rgb, n);
                }
                else if (i.layer.x < -3.5 && i.layer.x > -4.5)
                {
                    albedo = SlWall(i.bare.xyz, i.color.rgb, n);
                    // 손으로 바른 회벽의 거친 결: 볕이 비스듬히 들면 잔 요철이 읽힌다
                    float3 pw = i.positionWS;
                    n = normalize(n + (float3(SlNoise(pw.xz * 7.0 + pw.y * 5.0), SlNoise(pw.zx * 7.0 - pw.y * 5.0 + 3.0), SlNoise(pw.xy * 7.0 + 9.0)) - 0.5) * 0.08);
                }
                else if (i.layer.x < -8.5)
                {
                    // 돌(UV1.x = -9, y = 땅 높이, z = 0 쌓은 마름돌 / 1 막돌):
                    // 마름돌은 엇갈려 쌓은 줄눈과 돌마다 다른 빛, 모서리 이 빠짐, 위에서 흘러내린 빗물 얼룩.
                    // 막돌은 얼룩덜룩한 결과 이끼. 둘 다 밑동은 흙물이 배어 짙고 이끼가 낀다
                    float3 ws = i.positionWS;
                    float hg = ws.y - i.layer.y;
                    float3 an = abs(n);
                    float topF = step(max(an.x, an.z), an.y);
                    float2 sp = topF > 0.5 ? ws.xz : (an.x > an.z ? ws.zy : ws.xy);
                    float rough = step(0.5, i.layer.z);
                    float2 sc = topF > 0.5 ? float2(0.46, 0.40) : float2(0.46, 0.24);
                    float row = floor(sp.y / sc.y);
                    float bx = sp.x / sc.x + frac(row * 0.5);
                    float2 cid = float2(floor(bx), row);
                    float fx = frac(bx), fy = frac(sp.y / sc.y);
                    float edge = min(min(fx, 1.0 - fx) * sc.x, min(fy, 1.0 - fy) * sc.y) + (SlNoise(sp * 11.0) - 0.5) * 0.012;
                    float jf = (1.0 - smoothstep(0.012, 0.035, fwidth(sp.x))) * (1.0 - rough);
                    float joint = (1.0 - smoothstep(0.008, 0.020, edge)) * jf;
                    float bh = SlHash(cid + 7.0);
                    float grain = SlNoise(ws.xz * 5.3 + ws.y * 4.1) * 0.6 + SlNoise(ws.zx * 17.0 - ws.y * 9.0 + 2.0) * 0.4;
                    float mott = SlNoise(ws.xz * 1.7 + ws.y * 2.1 + 9.0);
                    float3 col = i.color.rgb * lerp((0.62 + 0.55 * grain) * (0.80 + 0.35 * mott), (0.80 + 0.30 * bh) * (0.88 + 0.22 * grain), 1.0 - rough);
                    col *= lerp(float3(1, 1, 1), float3(1.04, 1.00, 0.93), step(0.6, SlHash(cid + 3.0)) * (1.0 - rough));   // 누런 돌이 섞인다
                    col *= 1.0 - 0.16 * (1.0 - smoothstep(0.02, 0.06, edge)) * jf;   // 다듬은 모서리의 이 빠진 그늘
                    col = lerp(col, i.color.rgb * float3(0.62, 0.60, 0.56), joint);   // 줄눈 회반죽
                    // 위에서 흘러내린 빗물 얼룩(옆면)
                    float streak = smoothstep(0.55, 0.80, SlNoise(float2(sp.x * 7.0, sp.y * 0.7 + 3.0))) * (1.0 - topF);
                    col *= 1.0 - 0.22 * streak;
                    // 이끼와 지의류 반점
                    float lich = SlPebbles(ws.xz * 2.7 + ws.y * 3.3 + 5.0) * step(0.45, SlNoise(ws.xz * 0.9 + ws.y));
                    col = lerp(col, float3(0.30, 0.31, 0.16), lich * 0.45);
                    float lowK = 1.0 - smoothstep(0.0, 0.22 + 0.15 * grain, hg);
                    col = lerp(col, col * float3(0.52, 0.55, 0.40), lowK * 0.7);
                    // 흰 칠한 경계석(z = 2): 회칠이 덮고 군데군데 벗겨져 돌이 드러난다. 밑동엔 흙물이 튀었다
                    float wash = step(1.5, i.layer.z);
                    float peel = smoothstep(0.55, 0.70, SlNoise(ws.xz * 3.1 + ws.y * 4.7 + 13.0));
                    float3 lime = float3(0.68, 0.67, 0.62) * (0.90 + 0.12 * grain);
                    lime = lerp(lime, lime * float3(0.62, 0.56, 0.46), lowK * 0.8);
                    col = lerp(col, lime, wash * (1.0 - peel));
                    col *= lerp(float3(1, 1, 1), float3(0.70, 0.68, 0.64), saturate(_SlRain * 1.3));
                    albedo = col;
                    n = normalize(n + float3(grain - 0.5, 0.0, SlNoise(ws.xz * 8.0 + ws.y * 6.0) - 0.5) * 0.25);
                    ao = lerp(0.62, 1.0, smoothstep(0.0, 0.25, hg)) * (1.0 - 0.35 * joint);
                    mudK = saturate(_SlRain * 1.5) * 0.30;
                }
                else if (i.layer.x < -7.5)
                {
                    // 퍼 올린 흙 둔덕·흙덩이(UV1.x = -8, y = 땅 높이): 흙덩이 알갱이와 그 그늘, 밑동은 짙고, 비 오면 진흙처럼 짙게 번들거린다
                    float3 ws = i.positionWS;
                    float hg = ws.y - i.layer.y;
                    // 흙덩이: 칸(보로노이) 하나가 덩이 하나. 덩이마다 밝기·기울기가 다르고 덩이 사이 틈은 그늘진다.
                    // 격자 값 노이즈는 네모 칸이 드러나므로 돌린 노이즈만 쓴다.
                    float2 eq = float2(ws.x + ws.y * 0.7, ws.z - ws.y * 0.6);
                    float e1 = SlNoiseR(eq * 1.6);
                    float e3 = SlNoiseR(eq * 13.0 + 11.0);
                    float2 eqw = eq + float2(SlNoiseR(eq * 2.3 + 5.0), SlNoiseR(eq * 2.3 + 9.0)) * 0.45;
                    float4 ct = SlLeafTile(eqw * 5.0 + 1.3);
                    float4 cs = SlLeafTile(eqw * 11.0 + 7.1);
                    float clodAA = 1.0 - smoothstep(0.08, 0.20, fwidth(eq.x) * 5.0);
                    float fineAA = 1.0 - smoothstep(0.08, 0.20, fwidth(eq.x) * 11.0);
                    // 덩이는 가운데가 볼록해 밝고 가장자리로 갈수록 그늘진다(틈을 선으로 긋지 않는다)
                    float bump = saturate(1.0 - ct.x * 1.5), bumpS = saturate(1.0 - cs.x * 1.5);
                    float wetE = saturate(_SlRain * 1.5);
                    float lumpy = lerp(1.0, 0.72 + 0.38 * bump + 0.10 * (ct.z - 0.5), clodAA) * lerp(1.0, 0.86 + 0.20 * bumpS, fineAA * (1.0 - 0.5 * ct.z));
                    albedo = i.color.rgb * (0.76 + 0.30 * e1 + 0.10 * e3) * lumpy;
                    // 볕에 마른 덩이 윗면은 희뿌옇다
                    albedo = lerp(albedo, albedo * 1.18 + 0.010, smoothstep(0.3, 0.8, n.y) * bump * bump * 0.45 * (1.0 - wetE) * clodAA);
                    albedo = lerp(albedo, albedo * float3(0.92, 0.84, 0.74), wetE);   // 젖은 흙: 짙어지되 까맣게 죽지 않는다(번들거림은 아래 비 반사가 맡는다)
                    n = normalize(n + (float3(ct.z - 0.5, 0.0, ct.w - 0.5) * 0.40 * clodAA + float3(e3 - 0.5, 0.0, e1 - 0.5) * 0.30) * (1.0 - 0.7 * wetE));   // 젖으면 매끈해져 반짝이 점이 생기지 않게
                    ao = lerp(0.62, 1.0, smoothstep(-0.05, 0.30, hg));
                    mudK = saturate(_SlRain * 1.5) * 0.25;
                }
                else if (i.layer.x < -6.5)
                {
                    // 둥근 건초더미(UV1.x = -7, y = 땅 높이, zw = 굴대 방향, UV0.xyz = 가운데):
                    // 옆은 둘레로 감긴 짚 결, 마구리는 둘둘 말린 소용돌이. 묵은 윗면은 잿빛 갈색, 밑은 축축하다
                    float3 ws = i.positionWS;
                    float3 ax3 = float3(i.layer.z, 0.0, i.layer.w);
                    float3 d = ws - i.bare.xyz;
                    float al = dot(d, ax3);
                    float3 rv = d - ax3 * al;
                    float r = length(rv);
                    float3 e2 = cross(ax3, float3(0, 1, 0));
                    float ang = atan2(dot(rv, e2), rv.y);
                    float endK = smoothstep(0.60, 0.85, abs(dot(n, ax3)));
                    float sideS = SlNoise(float2(al * 16.0, ang * 2.2)) * 0.6 + SlNoise(float2(al * 41.0 + 3.0, ang * 5.0)) * 0.4;
                    float spiral = frac(r * 7.0 + ang / 6.2832);
                    float endS = smoothstep(0.0, 0.25, spiral) * (1.0 - smoothstep(0.75, 1.0, spiral)) * 0.6 + SlNoise(float2(r * 30.0, ang * 7.0)) * 0.4;
                    float st = lerp(sideS, endS, endK);
                    float3 col = i.color.rgb * (0.58 + 0.66 * st);
                    float hg = ws.y - i.layer.y;
                    float age = SlNoise(float2(ws.x * 0.9 + ws.y, ws.z * 0.9 - ws.y));
                    float topK = smoothstep(0.30, 0.90, n.y) * (0.5 + 0.5 * age);
                    col = lerp(col, dot(col, float3(0.3, 0.55, 0.15)) * float3(0.82, 0.78, 0.72), topK * 0.75);   // 비바람에 삭아 잿빛
                    col *= lerp(0.62, 1.0, smoothstep(0.0, 0.35, hg));
                    col *= lerp(float3(1, 1, 1), float3(0.72, 0.66, 0.58), saturate(_SlRain * 1.3));
                    albedo = col;
                    n = normalize(n + ax3 * (sideS - 0.5) * 0.4 * (1.0 - endK) + (rv / (r + 1e-4)) * (endS - 0.5) * 0.4 * endK);
                    ao = lerp(0.55, 1.0, smoothstep(0.0, 0.30, hg));
                }
                else if (i.layer.x < -5.5)
                {
                    // 나무(UV1.x = -6, y = 땅 높이, zw = 결 방향(수평), 0 이면 세로 결):
                    // 결 따라 긴 줄무늬와 옹이, 볕·비에 잿빛으로 바래고, 밑동은 흙탕에 젖어 짙다
                    float3 ws = i.positionWS;
                    float2 gx2 = i.layer.zw;
                    float vert = 1.0 - step(0.01, dot(gx2, gx2));
                    float along = lerp(dot(ws.xz, gx2), ws.y, vert);
                    float across = lerp(ws.y + dot(ws.xz, float2(-gx2.y, gx2.x)), ws.x + ws.z, vert);
                    float g1 = SlNoise(float2(along * 0.9, across * 9.0));
                    float g2 = SlNoise(float2(along * 3.1 + 7.0, across * 23.0));
                    float3 col = i.color.rgb * (0.70 + 0.40 * g1 + 0.16 * g2);
                    float3 gdirP = vert > 0.5 ? float3(0, 1, 0) : float3(gx2.x, 0, gx2.y);
                    if (_SlPbr > 0.001)
                    {
                        // 사진 판자: 사진의 세로(v)가 나뭇결. 판자 색은 꼭짓점 색에 맞춘다.
                        float2 wuv = float2(across, along) / 1.6;
                        float3 wp = SlPbrTint(SAMPLE_TEXTURE2D(_SlWoodAlb, sampler_SlGrassAlb, wuv).rgb, _SlMeanWood.rgb, i.color.rgb);
                        col = lerp(col, wp * (0.92 + 0.16 * g1), _SlPbr);
                        float2 wn = UnpackNormal(SAMPLE_TEXTURE2D(_SlWoodNrm, sampler_SlGrassAlb, wuv)).xy;
                        n = normalize(n + (cross(n, gdirP) * wn.x + gdirP * wn.y) * 0.7 * _SlPbr);
                    }
                    float hg = ws.y - i.layer.y;
                    float age = SlNoise(float2(along * 0.35 + 5.0, across * 2.0));
                    float greyK = saturate(0.20 + 0.45 * age + 0.30 * smoothstep(0.2, 0.9, n.y)) * (1.0 - 0.5 * saturate(_SlRain * 1.3));   // 젖으면 잿빛 대신 짙은 밤빛
                    float lum = dot(col, float3(0.30, 0.55, 0.15));
                    col = lerp(col, lum * float3(1.06, 1.04, 1.00), greyK * 0.75);
                    col *= 1.0 - 0.40 * smoothstep(0.82, 0.93, SlNoise(float2(along * 2.3 + 1.7, across * 9.0)));   // 옹이
                    float lowK = 1.0 - smoothstep(0.0, 0.35 + 0.30 * age, hg);
                    col = lerp(col, col * float3(0.55, 0.50, 0.45), lowK * 0.5);
                    col *= lerp(float3(1, 1, 1), float3(0.80, 0.72, 0.64), saturate(_SlRain * 1.3));
                    albedo = col;
                    n = normalize(n + cross(n, gdirP) * (g2 - 0.5) * 0.35 * (1.0 - 0.6 * _SlPbr));
                    ao = lerp(0.60, 1.0, smoothstep(0.0, 0.30, hg));
                }
                else if (i.layer.x < -4.5)
                {
                    // 마대·천막 천(UV1.x = -5, y = 땅 높이, z = 0 마대 / 1 천막):
                    // 거친 올의 얼룩덜룩한 결, 마른 물 얼룩, 땅 닿는 쪽 흙탕, 비에 젖으면 짙고 칙칙하다
                    float3 ws = i.positionWS;
                    float hg = ws.y - i.layer.y;
                    float canvas = step(0.5, i.layer.z);
                    float c1 = SlNoise(float2(ws.x * 1.9 + ws.y * 1.3, ws.z * 1.9 - ws.y * 1.1));
                    float c2 = SlNoise(float2(ws.z * 7.3 + ws.y * 5.1, ws.x * 7.3 - ws.y * 4.3));
                    float c3 = SlNoise(float2(ws.x * 23.0 + ws.y * 17.0, ws.z * 23.0 - ws.y * 13.0));
                    albedo = i.color.rgb * (0.78 + 0.24 * c1 + 0.12 * c2 + lerp(0.10, 0.04, canvas) * c3);
                    float3 anC = abs(n);
                    float3 ftA = anC.y > max(anC.x, anC.z) ? float3(1, 0, 0) : (anC.x > anC.z ? float3(0, 0, 1) : float3(1, 0, 0));
                    float3 ftB = anC.y > max(anC.x, anC.z) ? float3(0, 0, 1) : float3(0, 1, 0);
                    float2 fuv = float2(dot(ws, ftA), dot(ws, ftB)) / lerp(0.32, 0.60, canvas);
                    if (_SlPbr > 0.001)
                    {
                        // 사진 마대 올: 밝기 무늬만 곱해 자루·천막 색은 그대로 둔다
                        float3 fp = SAMPLE_TEXTURE2D(_SlBurlapAlb, sampler_SlGrassAlb, fuv).rgb;
                        float fr = clamp(dot(fp, float3(0.30, 0.55, 0.15)) / max(dot(_SlMeanBurlap.rgb, float3(0.30, 0.55, 0.15)), 1e-3), 0.45, 1.7);
                        albedo *= lerp(1.0, fr, _SlPbr * lerp(0.85, 0.6, canvas));
                    }
                    // 마른 물 얼룩: 가장자리가 짙게 테두리 진다
                    float sn = SlNoise(float2(ws.x * 2.6 + ws.y * 2.1 + 3.0, ws.z * 2.6 - ws.y * 1.7 + 1.0));
                    float stain = smoothstep(0.56, 0.70, sn);
                    float ring = stain * (1.0 - smoothstep(0.70, 0.80, sn));
                    albedo *= 1.0 - lerp(0.20, 0.08, canvas) * stain - lerp(0.14, 0.05, canvas) * ring;
                    // 천막: 용마루에서 흘러내린 빗물 자국(비탈 따라 긴 줄)
                    float streak = SlNoise(float2(ws.z * 4.0 + ws.x * 0.5, ws.y * 0.45));
                    albedo *= 1.0 - canvas * 0.16 * smoothstep(0.50, 0.80, streak);
                    // 땅에서 튄 흙: 아래일수록 흙빛, 그 위로는 점점이
                    float splash = smoothstep(0.55, 0.85, c2 * 0.6 + c3 * 0.4);
                    float lowK = 1.0 - smoothstep(0.0, lerp(0.30, 0.55, canvas) * (0.7 + 0.6 * c1), hg);
                    float3 dust = float3(0.36, 0.30, 0.22), mud = float3(0.15, 0.11, 0.08), slush = float3(0.45, 0.46, 0.47);
                    float3 dirtC = lerp(lerp(dust, mud, saturate(_SlRain * 1.5)), slush, saturate(_SlSnow) * 0.5);
                    albedo = lerp(albedo, dirtC, saturate(lowK * 0.80 + splash * lowK * 0.30));
                    // 젖은 천: 위를 보는 면이 먼저 젖는다
                    float wetC = saturate(_SlRain * 1.4) * (0.75 + 0.25 * smoothstep(0.0, 0.8, n.y));
                    albedo *= lerp(float3(1, 1, 1), float3(0.70, 0.65, 0.60), wetC);
                    // 올과 주름: 결 따라 법선이 흔들린다
                    float c4 = SlNoise(float2(ws.z * 7.3 - ws.y * 5.1 + 4.0, ws.x * 7.3 + ws.y * 4.3));
                    float sackAx = step(0.5, i.layer.w) * (1.0 - canvas);
                    n = normalize(n + float3(c2 - 0.5, (c1 - 0.5) * 0.4, c4 - 0.5) * lerp(lerp(0.45, 0.26, sackAx), 0.25, canvas));
                    if (_SlPbr > 0.001)
                    {
                        float2 fn = UnpackNormal(SAMPLE_TEXTURE2D(_SlBurlapNrm, sampler_SlGrassAlb, fuv)).xy;
                        n = normalize(n + (ftA * fn.x + ftB * fn.y) * 0.6 * _SlPbr);
                    }
                    // 모래주머니: 자루 길이를 가로질러 접힌 주름, 가까이서 보이는 삼베 올, 실밥 같은 짙은 점
                    if (sackAx > 0.5)
                    {
                        float aa = i.layer.w - 1.0;
                        float2 ax = float2(cos(aa), sin(aa));
                        float al = dot(ws.xz, ax), ac = dot(ws.xz, float2(-ax.y, ax.x));
                        float wr = SlNoise(float2(al * 9.0 + SlNoise(float2(ac * 3.0, ws.y * 3.0)) * 1.6, ac * 2.2 + ws.y * 2.0));
                        float creaseL = smoothstep(0.70, 0.95, 1.0 - abs(2.0 * wr - 1.0));
                        albedo *= 1.0 - 0.24 * creaseL;
                        n = normalize(n + float3(ax.x, 0.0, ax.y) * (wr - 0.5) * 0.85);
                        float2 wq = float2(al, ac + ws.y) * 60.0;
                        float wf = 1.0 - smoothstep(0.25, 0.60, max(fwidth(wq.x), fwidth(wq.y)));
                        albedo *= 1.0 + 0.10 * sin(wq.x * 6.2832) * sin(wq.y * 6.2832) * wf;
                        albedo *= 1.0 - 0.12 * smoothstep(0.80, 0.95, SlNoise(float2(al, ac + ws.y) * 31.0));
                    }
                    ao = lerp(0.50, 1.0, smoothstep(0.0, 0.35, hg)) * lerp(0.80, 1.0, smoothstep(-0.2, 0.6, n.y));
                    mudK = lowK * saturate(_SlRain * 1.5);
                }
                else if (SlIsLeaf(i.layer) && i.layer.w > 0.5)
                {
                    // 바늘잎: 가지 따라 뻗은 바늘 뭉치마다 밝고, 그 사이 골은 어둡다
                    float nd = SlNeedle(i.positionWS, n);
                    float nd2 = SlNeedle(i.positionWS * 2.3 + 5.0, n);
                    albedo = i.color.rgb * (0.66 + 0.42 * nd + 0.10 * nd2);
                    float hue = SlNoise(i.positionWS.xz * 0.3 + i.positionWS.y * 0.25);
                    albedo *= lerp(float3(0.94, 1.02, 0.96), float3(1.04, 0.98, 1.06), hue);
                    float2 rr = normalize(n.xz + float2(1e-4, 0.0));
                    float3 tn = float3(-rr.y, 0.0, rr.x);
                    n = normalize(n + tn * (nd - nd2) * 0.9 + float3(0, 0.2, 0) * nd);
                    ao = lerp(0.62, 1.0, smoothstep(0.1, 0.8, nd));
                }
                else if (SlIsLeaf(i.layer))
                {
                    // 잎: 잎뭉치마다 볼록하게 빛을 받고 뭉치 사이 틈은 어둡다. 아래쪽 안쪽 잎은 그늘진다.
                    float lp = SlLeafPat(i.positionWS);
                    float lp2 = SlLeafCells(float2(i.positionWS.x - i.positionWS.y * 0.5, i.positionWS.z + i.positionWS.y * 0.8) * 3.7 + 9.0);
                    albedo = i.color.rgb * (0.70 + 0.34 * lp + 0.12 * lp2);
                    float hue = SlNoise(i.positionWS.xz * 0.35 + i.positionWS.y * 0.2);
                    albedo *= lerp(float3(0.92, 1.04, 0.90), float3(1.06, 0.98, 1.08), hue);
                    float3 jn = float3(SlNoise(i.positionWS.xz * 2.1 + i.positionWS.y) - 0.5, 0.0, SlNoise(i.positionWS.zx * 2.1 - i.positionWS.y + 7.0) - 0.5);
                    // 잎 한 장씩: 잎마다 기울기와 밝기가 달라 볕을 제각각 받고, 잎 사이 틈은 어둡다(멀어 잎이 픽셀보다 작아지면 흐려진다)
                    float3 an = abs(n);
                    float2 lq = an.y > max(an.x, an.z) ? i.positionWS.xz : (an.x > an.z ? i.positionWS.zy : i.positionWS.xy);
                    float4 lt = SlLeafTile(lq * float2(4.4, 6.2) + 3.0);   // 갸름한 잎
                    float fine = 1.0 - smoothstep(0.15, 0.45, fwidth(lq.x) * 4.2);
                    float gap = (1.0 - smoothstep(0.0, 0.06, lt.y)) * 0.5 + (1.0 - smoothstep(0.10, 0.22, lt.z)) * 0.9;   // 잎 사이 가는 틈, 가끔 잎이 빠진 구멍(속 그늘)
                    albedo *= lerp(1.0, (0.74 + 0.50 * lt.z) * (1.0 - 0.25 * gap) * (1.0 - 0.30 * smoothstep(0.15, 0.60, lt.x)), fine);   // 잎마다 가운데가 밝고 가장자리로 둥글게 어두워진다
                    jn += float3(lt.z - 0.5, 0.0, lt.w - 0.5) * 0.9 * fine;
                    // 더 작은 잎 한 겹: 큰 잎 무늬가 각진 타일로 읽히지 않게 잘게 부순다
                    float4 lt2 = SlLeafTile(lq * float2(8.8, 12.4) + 11.0);
                    float fine2 = 1.0 - smoothstep(0.15, 0.45, fwidth(lq.x) * 8.4);
                    albedo *= lerp(1.0, (0.86 + 0.26 * lt2.z) * (1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.06, lt2.y))), fine2 * 0.6);
                    jn += float3(lt2.z - 0.5, 0.0, lt2.w - 0.5) * 0.5 * fine2;
                    n = normalize(n + jn * 1.1 + float3(0, 0.25, 0) * lp);
                    // 볕 받은 풀빛이 장난감 연두로 뜨지 않게 채도를 조금 누른다
                    float lumL = dot(albedo, float3(0.30, 0.55, 0.15));
                    albedo = lerp(float3(lumL, lumL, lumL), albedo, 0.80);
                    // 아래·옆을 보는 잎은 수관 속 그늘에 든다(덩이마다 위는 밝고 밑은 깊게 어둡다)
                    ao = lerp(0.58, 1.0, smoothstep(0.15, 0.9, lp)) * (1.0 - 0.25 * gap * fine) * lerp(0.60, 1.0, smoothstep(-0.55, 0.55, n.y));
                }
                else if (SlIsBlade(i.layer))
                {
                    // 풀잎: 포기 무리마다 누렇거나 푸르게 색이 흔들리고, 뿌리 쪽은 포기 안 그늘로 어둡다
                    float hv = SlNoise(uv * 0.45), hv2 = SlNoise(uv * 2.7 + 3.1);
                    albedo = i.color.rgb * lerp(float3(0.92, 1.03, 0.92), float3(1.07, 0.99, 0.84), hv) * (0.90 + 0.18 * hv2);
                    ao = lerp(0.42, 1.0, smoothstep(0.0, 0.32, i.layer.y + i.layer.z));   // z 1: 땅에 누운 낙엽·잔가지(뿌리 그늘 없음)
                    n = normalize(lerp(n, float3(0, 1, 0), 0.45));
                    // 비 오는 철: 풀잎도 땅 풀빛처럼 물기 머금어 짙고 덜 쨍하다
                    albedo = lerp(albedo, dot(albedo, float3(0.30, 0.55, 0.15)) * float3(0.92, 1.0, 0.86), _SlRain * 0.32);
                    albedo *= 1.0 - _SlRain * 0.12;
                }
                else
                {
                    albedo = i.color.rgb;
                    float detail = 0.86 + 0.16 * SlNoise(uv * 0.9) + 0.06 * SlNoise(uv * 6.5);
                    albedo *= lerp(1.0, detail, _Detail);
                    if (_SlPbr > 0.001 && i.layer.x < -1.5 && i.layer.x > -2.5)
                    {
                        // 나무줄기·가지(흔들리는 나무의 잎 아닌 부분): 사진 나무껍질. 줄기를 둘러 가로로, 높이를 세로로 편다.
                        float3 ws = i.positionWS;
                        float2 hn = normalize(n.xz + float2(1e-4, 0.0));
                        float2 buv = float2(dot(ws.xz, float2(-hn.y, hn.x)), ws.y) / 1.3;
                        bool pineB = i.layer.w > 0.5;
                        float3 bA = pineB ? SAMPLE_TEXTURE2D(_SlBarkPineAlb, sampler_SlGrassAlb, buv).rgb : SAMPLE_TEXTURE2D(_SlBarkOakAlb, sampler_SlGrassAlb, buv).rgb;
                        float2 bN = UnpackNormal(pineB ? SAMPLE_TEXTURE2D(_SlBarkPineNrm, sampler_SlGrassAlb, buv) : SAMPLE_TEXTURE2D(_SlBarkOakNrm, sampler_SlGrassAlb, buv)).xy;
                        albedo = lerp(albedo, SlPbrTint(bA, pineB ? _SlMeanBarkPine.rgb : _SlMeanBarkOak.rgb, i.color.rgb), _SlPbr);
                        float3 tH = float3(-hn.y, 0.0, hn.x);
                        n = normalize(n + (tH * bN.x + float3(0, 1, 0) * bN.y) * 0.9 * _SlPbr);
                    }
                    if (i.layer.z > 0.5)
                    {
                        // 병사·차량: 천과 칠에 얼룩덜룩한 때, 발치·바퀴는 흙먼지(비 오면 진흙, 눈 오면 진창), 땅 닿는 곳은 그늘
                        float3 ws = i.positionWS;
                        float hg = ws.y - i.layer.y;
                        float g1 = SlNoise(float2(ws.x * 2.3 + ws.z * 1.7, ws.y * 2.9));
                        float g2 = SlNoise(float2(ws.z * 7.1 - ws.x * 3.0, ws.y * 8.3 + ws.x));
                        albedo *= 0.90 + 0.14 * g1 + 0.06 * g2;
                        if (_SlPbr > 0.001 && i.layer.z > 1.5)
                        {
                            // 차량·포: 녹슨 칠 쇠 사진을 세 방향에서 비춰 칠한다(사진 색은 평균으로 나눠 무늬만, 칠 색은 꼭짓점 색 그대로).
                            float3 bw = pow(abs(n), 4.0); bw /= bw.x + bw.y + bw.z;
                            float2 pX = ws.zy / 1.4, pY = ws.xz / 1.4, pZ = ws.xy / 1.4;
                            float3 pc = SAMPLE_TEXTURE2D(_SlPaintAlb, sampler_SlGrassAlb, pX).rgb * bw.x
                                      + SAMPLE_TEXTURE2D(_SlPaintAlb, sampler_SlGrassAlb, pY + 0.31).rgb * bw.y
                                      + SAMPLE_TEXTURE2D(_SlPaintAlb, sampler_SlGrassAlb, pZ + 0.57).rgb * bw.z;
                            float3 ratio = clamp(pc / max(_SlMeanPaint.rgb, 1e-3), 0.35, 2.6);
                            albedo = lerp(albedo, albedo * ratio, 0.85 * _SlPbr);
                            float2 nX = UnpackNormal(SAMPLE_TEXTURE2D(_SlPaintNrm, sampler_SlGrassAlb, pX)).xy;
                            float2 nY = UnpackNormal(SAMPLE_TEXTURE2D(_SlPaintNrm, sampler_SlGrassAlb, pY + 0.31)).xy;
                            float2 nZ = UnpackNormal(SAMPLE_TEXTURE2D(_SlPaintNrm, sampler_SlGrassAlb, pZ + 0.57)).xy;
                            n = normalize(n + (float3(0.0, nX.y, nX.x) * bw.x + float3(nY.x, 0.0, nY.y) * bw.y + float3(nZ.x, nZ.y, 0.0) * bw.z) * 0.6 * _SlPbr);
                        }
                        float dh = (i.layer.z > 1.5 ? 0.95 : 0.50) * (0.65 + 0.70 * g1);
                        float dirtK = 1.0 - smoothstep(0.0, dh, hg);
                        float3 dust = float3(0.40, 0.34, 0.25), mud = float3(0.17, 0.13, 0.09), slush = float3(0.52, 0.53, 0.54);
                        float3 dirtC = lerp(lerp(dust, mud, saturate(_SlRain * 1.5)), slush, saturate(_SlSnow)) * (0.85 + 0.30 * g2);
                        albedo = lerp(albedo, dirtC, dirtK * 0.80);
                        // 차량·포의 위를 보는 면: 칠이 바래고 흙먼지가 앉는다(비 오면 씻겨 짙고, 눈 오면 눈이 쌓인다)
                        float veh = step(1.5, i.layer.z);
                        float g3 = SlNoise(float2(ws.x * 4.3 - ws.y, ws.z * 4.3 + ws.y));
                        float topK = smoothstep(0.55, 0.95, n.y) * smoothstep(0.30, 0.70, g1 * 0.6 + g3 * 0.4) * lerp(0.22, 0.42, veh);
                        albedo *= lerp(1.0, 0.84 + 0.30 * g3, veh * 0.8);
                        albedo = lerp(albedo, lerp(dust * 1.15, slush * 1.6, saturate(_SlSnow)), topK * (1.0 - 0.75 * saturate(_SlRain * 1.5)));
                        ao = lerp(0.55, 1.0, smoothstep(0.0, 0.45, hg));
                        // 쇠붙이(채도 낮은 회색): 뒤에서 해 반사를 더 준다
                        float mx = max(max(i.color.r, i.color.g), i.color.b), mn = min(min(i.color.r, i.color.g), i.color.b);
                        metalK = (1.0 - smoothstep(0.08, 0.22, (mx - mn) / max(mx, 1e-3))) * smoothstep(0.03, 0.10, mx) * (1.0 - dirtK) * (1.0 - topK);
                        mudK = dirtK * saturate(_SlRain * 1.5);
                    }
                }

                // 눈: 지붕과 나뭇잎·맨가지 윗면에도 쌓인다
                if (_SlSnow > 0.001 && ground < 0.5 && i.layer.x < -1.5)   // 지붕·벽, 나뭇잎, 잎 진 가지(위를 보는 면)
                {
                    float3 sw = i.positionWS;
                    bool earthS = i.layer.x < -7.5 && i.layer.x > -8.5;   // 흙 둔덕
                    bool clothS = i.layer.x < -4.5 && i.layer.x > -5.5;   // 모래주머니·천막
                    // 둥근 흙 둔덕과 자루는 맨 윗면에만 눈이 얹히고 옆구리는 흙빛·삼베빛이 드러난다
                    float nLo = earthS ? 0.40 : (clothS ? 0.55 : 0.30), nHi = earthS ? 0.75 : (clothS ? 0.90 : 0.65);
                    float top = smoothstep(nLo, nHi, n.y) * smoothstep(0.18, 0.40, SlNoise(sw.xz * 1.6 + sw.y * 2.0) * 0.7 + SlNoise(sw.xz * 5.0) * 0.3);
                    float snowK = SlIsLeaf(i.layer) ? 0.75 : 0.9;
                    // 바늘잎: 눈은 가지 위에 덩이로 얹히고 그 사이로 짙은 초록이 드러난다(자루도 UV1.w 를 쓰므로 잎에만)
                    if (SlIsLeaf(i.layer) && i.layer.w > 0.5) { top *= smoothstep(0.42, 0.62, SlNoise(sw.xz * 2.6 + sw.y * 1.4)); snowK = 0.92; }
                    // 흙 둔덕: 바람에 쓸린 데와 흙덩이 마루는 맨흙이 드러나고, 밑동은 녹아 질척하다
                    if (earthS) top *= smoothstep(0.22, 0.48, SlNoise(sw.xz * 3.1 + 4.0) * 0.6 + SlNoise(sw.xz * 9.0) * 0.4 + 0.10) * smoothstep(0.0, 0.12, sw.y - i.layer.y);
                    // 참호 바닥 깔판: 오가는 발에 밟혀 눈이 흙탕과 섞인 잿빛 진창이 되고, 널판 결과 틈은 그대로 비친다
                    float3 snowC = SlSnowCol(uv) * 0.97;
                    if (i.layer.x < -5.5 && i.layer.x > -6.5 && sw.y - i.layer.y < 0.20)
                    {
                        float trod = smoothstep(0.35, 0.65, SlNoise(sw.xz * 2.2 + 3.0));
                        snowC = lerp(snowC * float3(0.80, 0.78, 0.74), albedo * 1.6 + float3(0.06, 0.06, 0.06), 0.45 + 0.25 * trod);
                        snowK = 0.40 + 0.25 * (1.0 - trod);
                    }
                    albedo = lerp(albedo, snowC, top * _SlSnow * snowK);
                    // 쌓인 눈은 덩이 사이 골을 메워 매끈하다: 각진 면이 드러나지 않게 법선을 위로 끈다
                    if (earthS || clothS) n = normalize(lerp(n, float3(0, 1, 0), top * _SlSnow * 0.45));
                }

                // 물: 얕은 곳은 청록, 깊은 곳은 짙은 파랑, 물가에는 흰 거품. 물가 비탈은 젖은 모래로 남긴다.
                float w1 = SlNoiseR(uv * 0.35 + float2(t * 0.20, t * 0.13));
                float w2 = SlNoiseR(uv * 0.90 - float2(t * 0.17, t * 0.25));
                float w3 = SlNoiseR(uv * 2.30 + float2(-t * 0.31, t * 0.27));
                float3 wn = normalize(float3((w1 - 0.5) * 0.22 + (w3 - 0.5) * 0.12, 1.0, (w2 - 0.5) * 0.22 + (w3 - 0.5) * 0.12));
                float wk = smoothstep(0.55, 0.92, water);
                // 흙 표시가 달린 물(참호 바닥 웅덩이): 누런 흙탕물. 마른 철엔 물이 얕아 젖은 진흙이 반쯤 비친다
                float mudW = step(i.layer.x, -7.5) * step(-8.5, i.layer.x);
                wk *= lerp(1.0, lerp(0.55, 1.0, saturate(_SlRain * 1.5)), mudW);
                n = normalize(lerp(n, wn, wk));
                float3 waterCol = lerp(float3(0.110, 0.330, 0.360), float3(0.025, 0.120, 0.210), saturate(i.layer.z * 1.5));
                float silt = (1.0 - saturate(i.layer.z * 3.0)) * smoothstep(0.35, 0.75, SlNoise(uv * 0.25 + float2(t * 0.02, 0.0)));
                waterCol = lerp(waterCol, float3(0.30, 0.29, 0.20), silt * 0.40);
                waterCol *= 0.90 + 0.20 * w1;
                waterCol = lerp(waterCol, float3(0.19, 0.15, 0.10) * (0.85 + 0.30 * w1) * (1.0 - 0.55 * saturate(_SlRain * 1.5)), mudW);   // 비 오면 젖은 흙처럼 어두워진다
                // 얕은 물 바닥에 일렁이는 햇빛 무늬
                float cau = pow(saturate(1.0 - abs(SlNoiseR(uv * 0.9 + float2(t * 0.10, t * 0.06)) - SlNoiseR(uv * 1.3 - float2(t * 0.07, -t * 0.09))) * 4.0), 6.0);
                waterCol += cau * 0.10 * (1.0 - saturate(i.layer.z * 2.0)) * ground;
                albedo = lerp(albedo, albedo * float3(0.70, 0.68, 0.62), saturate(water * 2.0) * (1.0 - wk));   // 젖은 물가
                albedo = lerp(albedo, waterCol, wk);
                float foamBand = saturate(1.0 - abs(water - 0.70) / 0.16) * ground * smoothstep(0.80, 0.97, ny0);
                float foam = foamBand * smoothstep(0.50, 0.80, SlNoiseR(uv * 1.1 + float2(t * 0.22, -t * 0.15)) * 0.65 + 0.35 * (0.5 + 0.5 * sin(t * 1.3 + SlNoise(uv * 0.35) * 9.0)));
                albedo = lerp(albedo, float3(0.80, 0.84, 0.82), foam * 0.65);
                // 밤눈: 어두우면 붉은빛이 먼저 죽고 푸르스름한 명암만 남는다. 붉은 꽃·풀잎이 새까만 점이 되지 않게
                // 빛깔을 밝기로 바꿔 푸른 잿빛으로 옮긴다(병사·차량 겉면은 편 색이 읽혀야 하니 뺀다)
                float unitK = step(-0.5, i.layer.x) * step(0.5, i.layer.z) * (1.0 - ground);
                float scot = dot(albedo, float3(0.30, 0.52, 0.18));
                albedo = lerp(albedo, scot * float3(0.86, 0.98, 1.12), 0.50 * _SlNight * (1.0 - unitK) * (1.0 - wk));

                float4 shadowCoord = TransformWorldToShadowCoord(i.positionWS);
                Light l = GetMainLight(shadowCoord);
                half ndl = saturate(dot(n, l.direction));
                float leafK = (SlIsLeaf(i.layer) || SlIsBlade(i.layer)) ? 1.0 : 0.0;   // 풀잎도 잎처럼 빛이 스민다
                ndl = lerp(ndl, saturate((dot(n, l.direction) + 0.45) / 1.45), leafK);   // 잎은 빛이 스며 부드럽게 감싼다
                // 물체(병사·차량·건물): 해 반대쪽 면도 형태가 읽히도록 빛을 조금 감싸고, 그늘 쪽엔 하늘에서 오는 보조광을 준다
                float objK0 = (1.0 - ground) * (1.0 - leafK) * (1.0 - wk);
                ndl = lerp(ndl, saturate((dot(n, l.direction) + 0.25) / 1.25), objK0 * 0.6);
                float cloud = 1.0 - 0.45 * SlCloud(uv);
                half sh = l.shadowAttenuation * cloud;
                // 잎 덩어리: 굵은 그림자 지도에 수관 속이 통째로 새까맣게 꺼지지 않게, 그늘 속 잎에도 잎 사이로 새는 빛을 조금 남긴다
                float leafOnly = SlIsLeaf(i.layer) ? 1.0 : 0.0;
                half shL = lerp(sh, 0.30 + 0.70 * sh, leafOnly);
                half3 direct = l.color * ndl * shL * lerp(1.0, ao, 0.5);
                // 숲 지붕 아래: 잎 사이로 새는 햇빛 얼룩만 바닥에 닿고, 하늘빛도 가려진다
                float fleck = 0.16 + 1.05 * smoothstep(0.52, 0.74, SlNoise(uv * 0.42 + float2(t * 0.012, t * 0.008)) * 0.7 + SlNoise(uv * 1.7 + 4.0) * 0.3);
                direct *= lerp(1.0, fleck, canopy * 0.85);
                // 간접광: 위를 보는 면은 하늘빛, 옆·아래를 보는 면은 땅에서 튀는 따뜻한 빛
                half3 ambient = lerp(_SlGround.rgb, _SlSky.rgb, saturate(n.y * 0.5 + 0.5));
                if (dot(ambient, ambient) < 1e-4) ambient = half3(0.30, 0.31, 0.34);   // Look 이 아직 값을 넣지 않았을 때
                float3 fillDir = normalize(float3(-l.direction.x, 0.55, -l.direction.z));
                float fill = saturate(dot(n, fillDir) * 0.5 + 0.5);
                ambient *= lerp(1.0, 0.50 + 0.90 * fill * fill, objK0);
                ambient *= 1.0 - 0.22 * canopy;
                ambient *= 1.0 + 0.22 * leafOnly;   // 잎은 하늘빛을 겹겹이 받아 그늘에서도 초록이 살아 있다
                half3 c = albedo * (direct + ambient * ao);
                c += albedo * SlFlashLight(i.positionWS, n);
                // 잎 가장자리에 비치는 햇빛(역광 투과)
                float3 vv = normalize(_WorldSpaceCameraPos - i.positionWS);
                c += leafK * albedo * l.color * pow(1.0 - saturate(dot(n, vv)), 2.5) * 0.45 * sh * float3(1.05, 1.15, 0.70);
                // 잎 속으로 스며 퍼진 햇빛: 해 반대쪽·아래쪽 잎도 새까맣지 않고 짙은 초록이 비친다(수관이 검은 구멍이 아니라 잎 덩어리로 읽힌다)
                c += leafOnly * albedo * l.color * 0.20 * lerp(0.4, 1.0, sh) * float3(0.95, 1.10, 0.75);

                // 물과 젖은 흙의 반짝임
                float3 v = normalize(_WorldSpaceCameraPos - i.positionWS);
                float3 h = normalize(l.direction + v);
                float nh = saturate(dot(n, h));
                // 물체(땅·물·잎이 아닌 면): 가장자리에 하늘빛 테두리, 해를 받는 쪽에 은은한 반사광 → 모형이 바닥에서 떠 보인다
                float objK = (1.0 - ground) * (1.0 - leafK) * (1.0 - wk);
                float rimF = pow(1.0 - saturate(dot(n, v)), 3.0);
                c += objK * albedo * _SlSky.rgb * rimF * 1.2 * saturate(n.y * 0.5 + 0.6);
                float clothK = step(i.layer.x, -4.5) * (1.0 - 0.2 * step(i.layer.x, -5.5) * step(-7.5, i.layer.x));   // 마대·천막 천, 나무, 짚은 거칠어 번들거리지 않는다
                c += objK * (1.0 - 0.7 * clothK) * l.color * pow(nh, 40.0) * 0.08 * sh;
                c += metalK * (l.color * (pow(nh, 70.0) * 0.55 + pow(nh, 12.0) * 0.06) * sh + _SlSky.rgb * albedo * rimF * 0.8);   // 쇠붙이 번쩍임
                c += mudK * l.color * pow(nh, 30.0) * 0.18 * sh;   // 젖은 진흙 번들거림
                c += wk * l.color * (pow(nh, 700.0) * 2.0 + pow(nh, 60.0) * 0.05) * sh;   // 잔물결에 작게 반짝이는 햇빛
                c += wet * m * l.color * pow(nh, 24.0) * 0.10 * sh;
                // 물에 비친 하늘
                float fres = pow(1.0 - saturate(dot(n, v)), 4.0);
                c = lerp(c, _SlSky.rgb * 1.5, wk * (0.08 + 0.35 * fres) * (1.0 - 0.6 * mudW));   // 흙탕물은 하늘이 덜 비친다
                // 물웅덩이: 하늘이 비치고 해가 반짝인다
                c += pk * l.color * pow(nh, 180.0) * 0.9 * sh;
                // 비: 웅덩이와 물 위로 빗방울 동그라미, 젖은 물체 겉면은 짙어지고 하늘빛을 받아 번들거린다
                if (_SlRain > 0.001)
                {
                    float rr = SlRainRings(uv, t) * saturate(pk * 1.5 + wk) * _SlRain;
                    c += rr * 0.55 * (_SlSky.rgb * 1.6 + 0.06 * saturate(dot(_SlSky.rgb, float3(0.333, 0.333, 0.334)) / 0.24));
                    c *= 1.0 - objK * _SlRain * 0.12;
                    c += objK * (1.0 - 0.85 * clothK) * _SlSky.rgb * pow(nh, 30.0) * 1.2 * _SlRain + objK * (1.0 - 0.9 * clothK) * _SlSky.rgb * rimF * 0.8 * _SlRain;
                }
                // 흙탕물 웅덩이: 비스듬히 볼수록 흐린 낮 하늘이 밝게 비치고, 가운데는 누런 흙탕물이 비친다
                float3 skyRefl = lerp(float3(0.15, 0.13, 0.10), float3(0.50, 0.51, 0.52), saturate(0.30 + 0.70 * fres));
                // 밤·해 질 녘엔 하늘이 어두운 만큼 웅덩이도 어둡게 비치고, 밤엔 푸른 달빛 하늘이 비친다(웅덩이만 하얗게 뜨지 않게)
                float skyLv = saturate(dot(_SlSky.rgb, float3(0.333, 0.333, 0.334)) / 0.24);
                skyRefl = lerp(skyRefl * skyLv, _SlSky.rgb * 1.7 + 0.01, _SlNight * 0.6);
                // 물에 비친 구름: 느리게 흘러가는 밝고 어두운 결(거울처럼 한 가지 잿빛으로 보이지 않게)
                skyRefl *= 0.78 + 0.40 * SlNoiseR(uv * 0.11 + float2(t * 0.012, t * 0.007)) + 0.10 * SlNoise(uv * 0.5 - t * 0.02);
                float pw = smoothstep(0.32, 0.80, pk);   // 가운데로 갈수록 깊어 하늘이 또렷하다
                // 물가 쪽엔 둘레의 흙둔덕과 풀이 비쳐 어둡고, 가운데만 하늘이 밝게 비친다
                skyRefl *= lerp(0.50, 1.0, smoothstep(0.40, 0.85, pk));
                // 흙이 풀린 흙탕물이라 하늘빛에 누런 밤빛이 섞인다
                skyRefl = lerp(skyRefl, float3(0.11, 0.085, 0.055) * (0.6 + 0.6 * skyLv), 0.30 * (1.0 - _SlNight * 0.6));
                c = lerp(c, skyRefl, pw * 0.70);
                c = lerp(c, skyRefl, _SlRain * m * saturate(wet) * (0.08 + 0.12 * saturate(mudK)) * (1.0 - pw) * ground);   // 비에 젖은 길과 흙이 흐린 하늘빛으로 번들거린다
                c += pk * (1.0 - pw) * smoothstep(0.25, 0.40, pk) * _SlSky.rgb * 0.25;   // 물가 얇은 물막이 하늘빛을 띤다
                // 불타는 땅: 숯 덩이 사이 틈과 알갱이가 주황빛으로 일렁인다
                if (burn > 0.001)
                {
                    float crack = smoothstep(0.86, 0.98, 1.0 - SlLeafCells(uv * 0.8));
                    float patch = smoothstep(0.35, 0.65, SlNoise(uv * 0.45 + t * 0.05));
                    float flick = 0.6 + 0.4 * sin(t * 4.0 + SlNoise(uv * 0.7) * 12.0);
                    float spark = SlPebbles(uv * 3.0 + 9.0) * step(0.6, SlNoise(uv * 1.7 + 2.0));
                    float glow = (crack * patch + spark * 0.7) * smoothstep(0.05, 0.5, burn) * flick;
                    c += float3(1.0, 0.34, 0.06) * glow * 1.8;
                }

                // 밤: 몇몇 창과 참호 등불에 노란 불이 켜져 은은히 일렁인다(블룸이 번지게 HDR 로)
                if (_SlNight > 0.001 && lampK > 0.5)
                {
                    float2 cell = floor(i.positionWS.xz / 3.0) + floor(i.positionWS.y / 2.6) * 17.0;
                    float on = step(0.58, i.color.a);   // 켤 창은 TerrainView.WinGlass 가 알파 166 으로 표시한다(그 앞 땅에 빛도 흘린다)
                    float flickW = 0.90 + 0.10 * sin(t * 2.7 + SlHash(cell + 3.1) * 40.0);
                    float3 lampC = lerp(float3(1.00, 0.32, 0.06), float3(1.00, 0.50, 0.16), SlHash(cell + 7.7));
                    c = lerp(c, lampC * 3.0 * flickW, on * _SlNight);
                }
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
                float4 uv0 : TEXCOORD0;
                float4 uv1 : TEXCOORD1;
            };

            float4 vert(Attributes i) : SV_POSITION
            {
                float3 ws = SlGrassVert(TransformObjectToWorld(i.positionOS.xyz), i.uv0, i.uv1);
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

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS : NORMAL;
                float4 uv0 : TEXCOORD0;
                float4 uv1 : TEXCOORD1;
            };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                float3 normalWS : TEXCOORD1;
                float4 layer : TEXCOORD2;
            };

            Varyings vert(Attributes i)
            {
                Varyings o;
                float3 ws = SlGrassVert(TransformObjectToWorld(i.positionOS.xyz), i.uv0, i.uv1);
                o.positionCS = TransformWorldToHClip(ws);
                o.positionWS = ws;
                o.normalWS = TransformObjectToWorldNormal(i.normalOS);
                o.layer = i.uv1;
                return o;
            }

            half4 frag(Varyings i) : SV_Target { SlLeafClip(i.positionWS, i.normalWS, i.layer); return 0; }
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
                float4 uv0 : TEXCOORD0;
                float4 uv1 : TEXCOORD1;
            };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 normalWS : TEXCOORD0;
                float3 positionWS : TEXCOORD1;
                float4 layer : TEXCOORD2;
            };

            Varyings vert(Attributes i)
            {
                Varyings o;
                float3 ws = SlGrassVert(TransformObjectToWorld(i.positionOS.xyz), i.uv0, i.uv1);
                o.positionCS = TransformWorldToHClip(ws);
                o.normalWS = TransformObjectToWorldNormal(i.normalOS);
                o.positionWS = ws;
                o.layer = i.uv1;
                return o;
            }

            half4 frag(Varyings i) : SV_Target { SlLeafClip(i.positionWS, i.normalWS, i.layer); return half4(normalize(i.normalWS), 0); }
            ENDHLSL
        }
    }
}
