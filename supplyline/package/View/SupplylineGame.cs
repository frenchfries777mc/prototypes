using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using Supplyline.Sim;

namespace Supplyline.View
{
    /// <summary>
    /// 진입점. 어떤 장면에서든 Play 를 누르면 스스로 전장을 만들고 판을 시작한다(장면 편집이 필요 없다).
    /// 시뮬레이션은 초당 10틱으로 돌고, 화면은 그 사이를 부드럽게 잇는다.
    /// </summary>
    public sealed class SupplylineGame : MonoBehaviour
    {
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            if (GameObject.Find("Supplyline") != null) return;
            new GameObject("Supplyline").AddComponent<SupplylineGame>();
        }

        Simulation sim;
        TerrainView terrainView;
        UnitView unitView;
        FxView fxView;
        FeelFx feel;
        Hud hud;
        GameObject world;
        Camera cam;
        Material lit, units, fx, particles;
        Look look;
        float shadowZoom = -1f;

        float acc, speed = 1f, zoom = 20f;
        int unitId;
        float downSince = -1f;
        int myDowns, myKills, myCaps, myEvac;
        bool spectate;
        bool prone;                // C/Z 로 엎드리기·일어서기
        bool skirmish = true;      // 분대장 한 판(40 대 40, 깃발 3개) / 큰 전장
        string screen = "menu";    // menu → play ⇄ pause
        Vector3 focus;
        uint seed;
        DayTime dayTime;

        PropModels props;

        void OnDestroy()
        {
            if (unitView != null && unitView.Models != null) unitView.Models.Dispose();
        }

        void Start()
        {
            Application.targetFrameRate = 120;
            GroundArt.Load();   // 바닥 사진 재질(없으면 예전 무늬)
            lit = new Material(Shader.Find("Supplyline/VertexColorLit"));
            units = new Material(Shader.Find("Supplyline/VertexColorLit"));
            units.SetFloat("_Detail", 0f);   // 병사·차량에는 지면 잔무늬를 입히지 않는다
            fx = new Material(Shader.Find("Supplyline/VertexColorFx"));
            particles = new Material(Shader.Find("Supplyline/ParticleFx"));
            // 멀리 볼수록 옅어지는 대기 안개(색은 Look 이 정한다)
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            cam = Camera.main;
            if (cam == null) cam = new GameObject("Camera").AddComponent<Camera>();
            cam.orthographic = false; cam.fieldOfView = 30f; cam.nearClipPlane = 1f; cam.farClipPlane = 4000f;
            // 화면 모양 B: 낮은 해, 긴 그림자, 선명한 색, 빛 번짐, 틸트시프트
            look = new Look(cam);
            hud = new Hud();
            feel = new FeelFx(cam);
            // 처음 화면 뒤에서도 전장이 보이도록 판을 하나 깔아 둔다
            NewMatch((uint)Random.Range(1, 1000000));
            screen = "menu";
        }

        void NewMatch(uint newSeed)
        {
            seed = newSeed;
            if (unitView != null && unitView.Models != null) unitView.Models.Dispose();   // 동작 그래프는 직접 지운다
            if (world != null) Destroy(world);
            world = new GameObject("World (seed " + seed + ")");
            sim = new Simulation(seed, skirmish ? SimConfig.SquadSkirmish() : null);
            // 본영에서 전선까지 2분 넘게 걷기만 하던 시작을 없앤다: 첫 교전까지 봇끼리 미리 돌리고 거기에 난입한다
            sim.RunUntilContact();
            terrainView = new TerrainView(sim.Terrain, world.transform, lit, sim.Season == Season.Frost);
            unitView = new UnitView(sim, terrainView, world.transform, units);
            unitView.Models = new ModelSoldiers(world.transform);   // 진짜 3D 병사(에셋이 없으면 코드 몸 그대로)
            if (props == null) props = new PropModels();   // 진짜 3D 소총(한 번만 불러온다)
            unitView.Props = props;
            fxView = new FxView(terrainView, world.transform, fx, particles);
            fxView.Contacts = unitView.Contacts;
            fxView.Movers = unitView.Movers;
            fxView.Rainy = sim.Season == Season.Rain; fxView.Snowy = sim.Season == Season.Frost; fxView.Foggy = sim.Season == Season.Fog;
            dayTime = Look.PickTime(seed);
            look.SetSeason(sim.Season, dayTime);   // 철과 시간대(낮·해 질 녘·밤)마다 해·하늘빛·색감이 바뀐다
            fxView.Night = dayTime == DayTime.Night; fxView.Dusk = dayTime == DayTime.Dusk;
            acc = 0; spectate = false; downSince = -1f;
            myDowns = myKills = myCaps = myEvac = 0;
            // 가운데 전선에서 적에게 가장 가까운 청군 병사의 몸을 넘겨받아 시작한다
            unitId = sim.PickBody(0, 1);
            if (unitId < 0) { unitId = 0; for (int i = 0; i < sim.Cfg.UnitsPerTeam; i++) if (sim.Units[i].State == UState.Alive && sim.Units[i].Role == Role.Rifle) { unitId = i; break; } }
            sim.Possess(unitId);
            sim.FormSquad(unitId);
            screen = "play";
            Notice(skirmish ? "분대를 이끌고 깃발을 뺏어라 — G 저기로 · H 따라와" : "교전 중인 전선에 들어왔다 — 화면 아래의 목표를 따라가라");
            focus = unitView.WorldPos(unitId, 1f);
        }

        void Update()
        {
            if (screen == "menu")
            {
                int pick = GameInput.Equip();
                if (pick == 1 || pick == 2 || GameInput.Confirm())
                {
                    skirmish = pick != 2;
                    NewMatch(seed + 1);
                    return;
                }
            }
            else
            {
                if (GameInput.Pause()) screen = screen == "pause" ? "play" : "pause";
                if (GameInput.Menu() && (screen == "pause" || sim.Winner >= 0)) screen = "menu";
                if (GameInput.Restart()) { NewMatch(seed + 1); return; }
            }
            bool playing = screen == "play";
            if (GameInput.Faster()) speed = Mathf.Min(8f, speed * 2f);
            if (GameInput.Slower()) speed = Mathf.Max(0.5f, speed * 0.5f);
            if (playing && GameInput.ToggleSpectate())
            {
                spectate = !spectate;
                if (spectate) sim.Release(unitId); else { sim.Possess(unitId); sim.FormSquad(unitId); }
            }
            if (playing && GameInput.NextUnit() && !spectate) SwitchUnit();
            if (GameInput.CycleTime() && sim != null)
            {
                // F2: 시간대를 낮 → 해 질 녘 → 밤으로 바꿔 본다(그래픽 확인용)
                dayTime = (DayTime)(((int)dayTime + 1) % 3);
                look.SetSeason(sim.Season, dayTime);
                fxView.Night = dayTime == DayTime.Night; fxView.Dusk = dayTime == DayTime.Dusk;
                Notice("시간대: " + Look.TimeName(dayTime) + " — F2 로 바꾸기");
            }
            if (GameInput.ToggleFeel())
            {
                feel.On = !feel.On;
                Notice(feel.On ? "소리·흔들림·명중 표시 켜짐" : "소리·흔들림·명중 표시 꺼짐 — F1 로 다시 켜기");
            }

            // 쓰러지거나 죽으면 70초를 기다리지 않고 3초 뒤(Space 면 바로) 가까운 아군으로 옮겨 탄다
            if (playing && !spectate && sim.Units[unitId].State != UState.Alive && sim.Winner < 0)
            {
                if (downSince < 0) downSince = sim.Time;
                if (GameInput.Redeploy() || sim.Time - downSince >= 3f)
                {
                    var me = sim.Units[unitId];
                    // 분대원이 살아 있으면 그 몸으로 옮겨 타 분대를 그대로 이어서 이끈다
                    int next = NearestSquadMember(me.Pos);
                    bool fromSquad = next >= 0;
                    if (next < 0) next = sim.PickBody(0, me.Lane, me.Pos, unitId);
                    if (next >= 0)
                    {
                        sim.Release(unitId); unitId = next; sim.Possess(unitId); sim.FormSquad(unitId);
                        downSince = -1f;
                        Notice(fromSquad ? "분대원의 몸으로 옮겨 탔다 — 분대는 그대로다" : "가까운 아군 병사로 옮겨 탔다");
                    }
                }
            }
            else downSince = -1f;
            zoom = Mathf.Clamp(zoom * (1f - GameInput.Scroll() * 0.12f), 10f, 900f);

            Vector2 mv = GameInput.Move();
            Vec2 aim = AimPoint();
            if (playing && !spectate)
            {
                // G: 마우스가 가리키는 자리로 분대를 보낸다 · H: 따라오게 한다
                if (GameInput.SquadGo() && sim.SquadLeader == unitId)
                {
                    sim.OrderSquad(SquadMode.Move, aim);
                    Notice("분대: 저기로! (" + sim.Squad.Count + "명)");
                    feel.OrderCue();
                }
                if (GameInput.SquadFollow() && sim.SquadLeader == unitId)
                {
                    sim.OrderSquad(SquadMode.Follow, aim);
                    Notice("분대: 따라와!");
                    feel.OrderCue();
                }
                // E: 상황에 맞는 행동(업기·후송·탈것 넘겨받기·싣기·내리기·복구), 1~4: 거점에서 장비 교체
                if (GameInput.Use())
                {
                    PlayerAction done;
                    unitId = sim.Use(unitId, out done);
                    if (done != PlayerAction.None) Notice(Hud.Done(done));
                    if (done == PlayerAction.Evacuate) myEvac++;
                }
                int eq = GameInput.Equip();
                if (eq > 0)
                {
                    Role r = eq == 1 ? Role.Rifle : eq == 2 ? Role.Mg : eq == 3 ? Role.Medic : Role.Engineer;
                    Notice(sim.Equip(unitId, r) ? "장비를 바꿔 들었다" : "장비는 아군 거점 깃발 옆에서만 바꿀 수 있다");
                }
                if (GameInput.ToggleProne()) prone = !prone;
                bool sprinting = GameInput.Sprint() && mv.sqrMagnitude > 0.01f;
                if (sprinting || sim.Units[unitId].State != UState.Alive || sim.Units[unitId].Carrying >= 0) prone = false;   // 달리거나 업으면 일어선다
                sim.SetInput(unitId, new PlayerInput { Move = new Vec2(mv.x, mv.y), Aim = aim, Fire = GameInput.Fire(), Work = GameInput.Work(), Sprint = GameInput.Sprint(), Prone = prone });
            }

            if (playing) acc += Time.deltaTime * speed; else acc = 0;
            float dt = sim.Cfg.Dt;
            int guard = 0;
            while (acc >= dt && guard++ < 40)
            {
                acc -= dt;
                unitView.Snapshot();
                sim.Tick();
                fxView.Feel = feel.On;
                fxView.Consume(sim.Events, Time.time);
                feel.Consume(sim.Events, sim.Units[unitId].Pos, spectate ? -1 : unitId);
                Tally();
            }
            if (acc > dt) acc = 0;
            float alpha = Mathf.Clamp01(acc / dt);

            if (spectate || !playing)
            {
                float pan = zoom * 1.2f * Time.deltaTime;
                focus += new Vector3(mv.x, 0, mv.y) * pan;
                focus.x = Mathf.Clamp(focus.x, 0, MapData.SizeX); focus.z = Mathf.Clamp(focus.z, 0, MapData.SizeY);
                focus.y = terrainView.HeightAt(new Vec2(focus.x, focus.z));
            }
            else
            {
                // 조준 방향으로 화면을 조금 밀어 준다
                Vector3 target = unitView.WorldPos(unitId, alpha);
                Vector3 lead = new Vector3(aim.X - target.x, 0, aim.Y - target.z);
                lead = Vector3.ClampMagnitude(lead, zoom * 0.5f) * 0.3f;
                focus = Vector3.Lerp(focus, target + lead, 1f - Mathf.Exp(-8f * Time.deltaTime));
            }
            // 수직에서 30도 기울인 고정 사선 시점. 회전하지 않으므로 모두가 같은 방위로 본다.
            Quaternion rot = Quaternion.Euler(64f, 0f, 0f);
            cam.transform.SetPositionAndRotation(focus + feel.ShakeOffset(zoom) - rot * Vector3.forward * (zoom * 2.2f), rot);

            // 카메라가 멀어지면 그림자와 안개 범위도 따라 넓힌다
            float camDist = zoom * 2.2f;
            bool foggy = sim.Season == Season.Fog;
            RenderSettings.fogStartDistance = camDist * (foggy ? 0.9f : 1.15f);
            RenderSettings.fogEndDistance = camDist * (foggy ? 1.9f : 4.5f);
            RenderSettings.fogColor = look.FogColor;
            cam.backgroundColor = RenderSettings.fogColor;
            look.Update(camDist);

            // 전장의 안개: 내 병사가 볼 수 있는 범위만 또렷하다
            float vision = spectate ? 0f : (foggy ? 55f : 90f);
            Vector3 eye = spectate ? focus : unitView.WorldPos(unitId, alpha);
            Shader.SetGlobalVector("_SlEye", new Vector4(eye.x, eye.y, eye.z, spectate ? 100000f : vision));
            unitView.Eye = new Vec2(eye.x, eye.z); unitView.Vision = vision; unitView.EyeTeam = 0;
            if (Mathf.Abs(zoom - shadowZoom) > zoom * 0.1f)
            {
                shadowZoom = zoom;
                var urp = GraphicsSettings.currentRenderPipeline as UniversalRenderPipelineAsset;
                if (urp != null)
                {
                    urp.shadowDistance = Mathf.Min(camDist * 1.9f, 700f);   // 너무 넓히면 그림자가 뭉개진다
                    urp.shadowCascadeCount = 4;
                }
            }

            terrainView.Update(8);
            terrainView.UpdateGrass(focus, zoom, 1);
            unitView.Zoom = zoom;
            unitView.Highlight = spectate ? -1 : unitId;
            unitView.Render(alpha);
            // 조준선. 맞힐 수 있는 적이 원 안에 있으면 붉어진다
            var meU = sim.Units[unitId];
            fxView.ShowReticle = !spectate && meU.State == UState.Alive && (meU.Role == Role.Rifle || meU.Role == Role.Mg);
            fxView.Reticle = new Vector3(aim.X, terrainView.HeightAt(aim), aim.Y);
            fxView.ReticleRadius = sim.Cfg.PlayerAimAssist;
            fxView.ReticleHot = fxView.ShowReticle && sim.AimTarget(meU) >= 0;
            fxView.SquadMarks.Clear();
            fxView.ShowOrder = false;
            if (!spectate && sim.SquadLeader == unitId)
            {
                foreach (int id in sim.Squad)
                    if (sim.Units[id].State == UState.Alive) fxView.SquadMarks.Add(unitView.WorldPos(id, alpha));
                if (sim.SquadMode == SquadMode.Move)
                {
                    fxView.ShowOrder = true;
                    fxView.OrderPoint = new Vector3(sim.SquadPoint.X, terrainView.HeightAt(sim.SquadPoint), sim.SquadPoint.Y);
                }
            }
            fxView.Render(Time.time, cam.transform.position, cam.transform.rotation, focus);
            feel.Update(GameInput.Pointer(), meU.State == UState.Alive ? meU.Hp : 0f);
            hud.Season = sim.Season == Season.Dry ? "건기 — 불이 잘 번진다" : sim.Season == Season.Rain ? "우기 — 길이 빨리 진창이 된다" : sim.Season == Season.Frost ? "혹한 — 강이 얼었다. 포격으로 깰 수 있다" : "안개 — 시야와 사거리가 짧다";
            hud.Season += " · " + Look.TimeName(dayTime);
            hud.Redeploy = downSince >= 0 ? Mathf.Max(0f, 3f - (sim.Time - downSince)) : -1f;
            hud.Tally = "내 전과  쓰러뜨림 " + myDowns + " · 사살 " + myKills + " · 점령 " + myCaps + " · 후송 " + myEvac;
            hud.FeelOn = feel.On;
            hud.Stamina = meU.Stamina;
            hud.Screen = screen;
            hud.Render(sim, unitId, spectate, speed, Time.time < noticeUntil ? notice : null);
        }

        // 내 병사가 한 일을 센다(화면 아래 "내 전과")
        void Tally()
        {
            var ev = sim.Events;
            for (int i = 0; i < ev.Count; i++)
            {
                var e = ev[i];
                if (e.Kind == EventKind.PlayerDown) { myDowns++; Notice("적을 쓰러뜨렸다 (" + (myDowns + myKills) + ")"); }
                else if (e.Kind == EventKind.PlayerKill) { myKills++; Notice("적을 사살했다 (" + (myDowns + myKills) + ")"); }
                if (feel.On && (e.Kind == EventKind.PlayerHit || e.Kind == EventKind.PlayerDown || e.Kind == EventKind.PlayerKill) && e.Ref >= 0)
                    unitView.FlashUntil[e.Ref] = Time.time + 0.12f;
                if (e.Kind == EventKind.Capture && e.Team == 0 && !spectate && sim.Units[unitId].State == UState.Alive
                    && Vec2.Dist(sim.Units[unitId].Pos, e.A) <= sim.Cfg.CaptureRadius * 1.5f)
                { myCaps++; Notice("거점을 점령했다!"); }
            }
        }

        string notice; float noticeUntil;
        void Notice(string text) { notice = text; noticeUntil = Time.time + 2.5f; }

        Vec2 AimPoint()
        {
            Ray ray = cam.ScreenPointToRay(GameInput.Pointer());
            var plane = new Plane(Vector3.up, new Vector3(0, focus.y, 0));
            float d;
            if (plane.Raycast(ray, out d)) { Vector3 p = ray.GetPoint(d); return new Vec2(p.x, p.z); }
            return new Vec2(focus.x, focus.z);
        }

        // 가까이 있는 살아 있는 아군 봇으로 옮겨 탄다(난입과 같은 방식)
        void SwitchUnit()
        {
            var cur = sim.Units[unitId];
            int best = -1; float bd = float.MaxValue;
            for (int i = 0; i < sim.Cfg.UnitsPerTeam; i++)
            {
                var u = sim.Units[i];
                if (i == unitId || u.State != UState.Alive) continue;
                float d = Vec2.DistSq(u.Pos, cur.Pos);
                if (d < bd) { bd = d; best = i; }
            }
            if (best < 0) return;
            sim.Release(unitId);
            unitId = best;
            sim.Possess(unitId);
            sim.FormSquad(unitId);
        }

        int NearestSquadMember(Vec2 from)
        {
            int best = -1; float bd = float.MaxValue;
            foreach (int id in sim.Squad)
            {
                var u = sim.Units[id];
                if (u.State != UState.Alive || u.Controlled) continue;
                float d = Vec2.DistSq(u.Pos, from);
                if (d < bd) { bd = d; best = id; }
            }
            return best;
        }
    }
}
