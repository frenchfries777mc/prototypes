using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Animations;
using UnityEngine.Playables;

namespace Supplyline.View
{
    /// <summary>
    /// 진짜 3D 병사: 사람 모델(Microsoft Rocketbox, MIT)에 동작(Quaternius Universal Animation Library, CC0)을 입혀
    /// 카메라 가까운 병사만큼 돌려 쓴다. 에셋이 없거나 Unity 가 사람 뼈대로 읽지 못하면 Ready 가 false 이고,
    /// 그때는 UnitView 가 예전처럼 코드로 몸을 그린다.
    /// </summary>
    public sealed class ModelSoldiers
    {
        public const int Capacity = 140;          // 동시에 모델로 그리는 병사 수(나머지는 코드 몸)
        const float Height = 2.1f;                // 화면에서 읽히도록 실제 키보다 조금 크게(코드 몸과 같은 비율)

        // 동작 순서. 클립 이름은 UAL 의 이름 그대로("Armature|" 앞머리는 뗀다).
        enum A { Idle, Walk, Jog, Sprint, Aim, Shoot, Crawl, Death, Count }
        static readonly string[] ClipNames = { "Idle_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Pistol_Aim_Neutral", "Pistol_Shoot", "Swim_Fwd_Loop", "Death01" };
        static readonly string[] Bodies = { "Military_Male_01", "Military_Male_03", "Military_Male_04" };

        public bool Ready { get; private set; }
        public string Status { get; private set; } = "not loaded";

        sealed class Proto
        {
            public GameObject Prefab;
            public float Scale;
            public Vector3 BaseScale;   // 모델 파일이 가진 뿌리 배율(cm 단위 파일이면 0.01 등)
            public Material[][] Mats = new Material[2][];   // 진영별 재질(철모는 따로)
            public int HelmetSlot = -1;
        }

        sealed class Inst
        {
            public GameObject Go;
            public Animator An;
            public PlayableGraph Graph;
            public AnimationMixerPlayable Mix;
            public AnimationClipPlayable[] Cp = new AnimationClipPlayable[(int)A.Count];
            public float[] W = new float[(int)A.Count];
            public SkinnedMeshRenderer Smr;
            public Transform RHand, LHand, Chest, Head;
            public int Unit = -1, Body = -1, Team = -1, Helm = -1;
            public int Seen;
            public bool Down; public float LastShot = -100f;
            public float Scale;
            public Vector3 BaseScale;
        }

        readonly Transform root;
        readonly List<Proto> protos = new List<Proto>();
        readonly AnimationClip[] clips = new AnimationClip[(int)A.Count];
        readonly List<Inst> pool = new List<Inst>();
        readonly Dictionary<int, Inst> byUnit = new Dictionary<int, Inst>();
        readonly Dictionary<long, Material> helmets = new Dictionary<long, Material>();
        readonly MaterialPropertyBlock mpb = new MaterialPropertyBlock();
        Shader lit;
        readonly float[] tgt = new float[(int)A.Count];
        int frame;

        public ModelSoldiers(Transform parent)
        {
            var go = new GameObject("ModelSoldiers");
            go.transform.SetParent(parent, false);
            root = go.transform;
            try { Load(); }
            catch (System.Exception e) { Ready = false; Status = "load failed: " + e.Message; }
            Debug.Log("[FFTT art] soldiers: " + Status);
        }

        void Load()
        {
            lit = Shader.Find("Universal Render Pipeline/Lit");
            if (lit == null) { Status = "URP Lit shader not found"; return; }

            var all = Resources.LoadAll<AnimationClip>("FFTTArt/Anim/UAL1_Standard");
            for (int i = 0; i < ClipNames.Length; i++)
                foreach (var c in all)
                {
                    string n = c.name; int bar = n.LastIndexOf('|'); if (bar >= 0) n = n.Substring(bar + 1);
                    if (n == ClipNames[i]) { clips[i] = c; break; }
                }
            for (int i = 0; i < clips.Length; i++)
                if (clips[i] == null) { Status = "animation clip missing: " + ClipNames[i] + " (found " + all.Length + " clips)"; return; }
            if (!clips[(int)A.Idle].isHumanMotion) { Status = "animations are not imported as Humanoid"; return; }

            foreach (var name in Bodies)
            {
                var prefab = Resources.Load<GameObject>("FFTTArt/Soldiers/" + name);
                if (prefab == null) continue;
                var an = prefab.GetComponentInChildren<Animator>();
                if (an == null || an.avatar == null || !an.avatar.isValid || !an.avatar.isHuman) { Status = name + ": no valid humanoid avatar"; continue; }
                var smr = prefab.GetComponentInChildren<SkinnedMeshRenderer>();
                if (smr == null) continue;
                var p = new Proto { Prefab = prefab, BaseScale = prefab.transform.localScale };
                // 키 맞추기: 묶인 자세의 메시 높이로 잰다(파일 단위가 cm 든 m 든 같게)
                // 3ds Max 에서 온 메시는 축이 돌아가 있을 수 있어 세 축 중 가장 긴 것을 키로 본다(T 자세라 팔 너비도 키와 비슷하다)
                var s = smr.sharedMesh.bounds.size * smr.transform.lossyScale.y;
                float h = Mathf.Max(s.x, Mathf.Max(s.y, s.z));
                if (h < 0.01f || float.IsNaN(h)) h = 1.8f;
                p.Scale = Height / h;
                for (int t = 0; t < 2; t++) p.Mats[t] = BuildMats(smr.sharedMaterials, t, out p.HelmetSlot);
                protos.Add(p);
            }
            if (protos.Count == 0) { if (Status == "not loaded") Status = "soldier models missing"; return; }
            Ready = true;
            Status = "on (" + protos.Count + " bodies, " + all.Length + " clips)";
        }

        Texture2D Tex(string name) { return Resources.Load<Texture2D>("FFTTArt/Soldiers/" + name); }

        Material[] BuildMats(Material[] src, int team, out int helmetSlot)
        {
            helmetSlot = -1;
            var o = new Material[src.Length];
            for (int i = 0; i < src.Length; i++)
            {
                string n = src[i] != null ? src[i].name : "";
                int us = n.IndexOf('_');
                string pre = us > 0 ? n.Substring(0, us) : n;           // "sm002"
                string part = n.Contains("_body") ? "body" : n.Contains("_head") ? "head" : n.Contains("_helmet") ? "helmet" : "equipment";
                if (part == "helmet") helmetSlot = i;
                string color = pre + "_" + part + "_color" + (part == "body" ? (team == 0 ? "_a" : "_b") : "");
                var m = new Material(lit) { name = n + (team == 0 ? "_a" : "_b") };
                var baseTex = Tex(color);
                if (baseTex != null) { m.SetTexture("_BaseMap", baseTex); m.mainTexture = baseTex; }
                var nrm = Tex(pre + "_" + part + "_normal");
                if (nrm != null) { m.SetTexture("_BumpMap", nrm); m.SetFloat("_BumpScale", 1f); m.EnableKeyword("_NORMALMAP"); }
                m.SetColor("_BaseColor", Color.white);
                m.SetFloat("_Metallic", 0f);
                m.SetFloat("_Smoothness", part == "head" ? 0.32f : part == "helmet" ? 0.30f : 0.12f);
                o[i] = m;
            }
            return o;
        }

        Material Helmet(Proto p, Color tint)
        {
            long key = ((long)protos.IndexOf(p) << 32) ^ (long)(tint.r * 255) << 16 ^ (long)(tint.g * 255) << 8 ^ (long)(tint.b * 255);
            if (helmets.TryGetValue(key, out var m)) return m;
            m = new Material(p.Mats[0][p.HelmetSlot]) { name = "helmet_" + key };
            m.SetColor("_BaseColor", tint);
            helmets[key] = m;
            return m;
        }

        Inst Make(int body)
        {
            var p = protos[body];
            var go = Object.Instantiate(p.Prefab, root);
            go.name = "Soldier_" + pool.Count;
            var inst = new Inst { Go = go, Body = body, Scale = p.Scale, BaseScale = p.BaseScale };
            inst.An = go.GetComponentInChildren<Animator>();
            inst.An.applyRootMotion = false;
            inst.An.runtimeAnimatorController = null;
            inst.An.cullingMode = AnimatorCullingMode.CullUpdateTransforms;
            inst.Smr = go.GetComponentInChildren<SkinnedMeshRenderer>();
            inst.Smr.updateWhenOffscreen = false;
            inst.Smr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.On;
            inst.RHand = inst.An.GetBoneTransform(HumanBodyBones.RightHand);
            inst.LHand = inst.An.GetBoneTransform(HumanBodyBones.LeftHand);
            inst.Chest = inst.An.GetBoneTransform(HumanBodyBones.UpperChest) ?? inst.An.GetBoneTransform(HumanBodyBones.Chest);
            inst.Head = inst.An.GetBoneTransform(HumanBodyBones.Head);
            // 같은 SkinnedMeshRenderer 가 여럿이면(장비가 따로 붙은 모델) 첫 것만 진영 재질을 받는다
            inst.Graph = PlayableGraph.Create("FFTT soldier");
            inst.Graph.SetTimeUpdateMode(DirectorUpdateMode.GameTime);
            var output = AnimationPlayableOutput.Create(inst.Graph, "anim", inst.An);
            inst.Mix = AnimationMixerPlayable.Create(inst.Graph, (int)A.Count);
            for (int i = 0; i < (int)A.Count; i++)
            {
                var cp = AnimationClipPlayable.Create(inst.Graph, clips[i]);
                cp.SetTime(Random.value * clips[i].length);   // 같은 걸음으로 맞춰 걷지 않게
                if (i == (int)A.Death || i == (int)A.Shoot) cp.SetDuration(clips[i].length);
                inst.Graph.Connect(cp, 0, inst.Mix, i);
                inst.Cp[i] = cp;
            }
            inst.W[(int)A.Idle] = 1f;
            inst.Mix.SetInputWeight((int)A.Idle, 1f);
            output.SetSourcePlayable(inst.Mix);
            inst.Graph.Play();
            pool.Add(inst);
            return inst;
        }

        /// <summary>한 프레임의 시작. 이번 프레임에 안 쓰인 모델은 End 에서 숨긴다.</summary>
        public void Begin() { frame++; }

        public void End()
        {
            foreach (var inst in pool)
            {
                if (inst.Seen == frame || inst.Unit < 0) continue;
                byUnit.Remove(inst.Unit);
                inst.Unit = -1;
                if (inst.Go.activeSelf) inst.Go.SetActive(false);
                inst.Graph.Stop();
            }
        }

        public struct Pose
        {
            public Vector3 P, F;          // 발 자리와 바라보는 방향
            public float Speed;           // m/s
            public bool Moving, Prone, Aiming, Down;
            public float LastFired;       // 시뮬레이션 시각
            public float SimTime;
            public int Team;
            public Color Helmet;          // 철모 색(역할 구분: 위생병 흰색, 공병 노랑)
            public bool Flash;
        }

        /// <summary>병사 하나를 모델로 세운다. 자리가 없으면 false(코드 몸으로 그린다).</summary>
        public bool Place(int unit, in Pose s, float dt)
        {
            if (!Ready) return false;
            if (!byUnit.TryGetValue(unit, out var inst))
            {
                int body = (int)((uint)(unit * 2654435761u) % (uint)protos.Count);
                inst = null;
                foreach (var c in pool) if (c.Unit < 0 && c.Body == body) { inst = c; break; }
                if (inst == null)
                {
                    if (pool.Count >= Capacity) return false;
                    inst = Make(body);
                }
                inst.Unit = unit; inst.Team = -1; inst.Helm = -1; inst.Down = false;
                byUnit[unit] = inst;
                if (!inst.Go.activeSelf) inst.Go.SetActive(true);
                inst.Graph.Play();
                dt = 10f;   // 새로 맡은 모델은 섞지 않고 바로 그 자세로
            }
            inst.Seen = frame;
            var p = protos[inst.Body];

            // 진영 재질과 철모 색
            int helmKey = (int)(s.Helmet.r * 31) * 1024 + (int)(s.Helmet.g * 31) * 32 + (int)(s.Helmet.b * 31);
            if (inst.Team != s.Team || inst.Helm != helmKey)
            {
                var mats = (Material[])p.Mats[s.Team & 1].Clone();
                if (p.HelmetSlot >= 0) mats[p.HelmetSlot] = Helmet(p, s.Helmet);
                inst.Smr.sharedMaterials = mats;
                inst.Team = s.Team; inst.Helm = helmKey;
            }
            if (s.Flash) { mpb.SetColor("_BaseColor", new Color(3f, 3f, 3f, 1f)); inst.Smr.SetPropertyBlock(mpb); }
            else inst.Smr.SetPropertyBlock(null);

            // 자리와 방향. 엎드림(헤엄 동작)은 몸이 물 위 높이에 떠 있어 땅으로 내린다.
            var t = inst.Go.transform;
            var f = s.F; f.y = 0f; if (f.sqrMagnitude < 1e-4f) f = Vector3.forward;
            float drop = s.Prone && !s.Down ? 0.86f * Height / 1.8f : 0f;
            t.SetPositionAndRotation(s.P - Vector3.up * drop, Quaternion.LookRotation(f.normalized, Vector3.up));
            t.localScale = inst.BaseScale * inst.Scale;

            // 동작 고르기
            var target = tgt; System.Array.Clear(target, 0, target.Length);
            float rate = 1f;
            if (s.Down)
            {
                if (!inst.Down) { inst.Cp[(int)A.Death].SetTime(0); inst.Cp[(int)A.Death].SetDone(false); inst.Down = true; }
                target[(int)A.Death] = 1f;
            }
            else
            {
                inst.Down = false;
                if (s.Prone)
                {
                    target[(int)A.Crawl] = 1f;
                    inst.Cp[(int)A.Crawl].SetSpeed(s.Moving ? Mathf.Clamp(s.Speed / 1.2f, 0.4f, 1.4f) : 0f);
                }
                else if (s.Moving && s.Speed > 0.3f)
                {
                    // 걷기 1.5 m/s, 뛰기 3.4 m/s, 전력 질주 5.5 m/s(모델 키 배율만큼 보폭이 크다)
                    float k = Height / 1.8f, v = s.Speed / k;
                    if (v < 2.4f) { target[(int)A.Walk] = 1f; rate = v / 1.5f; }
                    else if (v < 4.4f) { float a = Mathf.InverseLerp(2.4f, 3.4f, v); target[(int)A.Walk] = 1f - a; target[(int)A.Jog] = a; rate = v / Mathf.Lerp(1.5f, 3.4f, a); }
                    else { float a = Mathf.InverseLerp(4.4f, 5.5f, v); target[(int)A.Jog] = 1f - a; target[(int)A.Sprint] = a; rate = v / Mathf.Lerp(3.4f, 5.5f, a); }
                    rate = Mathf.Clamp(rate, 0.6f, 1.6f);
                }
                else if (s.Aiming)
                {
                    bool fired = s.SimTime - s.LastFired < 0.30f;
                    if (s.LastFired != inst.LastShot && fired) { inst.Cp[(int)A.Shoot].SetTime(0); inst.Cp[(int)A.Shoot].SetDone(false); }
                    inst.LastShot = s.LastFired;
                    target[(int)A.Aim] = fired ? 0.3f : 1f;
                    target[(int)A.Shoot] = fired ? 0.7f : 0f;
                }
                else target[(int)A.Idle] = 1f;
            }
            for (int i = (int)A.Walk; i <= (int)A.Sprint; i++) inst.Cp[i].SetSpeed(rate);

            float blend = Mathf.Clamp01(dt * 9f);
            float sum = 0f;
            for (int i = 0; i < (int)A.Count; i++) { inst.W[i] += (target[i] - inst.W[i]) * blend; sum += inst.W[i]; }
            if (sum < 1e-4f) { inst.W[(int)A.Idle] = 1f; sum = 1f; }
            for (int i = 0; i < (int)A.Count; i++) inst.Mix.SetInputWeight(i, inst.W[i] / sum);
            return true;
        }

        /// <summary>모델의 두 손과 가슴(소총을 쥐여 주거나 등에 멘다). 모델로 서 있지 않으면 false.</summary>
        public bool Hands(int unit, out Vector3 right, out Vector3 left, out Vector3 chest, out Vector3 head)
        {
            right = left = chest = head = default;
            if (!byUnit.TryGetValue(unit, out var inst) || inst.RHand == null || inst.LHand == null) return false;
            right = inst.RHand.position; left = inst.LHand.position;
            chest = inst.Chest != null ? inst.Chest.position : (right + left) * 0.5f;
            head = inst.Head != null ? inst.Head.position : chest + Vector3.up * 0.4f;
            return true;
        }

        public void Dispose()
        {
            foreach (var inst in pool) if (inst.Graph.IsValid()) inst.Graph.Destroy();
            pool.Clear(); byUnit.Clear();
        }
    }
}
