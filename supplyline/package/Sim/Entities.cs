using System.Collections.Generic;

namespace Supplyline.Sim
{
    /// <summary>병과는 없다. 역할은 지금 들고 있는 장비일 뿐이고, 재투입 때마다 바뀔 수 있다.</summary>
    public enum Role : byte { Rifle, Mg, Medic, Engineer, Truck, Mortar, Siege }
    public enum Season : byte { Dry, Rain, Frost, Fog }
    public enum UState : byte { Alive, Downed, Dead }
    /// <summary>분대 명령. Follow = 분대장을 따라온다 · Move = 찍은 자리로 가서 지킨다.</summary>
    public enum SquadMode : byte { Follow, Move }

    /// <summary>사람이 조종하는 병사의 입력.</summary>
    public struct PlayerInput
    {
        public Vec2 Move;   // 길이 0~1
        public Vec2 Aim;    // 조준한 지점(월드 좌표)
        public bool Fire;
        public bool Work;   // 누르고 있는 동안 작업(참호 파기)
        public bool Sprint; // 누르고 있는 동안 달리기(쏘지 못한다)
        public bool Prone;  // 엎드려 있기(느리지만 덜 맞고 조금 더 잘 맞힌다)
    }

    public sealed class Unit
    {
        public int Id, Team;
        public Role Role;
        public UState State;
        public Vec2 Pos, Facing;
        public float Hp;
        public int Ammo;
        public float Suppression;
        public int Lane;            // 맡은 전선(행)
        public bool Attack;         // 공격조인지 방어조인지

        public int Target = -1;
        public float NextThink, NextShot, LastFired = -100, SeenUntil, RespawnAt, BleedAt, StillSince;
        public int Carrying = -1, CarriedBy = -1, ReservedBy = -1;
        public float Cargo; public int Dest = -1;                      // 트럭
        public int Task, TaskRef; public Vec2 TaskPos; public float WorkUntil, TaskSince; public bool Working;
        public Vec2 CoverPos; public float CoverUntil;
        public Vec2 Jitter;         // 같은 목표를 받은 병사들이 한 점에 겹치지 않게 하는 개인 편차
        public bool Controlled; public PlayerInput Input; public float LastHurt = -100;
        public bool Moved, WantMove, Stuck;
        public Vec2 ProgressPos; public float ProgressAt;
        public int LastCell = -1;
        public bool Assigned;
        public Vec2 Goal;           // 지금 향하는 지점(화면·디버그용)
        public int Leader = -1;     // 사람이 이끄는 분대의 분대원이면 그 분대장 번호
        public float Stamina = 1f;  // 사람이 달릴 때 쓰는 기력(0~1)
        public bool Prone;          // 엎드려 있는가(사람만)
        public int Slot;            // 분대 대형 안의 자리
    }

    public sealed class SectorState
    {
        public int Index;
        public int Owner;           // -1 중립
        public float Capture;       // +1 = 0번 진영, -1 = 1번 진영
        public float Stock;         // 비축 상자
        public float Reserve, Rate; // 광맥 매장량과 채취 속도
        public bool IsHq; public float HqHp;
        public List<int>[] TrenchPlan = new List<int>[2];
        public int[] TrenchNext = new int[2];
    }

    public sealed class TeamState
    {
        public int Tickets;
        public float Materials, Spent;
        public int Tech = 1;
        public float Tech2Time = -1, Tech3Time = -1;
        public int Deaths, Evacuated;
        public float CratesDelivered;
        public int[] Frontier = new int[3], Target = new int[3], Defend = new int[3];
        public bool[] Threatened = new bool[3];
        public float[] LaneWeight = { 1, 1, 1 };
        public int[] Desired = new int[7];
        public int SiegeLane = 1;
        public bool Storm;          // 적 본영 돌입 명령
        public List<Vec2> RepairQueue = new List<Vec2>();
    }

    public enum EventKind : byte
    {
        Shot, Explosion, Down, Death, Spawn, Capture, HqHit, BridgeDown, BridgeUp, ShellFired,
        // 사람이 조종하는 병사에게만 생기는 사건(화면의 손맛 연출용). A = 맞은 자리, B = 쏜 자리
        PlayerHit, PlayerDown, PlayerKill, PlayerHurt
    }

    /// <summary>화면 쪽이 연출에 쓰는 사건 기록. 매 틱 비워진다.</summary>
    public struct SimEvent
    {
        public EventKind Kind;
        public Vec2 A, B;
        public int Team, Ref;
        public bool Hit;
    }

    struct Shell
    {
        public Vec2 Pos; public float LandAt, Radius, Damage;
        public int Depth, Team; public bool Siege, AtHq;
    }
}
