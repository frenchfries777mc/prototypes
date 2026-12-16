using System.Linq;
using Supplyline.Sim;
using Xunit;

public class SimTests
{
    [Theory]
    [InlineData(1u)]
    [InlineData(7u)]
    [InlineData(42u)]
    public void 전장은_180도_회전_대칭이다(uint seed)
    {
        var map = MapGen.Generate(seed);
        var t = map.Terrain;
        int n = t.W * t.H;
        for (int i = 0; i < n; i++)
        {
            Assert.Equal(t.Material[i], t.Material[n - 1 - i]);
            Assert.Equal(t.Height[i], t.Height[n - 1 - i]);
        }
        for (int k = 0; k < MapData.SectorCount; k++)
        {
            Assert.Equal(MapData.SizeX - map.Points[k].X, map.Points[14 - k].X, 2);
            Assert.Equal(MapData.SizeY - map.Points[k].Y, map.Points[14 - k].Y, 2);
        }
    }

    [Fact]
    public void 모든_거점은_본영에서_보병과_차량으로_갈_수_있다()
    {
        for (uint seed = 1; seed <= 6; seed++)
        {
            var sim = new Simulation(seed);
            for (int team = 0; team < 2; team++)
            {
                var hq = sim.Point(Simulation.HqSector(team));
                for (int s = 0; s < MapData.SectorCount; s++)
                {
                    Assert.True(sim.Nav.Reachable(sim.Nav.Field(s, Nav.Inf, 0), hq), $"seed {seed} 보병 {s}");
                    Assert.True(sim.Nav.Reachable(sim.Nav.Field(s, Nav.Veh, 0), hq), $"seed {seed} 차량 {s}");
                }
            }
        }
    }

    [Fact]
    public void 같은_시드는_같은_판을_만든다()
    {
        var a = new Simulation(5); var b = new Simulation(5);
        for (int i = 0; i < 3000; i++) { a.Tick(); b.Tick(); }
        Assert.Equal(a.Teams[0].Deaths, b.Teams[0].Deaths);
        Assert.Equal(a.Teams[1].Tickets, b.Teams[1].Tickets);
        for (int i = 0; i < a.Units.Length; i++)
        {
            Assert.Equal(a.Units[i].Pos.X, b.Units[i].Pos.X);
            Assert.Equal(a.Units[i].Pos.Y, b.Units[i].Pos.Y);
        }
    }

    [Fact]
    public void 포격은_구덩이를_만들어_차량을_막고_공병이_복구한다()
    {
        var map = MapGen.Generate(3);
        var t = map.Terrain;
        var rng = new Rng(1);
        // 본영 근처 도로 칸을 찾는다
        int road = Enumerable.Range(0, t.W * t.H).First(i => t.Material[i] == (byte)Mat.Road);
        var p = t.CellCenter(road);
        Assert.Equal(1f, t.VehFactor(road));
        int before = t.VehVersion;
        for (int k = 0; k < 3; k++) t.Explode(p, 6, 7, rng);
        Assert.True(t.Crater[road] >= Terrain.CraterBlocksVehicle);
        Assert.True(t.VehFactor(road) < 0.2f);
        Assert.True(t.CoverAt(road) < 1f);          // 구덩이는 보병에게 엄폐가 된다
        Assert.True(t.VehVersion > before);          // 길찾기가 다시 계산된다
        t.Repair(p, 8);
        Assert.Equal(0, t.Crater[road]);
        Assert.Equal((byte)Mat.Road, t.Material[road]);
        Assert.Equal(1f, t.VehFactor(road));
    }

    [Fact]
    public void 다리가_끊기면_차량_길이_사라지고_복구하면_돌아온다()
    {
        var sim = new Simulation(2);
        var t = sim.Terrain;
        Assert.NotEmpty(t.Bridges);
        int far = MapData.Sector(2, 1);   // 중앙 거점은 강 건너에 있다
        var hq = sim.Point(Simulation.HqSector(0));
        Assert.True(sim.Nav.Reachable(sim.Nav.Field(far, Nav.Veh, 0), hq));
        foreach (var b in t.Bridges) t.SetBridge(b, false);
        Assert.False(sim.Nav.Reachable(sim.Nav.Field(far, Nav.Veh, 100), hq));
        foreach (var b in t.Bridges) t.SetBridge(b, true);
        Assert.True(sim.Nav.Reachable(sim.Nav.Field(far, Nav.Veh, 200), hq));
    }

    [Fact]
    public void 사람이_봇의_몸을_넘겨받아_움직일_수_있다()
    {
        var sim = new Simulation(4);
        var u = sim.Units.First(x => x.Role == Role.Rifle && x.Team == 0);
        sim.Possess(u.Id);
        var start = u.Pos;
        sim.SetInput(u.Id, new PlayerInput { Move = new Vec2(0, 1) });
        for (int i = 0; i < 20; i++) sim.Tick();
        Assert.True(u.Pos.Y > start.Y + 3);
        Assert.Equal(start.X, u.Pos.X, 1);
    }

    [Fact]
    public void 제한시간_없이도_판은_끝난다()
    {
        var sim = new Simulation(9);
        int guard = 90 * 60 * 10;
        while (sim.Winner < 0 && guard-- > 0) sim.Tick();
        Assert.True(sim.Winner >= 0, "판이 끝나지 않았다");
        Assert.InRange(sim.Time / 60f, 15f, 45f);
    }

    [Fact]
    public void PlayerCanDoEveryJob()
    {
        var sim = new Simulation(3);
        int hq = Simulation.HqSector(0);
        // 걸어 다니는 병사 하나를 본영에 세운다
        Unit u = null;
        foreach (var x in sim.Units) if (x.Team == 0 && x.Role == Role.Rifle) { u = x; break; }
        sim.Possess(u.Id);
        u.Pos = sim.Point(hq);

        // 장비 교체: 삽을 들고 참호를 판다
        Assert.True(sim.Equip(u.Id, Role.Engineer));
        u.Pos = sim.Point(hq) + new Vec2(12, 12);
        int cell = sim.Terrain.IndexAt(u.Pos);
        sim.Terrain.Material[cell] = (byte)Mat.Grass;
        sim.SetInput(u.Id, new PlayerInput { Work = true });
        sim.Tick();
        Assert.True(sim.Terrain.Trench[cell] > 0);
        sim.SetInput(u.Id, new PlayerInput());

        // 부상자를 업어 거점에서 후송한다
        Unit w = null;
        foreach (var x in sim.Units) if (x.Team == 0 && x.Id != u.Id && x.Role == Role.Rifle) { w = x; break; }
        w.State = UState.Downed; w.BleedAt = sim.Time + 60; w.Pos = u.Pos;
        PlayerAction done;
        sim.Use(u.Id, out done);
        Assert.Equal(PlayerAction.PickUp, done);
        u.Pos = sim.Point(hq);
        int evac = sim.Teams[0].Evacuated;
        sim.Use(u.Id, out done);
        Assert.Equal(PlayerAction.Evacuate, done);
        Assert.Equal(UState.Alive, w.State);
        Assert.Equal(evac + 1, sim.Teams[0].Evacuated);

        // 트럭을 넘겨받아 싣고, 전선 거점에 내린다
        Unit truck = null;
        foreach (var x in sim.Units) if (x.Team == 0 && x.Role == Role.Truck) { truck = x; break; }
        truck.Pos = u.Pos + new Vec2(3, 0); truck.Cargo = 0;
        int id = sim.Use(u.Id, out done);
        Assert.Equal(PlayerAction.Board, done);
        Assert.Equal(truck.Id, id);
        Assert.False(u.Controlled);
        sim.Use(id, out done);
        Assert.Equal(PlayerAction.Load, done);
        Assert.True(truck.Cargo > 0);
        int fob = -1;
        for (int s2 = 0; s2 < sim.Sectors.Length; s2++) if (s2 != hq && sim.Sectors[s2].Owner == 0) { fob = s2; break; }
        Assert.True(fob >= 0);
        truck.Pos = sim.Point(fob);
        float before = sim.Sectors[fob].Stock, cargo = truck.Cargo;
        sim.Use(id, out done);
        Assert.Equal(PlayerAction.Unload, done);
        Assert.Equal(before + cargo, sim.Sectors[fob].Stock, 3);
    }

    [Fact]
    public void 사람은_교전이_붙은_전선에_난입하고_쓰러지면_가까운_아군으로_옮겨_탄다()
    {
        var sim = new Simulation(5);
        sim.RunUntilContact();
        Assert.True(sim.Time > 30 && sim.Time < 240);
        int me = sim.PickBody(0, 1);
        Assert.True(me >= 0);
        var u = sim.Units[me];
        Assert.Equal(UState.Alive, u.State);
        Assert.True(u.Role == Role.Rifle || u.Role == Role.Mg);
        // 본영보다 전선 쪽에 있다
        Assert.True(u.Pos.X > sim.Point(Simulation.HqSector(0)).X + 150);
        sim.Possess(me);
        u.Hp = -1; u.State = UState.Downed;
        int next = sim.PickBody(0, u.Lane, u.Pos, me);
        Assert.True(next >= 0 && next != me);
        Assert.True(Vec2.Dist(sim.Units[next].Pos, u.Pos) < 300);
    }

    [Fact]
    public void 조준점_둘레의_적을_겨눈다()
    {
        var sim = new Simulation(3);
        sim.Tick();
        var me = sim.Units[0]; var foe = sim.Units[sim.Cfg.UnitsPerTeam];
        sim.Possess(0);
        foreach (var x in sim.Units) if (x != me && x != foe) { x.State = UState.Dead; x.RespawnAt = float.PositiveInfinity; }
        me.Pos = new Vec2(1000, 750); foe.Pos = new Vec2(1040, 750);
        sim.Tick();
        sim.SetInput(0, new PlayerInput { Aim = new Vec2(1040 + sim.Cfg.PlayerAimAssist * 0.8f, 750) });
        if (sim.Terrain.Los(me.Pos, foe.Pos)) Assert.Equal(foe.Id, sim.AimTarget(me));
        sim.SetInput(0, new PlayerInput { Aim = new Vec2(1040 + sim.Cfg.PlayerAimAssist * 1.5f, 750) });
        Assert.Equal(-1, sim.AimTarget(me));
    }

    [Fact]
    public void SquadFollowsLeaderAndHoldsOrderedPoint()
    {
        var sim = new Simulation(6, SimConfig.SquadSkirmish());
        sim.RunUntilContact();
        int leader = sim.PickBody(0, 1);
        sim.Possess(leader);
        sim.FormSquad(leader);
        Assert.True(sim.Squad.Count >= 3, "squad too small: " + sim.Squad.Count);
        Assert.All(sim.Squad, id => Assert.Equal(leader, sim.Units[id].Leader));

        // G: send the squad to a point near the leader; living members should gather there
        var point = sim.Units[leader].Pos + new Vec2(-40, 0);
        sim.OrderSquad(SquadMode.Move, point);
        var original = sim.Squad.ToList();
        for (int i = 0; i < 150; i++) sim.Tick();
        var near = original.Where(id => sim.Units[id].State == UState.Alive && sim.Units[id].Leader == leader).Select(id => Vec2.Dist(sim.Units[id].Pos, point)).ToList();
        if (near.Count > 0) Assert.True(near.Average() < 35f, "squad did not gather: " + near.Average());

        // Releasing the leader disbands the squad and frees its members
        sim.Release(leader);
        sim.Tick();
        Assert.Equal(-1, sim.SquadLeader);
        Assert.Empty(sim.Squad);
        Assert.DoesNotContain(sim.Units, u => u.Leader >= 0);
    }

    [Fact]
    public void SkirmishEndsWithinTimeLimit()
    {
        for (uint seed = 1; seed <= 3; seed++)
        {
            var sim = new Simulation(seed, SimConfig.SquadSkirmish());
            int guard = (int)(sim.Cfg.SkirmishMinutes * 60 * 10) + 100;
            while (sim.Winner < 0 && guard-- > 0) sim.Tick();
            Assert.True(sim.Winner >= 0, "skirmish did not end");
            Assert.Contains(sim.WinCause, new[] { "tickets", "flags", "time" });
            Assert.True(sim.Time <= sim.Cfg.SkirmishMinutes * 60 + 1);
            Assert.Equal(0, sim.Units.Count(u => u.Role == Role.Siege));
        }
    }

    [Fact]
    public void SprintIsFasterAndDrainsStamina()
    {
        var sim = new Simulation(4);
        var a = sim.Units.First(x => x.Role == Role.Rifle && x.Team == 0);
        var b = sim.Units.First(x => x.Role == Role.Rifle && x.Team == 0 && x.Id != a.Id);
        sim.Possess(a.Id); sim.Possess(b.Id);
        var pa = a.Pos; var pb = b.Pos;
        sim.SetInput(a.Id, new PlayerInput { Move = new Vec2(0, 1) });
        sim.SetInput(b.Id, new PlayerInput { Move = new Vec2(0, 1), Sprint = true });
        for (int i = 0; i < 20; i++) sim.Tick();
        Assert.True(Vec2.Dist(b.Pos, pb) > Vec2.Dist(a.Pos, pa) * 1.3f);
        Assert.True(b.Stamina < 0.9f);
        Assert.Equal(1f, a.Stamina);
    }

    [Fact]
    public void ProneIsSlowAndStandsUpOnSprintOrRelease()
    {
        var sim = new Simulation(4);
        var a = sim.Units.First(x => x.Role == Role.Rifle && x.Team == 0);
        var b = sim.Units.First(x => x.Role == Role.Rifle && x.Team == 0 && x.Id != a.Id);
        sim.Possess(a.Id); sim.Possess(b.Id);
        var pa = a.Pos; var pb = b.Pos;
        sim.SetInput(a.Id, new PlayerInput { Move = new Vec2(0, 1) });
        sim.SetInput(b.Id, new PlayerInput { Move = new Vec2(0, 1), Prone = true });
        for (int i = 0; i < 20; i++) sim.Tick();
        Assert.True(b.Prone);
        Assert.True(Vec2.Dist(b.Pos, pb) < Vec2.Dist(a.Pos, pa) * 0.6f);
        sim.SetInput(b.Id, new PlayerInput { Move = new Vec2(0, 1), Prone = true, Sprint = true });
        sim.Tick();
        Assert.False(b.Prone);
        sim.SetInput(b.Id, new PlayerInput { Prone = true });
        sim.Tick();
        sim.Release(b.Id);
        Assert.False(b.Prone);
    }
}
