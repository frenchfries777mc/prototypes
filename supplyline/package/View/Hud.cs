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
        public float Redeploy = -1f;   // 옮겨 타기까지 남은 초(쓰러졌을 때)
        public string Tally = "";
        public bool FeelOn;
        public float Stamina = 1f;
        public string Screen = "play";   // "menu", "pause", "play"
        public bool Skirmish;
        readonly Image dim;
        readonly Text overlay;
        readonly Minimap minimap;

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
            // 처음·일시정지 화면: 전장을 어둡게 덮고 글을 얹는다
            var dimGo = new GameObject("Dim");
            dimGo.transform.SetParent(go.transform, false);
            dim = dimGo.AddComponent<Image>();
            dim.color = new Color(0.03f, 0.04f, 0.05f, 0.72f);
            dim.raycastTarget = false;
            var drt = dim.rectTransform; drt.anchorMin = Vector2.zero; drt.anchorMax = Vector2.one; drt.offsetMin = drt.offsetMax = Vector2.zero;
            minimap = new Minimap(go.transform);
            help = Make(go.transform, font, 18, TextAnchor.LowerRight, new Vector2(1f, 0f), new Vector2(-24, 20), new Vector2(700, 160));
            overlay = Make(go.transform, font, 30, TextAnchor.MiddleCenter, new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(1500, 900));
            overlay.transform.SetAsLastSibling();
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

        const string Blue = "#66aaff", Gold = "#ffaa44", Grey = "#bbbbbb";

        static string Clock(float t) { int s = Mathf.Max(0, Mathf.CeilToInt(t)); return (s / 60) + ":" + (s % 60).ToString("00"); }

        public void Render(Simulation sim, int unitId, bool spectate, float speed, string notice)
        {
            Skirmish = sim.Cfg.Skirmish;
            help.text = Skirmish
                ? "WASD 이동 · Shift 달리기 · C 엎드리기 · 좌클릭 사격 · 휠 확대/축소\nG 분대 \"저기로\"(마우스 자리) · H 분대 \"따라와\"\nE 행동(부상자 업기·후송) · F 가까운 아군으로 옮겨 타기\nEsc 일시정지 · F1 손맛 연출 시안"
                : "WASD 이동 · Shift 달리기 · C 엎드리기 · 좌클릭 사격/포격 · 휠 확대/축소\nG 분대 \"저기로\" · H 분대 \"따라와\"\nE 행동(업기·후송·탈것·싣기·내리기·복구) · Q 참호 파기(삽)\n거점에서 1 소총 2 기관총 3 구급낭 4 삽\nF 옮겨 타기 · Space 바로 옮겨 타기 · Tab 관전\nEsc 일시정지 · -/= 속도 · F1 손맛 연출 시안";
            sb.Length = 0;
            int sec = (int)sim.Time;
            var a = sim.Teams[0]; var b = sim.Teams[1];
            if (Skirmish) TopSkirmish(sim, speed);
            else
            {
            sb.Append("<color=#66aaff>청군  증원권 ").Append(a.Tickets).Append("  기술 ").Append(a.Tech).Append("</color>");
            sb.Append("      ").Append(sec / 60).Append(':').Append((sec % 60).ToString("00"));
            if (speed != 1f) sb.Append("  x").Append(speed.ToString("0.#"));
            sb.Append("      <color=#ffaa44>기술 ").Append(b.Tech).Append("  증원권 ").Append(b.Tickets).Append("  황군</color>\n");
            int goal = (!spectate && sim.Units[unitId].Team == 0) ? sim.Teams[0].Target[sim.Units[unitId].Lane] : -1;
            for (int r = 0; r < MapData.Rows; r++)
            {
                for (int c = 0; c < MapData.Cols; c++)
                {
                    int s = MapData.Sector(c, r), o = sim.Sectors[s].Owner;
                    string col = o == 0 ? "#66aaff" : (o == 1 ? "#ffaa44" : "#bbbbbb");
                    // 내 목표 구역은 ◆ 로 표시한다
                    sb.Append("<color=").Append(col).Append('>').Append(s == goal ? "◆" : (o >= 0 ? "■" : "□")).Append("</color>");
                }
                sb.Append(r < MapData.Rows - 1 ? "   " : "");
            }
            sb.Append("\n<size=20>").Append(Season).Append("</size>");
            }
            top.text = sb.ToString();

            sb.Length = 0;
            if (spectate) sb.Append("관전 중 (Tab 으로 병사에게 돌아가기)");
            else
            {
                var u = sim.Units[unitId];
                string role = u.Role == Role.Rifle ? "소총수" : u.Role == Role.Mg ? "기관총" : u.Role == Role.Medic ? "구급낭" : u.Role == Role.Engineer ? "삽" : u.Role == Role.Truck ? "보급 트럭" : u.Role == Role.Mortar ? "박격포" : "공성포";
                sb.Append(role).Append("  ");
                if (u.State == UState.Alive)
                {
                    sb.Append("체력 ").Append(Bar(u.Hp / 100f, 10)).Append(' ').Append((int)u.Hp).Append("   탄 ").Append(u.Ammo).Append('/').Append(Simulation.MaxAmmo(u.Role));
                    if (Stamina < 0.99f) sb.Append("   기력 ").Append(Bar(Stamina, 8));
                    if (u.Prone) sb.Append("   <color=#ffee88>엎드림 (C 일어서기)</color>");
                }
                else
                {
                    sb.Append(u.State == UState.Downed ? "<color=#ff7766>쓰러졌다</color>" : "<color=#ff7766>전사</color>");
                    if (Redeploy >= 0) sb.Append(" — ").Append(Mathf.CeilToInt(Redeploy)).Append("초 뒤 가까운 아군 병사로 옮겨 탄다 (Space 바로)");
                }
                if (u.Role == Role.Truck) sb.Append("  짐 ").Append((int)u.Cargo).Append('/').Append((int)sim.Cfg.TruckCapacity);
                if (u.State == UState.Alive && u.Ammo == 0 && (u.Role == Role.Rifle || u.Role == Role.Mg || u.Role == Role.Mortar || u.Role == Role.Siege)) sb.Append("  (아군 거점 깃발 옆에서 탄 보급)");
                if (u.State == UState.Alive)
                {
                    int target;
                    string p = Prompt(sim.Available(unitId, out target), sim, target);
                    if (p != null) sb.Append("\n<color=#ffee88>").Append(p).Append("</color>");
                    else if (u.Role == Role.Engineer) sb.Append("\n<color=#ffee88>Q 를 누르고 있으면 참호를 판다</color>");
                }
                if (sim.SquadLeader == unitId)
                {
                    int alive = 0;
                    foreach (var id in sim.Squad) if (sim.Units[id].State == UState.Alive) alive++;
                    sb.Append("\n<color=#77ff8c>분대 ").Append(alive).Append('/').Append(sim.Cfg.SquadSize).Append("명 · ")
                      .Append(sim.SquadMode == SquadMode.Move ? "찍은 자리를 지키는 중 (H 따라와)" : "따라오는 중 (G 마우스 자리로 보내기)").Append("</color>");
                }
                if (u.State == UState.Alive) Objective(sim, u);
                sb.Append("\n<size=20>").Append(Tally).Append("</size>");
                if (notice != null) sb.Append("\n").Append(notice);
            }
            bottom.text = sb.ToString();
            help.color = FeelOn ? new Color(1f, 0.92f, 0.6f) : Color.white;

            if (sim.Winner >= 0 && Screen == "play")
            {
                string cause;
                switch (sim.WinCause)
                {
                    case "hq": cause = "적 본영 함락"; break;
                    case "flags": cause = "깃발 3개를 " + (int)sim.Cfg.SkirmishHoldSeconds + "초 지켰다"; break;
                    case "tickets": cause = "증원권이 바닥났다"; break;
                    case "time": cause = "시간 종료 · 깃발이 더 많은 쪽"; break;
                    default: cause = "적 병력 소진"; break;
                }
                bool won = sim.Winner == 0;
                center.text = (won ? "<color=#66aaff>승리 — 청군</color>" : "<color=#ffaa44>패배 — 황군 승리</color>")
                    + "\n<size=30>" + cause + " · " + (sec / 60) + "분 " + (sec % 60) + "초</size>"
                    + "\n<size=24>" + Tally + "</size>"
                    + "\n<size=26>R 한 판 더 · M 처음 화면</size>";
            }
            else center.text = "";

            minimap.Draw(sim, spectate ? -1 : unitId);
            dim.enabled = Screen != "play";
            if (Screen == "menu") overlay.text = MenuText;
            else if (Screen == "pause") overlay.text = "<size=60>일시정지</size>\n\nEsc 계속하기 · R 새 판 · M 처음 화면\n\n<size=22>" + help.text + "</size>";
            else overlay.text = "";
            top.enabled = bottom.enabled = help.enabled = Screen != "menu";
        }

        const string MenuText =
            "<size=72><b>FFTT</b></size>\n<size=26>From Factory to Trench</size>\n\n"
            + "<color=#77ff8c>1  분대장 한 판</color>\n<size=24>40 대 40 · 전선 하나 · 깃발 A·B·C · 15분\n분대원 8명을 데리고 G \"저기로\", H \"따라와\" 명령으로 깃발을 뺏는다\n깃발이 더 적은 쪽은 8초마다 증원권을 잃는다 · 세 깃발을 45초 지키면 바로 이긴다</size>\n\n"
            + "<color=#aaddff>2  큰 전장</color>\n<size=24>250 대 250 · 전선 셋 · 보급 트럭·박격포·공성포 · 적 본영을 무너뜨리면 이긴다</size>\n\n"
            + "<size=26>1 또는 Enter: 분대장 한 판 · 2: 큰 전장</size>";

        static string Bar(float v, int n)
        {
            int f = Mathf.Clamp(Mathf.RoundToInt(v * n), 0, n);
            return "[" + new string('|', f) + new string('.', n - f) + "]";
        }

        /// <summary>분대장 한 판의 위쪽 줄: 증원권, 깃발 A·B·C, 남은 시간.</summary>
        void TopSkirmish(Simulation sim, float speed)
        {
            var a = sim.Teams[0]; var b = sim.Teams[1];
            sb.Append("<color=").Append(Blue).Append(">청군 증원권 ").Append(a.Tickets).Append("</color>      ");
            for (int k = 0; k < Simulation.Flags.Length; k++)
            {
                var ss = sim.Sectors[Simulation.Flags[k]];
                string col = ss.Owner == 0 ? Blue : ss.Owner == 1 ? Gold : Grey;
                sb.Append("<color=").Append(col).Append("><b> ").Append((char)('A' + k)).Append(" </b></color>");
                // 뺏고 뺏기는 중이면 청군 쪽 진행도를 작게 붙인다
                float blue = (ss.Capture + 1f) / 2f;
                if (ss.Owner < 0 || (ss.Owner == 0 && blue < 0.99f) || (ss.Owner == 1 && blue > 0.01f))
                    sb.Append("<size=18>").Append(Mathf.RoundToInt(blue * 100)).Append("%</size>");
                sb.Append(' ');
            }
            sb.Append("      남은 시간 ").Append(Clock(sim.TimeLeft));
            if (speed != 1f) sb.Append("  x").Append(speed.ToString("0.#"));
            sb.Append("      <color=").Append(Gold).Append(">증원권 ").Append(b.Tickets).Append(" 황군</color>\n<size=20>");
            int fa = sim.FlagsOwned(0), fb = sim.FlagsOwned(1);
            if (sim.FlagHold(0) > 0) sb.Append("<color=").Append(Blue).Append(">청군이 깃발 셋을 지키는 중 ").Append((int)sim.FlagHold(0)).Append('/').Append((int)sim.Cfg.SkirmishHoldSeconds).Append("초</color>");
            else if (sim.FlagHold(1) > 0) sb.Append("<color=").Append(Gold).Append(">황군이 깃발 셋을 지키는 중 ").Append((int)sim.FlagHold(1)).Append('/').Append((int)sim.Cfg.SkirmishHoldSeconds).Append("초 — 하나라도 뺏어라</color>");
            else if (fa != fb) sb.Append(fa < fb ? "깃발이 적다 — 청군 증원권이 줄고 있다" : "깃발이 많다 — 황군 증원권이 줄고 있다");
            else sb.Append("깃발 ").Append(fa).Append(" : ").Append(fb).Append(" — 더 많이 쥔 쪽이 이긴다");
            sb.Append("</size>");
        }

        static readonly string[] Arrows = { "→", "↗", "↑", "↖", "←", "↙", "↓", "↘" };
        static string Name(int s) { return (char)('A' + MapData.ColOf(s)) + (MapData.RowOf(s) + 1).ToString(); }

        /// <summary>지금 무엇을 해야 하는지: 내 전선의 목표 구역과 방향·거리, 점령 반경 안이면 점령 진행도.</summary>
        void Objective(Simulation sim, Unit u)
        {
            // 점령 반경 안에 있으면 그 구역의 진행도를 보여 준다
            for (int s = 0; s < MapData.SectorCount; s++)
            {
                var ss = sim.Sectors[s];
                if (ss.IsHq || Vec2.Dist(u.Pos, sim.Point(s)) > sim.Cfg.CaptureRadius) continue;
                float prog = u.Team == 0 ? (ss.Capture + 1f) / 2f : (1f - ss.Capture) / 2f;
                int filled = Mathf.Clamp(Mathf.RoundToInt(prog * 12), 0, 12);
                int mine = sim.CountNear(u.Team, sim.Point(s), sim.Cfg.CaptureRadius), theirs = sim.CountNear(1 - u.Team, sim.Point(s), sim.Cfg.CaptureRadius);
                sb.Append("\n<color=#aaddff>구역 ").Append(Name(s)).Append(ss.Owner == u.Team ? " 지키는 중 " : " 점령 중 ")
                  .Append('[').Append(new string('|', filled)).Append(new string('.', 12 - filled)).Append("] ")
                  .Append(Mathf.RoundToInt(prog * 100)).Append("%  아군 ").Append(mine).Append(" : 적 ").Append(theirs)
                  .Append("  (사람은 ").Append(sim.Cfg.PlayerCaptureWeight).Append("명 몫)</color>");
                return;
            }
            int goal = sim.Teams[u.Team].Target[u.Lane];
            var d = sim.Point(goal) - u.Pos;
            float ang = Mathf.Atan2(d.Y, d.X) * Mathf.Rad2Deg;
            int k = ((Mathf.RoundToInt(ang / 45f) % 8) + 8) % 8;
            int owner = sim.Sectors[goal].Owner;
            string what = owner == u.Team ? " 지키기" : (sim.Sectors[goal].IsHq ? " 적 본영 치기" : " 빼앗기");
            sb.Append("\n<color=#aaddff>목표 ◆ ").Append(Name(goal)).Append(what).Append("  ").Append(Arrows[k]).Append(' ').Append((int)d.Length).Append("m</color>");
        }

        public void Destroy() { minimap.Dispose(); Object.Destroy(top.transform.parent.gameObject); }
    }
}
