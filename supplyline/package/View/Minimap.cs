using UnityEngine;
using UnityEngine.UI;
using Supplyline.Sim;

namespace Supplyline.View
{
    /// <summary>
    /// 오른쪽 위 작은 지도. 한 픽셀이 10m. 지형은 판이 바뀔 때 한 번 칠하고,
    /// 병사·깃발·분대 명령 자리는 0.2초마다 다시 찍는다. 적은 아군 누군가의 눈에 들어온 것만 보인다.
    /// </summary>
    public sealed class Minimap
    {
        const int W = 200, H = 150;
        const float MetersPerPixel = MapData.SizeX / W;
        const float UiScale = 1.5f;
        const float SpotRange = 90f;

        readonly Texture2D tex;
        readonly RawImage image;
        readonly Color32[] baseColors = new Color32[W * H];
        readonly Color32[] pixels = new Color32[W * H];
        readonly Text[] labels = new Text[MapData.SectorCount];
        readonly Image[] backs = new Image[MapData.SectorCount];
        Simulation lastSim;
        float nextDraw;

        public Minimap(Transform canvas)
        {
            tex = new Texture2D(W, H, TextureFormat.RGBA32, false) { filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
            var frame = new GameObject("MinimapFrame").AddComponent<Image>();
            frame.transform.SetParent(canvas, false);
            frame.color = new Color(0f, 0f, 0f, 0.6f);
            frame.raycastTarget = false;
            Place(frame.rectTransform, new Vector2(W * UiScale + 8, H * UiScale + 8), new Vector2(-16, -16));

            image = new GameObject("Minimap").AddComponent<RawImage>();
            image.transform.SetParent(frame.transform, false);
            image.texture = tex;
            image.raycastTarget = false;
            var rt = image.rectTransform;
            rt.anchorMin = rt.anchorMax = rt.pivot = new Vector2(0.5f, 0.5f);
            rt.sizeDelta = new Vector2(W * UiScale, H * UiScale);
            rt.anchoredPosition = Vector2.zero;

            Font font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            for (int s = 0; s < labels.Length; s++)
            {
                // 작은 창에서도 읽히게: 큰 굵은 글자 밑에 반투명 검은 받침을 깐다(화면이 작으면 UI 가 통째로 줄어든다)
                var pill = new GameObject("LabelBack").AddComponent<Image>();
                pill.transform.SetParent(image.transform, false);
                pill.color = new Color(0f, 0f, 0f, 0.55f);
                pill.raycastTarget = false;
                var pr = pill.rectTransform;
                pr.anchorMin = pr.anchorMax = Vector2.zero; pr.pivot = new Vector2(0.5f, 0.5f);
                pr.sizeDelta = new Vector2(30, 26);
                backs[s] = pill;
                var t = new GameObject("Label").AddComponent<Text>();
                t.transform.SetParent(pill.transform, false);
                t.font = font; t.fontSize = 22; t.fontStyle = FontStyle.Bold; t.alignment = TextAnchor.MiddleCenter;
                t.horizontalOverflow = HorizontalWrapMode.Overflow; t.verticalOverflow = VerticalWrapMode.Overflow;
                t.raycastTarget = false;
                var o = t.gameObject.AddComponent<Outline>();
                o.effectColor = new Color(0, 0, 0, 0.9f);
                var lr = t.rectTransform;
                lr.anchorMin = lr.anchorMax = lr.pivot = new Vector2(0.5f, 0.5f);
                lr.sizeDelta = new Vector2(40, 26);
                lr.anchoredPosition = Vector2.zero;
                labels[s] = t;
            }
        }

        static void Place(RectTransform rt, Vector2 size, Vector2 pos)
        {
            rt.anchorMin = rt.anchorMax = rt.pivot = new Vector2(1f, 1f);
            rt.sizeDelta = size;
            rt.anchoredPosition = pos;
        }

        static Color32 Ground(Mat m)
        {
            switch (m)
            {
                case Mat.Forest: return new Color32(54, 92, 34, 255);
                case Mat.Road: return new Color32(190, 160, 110, 255);
                case Mat.Shallow: return new Color32(80, 160, 185, 255);
                case Mat.Deep: return new Color32(36, 118, 168, 255);
                case Mat.Bridge: return new Color32(165, 110, 60, 255);
                case Mat.Building: return new Color32(196, 82, 56, 255);
                case Mat.Rubble: return new Color32(140, 130, 115, 255);
                case Mat.Mud: return new Color32(110, 80, 50, 255);
                case Mat.Dirt: return new Color32(150, 120, 78, 255);
                case Mat.Marsh: return new Color32(90, 120, 70, 255);
                case Mat.Burnt: return new Color32(50, 42, 36, 255);
                case Mat.Ice: return new Color32(200, 225, 235, 255);
                default: return new Color32(96, 128, 52, 255);
            }
        }

        void PaintGround(Simulation sim)
        {
            var terr = sim.Terrain;
            for (int y = 0; y < H; y++)
                for (int x = 0; x < W; x++)
                {
                    int i = terr.IndexAt(new Vec2((x + 0.5f) * MetersPerPixel, (y + 0.5f) * MetersPerPixel));
                    var mat = (Mat)terr.Material[i];
                    Color32 c = Ground(mat);
                    // 혹한: 들·숲·흙은 눈에 덮여 하얗게, 길은 다져진 잿빛 눈으로 보인다
                    if (sim.Season == Season.Frost && mat != Mat.Shallow && mat != Mat.Deep && mat != Mat.Ice && mat != Mat.Building && mat != Mat.Bridge)
                        c = Color32.Lerp(c, mat == Mat.Road ? new Color32(170, 168, 165, 255) : new Color32(225, 230, 238, 255), mat == Mat.Forest ? 0.55f : 0.8f);
                    // 높은 곳을 조금 밝게 해 등성이가 읽히게 한다
                    float lift = Mathf.Clamp(terr.Height[i] * 0.012f, -0.15f, 0.25f);
                    baseColors[y * W + x] = Color32.Lerp(c, new Color32(255, 255, 255, 255), Mathf.Max(0, lift));
                }
        }

        void Dot(Vec2 p, int r, Color32 c)
        {
            int cx = (int)(p.X / MetersPerPixel), cy = (int)(p.Y / MetersPerPixel);
            for (int y = cy - r; y <= cy + r; y++)
            {
                if (y < 0 || y >= H) continue;
                for (int x = cx - r; x <= cx + r; x++)
                    if (x >= 0 && x < W) pixels[y * W + x] = c;
            }
        }

        void Box(Vec2 p, int r, Color32 c)
        {
            int cx = (int)(p.X / MetersPerPixel), cy = (int)(p.Y / MetersPerPixel);
            for (int k = -r; k <= r; k++)
            {
                Put(cx + k, cy - r, c); Put(cx + k, cy + r, c);
                Put(cx - r, cy + k, c); Put(cx + r, cy + k, c);
            }
        }

        void Put(int x, int y, Color32 c) { if (x >= 0 && x < W && y >= 0 && y < H) pixels[y * W + x] = c; }

        static readonly Color32 BlueC = new Color32(70, 150, 255, 255), GoldC = new Color32(255, 140, 40, 255),
            GreyC = new Color32(190, 190, 190, 255), SquadC = new Color32(119, 255, 140, 255), MeC = new Color32(255, 255, 255, 255),
            Black = new Color32(0, 0, 0, 255);

        static Color32 TeamColor(int owner) { return owner == 0 ? BlueC : owner == 1 ? GoldC : GreyC; }

        public void Draw(Simulation sim, int me)
        {
            if (sim != lastSim) { lastSim = sim; PaintGround(sim); nextDraw = 0; }
            if (Time.unscaledTime < nextDraw) return;
            nextDraw = Time.unscaledTime + 0.2f;
            System.Array.Copy(baseColors, pixels, pixels.Length);

            bool skirmish = sim.Cfg.Skirmish;
            for (int s = 0; s < MapData.SectorCount; s++)
            {
                bool shown = skirmish ? (System.Array.IndexOf(Simulation.Flags, s) >= 0 || sim.Sectors[s].IsHq) : true;
                var ss = sim.Sectors[s];
                labels[s].enabled = shown; backs[s].enabled = shown;
                if (!shown) continue;
                Vec2 p = sim.Point(s);
                int r = ss.IsHq ? 4 : 3;
                Dot(p, r + 1, Black);
                Dot(p, r, TeamColor(ss.Owner));
                int k = System.Array.IndexOf(Simulation.Flags, s);
                labels[s].text = ss.IsHq ? "본영" : (skirmish && k >= 0 ? ((char)('A' + k)).ToString() : ((char)('A' + MapData.ColOf(s))).ToString() + (MapData.RowOf(s) + 1));
                labels[s].color = TeamColor(ss.Owner);
                backs[s].rectTransform.sizeDelta = new Vector2(labels[s].text.Length > 1 ? 46 : 30, 26);
                backs[s].rectTransform.anchoredPosition = new Vector2(p.X / MetersPerPixel * UiScale, p.Y / MetersPerPixel * UiScale + 18);
            }

            int n = sim.Cfg.UnitsPerTeam;
            for (int i = 0; i < n; i++)
            {
                var u = sim.Units[i];
                if (u.State != UState.Alive || i == me) continue;
                Dot(u.Pos, 0, u.Leader >= 0 && u.Leader == me ? SquadC : BlueC);
            }
            // 적은 아군 누군가의 눈(SpotRange) 안에 있을 때만 찍는다
            float r2 = SpotRange * SpotRange;
            for (int j = n; j < 2 * n; j++)
            {
                var e = sim.Units[j];
                if (e.State != UState.Alive) continue;
                bool seen = false;
                for (int i = 0; i < n && !seen; i++)
                {
                    var u = sim.Units[i];
                    if (u.State == UState.Alive && Vec2.DistSq(u.Pos, e.Pos) <= r2) seen = true;
                }
                if (seen) Dot(e.Pos, 0, new Color32(255, 90, 70, 255));
            }
            if (me >= 0 && sim.SquadLeader == me && sim.SquadMode == SquadMode.Move) Box(sim.SquadPoint, 3, SquadC);
            if (me >= 0) { Dot(sim.Units[me].Pos, 2, Black); Dot(sim.Units[me].Pos, 1, MeC); }

            tex.SetPixels32(pixels);
            tex.Apply(false);
        }

        public void Dispose() { Object.Destroy(tex); }
    }
}
