using UnityEngine;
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
            if (instance != null) return;
            instance = new GameObject("Supplyline").AddComponent<SupplylineGame>();
        }

        static SupplylineGame instance;

        Simulation sim;
        TerrainView terrainView;
        UnitView unitView;
        FxView fxView;
        Hud hud;
        GameObject world;
        Camera cam;
        Material lit, fx;

        float acc, speed = 1f, zoom = 70f;
        int unitId;
        bool spectate;
        Vector3 focus;
        uint seed;

        void Start()
        {
            Application.targetFrameRate = 120;
            lit = new Material(Shader.Find("Supplyline/VertexColorLit"));
            fx = new Material(Shader.Find("Supplyline/VertexColorFx"));
            cam = Camera.main;
            if (cam == null) cam = new GameObject("Camera").AddComponent<Camera>();
            cam.orthographic = false; cam.fieldOfView = 30f; cam.nearClipPlane = 1f; cam.farClipPlane = 4000f;
            if (RenderSettings.sun == null)
            {
                var sun = new GameObject("Sun").AddComponent<Light>();
                sun.type = LightType.Directional;
                sun.transform.rotation = Quaternion.Euler(48f, 35f, 0f);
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
            terrainView = new TerrainView(sim.Terrain, world.transform, lit);
            unitView = new UnitView(sim, terrainView, world.transform, lit);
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
            zoom = Mathf.Clamp(zoom * (1f - GameInput.Scroll() * 0.12f), 25f, 900f);

            Vector2 mv = GameInput.Move();
            Vec2 aim = AimPoint();
            if (!spectate)
                sim.SetInput(unitId, new PlayerInput { Move = new Vec2(mv.x, mv.y), Aim = aim, Fire = GameInput.Fire() });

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
            Quaternion rot = Quaternion.Euler(60f, 0f, 0f);
            cam.transform.SetPositionAndRotation(focus - rot * Vector3.forward * (zoom * 2.2f), rot);

            terrainView.Update(8);
            unitView.Highlight = spectate ? -1 : unitId;
            unitView.Render(alpha);
            fxView.Render(Time.time, cam.transform.right);
            hud.Render(sim, unitId, spectate, speed);
        }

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
                if (i == unitId || u.State != UState.Alive || (u.Role != Role.Rifle && u.Role != Role.Mg)) continue;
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
