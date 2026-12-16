using System;

namespace Supplyline.Sim
{
    /// <summary>2D 평면 벡터. 엔진 타입에 의존하지 않기 위해 직접 둔다.</summary>
    public struct Vec2
    {
        public float X, Y;
        public Vec2(float x, float y) { X = x; Y = y; }
        public static Vec2 operator +(Vec2 a, Vec2 b) { return new Vec2(a.X + b.X, a.Y + b.Y); }
        public static Vec2 operator -(Vec2 a, Vec2 b) { return new Vec2(a.X - b.X, a.Y - b.Y); }
        public static Vec2 operator *(Vec2 a, float s) { return new Vec2(a.X * s, a.Y * s); }
        public float Length { get { return MathF.Sqrt(X * X + Y * Y); } }
        public float LengthSq { get { return X * X + Y * Y; } }
        public Vec2 Normalized
        {
            get
            {
                float l = Length;
                return l > 1e-5f ? new Vec2(X / l, Y / l) : new Vec2(0, 0);
            }
        }
        public static float Dist(Vec2 a, Vec2 b) { return (a - b).Length; }
        public static float DistSq(Vec2 a, Vec2 b) { return (a - b).LengthSq; }
    }

    /// <summary>결정적 난수(xorshift32). 같은 시드면 같은 판이 나온다.</summary>
    public sealed class Rng
    {
        uint s;
        public Rng(uint seed) { s = seed == 0 ? 0x9E3779B9u : seed; Next(); Next(); }
        public uint Next()
        {
            s ^= s << 13; s ^= s >> 17; s ^= s << 5;
            return s;
        }
        /// <summary>[0,1)</summary>
        public float Float() { return (Next() >> 8) * (1f / 16777216f); }
        public float Range(float a, float b) { return a + (b - a) * Float(); }
        public int Int(int n) { return n <= 0 ? 0 : (int)(Next() % (uint)n); }
        public float Gauss()
        {
            // 세 균등분포의 합으로 근사한 정규분포(표준편차 약 1)
            return (Float() + Float() + Float() - 1.5f) * 2f;
        }
    }

    /// <summary>
    /// 조정 가능한 수치. 기획서 1.4 의 "초기 수치"에 해당하며, 무인 시뮬레이션으로 맞춘다.
    /// </summary>
    public sealed class SimConfig
    {
        /// <summary>판의 계절. -1 이면 씨앗으로 정한다(0 건기, 1 우기, 2 혹한, 3 안개).</summary>
        public int Season = -1;
        public int UnitsPerTeam = 250;

        /// <summary>
        /// 분대장 한 판: 가운데 전선 하나에서 깃발 셋(가운데 행의 2·3·4열)을 두고 싸운다.
        /// 깃발 셋을 모두 SkirmishHoldSeconds 동안 쥐거나, 적 병력이 다하거나, SkirmishMinutes 가 지나 깃발이 더 많은 쪽이 이긴다.
        /// </summary>
        public bool Skirmish;
        public float SkirmishHoldSeconds = 45f;
        public float SkirmishMinutes = 15f;
        public float SkirmishBleedSeconds = 8f;    // 깃발을 한 개 덜 가진 쪽은 이 간격마다 증원권을 한 장씩 잃는다

        /// <summary>분대장 한 판의 기본 수치(40 대 40, 증원권 150장).</summary>
        public static SimConfig SquadSkirmish()
        {
            return new SimConfig { Skirmish = true, UnitsPerTeam = 40, StartTickets = 150, SiegeGuns = 0, StartMaterials = 150, HqStartStock = 300 };
        }
        public float Dt = 0.1f;

        // 병력·자원
        public int StartTickets = 400;
        public float StartMaterials = 300;
        public float HqStartStock = 600;
        public float FobStartStock = 80;
        public float TicketCost = 3;          // 증원권 1장에 드는 자원
        public float HomeReserve0 = 600;      // 본영 열 광맥 매장량(구역당)
        public float HomeReserve1 = 500;      // 둘째 열
        public float CenterReserve = 1500;    // 중앙 열
        public float HomeRate = 0.5f;         // 초당 채취량(구역당)
        public float CenterRate = 1.0f;
        public float Tech2At = 1200;          // 누적 소비 자원 기준
        public float Tech3At = 3000;

        // 보급 비용(상자)
        public float RespawnCrates = 2;
        public float TruckCrates = 10;
        public float RifleRefill = 1;
        public float MgRefill = 2;
        public float MortarRefill = 4;
        public float SiegeRefill = 8;
        public float BridgeRepairCrates = 10;
        public float TruckCapacity = 60;

        // 전투
        public float RifleRange = 110;
        public float MgRange = 140;
        public float HitNear = 0.40f, HitFar = 0.08f;   // 거리별 명중률
        public float RifleDamage = 55;
        public float MgDamage = 40;
        public float DownedChance = 0.7f;
        public float BleedOutSeconds = 70;
        public float RespawnDelay = 10;
        public float MortarMin = 60, MortarMax = 230;
        public float SiegeRange = 250;
        public float SiegeHqDamage = 70;
        public float StormDamagePerSecond = 60;
        public float HqHp = 5000;
        public float HqDefenseRange = 110;

        // 사람이 조종하는 병사. 봇 499명 사이에서 한 사람이 판을 움직일 수 있게 봇보다 조금 낫다.
        public float PlayerHitNear = 0.60f, PlayerHitFar = 0.18f;
        public float PlayerMoveAccuracy = 0.8f;   // 걸으며 쏠 때 명중률 배수(봇은 0.5)
        public float PlayerRifleCooldown = 0.85f;
        public float PlayerAimAssist = 5f;        // 조준점에서 이 거리 안의 적을 겨눈 것으로 친다(m)
        public int PlayerCaptureWeight = 3;       // 점령할 때 사람 한 명은 병사 몇 명 몫인가
        public float PlayerIncomingHit = 0.5f;    // 봇이 사람을 맞힐 확률 배수
        public float PlayerDamageTaken = 0.65f;   // 사람이 받는 피해 배수(소총 세 발에 쓰러진다)
        public float PlayerRegenDelay = 5f, PlayerRegenPerSecond = 12f;   // 한동안 안 맞으면 체력이 돌아온다
        public float ProneSpeed = 0.4f, ProneHitTaken = 0.55f, ProneAim = 1.15f;   // 엎드리면: 빠르기 배수, 맞을 확률 배수, 맞힐 확률 배수
        public float SprintSpeed = 1.55f, SprintSeconds = 7f, SprintRecoverSeconds = 9f;   // 달리기 빠르기 배수, 기력이 다 닳는/차는 시간
        public int SquadSize = 8;                // 사람이 이끄는 분대원 수
        public float SquadRecruitRadius = 90f;   // 이 거리 안의 아군을 분대로 모은다
        public float SquadRecruitEvery = 8f;     // 빈 자리를 채우는 간격(초)
        public float SquadHitBonus = 1.25f;      // 분대원은 분대장 곁에서 조금 더 잘 맞힌다

        // 이동(m/s)
        public float InfantrySpeed = 4.5f;
        public float CarrySpeed = 2.5f;
        public float MortarSpeed = 3.2f;
        public float SiegeSpeed = 2.0f;
        public float TruckSpeed = 13f;

        // 점령
        public float CaptureRadius = 30;
        public float CaptureRate = 0.012f;    // 인원 우세 1명당 초당 진행도
        public int CaptureMaxAdvantage = 8;

        // 봇 편성(250명 기준 비율)
        public int Trucks = 14;
        public int Medics = 24;
        public int Engineers = 12;
        public int Mgs = 20;
        public int Mortars = 12;
        public int SiegeGuns = 8;
    }
}
