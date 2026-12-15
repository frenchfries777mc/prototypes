using System.Text;
using UnityEngine;
using UnityEngine.UI;
using Supplyline.Sim;

namespace Supplyline.View
{
    /// <summary>
    /// 최소한의 화면 정보. 지금은 가져오기 절차가 필요 없는 기본 글꼴 Text 를 쓴다
    /// (TextMeshPro 는 에디터에서 필수 리소스를 먼저 가져와야 해서, 그 단계를 거친 뒤 교체할 예정).
    /// </summary>
    public sealed class Hud
    {
        readonly Text top, bottom, center, help;
        readonly StringBuilder sb = new StringBuilder();

        public Hud()
        {
            var go = new GameObject("HUD");
            var canvas = go.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = go.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920, 1080);
            scaler.matchWidthOrHeight = 0.5f;
            Font font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            top = Make(go.transform, font, 26, TextAnchor.UpperCenter, new Vector2(0.5f, 1f), new Vector2(0, -16), new Vector2(1500, 120));
            bottom = Make(go.transform, font, 24, TextAnchor.LowerLeft, new Vector2(0f, 0f), new Vector2(24, 20), new Vector2(900, 160));
            center = Make(go.transform, font, 54, TextAnchor.MiddleCenter, new Vector2(0.5f, 0.5f), new Vector2(0, 120), new Vector2(1400, 200));
            help = Make(go.transform, font, 18, TextAnchor.LowerRight, new Vector2(1f, 0f), new Vector2(-24, 20), new Vector2(700, 160));
            help.text = "WASD 이동 · 마우스 조준 · 좌클릭 사격 · 휠 확대/축소\nF 다른 병사로 옮겨 타기 · Tab 관전 · -/= 속도 · R 새 판";
        }

        static Text Make(Transform parent, Font font, int size, TextAnchor anchor, Vector2 pivot, Vector2 pos, Vector2 dim)
        {
            var go = new GameObject("Text");
            go.transform.SetParent(parent, false);
            var t = go.AddComponent<Text>();
            t.font = font; t.fontSize = size; t.alignment = anchor; t.color = Color.white;
            t.horizontalOverflow = HorizontalWrapMode.Overflow; t.verticalOverflow = VerticalWrapMode.Overflow;
            t.raycastTarget = false;
            var outline = go.AddComponent<Outline>();
            outline.effectColor = new Color(0, 0, 0, 0.85f); outline.effectDistance = new Vector2(1.5f, -1.5f);
            var rt = t.rectTransform;
            rt.anchorMin = rt.anchorMax = rt.pivot = pivot;
            rt.anchoredPosition = pos; rt.sizeDelta = dim;
            return t;
        }

        public void Render(Simulation sim, int unitId, bool spectate, float speed)
        {
            sb.Length = 0;
            int sec = (int)sim.Time;
            var a = sim.Teams[0]; var b = sim.Teams[1];
            sb.Append("<color=#66aaff>청군  증원권 ").Append(a.Tickets).Append("  기술 ").Append(a.Tech).Append("</color>");
            sb.Append("      ").Append(sec / 60).Append(':').Append((sec % 60).ToString("00"));
            if (speed != 1f) sb.Append("  x").Append(speed.ToString("0.#"));
            sb.Append("      <color=#ffaa44>기술 ").Append(b.Tech).Append("  증원권 ").Append(b.Tickets).Append("  황군</color>\n");
            for (int r = 0; r < MapData.Rows; r++)
            {
                for (int c = 0; c < MapData.Cols; c++)
                {
                    int o = sim.Sectors[MapData.Sector(c, r)].Owner;
                    sb.Append(o == 0 ? "<color=#66aaff>■</color>" : (o == 1 ? "<color=#ffaa44>■</color>" : "<color=#bbbbbb>□</color>"));
                }
                sb.Append(r < MapData.Rows - 1 ? "   " : "");
            }
            top.text = sb.ToString();

            sb.Length = 0;
            if (spectate) sb.Append("관전 중 (Tab 으로 병사에게 돌아가기)");
            else
            {
                var u = sim.Units[unitId];
                string role = u.Role == Role.Rifle ? "소총수" : u.Role == Role.Mg ? "기관총" : u.Role == Role.Medic ? "위생병" : u.Role == Role.Engineer ? "공병" : u.Role == Role.Truck ? "보급 트럭" : u.Role == Role.Mortar ? "박격포" : "공성포";
                sb.Append(role).Append("  ");
                if (u.State == UState.Alive) sb.Append("체력 ").Append((int)u.Hp).Append("  탄 ").Append(u.Ammo);
                else if (u.State == UState.Downed) sb.Append("쓰러짐 — 위생병을 기다리는 중");
                else sb.Append(sim.Teams[u.Team].Tickets > 0 ? "전사 — 재투입 대기" : "전사 — 증원권이 없다");
                if (u.State == UState.Alive && u.Ammo == 0) sb.Append("  (아군 거점 깃발 옆에서 탄 보급)");
            }
            bottom.text = sb.ToString();

            if (sim.Winner >= 0)
                center.text = (sim.Winner == 0 ? "<color=#66aaff>청군 승리</color>" : "<color=#ffaa44>황군 승리</color>") + "\n<size=30>" + (sim.WinCause == "hq" ? "적 본영 함락" : "적 병력 소진") + " · " + (sec / 60) + "분 " + (sec % 60) + "초 · R 로 새 판</size>";
            else center.text = "";
        }

        public void Destroy() { Object.Destroy(top.transform.parent.gameObject); }
    }
}
