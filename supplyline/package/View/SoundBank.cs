using UnityEngine;

namespace Supplyline.View
{
    /// <summary>
    /// 소리 시안: 음원 파일 없이 코드로 만드는 전장 소리. 손맛 연출 시안(F1)과 함께 켜지고 꺼진다.
    /// 총성은 "딱 하는 터짐 + 몸통 + 낮은 울림 + 메아리" 네 겹으로 만들고, 멀리서 나는 소리는 높은 음을 깎아 먹먹하게 한다.
    /// </summary>
    static class SoundBank
    {
        const int Rate = 44100;

        static float[] Buf(float seconds) { return new float[(int)(Rate * seconds)]; }

        static AudioClip Clip(string name, float[] data, bool loop = false)
        {
            float peak = 0.0001f;
            for (int i = 0; i < data.Length; i++) peak = Mathf.Max(peak, Mathf.Abs(data[i]));
            float g = 0.92f / peak;
            for (int i = 0; i < data.Length; i++) data[i] = (float)System.Math.Tanh(data[i] * g * 1.1f) * 0.95f;
            var clip = AudioClip.Create(name, data.Length, 1, Rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        /// <summary>먼 벽에 부딪혀 돌아오는 메아리(점점 먹먹해진다).</summary>
        static void Echo(float[] d, float[] delays, float[] gains, float damp)
        {
            var src = (float[])d.Clone();
            for (int k = 0; k < delays.Length; k++)
            {
                int off = (int)(delays[k] * Rate);
                float lp = 0, a = damp / (k + 1);
                for (int i = 0; i + off < d.Length; i++)
                {
                    lp += (src[i] - lp) * a;
                    d[i + off] += lp * gains[k];
                }
            }
        }

        static float[] Gun(string seed, bool far, bool mg)
        {
            var rnd = new System.Random(seed.GetHashCode());
            float len = far ? 1.4f : (mg ? 0.6f : 0.9f);
            var d = Buf(len);
            float lp = 0, lp2 = 0;
            for (int i = 0; i < d.Length; i++)
            {
                float t = (float)i / Rate;
                float n = (float)(rnd.NextDouble() * 2 - 1);
                // 몸통: 처음엔 밝다가 금세 어두워지는 잡음
                float cut = far ? 0.035f : 0.55f * Mathf.Exp(-t * (mg ? 18f : 12f)) + 0.04f;
                lp += (n - lp) * cut;
                lp2 += (lp - lp2) * (far ? 0.25f : 0.6f);
                float body = lp2 * Mathf.Exp(-t * (mg ? 34f : 22f)) * (far ? 2.2f : 1.4f);
                // 터짐: 2ms 안에 사라지는 딱 소리(멀면 들리지 않는다)
                float crack = far ? 0f : n * Mathf.Exp(-t * 900f) * 1.2f;
                // 낮은 울림: 140Hz 에서 60Hz 로 내려간다
                float f = 60f + 80f * Mathf.Exp(-t * 40f);
                float thump = Mathf.Sin(2 * Mathf.PI * f * t) * Mathf.Exp(-t * (far ? 9f : 28f)) * (far ? 0.9f : 0.8f);
                d[i] = body + crack + thump;
            }
            if (far) Echo(d, new[] { 0.18f, 0.37f, 0.62f }, new[] { 0.45f, 0.3f, 0.18f }, 0.08f);
            else Echo(d, new[] { 0.11f, 0.23f, 0.41f }, new[] { 0.3f, 0.18f, 0.1f }, 0.2f);
            return d;
        }

        public static AudioClip ShotNear() { return Clip("shot_near", Gun("shot_near", false, false)); }
        public static AudioClip ShotNear2() { return Clip("shot_near2", Gun("shot_near_b", false, false)); }
        public static AudioClip MgNear() { return Clip("mg_near", Gun("mg_near", false, true)); }
        public static AudioClip ShotFar() { return Clip("shot_far", Gun("shot_far", true, false)); }
        public static AudioClip ShotFar2() { return Clip("shot_far2", Gun("shot_far_b", true, false)); }

        /// <summary>내 곁을 스쳐 가는 탄의 "딱" 하는 초음속 소리.</summary>
        public static AudioClip Crack()
        {
            var rnd = new System.Random(7);
            var d = Buf(0.12f);
            float lp = 0;
            for (int i = 0; i < d.Length; i++)
            {
                float t = (float)i / Rate;
                float n = (float)(rnd.NextDouble() * 2 - 1);
                lp += (n - lp) * 0.3f;
                float hi = n - lp;   // 높은 음만 남긴다
                d[i] = hi * Mathf.Exp(-t * 260f) * 1.3f + Mathf.Sin(2 * Mathf.PI * 2600f * t) * Mathf.Exp(-t * 180f) * 0.3f;
            }
            Echo(d, new[] { 0.03f }, new[] { 0.25f }, 0.3f);
            return Clip("crack", d);
        }

        /// <summary>포탄: 터지는 굉음 + 땅이 울리는 저음 + 흙이 떨어지는 부스럭.</summary>
        public static AudioClip Boom()
        {
            var rnd = new System.Random(11);
            var d = Buf(2.6f);
            float lp = 0, lp2 = 0;
            for (int i = 0; i < d.Length; i++)
            {
                float t = (float)i / Rate;
                float n = (float)(rnd.NextDouble() * 2 - 1);
                lp += (n - lp) * (0.4f * Mathf.Exp(-t * 6f) + 0.015f);
                lp2 += (lp - lp2) * 0.5f;
                float roar = lp2 * Mathf.Exp(-t * 2.2f) * 3.0f * Mathf.Min(1f, t * 300f);
                float f = 25f + 30f * Mathf.Exp(-t * 5f);
                float sub = Mathf.Sin(2 * Mathf.PI * f * t) * Mathf.Exp(-t * 2.8f) * 1.1f;
                float debris = 0f;
                if (t > 0.35f && rnd.NextDouble() < 0.0016 * Mathf.Exp(-(t - 0.35f) * 1.6f)) debris = (float)(rnd.NextDouble() * 0.8 + 0.2);
                d[i] = roar + sub + debris;
            }
            Echo(d, new[] { 0.21f, 0.48f }, new[] { 0.35f, 0.2f }, 0.05f);
            return Clip("boom", d);
        }

        /// <summary>바탕에 깔리는 먼 전투: 낮게 웅웅거리는 소리와 드문드문 먼 총성. 끊김 없이 되풀이된다.</summary>
        public static AudioClip Ambience()
        {
            var rnd = new System.Random(23);
            float len = 12f, fade = 0.8f;
            var d = Buf(len + fade);
            float lp = 0, slow = 0, lp2 = 0;
            for (int i = 0; i < d.Length; i++)
            {
                float n = (float)(rnd.NextDouble() * 2 - 1);
                // 30~150Hz 띠만 남긴 웅웅거림(아주 낮은 쏠림은 덜어 낸다)
                lp += (n - lp) * 0.02f;
                slow += (lp - slow) * 0.004f;
                lp2 += ((lp - slow) - lp2) * 0.3f;
                d[i] = lp2 * 0.9f;
            }
            // 먼 총성과 포성을 드문드문 섞는다
            var far = Gun("amb_far", true, false);
            var far2 = Gun("amb_far2", true, true);
            for (int k = 0; k < 26; k++)
            {
                int at = rnd.Next(0, d.Length - far.Length);
                var src = rnd.NextDouble() < 0.6 ? far : far2;
                float g = (float)(rnd.NextDouble() * 0.25 + 0.05);
                for (int i = 0; i < src.Length; i++) d[at + i] += src[i] * g;
            }
            // 끝 0.8초를 처음에 겹쳐 이음매를 없앤다
            int n0 = (int)(len * Rate), nf = (int)(fade * Rate);
            var outp = new float[n0];
            for (int i = 0; i < n0; i++) outp[i] = d[i];
            for (int i = 0; i < nf; i++) { float w = (float)i / nf; outp[i] = d[i] * w + d[n0 + i] * (1 - w); }
            return Clip("ambience", outp, true);
        }

        static float[] Tones(float[] freqs, float step, float decay)
        {
            var d = Buf(step * freqs.Length + 0.6f);
            for (int k = 0; k < freqs.Length; k++)
            {
                int off = (int)(k * step * Rate);
                for (int i = 0; off + i < d.Length; i++)
                {
                    float t = (float)i / Rate;
                    float env = Mathf.Min(1f, t * 200f) * Mathf.Exp(-t * decay);
                    d[off + i] += (Mathf.Sin(2 * Mathf.PI * freqs[k] * t) + 0.3f * Mathf.Sin(4 * Mathf.PI * freqs[k] * t)) * env * 0.5f;
                }
            }
            return d;
        }

        /// <summary>깃발을 뺏었을 때(올라가는 세 음)와 뺏겼을 때(내려가는 두 음).</summary>
        public static AudioClip FlagGained() { return Clip("flag_gain", Tones(new[] { 523f, 659f, 784f }, 0.11f, 5f)); }
        public static AudioClip FlagLost() { return Clip("flag_lost", Tones(new[] { 392f, 294f }, 0.16f, 4f)); }

        /// <summary>분대 명령: 무전기 딸깍 + 짧은 호루라기.</summary>
        public static AudioClip Order()
        {
            var rnd = new System.Random(31);
            var d = Buf(0.35f);
            for (int i = 0; i < d.Length; i++)
            {
                float t = (float)i / Rate;
                float n = (float)(rnd.NextDouble() * 2 - 1);
                float click = n * Mathf.Exp(-t * 400f) * 0.8f;
                float wt = t - 0.05f;
                float whistle = wt > 0 && wt < 0.22f ? Mathf.Sin(2 * Mathf.PI * (2200f + 300f * Mathf.Sin(wt * 60f)) * wt) * Mathf.Min(1f, wt * 80f) * Mathf.Min(1f, (0.22f - wt) * 40f) * 0.45f : 0f;
                d[i] = click + whistle;
            }
            return Clip("order", d);
        }
    }
}
