using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;
using Supplyline.Sim;

namespace Supplyline.View
{
    /// <summary>
    /// 손맛 연출 시안: 소리(코드로 만든 효과음, SoundBank), 화면 흔들림, 명중 표시, 피격 붉은 테두리, 조준선, 맞은 적의 번쩍임.
    /// 아직 시안이라 기본은 꺼져 있고 F1 로 켜고 끈다. 정식으로 넣기로 하면 On 의 기본값만 true 로 바꾸면 된다.
    /// </summary>
    public sealed class FeelFx
    {
        public bool On = false;

        // ───── 화면 흔들림(트라우마 방식: 쌓였다가 빠르게 빠진다) ─────
        float trauma;
        public void Shake(float amount) { if (On) trauma = Mathf.Min(1f, trauma + amount); }
        public Vector3 ShakeOffset(float zoom)
        {
            if (!On || trauma <= 0) return Vector3.zero;
            float t = Time.time * 32f, s = trauma * trauma * Mathf.Clamp(zoom * 0.05f, 0.4f, 3f);
            return new Vector3(Mathf.PerlinNoise(t, 0.3f) - 0.5f, 0, Mathf.PerlinNoise(0.7f, t) - 0.5f) * 2f * s;
        }

        // ───── 화면 위 표시 ─────
        readonly RectTransform marker;
        readonly Image[] markerBars = new Image[4];
        readonly Image vignette;
        float markerAt = -10f, hurtAt = -10f; Color markerCol;

        // ───── 소리 ─────
        readonly AudioSource[] voices = new AudioSource[14];
        int nextVoice;
        readonly AudioClip shot, mg, boom, hit, kill, hurt;
        // 소리 시안(SoundBank): 가까운/먼 총성, 스치는 탄, 포성, 깃발, 분대 명령, 바탕 전투 소리
        readonly AudioClip[] near, far;
        readonly AudioClip mgNear, crack, flagGain, flagLost, order;
        readonly AudioSource bed;
        float activity, lastCrack = -10f;
        struct Cand { public AudioClip Clip; public float Vol, Pitch, Pan; }
        readonly List<Cand> pending = new List<Cand>();

        public FeelFx(Camera cam)
        {
            var go = new GameObject("Feel");
            var canvas = go.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay; canvas.sortingOrder = 5;
            var scaler = go.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize; scaler.referenceResolution = new Vector2(1920, 1080);

            vignette = NewImage(go.transform, "Hurt");
            vignette.sprite = VignetteSprite();
            var vr = vignette.rectTransform; vr.anchorMin = Vector2.zero; vr.anchorMax = Vector2.one; vr.offsetMin = vr.offsetMax = Vector2.zero;
            vignette.color = new Color(0.75f, 0.05f, 0.03f, 0f);

            marker = new GameObject("HitMarker").AddComponent<RectTransform>();
            marker.SetParent(go.transform, false);
            for (int k = 0; k < 4; k++)
            {
                var img = NewImage(marker, "Bar");
                var rt = img.rectTransform;
                rt.sizeDelta = new Vector2(5, 18);
                float a = 45f + 90f * k;
                rt.localRotation = Quaternion.Euler(0, 0, a);
                rt.anchoredPosition = Quaternion.Euler(0, 0, a) * Vector3.up * 16f;
                img.color = new Color(1, 1, 1, 0);
                markerBars[k] = img;
            }

            if (Object.FindAnyObjectByType<AudioListener>() == null) cam.gameObject.AddComponent<AudioListener>();
            var au = new GameObject("FeelAudio");
            for (int i = 0; i < voices.Length; i++) { voices[i] = au.AddComponent<AudioSource>(); voices[i].playOnAwake = false; voices[i].spatialBlend = 0f; }
            shot = SoundBank.ShotNear(); mg = SoundBank.MgNear(); boom = SoundBank.Boom(); hit = Synth.Tick(); kill = Synth.Kill(); hurt = Synth.Hurt();
            near = new[] { shot, SoundBank.ShotNear2() };
            far = new[] { SoundBank.ShotFar(), SoundBank.ShotFar2() };
            mgNear = mg; crack = SoundBank.Crack();
            flagGain = SoundBank.FlagGained(); flagLost = SoundBank.FlagLost(); order = SoundBank.Order();
            bed = au.AddComponent<AudioSource>();
            bed.clip = SoundBank.Ambience(); bed.loop = true; bed.volume = 0f; bed.playOnAwake = false;
        }

        static Image NewImage(Transform parent, string name)
        {
            var g = new GameObject(name);
            g.transform.SetParent(parent, false);
            var img = g.AddComponent<Image>();
            img.raycastTarget = false;
            return img;
        }

        static Sprite VignetteSprite()
        {
            const int n = 128;
            var tex = new Texture2D(n, n, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
            var px = new Color[n * n];
            for (int y = 0; y < n; y++)
            for (int x = 0; x < n; x++)
            {
                float dx = (x + 0.5f) / n * 2 - 1, dy = (y + 0.5f) / n * 2 - 1;
                float d = Mathf.Sqrt(dx * dx * 0.8f + dy * dy * 1.1f);
                px[y * n + x] = new Color(1, 1, 1, Mathf.SmoothStep(0f, 1f, (d - 0.55f) / 0.6f));
            }
            tex.SetPixels(px); tex.Apply();
            return Sprite.Create(tex, new Rect(0, 0, n, n), new Vector2(0.5f, 0.5f));
        }

        /// <summary>시뮬레이션 한 틱의 사건을 읽는다. eye = 내 병사 위치(소리 크기 기준).</summary>
        public void Consume(List<SimEvent> events, Vec2 eye, int me)
        {
            if (!On) return;
            for (int i = 0; i < events.Count; i++)
            {
                var e = events[i];
                switch (e.Kind)
                {
                    case EventKind.Shot:
                    {
                        float d = Vec2.Dist(e.A, eye);
                        bool mine = d < 0.8f && e.Team == 0;
                        if (d < 400f) activity += 1f - d / 400f;
                        if (mine) { Play(near[Random.Range(0, near.Length)], 0.6f, Random.Range(0.95f, 1.05f), 0f); Shake(0.06f); break; }
                        // 적 탄이 내 곁(4m 안)을 지나가면 "딱" 소리
                        if (e.Team != 0 && d > 15f && Vec2.Dist(e.B, eye) < 4f && Time.time - lastCrack > 0.08f)
                        { lastCrack = Time.time; Play(crack, 0.5f, Random.Range(0.9f, 1.15f), Pan(e.B, eye)); Shake(0.04f); }
                        // 거리에 따라 줄어들고, 120m 를 넘으면 먹먹한 먼 총성으로 바꾼다
                        float v = 1f / (1f + d / 35f);
                        if (d > 600f || v < 0.04f) break;
                        bool farAway = d > 120f;
                        var clip = farAway ? far[Random.Range(0, far.Length)] : (Random.value < 0.3f ? mgNear : near[Random.Range(0, near.Length)]);
                        pending.Add(new Cand { Clip = clip, Vol = v * (farAway ? 0.9f : 0.45f), Pitch = Random.Range(0.88f, 1.08f), Pan = Pan(e.A, eye) });
                        break;
                    }
                    case EventKind.Explosion:
                    {
                        float d = Vec2.Dist(e.A, eye);
                        float v = Mathf.Clamp01(1f - d / 500f);
                        if (v > 0.03f) Play(boom, 0.25f + 0.6f * v * v, Random.Range(0.85f, 1.05f), Pan(e.A, eye));
                        if (d < 70f) Shake(0.55f * (1f - d / 70f));
                        break;
                    }
                    case EventKind.Capture:
                        Play(e.Team == 0 ? flagGain : flagLost, 0.35f, 1f, 0f);
                        break;
                    case EventKind.PlayerHit: Mark(new Color(1, 1, 1)); Play(hit, 0.55f, 1.15f); break;
                    case EventKind.PlayerDown: Mark(new Color(1f, 0.35f, 0.25f)); Play(kill, 0.6f, 1f); break;
                    case EventKind.PlayerKill: Mark(new Color(1f, 0.15f, 0.1f)); Play(kill, 0.7f, 1.12f); break;
                    case EventKind.PlayerHurt:
                        if (e.Ref == me) { hurtAt = Time.time; Shake(0.3f); Play(hurt, 0.6f, Random.Range(0.9f, 1.1f)); }
                        break;
                }
            }
        }

        void Mark(Color c) { markerAt = Time.time; markerCol = c; }

        void Play(AudioClip clip, float vol, float pitch, float pan = 0f)
        {
            var v = voices[nextVoice]; nextVoice = (nextVoice + 1) % voices.Length;
            v.pitch = pitch; v.panStereo = pan; v.PlayOneShot(clip, vol);
        }

        // 화면은 돌지 않으므로 월드 X 가 곧 화면의 좌우다
        static float Pan(Vec2 at, Vec2 eye) { return Mathf.Clamp((at.X - eye.X) / 90f, -0.8f, 0.8f); }

        /// <summary>분대 명령(G·H)을 내릴 때.</summary>
        public void OrderCue() { if (On) Play(order, 0.45f, 1f, 0f); }

        /// <summary>매 프레임: 남의 총소리는 가까운 몇 발만 내고, 화면 표시를 갱신한다.</summary>
        public void Update(Vector2 pointer, float hp)
        {
            if (On && pending.Count > 0)
            {
                pending.Sort((a, b) => b.Vol.CompareTo(a.Vol));
                for (int i = 0; i < Mathf.Min(4, pending.Count); i++) Play(pending[i].Clip, pending[i].Vol, pending[i].Pitch, pending[i].Pan);
            }
            pending.Clear();
            trauma = Mathf.Max(0, trauma - Time.deltaTime * 1.6f);
            // 바탕 전투 소리: 주변이 시끄러울수록 커진다
            activity = Mathf.Max(0, activity - activity * Time.deltaTime * 0.8f);
            if (On && !bed.isPlaying) bed.Play();
            if (!On && bed.isPlaying) bed.Stop();
            bed.volume = Mathf.MoveTowards(bed.volume, On ? 0.12f + Mathf.Min(0.3f, activity * 0.02f) : 0f, Time.deltaTime * 0.3f);

            float ma = On ? 1f - (Time.time - markerAt) / 0.28f : 0f;
            marker.position = pointer;
            float spread = 1f + Mathf.Clamp01(1f - ma) * 0.6f;
            marker.localScale = new Vector3(spread, spread, 1);
            for (int k = 0; k < 4; k++) { var c = markerCol; c.a = Mathf.Clamp01(ma); markerBars[k].color = c; }

            // 맞은 직후 번쩍, 체력이 낮으면 은은하게 남는다
            float flash = Mathf.Clamp01(1f - (Time.time - hurtAt) / 0.5f) * 0.7f;
            float low = hp < 50f ? (1f - hp / 50f) * (0.35f + 0.1f * Mathf.Sin(Time.time * 6f)) : 0f;
            vignette.color = new Color(0.75f, 0.05f, 0.03f, On ? Mathf.Max(flash, low) : 0f);
        }
    }

    /// <summary>음원 파일 없이 코드로 만드는 효과음.</summary>
    static class Synth
    {
        const int Rate = 44100;
        static AudioClip Make(string name, float seconds, System.Func<float, float, float> f)
        {
            int n = (int)(Rate * seconds);
            var data = new float[n];
            var rnd = new System.Random(name.GetHashCode());
            float lp = 0;
            for (int i = 0; i < n; i++)
            {
                float t = (float)i / Rate;
                float noise = (float)(rnd.NextDouble() * 2 - 1);
                lp += (noise - lp) * 0.18f;
                data[i] = Mathf.Clamp(f(t, noise * 0.4f + lp * 0.9f), -1f, 1f);
            }
            var clip = AudioClip.Create(name, n, 1, Rate, false);
            clip.SetData(data, 0);
            return clip;
        }
        // 총성: 짧은 터짐 + 낮은 울림
        public static AudioClip Shot() { return Make("shot", 0.35f, (t, n) => n * Mathf.Exp(-t * 28f) * 1.2f + Mathf.Sin(t * 2 * Mathf.PI * 90f) * Mathf.Exp(-t * 14f) * 0.5f); }
        public static AudioClip Mg() { return Make("mg", 0.18f, (t, n) => n * Mathf.Exp(-t * 45f) * 1.1f + Mathf.Sin(t * 2 * Mathf.PI * 120f) * Mathf.Exp(-t * 30f) * 0.35f); }
        // 포탄: 길게 끄는 낮은 굉음
        public static AudioClip Boom() { return Make("boom", 1.6f, (t, n) => (n * 0.9f * Mathf.Exp(-t * 3.2f) + Mathf.Sin(t * 2 * Mathf.PI * (48f - 20f * t)) * Mathf.Exp(-t * 2.4f)) * Mathf.Min(1f, t * 200f)); }
        // 명중: 짧고 높은 딸깍
        public static AudioClip Tick() { return Make("tick", 0.07f, (t, n) => Mathf.Sin(t * 2 * Mathf.PI * 1900f) * Mathf.Exp(-t * 60f) * 0.7f); }
        // 쓰러뜨림: 두 음 딩
        public static AudioClip Kill() { return Make("kill", 0.3f, (t, n) => Mathf.Sin(t * 2 * Mathf.PI * (t < 0.08f ? 1300f : 1750f)) * Mathf.Exp(-t * 9f) * 0.55f); }
        // 맞음: 둔탁한 퍽
        public static AudioClip Hurt() { return Make("hurt", 0.22f, (t, n) => (n * 0.6f + Mathf.Sin(t * 2 * Mathf.PI * 70f)) * Mathf.Exp(-t * 18f)); }
    }
}
