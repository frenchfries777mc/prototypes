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
        Hud hud;
        GameObject world;
        Camera cam;
        Material lit, units, fx;
        float shadowZoom = -1f;

        float acc, speed = 1f, zoom = 20f;
        int unitId;
        bool spectate;
        Vector3 focus;
        uint seed;

        void Start()
        {
            Application.targetFrameRate = 120;
            lit = new Material(Shader.Find("Supplyline/VertexColorLit"));
            units = new Material(Shader.Find("Supplyline/VertexColorLit"));
            units.SetFloat("_Detail", 0f);   // 병사·차량에는 지면 잔무늬를 입히지 않는다
            fx = new Material(Shader.Find("Supplyline/VertexColorFx"));
            // 멀리 볼수록 옅어지는 대기 안개
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = new Color(0.68f, 0.74f, 0.80f);
            cam = Camera.main;
            if (cam == null) cam = new GameObject("Camera").AddComponent<Camera>();
            cam.orthographic = false; cam.fieldOfView = 30f; cam.nearClipPlane = 1f; cam.farClipPlane = 4000f;
            if (RenderSettings.sun == null)
            {
                var sun = new GameObject("Sun").AddComponent<Light>();
                sun.type = LightType.Directional;
                sun.transform.rotation = Quaternion.Euler(42f, 35f, 0f);
                sun.shadows = LightShadows.Soft;
            }
            else
            {
                // 낮은 해가 긴 그림자를 드리워 높낮이가 읽히게 한다
                RenderSettings.sun.transform.rotation = Quaternion.Euler(42f, 35f, 0f);
                RenderSettings.sun.shadows = LightShadows.Soft;
            }
            hud = new Hud();
            NewMatch((uint)Random.Range(1, 1000000));
        }

        void NewMatch(uint newSeed)
        {
            seed = newSeed;
            if (world != null) Destroy(world);
            world = new GameObject("World (seed " + seed + ")");
            sim = new Simulation(seed);
            terrainView = new TerrainView(sim.Terrain, world.transform, lit, sim.Season == Season.Frost);
            unitView = new UnitView(sim, terrainView, world.transform, units);
            fxView = new FxView(terrainView, world.transform, fx);
            acc = 0; spectate = false;
            // 청군 소총수 한 명의 몸을 넘겨받아 시작한다
            unitId = 0;
            for (int i = 0; i < sim.Cfg.UnitsPerTeam; i++) if (sim.Units[i].Role == Role.Rifle && sim.Units[i].Lane == 1) { unitId = i; break; }
            sim.Possess(unitId);
            focus = unitView.WorldPos(unitId, 1f);
        }

        void Update()
        {
            if (GameInput.Restart()) { NewMatch(seed + 1); return; }
            if (GameInput.Faster()) speed = Mathf.Min(8f, speed * 2f);
            if (GameInput.Slower()) speed = Mathf.Max(0.5f, speed * 0.5f);
            if (GameInput.ToggleSpectate())
            {
                spectate = !spectate;
                if (spectate) sim.Release(unitId); else sim.Possess(unitId);
            }
            if (GameInput.NextUnit() && !spectate) SwitchUnit();
            zoom = Mathf.Clamp(zoom * (1f - GameInput.Scroll() * 0.12f), 10f, 900f);

            Vector2 mv = GameInput.Move();
            Vec2 aim = AimPoint();
            if (!spectate)
            {
                // E: 상황에 맞는 행동(업기·후송·탈것 넘겨받기·싣기·내리기·복구), 1~4: 거점에서 장비 교체
                if (GameInput.Use())
                {
                    PlayerAction done;
                    unitId = sim.Use(unitId, out done);
                    if (done != PlayerAction.None) Notice(Hud.Done(done));
                }
                int eq = GameInput.Equip();
                if (eq > 0)
                {
                    Role r = eq == 1 ? Role.Rifle : eq == 2 ? Role.Mg : eq == 3 ? Role.Medic : Role.Engineer;
                    Notice(sim.Equip(unitId, r) ? "장비를 바꿔 들었다" : "장비는 아군 거점 깃발 옆에서만 바꿀 수 있다");
                }
                sim.SetInput(unitId, new PlayerInput { Move = new Vec2(mv.x, mv.y), Aim = aim, Fire = GameInput.Fire(), Work = GameInput.Work() });
            }

            acc += Time.deltaTime * speed;
            float dt = sim.Cfg.Dt;
            int guard = 0;
            while (acc >= dt && guard++ < 40)
            {
                acc -= dt;
                unitView.Snapshot();
                sim.Tick();
                fxView.Consume(sim.Events, Time.time);
            }
            if (acc > dt) acc = 0;
            float alpha = Mathf.Clamp01(acc / dt);

            if (spectate)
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
            cam.transform.SetPositionAndRotation(focus - rot * Vector3.forward * (zoom * 2.2f), rot);

            // 카메라가 멀어지면 그림자와 안개 범위도 따라 넓힌다
            float camDist = zoom * 2.2f;
            bool foggy = sim.Season == Season.Fog;
            RenderSettings.fogStartDistance = camDist * (foggy ? 0.9f : 1.15f);
            RenderSettings.fogEndDistance = camDist * (foggy ? 1.9f : 4.5f);
            RenderSettings.fogColor = sim.Season == Season.Frost ? new Color(0.78f, 0.82f, 0.86f) : (foggy ? new Color(0.62f, 0.65f, 0.66f) : new Color(0.55f, 0.60f, 0.64f));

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
            unitView.Zoom = zoom;
            unitView.Highlight = spectate ? -1 : unitId;
            unitView.Render(alpha);
            fxView.Render(Time.time, cam.transform.right);
            hud.Season = sim.Season == Season.Dry ? "건기 — 불이 잘 번진다" : sim.Season == Season.Rain ? "우기 — 길이 빨리 진창이 된다" : sim.Season == Season.Frost ? "혹한 — 강이 얼었다. 포격으로 깰 수 있다" : "안개 — 시야와 사거리가 짧다";
            hud.Render(sim, unitId, spectate, speed, Time.time < noticeUntil ? notice : null);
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
        }
    }
}
