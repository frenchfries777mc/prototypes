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
        public string Season = "";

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
            help.text = "WASD 이동 · 좌클릭 사격/포격 · 휠 확대/축소\nE 행동(업기·후송·탈것·싣기·내리기·복구) · Q 참호 파기(삽)\n거점에서 1 소총 2 기관총 3 구급낭 4 삽\nF 가까운 아군으로 옮겨 타기 · Tab 관전 · -/= 속도 · R 새 판";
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

        public static string Done(PlayerAction a)
        {
            switch (a)
            {
                case PlayerAction.Evacuate: return "부상자를 후송했다 (증원권을 아꼈다)";
                case PlayerAction.Drop: return "부상자를 내려놓았다";
                case PlayerAction.PickUp: return "부상자를 업었다 — 아군 거점으로 데려가라";
                case PlayerAction.Board: return "넘겨받았다";
                case PlayerAction.Dismount: return "내렸다";
                case PlayerAction.RepairBridge: return "다리를 다시 놓았다";
                case PlayerAction.RepairRoad: return "길을 메웠다";
                case PlayerAction.Load: return "상자를 실었다 — 전선 거점으로 가져가라";
                case PlayerAction.Unload: return "상자를 내렸다";
                default: return "";
            }
        }

        static string Prompt(PlayerAction a, Simulation sim, int target)
        {
            switch (a)
            {
                case PlayerAction.Evacuate: return "E 부상자 후송";
                case PlayerAction.Drop: return "E 부상자 내려놓기 (거점 깃발까지 업고 가면 후송)";
                case PlayerAction.PickUp: return "E 부상자 업기";
                case PlayerAction.Board:
                    Role r = sim.Units[target].Role;
                    return r == Role.Truck ? "E 트럭 넘겨받기" : (r == Role.Mortar ? "E 박격포 넘겨받기" : "E 공성포 넘겨받기");
                case PlayerAction.Dismount: return "E 내리기";
                case PlayerAction.RepairBridge: return "E 다리 복구 (본영 상자 사용)";
                case PlayerAction.RepairRoad: return "E 구덩이 메우기";
                case PlayerAction.Load: return "E 상자 싣기";
                case PlayerAction.Unload: return "E 상자 내리기";
                default: return null;
            }
        }

        public void Render(Simulation sim, int unitId, bool spectate, float speed, string notice)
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
            sb.Append("\n<size=20>").Append(Season).Append("</size>");
            top.text = sb.ToString();

            sb.Length = 0;
            if (spectate) sb.Append("관전 중 (Tab 으로 병사에게 돌아가기)");
            else
            {
                var u = sim.Units[unitId];
                string role = u.Role == Role.Rifle ? "소총수" : u.Role == Role.Mg ? "기관총" : u.Role == Role.Medic ? "구급낭" : u.Role == Role.Engineer ? "삽" : u.Role == Role.Truck ? "보급 트럭" : u.Role == Role.Mortar ? "박격포" : "공성포";
                sb.Append(role).Append("  ");
                if (u.State == UState.Alive) sb.Append("체력 ").Append((int)u.Hp).Append("  탄 ").Append(u.Ammo);
                else if (u.State == UState.Downed) sb.Append("쓰러짐 — 위생병을 기다리는 중");
                else sb.Append(sim.Teams[u.Team].Tickets > 0 ? "전사 — 재투입 대기" : "전사 — 증원권이 없다");
                if (u.Role == Role.Truck) sb.Append("  짐 ").Append((int)u.Cargo).Append('/').Append((int)sim.Cfg.TruckCapacity);
                if (u.State == UState.Alive && u.Ammo == 0 && (u.Role == Role.Rifle || u.Role == Role.Mg || u.Role == Role.Mortar || u.Role == Role.Siege)) sb.Append("  (아군 거점 깃발 옆에서 탄 보급)");
                if (u.State == UState.Alive)
                {
                    int target;
                    string p = Prompt(sim.Available(unitId, out target), sim, target);
                    if (p != null) sb.Append("\n<color=#ffee88>").Append(p).Append("</color>");
                    else if (u.Role == Role.Engineer) sb.Append("\n<color=#ffee88>Q 를 누르고 있으면 참호를 판다</color>");
                }
                if (notice != null) sb.Append("\n").Append(notice);
            }
            bottom.text = sb.ToString();

            if (sim.Winner >= 0)
                center.text = (sim.Winner == 0 ? "<color=#66aaff>청군 승리</color>" : "<color=#ffaa44>황군 승리</color>") + "\n<size=30>" + (sim.WinCause == "hq" ? "적 본영 함락" : "적 병력 소진") + " · " + (sec / 60) + "분 " + (sec % 60) + "초 · R 로 새 판</size>";
            else center.text = "";
        }

        public void Destroy() { Object.Destroy(top.transform.parent.gameObject); }
    }
}
