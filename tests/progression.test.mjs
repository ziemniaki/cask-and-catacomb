import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCombat } from '../src/combat.js?v=108';
import {
  T, collidesWorld, generateDungeonFloor, getNavigation, makeEnemy,
  tileIndex, updateFloorClearance, freezeFloorArea, isPointOnIce, updateFloorIce,
  addBlightTile, stampBlightCluster, isWalkableTile, raycastBeam
} from '../src/world.js?v=98';

test('every generated defender and exit is reachable', () => {
  const random = Math.random;
  try {
    for (let seed = 0; seed < 100; seed++) {
      let state = seed;
      Math.random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
      };
      for (let depth = 1; depth <= 10; depth++) {
        const floor = generateDungeonFloor(depth);
        const navigation = getNavigation(floor, floor.spawnUp);
        const positions = [
          floor.spawnUp, floor.spawnDown, floor.stairsUpPos, floor.stairsDownPos,
          ...floor.enemies, ...floor.pickups
        ].filter(Boolean);

        assert.equal(floor.enemies.filter(e=>e.isInitial).length, Math.min(13, 4 + depth));
        for (const position of positions) {
          const context = 'seed ' + seed + ', depth ' + depth;
          assert.equal(collidesWorld(floor, position.x, position.y, 9), false, context);
          assert(navigation.cost[tileIndex(floor, position)] >= 0, context);
        }
      }
    }
  } finally {
    Math.random = random;
  }
});

test('a bat routes around walls and the last defender unlocks floor -9', () => {
  const w = 15, h = 13;
  const grid = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) =>
      x > 0 && y > 0 && x < w - 1 && y < h - 1 ? T.FLOOR : T.WALL
    )
  );
  for (let y = 1; y < h - 2; y++) grid[y][7] = T.WALL;
  const spawn = { x: 9.5 * 24, y: 5.5 * 24 };
  const bat = makeEnemy('bat', { x: 5.5 * 24, y: 5.5 * 24 }, 9, true);
  const floor = {
    w, h, grid, depth: 9, spawnUp: spawn, enemies: [bat],
    pickups: [], props: [], initialFoes: 999, stairsOpen: false
  };
  const game = {
    mode: 'play', curFloor: floor, player: { ...spawn, invuln: 1000 },
    coins: 0, kills: 0, shake: 0, hitStop: 0, projectiles: [], puddles: [], hexes: []
  };
  const combat = createCombat(game, {
    particles() {}, floatText() {}, toast() {}, refreshHud() {}, gameOver() {}
  });

  for (let frame = 0; frame < 1100; frame++) {
    combat.updateEnemies(1 / 60);
    assert.equal(collidesWorld(floor, bat.x, bat.y, bat.size * 0.38), false);
  }
  assert(Math.hypot(bat.x - spawn.x, bat.y - spawn.y) < 30);
  assert.equal(floor.initialFoes, 1);

  // Recover an enemy left inside a wall by earlier movement.
  bat.x = 7.5 * 24;
  bat.y = 3.5 * 24;
  combat.updateEnemies(1 / 60);
  assert.equal(collidesWorld(floor, bat.x, bat.y, bat.size * 0.38), false);

  combat.damageEnemy(bat, 999);
  combat.damageEnemy(bat, 999);
  assert.equal(game.kills, 1);
  assert.equal(floor.initialFoes, 0);
  assert.equal(floor.stairsOpen, true);

  floor.enemies.push(makeEnemy('skeleton', spawn, 9, false));
  updateFloorClearance(floor);
  assert.equal(floor.stairsOpen, true);
  assert.equal(floor.initialFoes, 0);
});

function meleeFixture(weapon, enemyType = 'zombie') {
  const w = 20, h = 20;
  const grid = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) =>
      x > 0 && y > 0 && x < w - 1 && y < h - 1 ? T.FLOOR : T.WALL
    )
  );
  const player = {
    x: 240, y: 240, vx: 0, vy: 0, fx: 1, fy: 0,
    hp: 8, maxHp: 12, invuln: 1000, dashTime: 0,
    weapons: [weapon, null], activeSlot: 0, atkCd: 0, stun: 0,
    heat: 0, instability: 0, reloadTimer: 0, coltAmmo: 6
  };
  const enemy = makeEnemy(enemyType, { x: player.x + 22, y: player.y }, 1);
  enemy.hp = enemy.maxHp = 200;
  const floor = {
    w, h, grid, depth: 1, spawnUp: { x: player.x, y: player.y },
    enemies: [enemy], props: [], pickups: [], initialFoes: 0, stairsOpen: true
  };
  const game = {
    mode: 'play', player, curFloor: floor, coins: 0, kills: 0, shake: 0, hitStop: 0,
    projectiles: [], slashes: [], beams: [], puddles: [], hexes: [], iceBursts: [], vines: []
  };
  const combat = createCombat(game, {
    particles() {}, floatText() {}, toast() {}, refreshHud() {}, gameOver() {}
  });
  return { player, enemy, game, combat };
}

test('ice hammer breaks shields, extinguishes burn, and freezes enemies solid', () => {
  const { player, enemy, game, combat } = meleeFixture('icehammer', 'knight');
  const nearby = makeEnemy('cultist', { x: player.x - 40, y: player.y }, 6);
  nearby.atkCd = 0;
  game.curFloor.enemies.push(nearby);
  enemy.shieldUp = true;
  enemy.burnT = 60;
  combat.attack();

  assert.equal(enemy.shieldUp, false);
  assert(enemy.hp < enemy.maxHp);
  assert.equal(enemy.freezeT, 7);
  assert.equal(nearby.freezeT, 7);
  assert.equal(enemy.burnT, 0);
  assert.equal(game.iceBursts.length, 1);
  assert.equal(game.iceBursts[0].life, 0.28);
  assert.equal(game.iceBursts[0].r, 12);
  assert(isPointOnIce(game.curFloor, player.x + 18, player.y));
  assert.equal(Math.max(...game.curFloor.iceTimers), 16);

  const frozen = [enemy, nearby].map(e => [e.x, e.y, e.animT]);
  for (let frame = 0; frame < 419; frame++) combat.updateEnemies(1 / 60);
  assert.deepEqual([enemy, nearby].map(e => [e.x, e.y, e.animT]), frozen);
  assert.equal(game.hexes.length, 0);
  assert.equal(game.projectiles.length, 0);
  combat.updateEnemies(0.1);
  assert.equal(enemy.freezeT, 0);
  assert(enemy.animT > frozen[0][2]);
});

test('mud slow reduces movement to 55% and repeated hits do not stack or refresh it', () => {
  const { player, enemy, game, combat } = meleeFixture('mudmud');
  combat.attack();
  assert.equal(enemy.mudSlowT, 8);

  enemy.x = player.x + 80;
  const before = enemy.x;
  combat.updateEnemies(1);
  assert.equal(enemy.mudSlowT, 7);
  assert(Math.abs(before - enemy.x - enemy.spd * 0.55) < 0.001);

  player.atkCd = 0;
  game.hitStop = 0;
  enemy.x = player.x + 22;
  combat.attack();
  assert.equal(enemy.mudSlowT, 7);
});

test('vampire blade heals only when damage lands and caps healing at maximum HP', () => {
  const { player, enemy, game, combat } = meleeFixture('vampire', 'knight');
  enemy.shieldUp = true;
  assert.equal(combat.damageEnemy(enemy, 5), false);
  combat.attack();
  assert.equal(player.hp, 8);

  enemy.shieldUp = false;
  player.atkCd = 0;
  game.hitStop = 0;
  combat.attack();
  assert.equal(player.hp, 9);

  player.hp = 11.5;
  player.atkCd = 0;
  game.hitStop = 0;
  enemy.x = player.x + 22;
  combat.attack();
  assert.equal(player.hp, 12);
  enemy.hp = 0;
  assert.equal(combat.damageEnemy(enemy, 5), false);
});

test('flame burns last 60 seconds with rapid ticks, and Ice Hammer extinguishes them', () => {
  const { player, enemy, game, combat } = meleeFixture('flame');
  combat.attack();
  assert.equal(enemy.burnT, 60);
  const before = enemy.hp;
  combat.updateEnemies(1 / 60);
  assert(enemy.hp < before);
  assert.equal(enemy.burnTick, 0.36);

  player.weapons[0] = 'icehammer';
  player.atkCd = 0;
  game.hitStop = 0;
  enemy.x = player.x + 22;
  combat.attack();
  for (let frame = 0; frame < 5; frame++) combat.updateProjectiles(1 / 60);
  assert.equal(enemy.burnT, 0);
  assert(enemy.freezeT > 0);
});

test('burn damage skips hit flash and hit stop', () => {
  const { enemy, game, combat } = meleeFixture('sword');
  enemy.hurtFlash = 0;
  game.hitStop = 0;
  const before = enemy.hp;
  combat.damageEnemy(enemy, 1.2, 0, 0, false, 0, true);
  assert.equal(enemy.hp, before - 1.2);
  assert.equal(enemy.hurtFlash, 0);
  assert.equal(game.hitStop, 0);
});

test('repeated ice hammer slams refresh bounded floor arrays without growing persistent zones', () => {
  const { player, game, combat } = meleeFixture('icehammer');
  game.curFloor.enemies.length = 0;
  for (let swing = 0; swing < 12; swing++) {
    player.atkCd = 0;
    game.hitStop = 0;
    combat.attack();
  }
  assert.equal(game.curFloor.iceTimers.length, game.curFloor.w * game.curFloor.h);
  assert.equal(game.curFloor.iceStyle.length, game.curFloor.iceTimers.length);
  assert.equal(Math.max(...game.curFloor.iceTimers), 16);
  assert.equal('iceZones' in game, false);
  updateFloorIce(game.curFloor, 16);
  assert.equal(game.curFloor.hasIce, false);
});

test('Jordans scale dash duration, invulnerability and recovery through all six levels', () => {
  const { player, combat } = meleeFixture('sword');
  player.invuln = 0;
  combat.dash({ x: 1, y: 0 });
  assert.equal(player.dashTime, 0.17);
  player.dashCd = 0;
  player.shoes = 'jordans';
  combat.dash({ x: 1, y: 0 });
  assert.equal(player.dashTime, 0.17 * 1.65);
  assert.equal(player.invuln, 0.24 * 1.65);
  player.dashCd=0;player.itemLevels={jordans:2};combat.dash({x:1,y:0});
  assert.equal(player.dashTime,0.17*1.85);assert.equal(player.invuln,0.24*1.85);
  assert.equal(player.dashCd,1.05*.82);
  player.dashCd=0;player.itemLevels.jordans=6;player.invuln=0;combat.dash({x:1,y:0});
  assert.equal(player.dashTime,.17*2.4);assert.equal(player.invuln,.24*2.4);assert.equal(player.dashCd,1.05*.56);
});

test('Hazmat shoes block acid and venom while unprotected acid starts poison', () => {
  const { player, game, combat } = meleeFixture('sword');
  function fire(kind) {
    game.projectiles.push({
      from: 'enemy', kind, ownerName: 'Toxic Sludge', x: player.x, y: player.y,
      vx: 0, vy: 0, dmg: 1, life: 1, color: '#6eff54'
    });
    combat.updateProjectiles(1 / 60);
  }
  player.invuln = 0;
  player.poisonTimer = 0;
  player.shoes = 'hazmat';
  fire('acid');
  fire('venom');
  assert.equal(player.hp, 8);
  assert.equal(player.poisonTimer, 0);
  player.shoes = null;
  fire('acid');
  assert.equal(player.hp, 7);
  assert.equal(player.poisonTimer, 4);
});

test('large and mini sludge both leave capped puddles and spit acid', () => {
  for (const mini of [false, true]) {
    const { enemy, game, combat } = meleeFixture('sword', 'sludge');
    enemy.isMini = mini;
    enemy.stateT = 0;
    enemy.atkCd = 0;
    game.puddles = Array.from({ length: 18 }, () => ({ x: 50, y: 50, r: 10, life: 1 }));
    combat.updateEnemies(1 / 60);
    assert.equal(game.puddles.length, 18);
    assert.equal(game.puddles.at(-1).r, mini ? 7.5 : 11);
    assert(game.projectiles.some(shot => shot.kind === 'acid'));
  }
});

test('melee snaps to enemy shots and cuts multiple shots without removing friendly fire', () => {
  const { player, game, combat } = meleeFixture('sword');
  game.curFloor.enemies = [];
  const shot = (from, x, y) => ({ from, x, y, color: '#a83dff' });
  const friendly = shot('player', player.x, player.y + 20);
  const distant = shot('enemy', player.x, player.y + 70);
  const rear = shot('enemy', player.x, player.y - 30);
  game.projectiles = [friendly, distant, rear,
    shot('enemy', player.x, player.y + 20), shot('enemy', player.x + 5, player.y + 25)];
  combat.attack();
  assert(player.fy > 0.99);
  assert.deepEqual(game.projectiles, [friendly, distant, rear]);
  assert.equal(game.hitStop, 0.02);
});

test('melee cuts respect walls and prioritize nearby enemies', () => {
  const { player, enemy, game, combat } = meleeFixture('sword');
  const rear = { from: 'enemy', x: player.x - 30, y: player.y, color: '#fff' };
  game.projectiles = [rear];
  combat.attack();
  assert(enemy.hp < enemy.maxHp);
  assert.deepEqual(game.projectiles, [rear]);
  game.curFloor.enemies = [];
  game.curFloor.grid[10][11] = T.WALL;
  const blocked = { from: 'enemy', x: 275, y: 240, color: '#fff' };
  game.projectiles = [blocked];
  player.atkCd = game.hitStop = 0;
  combat.attack();
  assert.deepEqual(game.projectiles, [blocked]);
});

test('Void Warlock fires slow six-second homing orbs with a larger hit radius', () => {
  const { player, enemy, game, combat } = meleeFixture('sword', 'voidWarlock');
  enemy.x = player.x + 120;
  enemy.atkCd = 0;
  combat.updateEnemies(1 / 60);
  const orb = game.projectiles[0];
  assert.equal(orb.kind, 'voidOrb');
  assert.equal(orb.life, 6);
  assert.equal(orb.hp, 3);
  assert.equal(orb.maxHp, 3);
  assert.equal(orb.dmg, 4);
  assert(Math.abs(Math.hypot(orb.vx, orb.vy) - 68) < 1e-8);
  orb.vx = 0; orb.vy = 68;
  combat.updateProjectiles(0.1);
  assert(orb.vx < 0);
  assert(Math.abs(Math.atan2(orb.vy, orb.vx) - Math.PI / 2 - 0.155) < 1e-8);
  orb.x = player.x + 10; orb.y = player.y; orb.vx = orb.vy = 0;
  player.invuln = 0;
  combat.updateProjectiles(0.01);
  assert.equal(player.hp, 4);
  assert.equal(game.projectiles.length, 0);
});

function assertSpawnClear(enemy, player) {
  const edge = 48 + Math.min(enemy.size * 0.38, 11);
  assert(Math.max(Math.abs(enemy.x - player.x), Math.abs(enemy.y - player.y)) >= edge,
    enemy.name + ' overlaps the player spawn box');
}

test('sludge splits outside the player box and skips splits in a sealed pocket', () => {
  for (const sealed of [false, true]) {
    const {game, player, enemy, combat} = meleeFixture('sword', 'sludge');
    const f = game.curFloor;
    if (sealed) {
      for (const row of f.grid) row.fill(T.WALL);
      f.grid[Math.floor(enemy.y / 24)][Math.floor(enemy.x / 24)] = T.FLOOR;
    }
    combat.damageEnemy(enemy, enemy.hp + 1);
    const minis = f.enemies.filter(e => e.isMini);
    assert.equal(minis.length, sealed ? 0 : 2);
    for (const mini of minis) assertSpawnClear(mini, player);
  }
});

test('portal warnings recheck the player box on the frame the mob appears', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {game, startNewRun, enterFloor, update} = await gameFixture();
  startNewRun();
  enterFloor(1, false);
  const f = game.curFloor, p = game.player;
  f.enemies.length = 0;
  f.respawnTimer = Infinity;
  const room = f.rooms[0];
  const warning = {x:(room.cx + 0.5) * 24, y:(room.cy + 0.5) * 24, t:0.01, type:'bat'};
  const far = f.spawnTiles.find(pt => Math.hypot(pt.x - warning.x, pt.y - warning.y) > 160);
  game.spawners.push(warning, {...far, type:'spitter', t:0.01});
  // The center is outside the box on one axis, but the bat's hitbox still overlaps it.
  p.x = warning.x + 49;
  p.y = warning.y + 35;
  update(0.02);
  assert.equal(game.spawners.length, 0);
  assert.deepEqual(f.enemies.map(e => e.type), ['spitter']);
});

test('both stairs and the Crown return clear living defenders without replacing them', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {game, startNewRun, enterFloor} = await gameFixture();
  startNewRun();
  for (const [depth, ascending, landing] of [[2,false,'spawnUp'], [2,true,'spawnDown'], [10,true,'crownReturnPos']]) {
    const f = game.floors[depth] ??= generateDungeonFloor(depth);
    const guard = makeEnemy('knight', f[landing], depth, true, false, true);
    guard.hp = 2;
    f.enemies.push(guard);
    enterFloor(depth, ascending);
    assert.equal(game.player.x, f[landing].x);
    assert.equal(game.player.y, f[landing].y);
    assert(f.enemies.includes(guard) && guard.isFloorBoss && guard.hp === 2);
    assert(!collidesWorld(f, guard.x, guard.y, 11));
    for (const e of f.enemies) assertSpawnClear(e, game.player);
  }
});

test('arrival prevents a ready shot until the player waits, leaves, or attacks', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {game, startNewRun, enterFloor, combat, update} = await gameFixture();
  startNewRun();
  for (const end of ['wait', 'leave', 'attack']) {
    enterFloor(1, false);
    const f = game.curFloor, p = game.player;
    const shooter = makeEnemy('crossbowman', p, 1);
    Object.assign(shooter, {hp:1000, state:'aiming', stateT:0.001, telegraphX:p.x, telegraphY:p.y});
    f.enemies = [shooter];
    game.paused = true;
    update(3);
    game.paused = false;
    game.time += 1.49;
    combat.updateEnemies(0.02);
    assert.equal(game.projectiles.length, 0);
    assert.equal(combat.damagePlayer(1, shooter), false);
    if (end === 'wait') game.time += 0.02;
    if (end === 'leave') {
      p.x += 50;
      combat.updateEnemies(0.0001);
      p.x -= 50;
    }
    if (end === 'attack') combat.attack();
    combat.updateEnemies(0.02);
    assert(game.projectiles.some(shot => shot.from === 'enemy'), end);
  }
});

test('Lich summons frail Dread Skeletons while normal floors exclude them', () => {
  const { enemy, game, combat } = meleeFixture('sword', 'lich');
  enemy.atkCd = 0;
  const random = Math.random;
  try {
    Math.random = () => 0.25;
    combat.updateEnemies(1 / 60);
    const summons = game.curFloor.enemies.filter(e => e.type === 'dreadSkeleton');
    assert.equal(summons.length, 2);
    for (const summon of summons) assertSpawnClear(summon, game.player);
    assert(summons.every(e => e.hp === 2 && e.spd === 122 && !e.isInitial));
    for (let depth = 1; depth <= 10; depth++) {
      const floor = generateDungeonFloor(depth);
      assert(!floor.enemies.some(e => e.type === 'dreadSkeleton'));
      if (depth === 8) assert(floor.enemies.some(e => e.type === 'voidWarlock'));
      if (depth === 9) assert(floor.enemies.some(e => e.type === 'lich'));
    }
  } finally { Math.random = random; }
});

test('Cinder Acolyte warns over 38 pixels and detonates a larger visible blast', () => {
  const { player, enemy, game, combat } = meleeFixture('sword', 'cultist');
  game.explosions = [];
  enemy.atkCd = 0;
  combat.updateEnemies(1 / 60);
  assert.equal(game.hexes[0].r, 38);
  combat.updateHexes(0.9);
  assert.equal(game.explosions.length, 0);
  player.invuln = 0;
  combat.updateHexes(0.06);
  assert.equal(game.hexes.length, 0);
  assert.equal(game.explosions[0].r, 57);
  assert.equal(game.explosions[0].life, 0.45);
  assert.equal(game.shake, 7);
  assert.equal(player.hp, 5);
});

test('Ghostraffe chomps enemies, projectiles and props through walls with bounded reach', () => {
  const { player, enemy, game, combat } = meleeFixture('ghostraffe');
  game.curFloor.grid[10][11] = T.WALL;
  enemy.x = player.x + 100;
  const offLine = makeEnemy('zombie', { x: enemy.x, y: enemy.y + 65 }, 1);
  game.curFloor.enemies.push(offLine);
  const target = { type: 'barrel', x: player.x + 90, y: player.y, hp: 1 };
  game.curFloor.props.push(target);
  const near = { from: 'enemy', x: player.x + 90, y: player.y, color: '#fff' };
  const far = { from: 'enemy', x: player.x + 170, y: player.y, color: '#fff' };
  game.projectiles = [near, far];
  combat.attack();
  assert(enemy.hp < enemy.maxHp);
  assert.equal(offLine.hp, offLine.maxHp);
  assert.equal(target.hp, 0);
  assert.deepEqual(game.projectiles, [far]);
  assert.equal(game.slashes[0].weaponId, 'ghostraffe');
  assert.equal(game.slashes[0].life, 0.22);
});

test('upgraded mud, repeater and Colt apply their combat perks', () => {
  const { player, enemy, game, combat } = meleeFixture('mudmud');
  player.itemLevels = { mudmud: 5, crossbow: 5, colt: 5 };
  combat.attack();
  assert.equal(enemy.mudSlowT, 14);
  assert.equal(enemy.mudSlowFactor, 0.35);
  enemy.x = player.x + 90;
  const before = enemy.x;
  combat.updateEnemies(1);
  assert(Math.abs(before - enemy.x - enemy.spd * 0.35) < 1e-8);
  for (const [weapon, count, pierce] of [['crossbow', 4, 2], ['colt', 1, 2]]) {
    player.weapons[0] = weapon;
    player.atkCd = game.hitStop = 0;
    game.projectiles = [];
    combat.attack();
    const main = game.projectiles.filter(s => s.kind !== 'spark');
    assert.equal(main.length, count);
    assert(main.every(s => s.pierce === pierce));
  }
});

test('upgraded armor, shoes and immunity alter damage, dashes and venom', () => {
  const { player, game, combat } = meleeFixture('vampire');
  player.itemLevels = { helmet: 6, nokia3310: 5, hood: 6, jordans: 6, vampire: 5 };
  player.headgear = 'helmet'; player.shoes = 'nokia3310'; player.invuln = 0;
  combat.damagePlayer(10, 'test');
  assert.equal(player.hp, 1);
  assert.equal(player.invuln, 0.97);
  player.headgear = 'hood'; player.shoes = 'jordans'; player.dashCd = 0;
  combat.dash({x:1,y:0});
  assert(Math.abs(player.dashVx - 290 * 1.2 * 1.28) < 1e-8);
  assert(Math.abs(player.dashCd - Math.max(0.25, 1.05 * 0.55 * 0.56 * 0.85)) < 1e-8);
  player.itemLevels.helmet = 5; player.headgear = 'helmet';
  player.shoes = null; player.invuln = player.dashTime = 0; player.hp = 12;
  game.projectiles = [{from:'enemy',kind:'venom',x:player.x,y:player.y,vx:0,vy:0,life:1,dmg:1}];
  combat.updateProjectiles(1/60);
  assert(!player.slowTimer);
});

test('organic floor loot has one or two unobstructed drops and no fixed item introductions', () => {
  const found = new Set();
  for (let seed=1;seed<=35;seed++) {
    const floor = generateDungeonFloor(2);
    const equipment = floor.pickups.filter(p=>['weapon','gear','shoes','lamp'].includes(p.kind));
    assert(equipment.length >= 1 && equipment.length <= 2);
    for (const item of equipment) {
      assert(!floor.props.some(p=>p.x===item.x && p.y===item.y));
      assert(!floor.pickups.some(p=>p!==item && p.x===item.x && p.y===item.y));
      found.add(item.weaponId || item.gearId || item.shoeId || item.kind);
    }
  }
  assert(found.size > 3);
});

test('item upgrades persist through swapping, cap at Lv.6 and salvage duplicates', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {game,createPlayer,usePickup,updatePlayer,updatePickups,applyMagicBonus,renderer,input,elements,refreshHud} = await gameFixture();
  const content = await import('../src/content.js?v=39');
  game.mode = 'play'; game.player = createPlayer();
  const p = game.player;
  function pickup(kind, id) {
    const item = {kind,x:p.x,y:p.y};
    if (kind==='weapon')item.weaponId=id;
    if (kind==='gear')item.gearId=id;
    if (kind==='shoes')item.shoeId=id;
    game.curFloor.pickups.push(item);usePickup(item);
  }
  for (const [kind,defs] of [['weapon',content.WEAPONS],['gear',content.HEADGEAR],['shoes',content.SHOES]]) {
    for (const id of Object.keys(defs)) {
      if(kind==='weapon')p.weapons=[id,null];
      if(kind==='gear')p.headgear=id;
      if(kind==='shoes')p.shoes=id;
      for(let level=2;level<=6;level++) {
        pickup(kind,id);
        assert.equal(p.itemLevels[id],level,id);
        assert.equal(elements.get('toastDesc').textContent,defs[id].upgrades[level-2]);
      }
      const before=game.coins;pickup(kind,id);
      assert.equal(p.itemLevels[id],6);
      assert.equal(game.coins,before+(id==='crown'?150:35));
    }
  }
  p.headgear='helmet';p.shoes='nokia3310';pickup('gear','helmet');
  // Re-equipping gear recomputes the combined level-six HP bonuses.
  pickup('gear','hood');pickup('gear','helmet');
  assert.equal(p.maxHp,19);
  pickup('shoes','hazmat');assert.equal(p.maxHp,18);
  pickup('gear','hood');assert.equal(p.maxHp,14);
  p.weapons=['sword','bow'];p.activeSlot=0;p.coltAmmo=1;pickup('weapon','colt');
  assert.equal(p.coltAmmo,8);
  pickup('weapon','ghostraffe');pickup('weapon','colt');
  assert.equal(content.activeWeapon(p).level,6);
  assert.equal(p.coltAmmo,8);
  p.reloadTimer=0.01;p.coltAmmo=0;updatePlayer(0.02);assert.equal(p.coltAmmo,8);
  p.headgear='hat';applyMagicBonus('fast');assert.equal(p.buff.timer,p.buff.dur);
  assert.equal(p.buff.dur,content.MAGIC_BONUSES.find(b=>b.id===p.buff.id).dur*1.35);
  p.shoes='nokia3310';p.x=200;p.y=170;game.curFloor.pickups=[{kind:'coin',val:100,x:p.x,y:p.y}];
  const coins=game.coins;updatePickups(1/60);assert.equal(game.coins,coins+130);
  p.headgear=null;p.shoes='rollers';p.buff=null;p.weapons=['katana'];p.activeSlot=0;
  p.x=200;p.y=170;p.vx=p.vy=0;freezeFloorArea(game.curFloor,200,170,56,20);
  input.movement=()=>({x:1,y:0});
  updatePlayer(1/60);
  assert(Math.abs(p.vx-108*2.2*1.14*8.5/60)<1e-8);
  game.slashes=[{weaponId:'ghostraffe',x:200,y:170,angle:0,range:150,life:0.11,maxLife:0.22}];
  p.weapons=['ghostraffe'];renderer.draw(game);
  assert(elements.get('weaponSlot').title.includes('LEGENDARY'));
  assert.equal(elements.get('weaponSlot').children[1].textContent,'6');
  p.itemLevels.ghostraffe=1;p.headgear=null;p.shoes=null;p.lampLevel=1;refreshHud();
  assert.equal(elements.get('weaponSlot').children[1].textContent,'1');
  // Rollers retain their full tangent velocity when their other axis hits a wall.
  const floor=game.curFloor;
  for(let y=1;y<floor.h-1;y++)floor.grid[y][7]=T.WALL;
  p.shoes='rollers';p.x=161;p.y=150;p.vx=p.vy=100;
  updateFloorIce(game.curFloor,100);
  input.movement=()=>({x:Math.SQRT1_2,y:Math.SQRT1_2});
  const expectedVy=100+(108*2.2*Math.SQRT1_2-100)*8.5/60;
  updatePlayer(1/60);
  assert(Math.abs(p.vx+expectedVy*content.rollerStats(p).bounceKeep)<1e-8);
  assert(Math.abs(p.vy-expectedVy)<1e-8);
  // Recover a previously embedded player and cancel the dash that caused it.
  p.x=7.5*24;p.y=150;p.vx=200;p.vy=100;p.dashTime=0.1;
  input.movement=()=>({x:0,y:0});
  updatePlayer(1/60);
  assert.equal(collidesWorld(floor,p.x,p.y,6.2),false);
  assert.equal(p.vx,0);assert.equal(p.vy,0);assert.equal(p.dashTime,0);

});

test('wall recovery handles shallow clipping, deep embedding, and safe positions', async () => {
  const {resolveWallStuck} = await import('../src/world.js?v=98');
  const {game} = meleeFixture('sword');
  const f = game.curFloor;
  for(let y=1;y<f.h-1;y++) f.grid[y][7]=T.WALL;
  const safe = {x:140,y:150};
  assert.equal(resolveWallStuck(f,safe,6.2),false);
  assert.deepEqual(safe,{x:140,y:150});
  const shallow = {x:165,y:150};
  assert.equal(resolveWallStuck(f,shallow,6.2),true);
  assert.equal(collidesWorld(f,shallow.x,shallow.y,6.2),false);
  assert(Math.hypot(shallow.x-165,shallow.y-150)<=16);
  for(let y=3;y<=8;y++)for(let x=3;x<=9;x++)f.grid[y][x]=T.WALL;
  const deep = {x:156,y:132};
  assert.equal(resolveWallStuck(f,deep,6.2),true);
  assert.equal(collidesWorld(f,deep.x,deep.y,6.2),false);
});

test('fast diagonal movement and icy enemies retain movement on the open axis', async () => {
  const {moveWithCollision} = await import('../src/world.js?v=98');
  const {player,enemy,game,combat} = meleeFixture('sword');
  const f=game.curFloor;
  for(let y=1;y<f.h-1;y++)f.grid[y][7]=T.WALL;
  const mover={x:150,y:100};
  assert.equal(moveWithCollision(f,mover,180,180,6.2),true);
  assert.equal(collidesWorld(f,mover.x,mover.y,6.2),false);
  assert(Math.abs(mover.y-280)<1e-8);
  enemy.x=161;enemy.y=140;enemy.vx=100;enemy.vy=100;
  player.x=160;player.y=230;
  freezeFloorArea(f,160,150,56,20);
  const before=enemy.y;
  combat.updateEnemies(1/60);
  assert.equal(enemy.vx,0);
  assert(enemy.vy>90);
  assert(enemy.y-before>1.5);
  assert.equal(collidesWorld(f,enemy.x,enemy.y,enemy.size*0.38),false);
});

test('tier labels and colors clamp correctly, and Ghostraffe uses Snack-Phase base stats', async () => {
  const {tierName,tierColor,getWeaponStats}=await import('../src/content.js?v=39');
  assert.equal(tierName('SWORD',-4),'SWORD');
  assert.equal(tierColor(1),'');
  assert.equal(tierName('SWORD',2),'TEMPERED SWORD');
  assert.equal(tierColor(2),'#9cd8ff');
  assert.equal(tierName('SWORD',3),'MYSTIC SWORD');
  assert.equal(tierColor(3),'#7aefff');
  assert.equal(tierName('SWORD',10),'LEGENDARY SWORD');
  assert.equal(tierColor(10),'#ffd84d');
  const w=getWeaponStats({},'ghostraffe');
  assert.equal(w.dmg,5.5);assert.equal(w.cooldown,0.44);assert.equal(w.range,118);assert.equal(w.phasing,true);assert.equal(w.snackPhase,true);
});

test('reduced resonance and luck thresholds do not force excess equipment drops', async () => {
  const {spawnLootAt}=await import('../src/world.js?v=98');
  const random=Math.random;
  const player={weapons:['sword'],headgear:'hat',itemLevels:{hat:2},lampLevel:4};
  function loot(sequence){
    Math.random=()=>{assert(sequence.length);return sequence.shift();};
    const drops=[];spawnLootAt(drops,100,100,2,player,true);return drops[0];
  }
  try {
    assert.equal(loot([0.5,0.1,0,.99]).weaponId,'sword');
    assert.equal(loot([0.5,0.8,0.5]).kind,'shoes');
    const drops=[];Math.random=()=>0.59;
    spawnLootAt(drops,100,100,2,player);
    assert.equal(drops[0].kind,'vial');
    const {enemy,game,combat}=meleeFixture('sword');
    Object.assign(game.player,player);Math.random=()=>0.36;
    combat.damageEnemy(enemy,999);
    assert(game.curFloor.pickups.every(p=>p.kind==='coin'||p.kind==='gem'));
  } finally {Math.random=random;}
});

test('Void Warlock orbs take exactly three separate swings while normal shots break immediately', () => {
  const {player,enemy,game,combat}=meleeFixture('sword','voidWarlock');
  enemy.x=player.x+120;enemy.atkCd=0;
  combat.updateEnemies(1/60);
  const orb=game.projectiles[0];
  assert.equal(orb.hp,3);assert.equal(orb.maxHp,3);
  game.curFloor.enemies=[];
  orb.x=player.x+20;orb.y=player.y;orb.vx=orb.vy=0;
  for(let hit=1;hit<=3;hit++) {
    player.atkCd=game.hitStop=0;
    combat.attack();
    assert.equal(orb.hp,3-hit);
    if(hit<3) {
      assert(game.projectiles.includes(orb));assert.equal(orb.hitFlash,0.14);
      assert.equal(game.shake,2.5);
      combat.updateProjectiles(0.05);assert(Math.abs(orb.hitFlash-0.09)<1e-8);
      player.x+=14;
    } else assert(!game.projectiles.includes(orb));
  }
  game.projectiles=[{from:'enemy',x:player.x+20,y:player.y,color:'#fff',hp:1}];
  player.atkCd=game.hitStop=0;combat.attack();assert.equal(game.projectiles.length,0);
});

test('Tavern merchant rolls every offer class at its prescribed blood cost', async () => {
  const {createTavernFloor}=await import('../src/world.js?v=98');
  const random=Math.random;
  const groups=[[0.1,3,4],[0.6,8,5],[0.85,3,8],[0.95,7,6]];
  const ids=new Set();
  try {
    for(const [roll,count,cost] of groups)for(let i=0;i<count;i++) {
      const sequence=[0.1,0.1,0.2,roll,(i+0.5)/count,.5];
      Math.random=()=>{assert(sequence.length);return sequence.shift();};
      const floor=createTavernFloor();
      assert.equal(floor.merchant.sold,false);
      assert.equal(floor.merchant.offer.cost,cost);
      assert.equal(collidesWorld(floor,floor.merchant.x,floor.merchant.y,6.2),false);
      ids.add(floor.merchant.offer.id);
    }
  } finally {Math.random=random;}
  assert.equal(ids.size,21);
});

test('mobile Use requires a ready action and reachable loot takes priority over a blocked target', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {game, startNewRun, update, interact, elements} = await gameFixture();
  startNewRun();
  const floor = game.curFloor;
  const player = game.player;
  const use = elements.get('btnInteract');
  player.x = floor.merchant.x;
  player.y = floor.merchant.y;
  player.hp = floor.merchant.offer.cost;
  game.time = game.nextInteraction;
  update(0);
  assert.equal(use.disabled, true);

  const lamp = {kind: 'lamp', x: player.x, y: player.y + 2};
  floor.pickups.push(lamp);
  game.nextInteraction = game.time + 0.18;
  update(0);
  assert.equal(use.disabled, true);
  game.time = game.nextInteraction;
  update(0);
  assert.equal(use.disabled, false);
  interact();
  assert.equal(floor.pickups.includes(lamp), false);
  assert.equal(use.disabled, true);
});

test('merchant refuses lethal pacts, sells once, upgrades duplicates and persists on return', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,interact,findInteraction,enterFloor,startNewRun,renderer,elements}=await gameFixture();
  game.mode='play';game.player=createPlayer();
  const p=game.player,m=game.curFloor.merchant;
  m.offer={kind:'weapon',id:'sword',name:'IRON SWORD',cost:4};
  p.x=m.x;p.y=m.y+20;p.hp=4;
  assert.equal(findInteraction().type,'merchant');
  assert(findInteraction().label.includes('Pay 4 HP'));
  interact();assert.equal(p.hp,4);assert.equal(m.sold,false);
  assert.equal(elements.get('toastTitle').textContent,'NOT ENOUGH BLOOD');
  p.hp=5;p.maxHp=16;p.headgear='helmet';p.invuln=1000;
  interact();assert.equal(m.sold,true);assert.equal(p.hp,1);assert.equal(p.itemLevels.sword,2);
  // The trade subtracts HP directly; armor and invulnerability cannot discount it.
  assert(game.floatingTexts.some(t=>t.text==='-4 HP'));
  const after=p.hp;interact();assert.equal(p.hp,after);assert.equal(p.itemLevels.sword,2);
  assert.equal(elements.get('toastTitle').textContent,'VAMPIRE MERCHANT');
  enterFloor(1,false);enterFloor(0,true);
  assert.equal(game.curFloor.merchant,m);assert.equal(m.sold,true);
  renderer.draw(game);
  game.mode='gameover';startNewRun();assert.notEqual(game.curFloor.merchant,m);assert.equal(game.curFloor.merchant.sold,false);
});

test('merchant delivers every reward kind and applies elixirs without leaving vial pickups', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,interact,renderer}=await gameFixture();
  const {makeEnemy}=await import('../src/world.js?v=98');
  const offers=[['weapon','ghostraffe'],['gear','hood'],['shoes','hazmat'],['lamp','lamp'],['elixir','elixir']];
  for(const [kind,id] of offers) {
    game.mode='play';game.player=createPlayer();
    const p=game.player,m=game.curFloor.merchant;
    p.x=m.x;p.y=m.y+20;p.hp=12;
    m.sold=false;m.offer={kind,id,name:id,cost:4};
    const random=Math.random;
    try {Math.random=()=>0;interact();} finally {Math.random=random;}
    assert.equal(m.sold,true);assert.equal(p.hp,8);
    if(kind==='weapon')assert(p.weapons.includes(id));
    if(kind==='gear')assert.equal(p.headgear,id);
    if(kind==='shoes')assert.equal(p.shoes,id);
    if(kind==='lamp')assert.equal(p.lampLevel,2);
    if(kind==='elixir')assert(p.buff?.timer>0);
    assert.equal(game.curFloor.pickups.length,0);
  }
  game.curFloor.enemies=[makeEnemy('lich',{x:200,y:160},9)];
  game.projectiles=[{kind:'voidOrb',hp:3,hitFlash:0.14,x:200,y:180,vx:68,vy:0}];
  for(const hp of [3,2,1]){game.projectiles[0].hp=hp;renderer.draw(game);}
});

test('Wardens receive exactly two buffs while summons and mini-sludges remain ordinary', async () => {
  const {ENEMY_TYPES}=await import('../src/content.js?v=39');
  const random=Math.random;
  try {
    for(const roll of [0.1,0.5,0.9]) {
      Math.random=()=>roll;
      for(const type of Object.keys(ENEMY_TYPES).filter(id=>!ENEMY_TYPES[id].specialOnly&&!['vampire','knight','skeleton','cultist','voidWarlock','thief','dynamiter'].includes(id))) {
        const normal=makeEnemy(type,{x:100,y:100},6);
        const boss=makeEnemy(type,{x:100,y:100},6,true);
        assert.equal(new Set(boss.wardenBuffs).size,2);
        assert.equal(boss.hp, boss.wardenBuffs.includes('hp')?Math.round(normal.hp*1.2):normal.hp);
        assert.equal(boss.dmg,boss.wardenBuffs.includes('dmg')?Math.max(1,Math.round(normal.dmg*1.2*10)/10):normal.dmg);
        assert.equal(boss.spd,boss.wardenBuffs.includes('spd')?normal.spd*1.2:normal.spd);
        assert.equal(boss.size,Math.round(normal.size*1.16));
        assert.equal(boss.coins,Math.round(normal.coins*1.25));
        assert(boss.name.startsWith('Warden '));assert.equal(normal.wardenBuffs,null);
      }
      assert.equal(makeEnemy('sludge',{x:100,y:100},6,true,true).wardenBuffs,null);
    }
  } finally {Math.random=random;}
  for(let depth=1;depth<=5;depth++)assert(!generateDungeonFloor(depth).enemies.some(e=>e.type==='dynamiter'));
});

test('Legendary alone repeats held attacks and toggles the flaming skull button', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,input,combat,updatePlayer,refreshHud,elements}=await gameFixture();
  game.mode='play';game.player=createPlayer();const p=game.player;
  input.attacking=()=>true;
  for(let level=1;level<=6;level++) {
    p.itemLevels.sword=level;p.atkCd=0;game.hitStop=0;game.slashes=[];
    refreshHud();updatePlayer(1/60);
    assert.equal(game.slashes.length,level===6?1:0);
    assert.equal(elements.get('btnAttack').classList.contains('max-overdrive'),level===6);
    if(level<6)combat.attack();
    assert.equal(game.slashes.length,1);
  }
  p.itemLevels.sword=5;refreshHud();
  assert(!elements.get('btnAttack').classList.contains('max-overdrive'));
  assert(!elements.get('weaponSlot').parentElement.classList.contains('max-overdrive'));
});

test('thieves steal equipment, permanently flee without contact attacks, and return gear on death', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,usePickup,combat}=await gameFixture();
  game.mode='play';
  const random=Math.random;
  try {
    for(const [kind,id] of [['weapon','flame'],['gear','helmet'],['shoes','nokia3310']]) {
      game.player=createPlayer();const p=game.player;p.x=200;p.y=170;
      if(kind==='weapon'){p.weapons=['sword',id];p.activeSlot=1;p.heat=80;}
      else {
        const pk={kind,x:200,y:170,...(kind==='gear'?{gearId:id}:{shoeId:id})};
        game.curFloor.pickups=[pk];usePickup(pk);
      }
      p.itemLevels[id]=5;
      const thief=makeEnemy('thief',{x:p.x+1,y:p.y},1);
      game.curFloor.enemies=[thief];Math.random=()=>0;
      combat.updateEnemies(1/60);
      assert.equal(thief.stolenItem.id,id);assert.equal(thief.state,'flee');
      if(kind==='weapon'){assert.deepEqual(p.weapons,['sword',null]);assert.equal(p.heat,0);}
      if(kind==='gear')assert.equal(p.headgear,null);
      if(kind==='shoes')assert.equal(p.shoes,null);
      p.invuln=0;const hp=p.hp;
      for(let i=0;i<180;i++)combat.updateEnemies(1/60);
      assert.equal(thief.state,'flee');assert.equal(p.hp,hp);
      p.weapons=['icehammer',null];p.activeSlot=0;p.atkCd=0;game.hitStop=0;
      thief.x=p.x+20;thief.y=p.y;thief.hp=200;
      combat.attack();assert.equal(thief.state,'flee');assert(thief.freezeT>0);
      combat.damageEnemy(thief,999);
      if(kind==='weapon')assert(p.weapons.includes(id));
      if(kind==='gear')assert.equal(p.headgear,id);
      if(kind==='shoes')assert.equal(p.shoes,id);
      assert.equal(p.itemLevels[id],5);
    }
  } finally {Math.random=random;}
});

test('mines arm, trigger on grounded actors, respect phase and walls, chain, expire and tolerate optional hosts', () => {
  function setup() {
    const fixture=meleeFixture('sword');fixture.game.mines=[];fixture.game.explosions=[];
    fixture.enemy.x=400;fixture.enemy.y=400;fixture.player.invuln=0;
    return fixture;
  }
  const mine=(x,y,armT=0)=>({x,y,r:12,blastR:44,armT,life:28,kind:'mine',ownerName:'Tick-Drone'});
  {
    const {player,game,combat}=setup();
    game.mines=[mine(player.x,player.y,0.75)];
    combat.updateMines(0.75);assert.equal(player.hp,8);assert.equal(game.mines.length,1);
    combat.updateMines(1/60);assert.equal(player.hp,5);assert.equal(game.mines.length,0);
  }
  {
    const {player,enemy,game,combat}=setup();player.buff={id:'phase'};
    game.mines=[mine(player.x,player.y),mine(player.x+30,player.y),mine(player.x+60,player.y)];
    combat.updateMines(1/60);assert.equal(game.mines.length,3);
    enemy.x=player.x+5;enemy.y=player.y;
    combat.updateMines(1/60);assert.equal(game.mines.length,0);assert(enemy.hp<200);
    assert.equal(player.hp,8);assert.equal(game.explosions.length,3);
  }
  {
    const {player,enemy,game,combat}=setup();
    game.curFloor.grid[10][11]=T.WALL;
    enemy.x=291;enemy.y=240;player.x=250;player.y=240;
    game.mines=[mine(enemy.x,enemy.y)];combat.updateMines(1/60);
    assert.equal(player.hp,8);assert.equal(enemy.hp,190);
    game.mines=[{...mine(350,350),life:0.01}];combat.updateMines(0.02);assert.equal(game.mines.length,0);
    delete game.mines;delete game.explosions;assert.doesNotThrow(()=>combat.updateMines(1));
    const minimal=createCombat(game);assert.doesNotThrow(()=>minimal.updateMines(1));
  }
});

test('Dynamiters flee and plant capped mines, and effects clear on floor transitions', async () => {
  const {enemy,game,combat}=meleeFixture('sword','dynamiter');
  game.mines=[];enemy.mineCd=0;combat.updateEnemies(1/60);assert.equal(game.mines.length,1);
  for(let i=0;i<20;i++){enemy.mineCd=0;combat.updateEnemies(1/60);}
  assert.equal(game.mines.length,14);
  const {gameFixture}=await import('./game-fixture.mjs');
  const host=await gameFixture();host.game.mode='play';host.game.mines=[game.mines[0]];
  host.game.curFloor.enemies=[makeEnemy('dynamiter',{x:200,y:170},6,true)];
  host.game.curFloor.enemies[0].stolenItem={kind:'weapon',id:'sword'};
  host.renderer.draw(host.game);
  host.enterFloor(1,false);assert.equal(host.game.mines.length,0);
  assert(host.game.curFloor.enemies.filter(e=>e.isInitial).every(e=>e.wardenBuffs.length===2));
});

test('every floor has one crowned boss, regular Wardens use 20% buffs and bosses use 50%', async () => {
  const random=Math.random;
  try {
    for(const roll of [0.1,0.5,0.9]) {
      Math.random=()=>roll;
      const normal=makeEnemy('lich',{x:120,y:120},9);
      for(const crowned of [false,true]) {
        const e=makeEnemy('lich',{x:120,y:120},9,true,false,crowned);
        const mult=crowned?1.5:1.2;
        assert.equal(e.isFloorBoss,crowned);
        assert.equal(e.hp,e.wardenBuffs.includes('hp')?Math.round(normal.hp*mult):normal.hp);
        assert.equal(e.dmg,e.wardenBuffs.includes('dmg')?Math.max(1,Math.round(normal.dmg*mult*10)/10):normal.dmg);
        assert.equal(e.spd,e.wardenBuffs.includes('spd')?normal.spd*mult:normal.spd);
        assert.equal(e.size,Math.round(normal.size*(crowned?1.28:1.16)));
        assert.equal(e.coins,Math.round(normal.coins*(crowned?1.8:1.25)));
      }
    }
  } finally {Math.random=random;}
  for(let depth=1;depth<=10;depth++) {
    const floor=generateDungeonFloor(depth);
    assert.equal(floor.enemies.filter(e=>e.isFloorBoss).length,1);
    assert(floor.enemies.filter(e=>e.isInitial).every(e=>e.wardenBuffs.length===2));
    if(depth===7)assert(floor.enemies.some(e=>e.type==='dynamiter'));
  }
});

test('Crowns drop once from stage bosses and never appear in random or resonance loot', async () => {
  const {spawnLootAt,createTavernFloor}=await import('../src/world.js?v=98');
  const random=Math.random;
  try {
    let state=17;
    Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
    for(let i=0;i<500;i++) {
      const pickups=[];
      spawnLootAt(pickups,100,100,10,{weapons:['sword'],headgear:'hat',itemLevels:{hat:1},crownLevel:1,lampLevel:6},true);
      assert(!pickups.some(p=>p.kind==='crown'||p.gearId==='crown'));
      assert.notEqual(createTavernFloor().merchant.offer.id,'crown');
    }
    for(const crowned of [false,true]) {
      const {enemy,game,combat}=meleeFixture('sword');enemy.isFloorBoss=crowned;
      combat.damageEnemy(enemy,999);combat.damageEnemy(enemy,999);
      assert.equal(game.curFloor.pickups.filter(p=>p.kind==='crown').length,crowned?1:0);
    }
  } finally {Math.random=random;}
});

test('Crown tributes pay only new tiers, Legendary Crown doubles speed and salvages for 150g', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,usePickup,enterFloor,updatePlayer,input,findInteraction,startNewRun}=await gameFixture();
  game.mode='play';game.player=createPlayer();const p=game.player;
  p.headgear='hat';p.crownLevel=1;game.maxDepth=1;
  enterFloor(0,true);assert.equal(game.coins,150);
  enterFloor(0,true);assert.equal(game.coins,150);
  p.crownLevel=3;enterFloor(0,true);assert.equal(game.coins,450);
  p.crownLevel=6;enterFloor(0,true);assert.equal(game.coins,900);
  p.x=200;p.y=170;input.movement=()=>({x:1,y:0});
  updatePlayer(1/60);assert.equal(p.vx,216);
  const pk={kind:'crown',x:p.x,y:p.y};game.curFloor.pickups=[pk];
  assert(findInteraction().label.includes('+150g'));
  usePickup(pk);assert.equal(game.coins,1050);
  assert.equal(p.crownLevel,6);
  game.mode='gameover';startNewRun();assert.equal(game.crownTributeLevel,0);
});

test('victory pays the tier-scaled Crown bonus without an extra non-escape tribute', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  for(const [level,bonus] of [[0,0],[1,350],[3,1050],[6,2500]]) {
    const {game,createPlayer,enterFloor,elements}=await gameFixture();
    game.mode='play';game.player=createPlayer();const p=game.player;
    p.headgear='hat';p.crownLevel=level;game.escapeMode=true;game.coins=20;
    enterFloor(0,true);
    assert.equal(game.mode,'victory');assert.equal(game.coins,20+5000+600+bonus);
    assert.equal(elements.get('endNote').textContent.includes('Crown bonus'),level>0);
  }
});

test('Warden recoloring caches each buff pair and boss variant and adds blood-red eyes', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,renderer,metrics}=await gameFixture();
  game.curFloor.enemies=[makeEnemy('zombie',{x:200,y:170},1,true)];
  const e=game.curFloor.enemies[0];e.wardenBuffs=['hp','dmg'];e.hurtFlash=0;
  metrics.pixelSource=(w,h)=>{const d=new Uint8ClampedArray(w*h*4).fill(255);d.set([0,0,0,255],(w+1)*4);return d;};
  renderer.draw(game);assert.equal(metrics.imageReads,1);
  const eye=(4*18+6)*4;
  const outline=(1*18+1)*4;
  assert.deepEqual([...metrics.images[0].data.slice(eye,eye+3)],[240,22,42]);
  assert.deepEqual([...metrics.images[0].data.slice(outline,outline+3)],[8,5,11]);
  const canvases=metrics.canvasCreates;
  for(let i=0;i<60;i++){game.time=i/60;e.wardenBuffs.reverse();renderer.draw(game);}
  assert.equal(metrics.imageReads,1);assert.equal(metrics.canvasCreates,canvases);
  e.isFloorBoss=true;renderer.draw(game);assert.equal(metrics.imageReads,2);
  assert.deepEqual([...metrics.images[1].data.slice(eye,eye+3)],[255,24,48]);
  e.wardenBuffs=['hp','spd'];renderer.draw(game);assert.equal(metrics.imageReads,3);
});

test('oversized crowned Liches can traverse the narrowest dungeon corridors', () => {
  const {game,combat}=meleeFixture('sword');const f=game.curFloor;
  f.grid=Array.from({length:f.h},()=>Array(f.w).fill(T.WALL));
  for(let y=1;y<f.h-1;y++)f.grid[y][7]=T.FLOOR;
  const boss=makeEnemy('lich',{x:7.5*24,y:3.5*24},9,true,false,true);
  game.curFloor.enemies=[boss];game.player.x=7.5*24;game.player.y=11.5*24;
  for(let i=0;i<120;i++)combat.updateEnemies(1/60);
  assert(boss.y>3.5*24+25);
  assert.equal(collidesWorld(f,boss.x,boss.y,11),false);
});

test('collectible Crowns preserve hats, showcase briefly, stay at Legendary and reset per run', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {SPRITES}=await import('../src/sprites.js?v=36');
  const {HEADGEAR,CROWN_MESSAGES}=await import('../src/content.js?v=39');
  const {game,createPlayer,usePickup,updatePlayer,refreshHud,renderer,elements,metrics,startNewRun}=await gameFixture();
  assert.equal(HEADGEAR.crown,undefined);assert.equal(CROWN_MESSAGES.length,6);
  game.mode='play';game.player=createPlayer();const p=game.player;
  p.headgear='hat';refreshHud();assert.equal(elements.get('crownPill').hidden,true);
  function crownDraws(){metrics.draws=[];renderer.draw(game);return metrics.draws.filter(d=>d.source===SPRITES.gear_crown);}
  for(let level=1;level<=6;level++) {
    const pk={kind:'crown',x:p.x,y:p.y};game.curFloor.pickups=[pk];usePickup(pk);
    assert.equal(p.crownLevel,level);assert.equal(p.headgear,'hat');
    assert.equal(elements.get('toastDesc').textContent,CROWN_MESSAGES[level-1]);
    assert.equal(elements.get('crownPill').hidden,false);
    assert.equal(p.crownShowTimer,level<6?4.5:0);
    game.time=0;
    const draws=crownDraws();assert.equal(draws.length,1);assert.equal(draws[0].args[1],-15);
    // drawSprite centers a 14px Crown at -8px, safely above the existing hat.
    if(level<6) {
      p.crownShowTimer=0.5;game.time=1/14;assert.equal(crownDraws().length,0);
      updatePlayer(0.5);assert.equal(p.crownShowTimer,0);assert.equal(crownDraws().length,0);
    } else {
      updatePlayer(20);assert.equal(crownDraws().length,1);
    }
  }
  game.mode='gameover';startNewRun();
  assert.equal(game.player.crownLevel,0);assert.equal(game.player.crownShowTimer,0);
  assert.equal(elements.get('crownPill').hidden,true);
});

test('the Barkeep shares one of 24 rumors consistently through healing and Tavern revisits', async () => {
  const {BARKEEP_RUMORS}=await import('../src/content.js?v=39');
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,interact,enterFloor,startNewRun,elements}=await gameFixture();
  assert.equal(BARKEEP_RUMORS.length,24);assert.equal(new Set(BARKEEP_RUMORS).size,24);
  game.invasionRun = false;
  game.mode='play';game.player=createPlayer();
  const keeper=game.curFloor.barkeep,rumor=keeper.rumor;
  assert(BARKEEP_RUMORS.includes(rumor));
  const approach=()=>{game.player.x=keeper.x+30;game.player.y=keeper.y;game.time=game.nextInteraction;};
  approach();interact();assert.equal(elements.get('toastDesc').textContent,'"'+rumor+'"');
  assert.equal(game.toastTimer,4.8);
  game.player.hp=2;interact();assert.equal(game.player.hp,game.player.maxHp);
  assert.equal(elements.get('toastDesc').textContent,'"Drink up. '+rumor+'"');
  enterFloor(1,false);enterFloor(0,true);
  assert.equal(game.curFloor.barkeep,keeper);assert.equal(keeper.rumor,rumor);
  const random=Math.random;
  try {Math.random=()=>0.999;game.mode='gameover';startNewRun();}
  finally {Math.random=random;}
  assert.notEqual(game.curFloor.barkeep,keeper);
  assert.equal(game.curFloor.barkeep.rumor,BARKEEP_RUMORS.at(-1));
});

test('Ash Wraith recolors use luminance ramps rather than its old green-cyan hue', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,renderer,metrics}=await gameFixture();
  const body=(11*18+9)*4,eyes=(5*18+6)*4,transparent=(16*18+16)*4;
  metrics.pixelSource=(w,h)=>{
    const data=new Uint8ClampedArray(w*h*4).fill(255);
    data.set([60,180,190,255],body);data.set([60,180,190,255],eyes);data.set([80,90,100,0],transparent);
    return data;
  };
  const e=makeEnemy('wraith',{x:200,y:170},4,true);game.curFloor.enemies=[e];
  const lum=(0.299*60+0.587*180+0.114*190)/255;
  const t=(lum-0.16)/0.84;
  for(const [i,buffs,low,mid,high] of [
    [0,['hp','dmg'],[24,10,16],[118,28,44],[206,126,138]],
    [1,['hp','spd'],[16,10,30],[84,42,142],[182,142,224]],
    [2,['dmg','spd'],[14,16,26],[64,76,104],[188,198,218]]
  ]) {
    e.wardenBuffs=buffs;renderer.draw(game);
    const data=metrics.images[i].data;
    const from=t<0.55?low:mid,to=t<0.55?mid:high,seg=t<0.55?t/0.55:(t-0.55)/0.45;
    assert.deepEqual([...data.slice(body,body+3)],from.map((v,k)=>Math.round(v+(to[k]-v)*seg)));
    assert.deepEqual([...data.slice(eyes,eyes+3)],[240,22,42]);
    assert.deepEqual([...data.slice(transparent,transparent+4)],[80,90,100,0]);
  }
  const reads=metrics.imageReads,canvases=metrics.canvasCreates;
  for(let i=0;i<60;i++)renderer.draw(game);
  assert.equal(metrics.imageReads,reads);assert.equal(metrics.canvasCreates,canvases);
});

test('floor ice skips solid scenery, covers stairs, refreshes safely and melts completely', async () => {
  const {createTavernFloor}=await import('../src/world.js?v=98');
  const floor=createTavernFloor();
  assert(floor.iceTimers instanceof Float32Array);
  assert(floor.iceStyle instanceof Uint8Array);
  assert.equal(floor.hasIce,false);
  freezeFloorArea(floor,204,156,500,14);
  let solidCount=0,walkableCount=0;
  for(let y=0;y<floor.h;y++)for(let x=0;x<floor.w;x++) {
    const i=y*floor.w+x;
    if([T.FLOOR,T.UP,T.DOWN].includes(floor.grid[y][x])) {
      assert(floor.iceTimers[i]>0);assert(isPointOnIce(floor,x*24+12,y*24+12));walkableCount++;
    } else {
      assert.equal(floor.iceTimers[i],0);assert.equal(floor.iceStyle[i],0);solidCount++;
    }
  }
  assert(solidCount>0&&walkableCount>0);
  assert.equal(isPointOnIce(floor,-1,100),false);
  assert.equal(isPointOnIce(floor,floor.w*24,100),false);
  assert.equal(isPointOnIce(null,100,100),false);
  const timers=floor.iceTimers,styles=floor.iceStyle;
  const before=timers.slice();
  freezeFloorArea(floor,204,156,500,1);
  assert.deepEqual(timers,before);
  updateFloorIce(floor,2);
  for(let i=0;i<timers.length;i++)if(before[i]>0)assert(Math.abs(timers[i]-(before[i]-2))<1e-5);
  updateFloorIce(floor,20);
  assert.equal(floor.hasIce,false);assert(timers.every(v=>v===0));assert(styles.every(v=>v===0));
  freezeFloorArea(floor,204,156,50,5);
  assert.equal(floor.iceTimers,timers);assert.equal(floor.iceStyle,styles);
  for(const depth of [1,9,10]) {
    const f=generateDungeonFloor(depth);
    assert.equal(f.iceTimers.length,f.w*f.h);assert.equal(f.hasIce,false);
  }
  freezeFloorArea(null,0,0,10,5);updateFloorIce(null,1);
});

test('Ice King casts timed Permafrost only within sight and range, with optional effects guarded', () => {
  const {enemy,player,game,combat}=meleeFixture('sword','lich');
  enemy.x=player.x+120;enemy.atkCd=100;enemy.iceCd=0;
  combat.updateEnemies(1/60);
  assert(game.curFloor.hasIce);
  assert(isPointOnIce(game.curFloor,enemy.x,enemy.y));
  assert.equal(game.iceBursts.length,1);
  assert.equal(game.iceBursts[0].r,72);assert.equal(game.iceBursts[0].life,0.32);
  assert.equal(Math.max(...game.curFloor.iceTimers),14);
  assert(enemy.iceCd>=4.2&&enemy.iceCd<=5.8);
  combat.updateEnemies(0.1);assert.equal(game.iceBursts.length,1);
  updateFloorIce(game.curFloor,100);
  enemy.iceCd=0;enemy.x=player.x+200;
  combat.updateEnemies(1/60);assert.equal(game.curFloor.hasIce,false);
  enemy.x=player.x+120;game.curFloor.grid[10][12]=T.WALL;
  combat.updateEnemies(1/60);assert.equal(game.curFloor.hasIce,false);
  game.curFloor.grid[10][12]=T.FLOOR;
  delete game.iceBursts;
  enemy.iceCd=0;
  combat.updateEnemies(1/60);assert.equal(game.curFloor.hasIce,true);
});

test('Ice King resists hammer freezing, and his skeletons traverse floor ice without sliding', () => {
  const {enemy,game,combat}=meleeFixture('icehammer','lich');
  enemy.burnT=10;combat.attack();assert.equal(enemy.freezeT,0);
  assert.equal(enemy.burnT,10);
  for(const type of ['lich','skeleton','dreadSkeleton','zombie']) {
    const {enemy:e,player,game:g,combat:c}=meleeFixture('sword',type);
    e.x=player.x+160;e.atkCd=100;e.iceCd=100;e.vx=e.vy=0;
    freezeFloorArea(g.curFloor,e.x,e.y,56,10);
    const before=e.x;
    c.updateEnemies(1/60);
    if(type==='zombie')assert(Math.abs(e.vx+e.spd*2.2/60)<1e-8);
    else {
      assert(Math.abs(Math.hypot(e.vx,e.vy)-e.spd)<1e-8);
      assert(Math.abs(Math.hypot(e.x-before,e.y-player.y)-e.spd/60)<1e-8);
    }
  }
});

test('Lich skulls freeze on landed hits for half a second; Hazmat and invulnerability resist', () => {
  for(const protection of ['none','hazmat','invulnerable']) {
    const {player:p,game,combat}=meleeFixture('sword');
    p.invuln=protection==='invulnerable'?1:0;
    p.shoes=protection==='hazmat'?'hazmat':null;
    p.vx=60;p.vy=40;p.dashTime=0; p.dashCd=0;
    game.projectiles=[{from:'enemy',kind:'skull',ownerName:'Lich',x:p.x,y:p.y,vx:0,vy:0,dmg:3,life:2,color:'#52f7ff'}];
    combat.updateProjectiles(1/60);
    assert.equal(game.projectiles.length,0);
    assert.equal(p.hp,protection==='invulnerable'?8:5);
    if(protection==='none') {
      assert.equal(p.freezeTimer,0.5);assert.equal(p.vx,0);assert.equal(p.vy,0);assert.equal(p.dashTime,0);
      p.atkCd=0;game.hitStop=0;combat.attack();combat.dash({x:1,y:0});
      assert.equal(p.atkCd,0);assert.equal(game.slashes.length,0);assert.equal(p.dashTime,0);
    } else assert.equal(p.freezeTimer||0,0);
  }
});

test('player freeze stops momentum, facing, dashes and held fire, then movement resumes; Hazmat clears it', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,updatePlayer,input,enterFloor,usePickup}=await gameFixture();
  game.mode='play';game.player=createPlayer();enterFloor(0,false);
  const p=game.player;p.x=200;p.y=170;p.weapons=['sword',null];p.itemLevels.sword=6;
  p.freezeTimer=0.5;p.vx=100;p.vy=40;p.dashTime=0.1;p.dashVx=290;
  input.movement=()=>({x:0,y:1});input.attacking=()=>true;
  const facing=[p.fx,p.fy];
  for(let i=0;i<29;i++) {
    updatePlayer(1/60);
    assert.equal(p.x,200);assert.equal(p.y,170);assert.equal(p.vx,0);assert.equal(p.vy,0);
    assert.equal(p.dashTime,0);assert.equal(game.slashes.length,0);
    assert.deepEqual([p.fx,p.fy],facing);
  }
  updatePlayer(0.02);assert(p.y>170);assert.equal(p.freezeTimer,0);assert.equal(game.slashes.length,1);
  p.freezeTimer=0.5;p.poisonTimer=4;
  const shoes={kind:'shoes',shoeId:'hazmat',x:p.x,y:p.y};game.curFloor.pickups.push(shoes);usePickup(shoes);
  assert.equal(p.freezeTimer,0);assert.equal(p.poisonTimer,0);
});

test('floor ice and impact bursts age in the game loop and remain isolated between floors', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,enterFloor,update}=await gameFixture();
  game.mode='play';game.player=createPlayer();enterFloor(0,false);
  const tavern=game.curFloor;
  freezeFloorArea(tavern,200,170,50,1);
  game.iceBursts.push({x:200,y:170,r:50,life:0.28,maxLife:0.28});
  const idx=tileIndex(tavern,{x:200,y:170});const duration=tavern.iceTimers[idx];
  for(let i=0;i<20;i++)update(1/60);
  assert.equal(game.iceBursts.length,0);
  assert(Math.abs(tavern.iceTimers[idx]-(duration-20/60))<1e-5);
  game.iceBursts.push({x:200,y:170,r:50,life:0.28,maxLife:0.28});
  enterFloor(1,false);
  assert.equal(game.iceBursts.length,0);assert.equal(game.curFloor.hasIce,false);
  assert.notEqual(game.curFloor.iceTimers,tavern.iceTimers);
  assert.equal('iceZones' in game,false);
});

test('ice renders with cached 24px floor tiles and prison sprites, leaving solid scenery bare', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,renderer,metrics}=await gameFixture();
  const floor=game.curFloor;game.player.x=game.camX=204;game.player.y=game.camY=156;
  const frozen=makeEnemy('zombie',{x:220,y:170},1);frozen.freezeT=7;floor.enemies=[frozen];
  game.player.freezeTimer=0.5;
  freezeFloorArea(floor,204,156,500,14);
  game.iceBursts=[{x:200,y:170,r:50,life:0.2,maxLife:0.28}];
  const tiles=['ice_deep0','ice_deep1','ice_rime0','ice_rime1'].map(id=>SPRITES[id]);
  assert(tiles.every(s=>s.width===24&&s.height===24));
  assert.equal(SPRITES.fx_ice_prison.width,16);assert.equal(SPRITES.fx_ice_prison.height,16);
  const canvases=metrics.canvasCreates,reads=metrics.imageReads;
  metrics.draws.length=0;renderer.draw(game);
  const iceDraws=metrics.draws.filter(d=>tiles.includes(d.source));assert(iceDraws.length>0);
  for(const draw of iceDraws) {
    assert.equal(draw.args.length,2);
    const [x,y]=draw.args;assert([T.FLOOR,T.UP,T.DOWN].includes(floor.grid[y/24][x/24]));
  }
  const prisonDraws=metrics.draws.filter(d=>d.source===SPRITES.fx_ice_prison);
  assert.equal(prisonDraws.length,2);
  assert(prisonDraws.some(d=>d.args[2]===20&&d.args[3]===20));
  assert(prisonDraws.some(d=>d.args[2]===frozen.size+4));
  for(let i=0;i<60;i++){game.time=i/60;renderer.draw(game);}
  assert.equal(metrics.canvasCreates,canvases);assert.equal(metrics.imageReads,reads);
  // Melting deep ice switches to the sparse rime sprites.
  floor.iceTimers.fill(0);floor.iceStyle.fill(0);
  const idx=tileIndex(floor,game.player);floor.iceTimers[idx]=1;floor.iceStyle[idx]=2;
  game.player.freezeTimer=0;frozen.freezeT=0;metrics.draws.length=0;renderer.draw(game);
  const melting=metrics.draws.filter(d=>tiles.includes(d.source));
  assert.equal(melting.length,1);assert([SPRITES.ice_rime0,SPRITES.ice_rime1].includes(melting[0].source));
  assert.equal(metrics.draws.filter(d=>d.source===SPRITES.fx_ice_prison).length,0);
});

test('Ice Hammer freezes exactly one impact tile, falls back beside walls and expands at Mystic and Legendary', async () => {
  const {getWeaponStats}=await import('../src/content.js?v=39');
  for(const [level,radius,duration,damage] of [[1,12,16,8.5],[2,12,16,8.5],[3,30,22,8.5],[6,48,22,11.5]]) {
    const {player,game,combat}=meleeFixture('icehammer');
    player.itemLevels={icehammer:level};game.curFloor.enemies=[];
    combat.attack();
    const w=getWeaponStats(player,'icehammer');
    assert.equal(w.iceRadius,radius);assert.equal(w.iceDuration,duration);assert.equal(w.dmg,damage);
    const frozen=game.curFloor.iceTimers.filter(t=>t>0);
    if(level<3)assert.equal(frozen.length,1);else assert(frozen.length>1);
    assert.equal(Math.max(...frozen),duration);
  }
  const {player:p,game,combat}=meleeFixture('icehammer');const f=game.curFloor;
  f.enemies=[];p.x=11*24-7;p.y=10.5*24;f.grid[10][11]=T.WALL;
  combat.attack();
  assert.equal(f.iceTimers.filter(t=>t>0).length,1);
  assert(isPointOnIce(f,p.x,p.y));assert.equal(isPointOnIce(f,p.x+18,p.y),false);
  const bare={...f,iceTimers:undefined,iceStyle:undefined,hasIce:false};
  freezeFloorArea(bare,11.5*24,10.5*24,12,16);
  assert.equal(bare.hasIce,false);
});

test('Grass Sword replaces Rime Staff in content, loot and the merchant, with its own upgrade curve', async () => {
  const {WEAPONS,BARKEEP_RUMORS,getWeaponStats,weaponDropWeights}=await import('../src/content.js?v=39');
  const {spawnLootAt,createTavernFloor}=await import('../src/world.js?v=98');
  assert.equal(WEAPONS.frost,undefined);assert.equal(WEAPONS.grass.type,'melee');
  const ranges=[76,102,130,158,188,218],speeds=[504,564,628,692,762,837];
  for(let level=1;level<=6;level++) {
    const w=getWeaponStats({itemLevels:{grass:level}},'grass');
    assert.equal(w.range,ranges[level-1]);assert.equal(w.vineSpeed,speeds[level-1]);
    assert.equal(w.baseHits,undefined);assert.equal(w.dmg,level===6?7:6);
    assert.equal(w.crit,0.22);
  }
  assert(BARKEEP_RUMORS[1].startsWith('A living blade of grass'));
  const random=Math.random;
  try {
    // Select Grass once from its single weighted interval.
    const table=weaponDropWeights(2);let before=0;
    for(const entry of table.entries){if(entry.id==='grass')break;before+=entry.weight;}
    const grass=table.entries.find(e=>e.id==='grass');
    let seq=[0.1,(before+grass.weight/2)/table.total];Math.random=()=>seq.shift();
    const drops=[];spawnLootAt(drops,200,200,2,null,true);
    assert.equal(drops[0].weaponId,'grass');
    seq=[0.1,0.1,0.2,0.95,5.5/7,.5];Math.random=()=>seq.shift();
    const offer=createTavernFloor().merchant.offer;
    assert.equal(offer.id,'grass');assert.equal(offer.cost,6);
  } finally {Math.random=random;}
});

function advanceVine(combat, game, maxFrames=180) {
  let hits=0;
  for(let frame=0;frame<maxFrames&&game.vines?.length;frame++) {
    combat.updateVines(1/60);
    for(const v of game.vines) {assert(v.points.length<=28);hits=Math.max(hits,v.hitsDone);}
  }
  return hits;
}

test('Grass Sword rolls one through five strikes with the matching critical flag and chain damage', () => {
  const random=Math.random;
  try {
    for(const [level,roll,hits] of [[1,0.2,1],[1,0.7,2],[1,0.99,3],[3,0.99,4],[5,0,2],[5,0.99,5],[6,0.99,5]]) {
      const {player,enemy,game,combat}=meleeFixture('grass');
      player.itemLevels={grass:level};enemy.x=player.x+40;
      Math.random=()=>roll;
      combat.attack();const vine=game.vines[0];
      assert.equal(game.slashes.length,0);assert.equal(game.projectiles.length,0);
      assert.equal(vine.hitsLeft,hits);assert.equal(vine.critical,hits>=2);assert.equal(vine.life,2.2);
      assert.equal(advanceVine(combat,game),hits);
      const damage=level===6?7:6,total=[1,.8,.68,.58,.5].slice(0,hits).reduce((sum,m)=>sum+Math.round(damage*m*10)/10,0);
      assert(Math.abs(enemy.hp-(200-total))<1e-8);
      assert.equal(game.vines.length,0);
    }
  } finally {Math.random=random;}
});

test('Grass vines follow walkable routes around pillars, retarget on kills and respect bounded path searches', async () => {
  const {findVinePath,hasLineOfSight,isPointSolid}=await import('../src/world.js?v=98');
  const {player:p,enemy,game,combat}=meleeFixture('grass');const f=game.curFloor;
  p.itemLevels={grass:6};p.x=9.5*24;p.y=10.5*24;
  enemy.x=11.5*24;enemy.y=p.y;f.grid[10][10]=T.PILLAR;
  assert.equal(hasLineOfSight(f,p.x,p.y,enemy.x,enemy.y),false);
  const path=findVinePath(f,p,enemy,8);assert(path&&path.length>1);
  let from=p;
  for(const pt of path){assert(hasLineOfSight(f,from.x,from.y,pt.x,pt.y));from=pt;}
  assert.equal(findVinePath(f,p,enemy,1),null);
  assert.deepEqual(findVinePath(f,p,{x:p.x,y:p.y+24}),[{x:p.x,y:p.y+24}]);
  const second=makeEnemy('zombie',{x:12.5*24,y:p.y},1);second.hp=second.maxHp=200;f.enemies.push(second);
  enemy.hp=1;const random=Math.random;
  try {
    Math.random=()=>0;
    combat.attack();const vine=game.vines[0];let reachedSecond=false;
    for(let i=0;i<180&&game.vines.length;i++) {
      const old={x:vine.tipX,y:vine.tipY};const oldPhase=vine.phase;
      combat.updateVines(1/60);
      if(vine.target===second)reachedSecond=true;
      if(oldPhase==='extend') {
        assert.equal(isPointSolid(f,vine.tipX,vine.tipY),false);
        assert(hasLineOfSight(f,old.x,old.y,vine.tipX,vine.tipY));
      }
    }
    assert(enemy.hp<=0);assert(reachedSecond);assert(second.hp<200);
  } finally {Math.random=random;}
});

test('Grass vines break nearby props, stop blind lashes at walls, expire, cap at three and guard optional arrays', () => {
  const {player:p,game,combat}=meleeFixture('grass');const f=game.curFloor;
  f.enemies=[];const prop={type:'barrel',x:p.x+40,y:p.y,hp:1};f.props=[prop];
  combat.attack();advanceVine(combat,game);assert.equal(prop.hp,0);
  f.props=[];f.grid[10][11]=T.WALL;
  p.fx=1;p.fy=0;p.atkCd=game.hitStop=0;combat.attack();
  assert(game.vines[0].waypoints[0].x<11*24);
  for(let i=0;i<5;i++){p.atkCd=game.hitStop=0;combat.attack();assert(game.vines.length<=3);}
  combat.updateVines(3);assert.equal(game.vines.length,0);
  delete game.projectiles;delete f.props;p.atkCd=0;
  assert.doesNotThrow(()=>combat.attack());assert.doesNotThrow(()=>combat.updateVines(1/60));
  delete game.vines;p.atkCd=0;
  const minimal=createCombat(game);
  assert.doesNotThrow(()=>minimal.attack());assert.doesNotThrow(()=>minimal.updateVines(1/60));
});

test('Grass tip cuts enemy shots while preserving player shots and cracks durable void orbs', () => {
  const {game,combat}=meleeFixture('grass');game.curFloor.enemies=[];
  combat.attack();const v=game.vines[0];
  const friendly={from:'player',x:v.tipX,y:v.tipY};
  const orb={from:'enemy',x:v.tipX,y:v.tipY,hp:3,color:'#a83dff'};
  game.projectiles=[friendly,orb,{from:'enemy',x:v.tipX,y:v.tipY,color:'#fff'}];
  combat.updateVines(1/60);
  assert.deepEqual(game.projectiles,[friendly,orb]);assert.equal(orb.hp,2);assert.equal(orb.hitFlash,0.14);
});

test('game loop updates and clears vines, with large hammer pickup and held sizes and hidden extended grass', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,createPlayer,enterFloor,combat,update,renderer,metrics,input}=await gameFixture();
  game.mode='play';game.player=createPlayer();enterFloor(0,false);
  const p=game.player;p.x=200;p.y=170;p.weapons=['grass',null];
  input.attacking=()=>false;combat.attack();const vine=game.vines[0],x=vine.tipX;
  update(1/60);assert.notEqual(vine.tipX,x);
  metrics.draws.length=0;const canvases=metrics.canvasCreates;renderer.draw(game);
  assert.equal(metrics.draws.filter(d=>d.source===SPRITES.wpn_grass).length,0);
  game.vines=[];metrics.draws.length=0;renderer.draw(game);
  assert.equal(metrics.draws.filter(d=>d.source===SPRITES.wpn_grass).length,1);
  p.weapons=['icehammer',null];
  game.curFloor.pickups=[{kind:'weapon',weaponId:'icehammer',x:200,y:200,bob:0}];
  metrics.draws.length=0;renderer.draw(game);
  const draws=metrics.draws.filter(d=>d.source===SPRITES.wpn_icehammer);
  assert.equal(SPRITES.wpn_icehammer.width,20);assert.equal(SPRITES.wpn_icehammer.height,20);
  assert(draws.some(d=>d.args[2]===20&&d.args[3]===20));assert(draws.some(d=>d.args[2]===18&&d.args[3]===18));
  assert.equal(SPRITES.wpn_frost,undefined);
  assert.equal(metrics.canvasCreates,canvases);
  p.weapons=['grass',null];p.atkCd=game.hitStop=0;combat.attack();enterFloor(1,false);
  assert.equal(game.vines.length,0);
});

test('Grass vine retargets a moving enemy around a new corner without entering solid tiles', async () => {
  const {isPointSolid,hasLineOfSight}=await import('../src/world.js?v=98');
  const {player:p,enemy,game,combat}=meleeFixture('grass');const f=game.curFloor;
  p.itemLevels={grass:6};p.x=228;p.y=252;enemy.x=276;enemy.y=252;f.grid[10][10]=T.PILLAR;
  const random=Math.random;
  try {
    Math.random=()=>0.99;combat.attack();const v=game.vines[0];let moved=false;
    for(let i=0;i<180&&game.vines.length;i++) {
      if(!moved&&v.tipX>=250&&v.tipY>=274){enemy.x=228;enemy.y=228;moved=true;}
      const old={x:v.tipX,y:v.tipY};const oldPhase=v.phase;
      combat.updateVines(1/60);
      if(oldPhase==='extend') {
        assert.equal(isPointSolid(f,v.tipX,v.tipY),false,JSON.stringify({i,old,tip:[v.tipX,v.tipY],target:[enemy.x,enemy.y],wps:v.waypoints,phase:v.phase}));
        assert(hasLineOfSight(f,old.x,old.y,v.tipX,v.tipY),JSON.stringify({i,old,tip:[v.tipX,v.tipY],target:[enemy.x,enemy.y],wps:v.waypoints,phase:v.phase}));
      }
    }
    assert(moved);assert(enemy.hp<200);
  } finally {Math.random=random;}
});

test('all twelve potions get a unique shuffled flask color, stable within a run and rerolled between runs', async () => {
  const {MAGIC_BONUSES,POTION_FLASK_PALETTES,rollPotionColors}=await import('../src/content.js?v=39');
  assert.equal(MAGIC_BONUSES.length,12);assert.equal(new Set(MAGIC_BONUSES.map(b=>b.id)).size,12);
  assert.equal(POTION_FLASK_PALETTES.length,12);
  const random=Math.random;
  try {
    Math.random=()=>0;const first=rollPotionColors();
    Math.random=()=>0.999;const second=rollPotionColors();
    assert.equal(new Set(Object.values(first).map(p=>p.body)).size,12);
    assert.notDeepEqual(first,second);
    assert.deepEqual(POTION_FLASK_PALETTES[0],{body:'#c43b5a',hi:'#ff9cb5',dark:'#70182d'});
  } finally {Math.random=random;}
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,enterFloor,startNewRun}=await gameFixture();
  const colors=game.potionColors,quest=game.scrollQuest;
  game.mode='play';game.player=createPlayer();enterFloor(1,false);enterFloor(0,true);
  assert.equal(game.potionColors,colors);assert.equal(game.scrollQuest,quest);
  game.mode='gameover';startNewRun();assert.notEqual(game.potionColors,colors);assert.notEqual(game.scrollQuest,quest);
});

test('identified vials apply their exact effect, instant heals preserve timed buffs and Wizard Hat extends new potions', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,enterFloor,applyMagicBonus,updatePickups,updatePlayer}=await gameFixture();
  const {MAGIC_BONUSES}=await import('../src/content.js?v=39');
  game.mode='play';game.player=createPlayer();enterFloor(0,false);const p=game.player;
  p.x=200;p.y=170;
  for(const bonus of MAGIC_BONUSES.filter(b=>!b.instant)) {
    game.curFloor.pickups=[{kind:'vial',bonusId:bonus.id,x:p.x,y:p.y}];
    updatePickups(1/60);assert.equal(game.curFloor.pickups.length,0);
    assert.equal(p.buff.id,bonus.id);assert.equal(p.buff.timer,bonus.dur);
  }
  applyMagicBonus('luck');const timed=p.buff;p.hp=5;
  applyMagicBonus('heal2');assert.equal(p.hp,7);assert.equal(p.buff,timed);
  applyMagicBonus('healFull');assert.equal(p.hp,p.maxHp);assert.equal(p.buff,timed);
  applyMagicBonus('heal2');assert.equal(p.hp,p.maxHp);assert.equal(p.buff,timed);
  p.headgear='hat';p.itemLevels.hat=4;applyMagicBonus('armor');assert.equal(p.buff.timer,81);
  updatePlayer(1);assert.equal(p.buff.timer,80);
});

test('Fortune boosts equipment luck, gold and crits, while Ironskin reduces damage with or without a helm', async () => {
  const {helmetArmor,playerLuck,goldMultiplier}=await import('../src/content.js?v=39');
  const p={headgear:'hat',shoes:'nokia3310',itemLevels:{hat:6,nokia3310:6},buff:{id:'luck'}};
  assert.equal(playerLuck(p),0.5);assert(Math.abs(goldMultiplier(p)-1.55)<1e-8);
  assert.equal(helmetArmor({buff:{id:'armor'}}),0.3);
  assert.equal(helmetArmor({headgear:'helmet',itemLevels:{helmet:6},buff:{id:'armor'}}),0.6);
  const random=Math.random;
  try {
    const {player,enemy,game,combat}=meleeFixture('sword');player.buff={id:'luck'};
    Math.random=()=>0.15;combat.attack();assert(Math.abs(enemy.hp-(200-3*1.65))<0.06);
    player.invuln=0;player.hp=12;player.buff={id:'armor'};
    combat.damagePlayer(10,'test');assert.equal(player.hp,5);
  } finally {Math.random=random;}
});

test('Moonshine reverses walking and dashing and expires normally', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,enterFloor,applyMagicBonus,updatePlayer,input,combat}=await gameFixture();
  game.mode='play';game.player=createPlayer();enterFloor(0,false);const p=game.player;
  p.x=200;p.y=170;input.movement=()=>({x:1,y:0});applyMagicBonus('drunk');
  updatePlayer(1/60);assert(p.vx<0);assert(p.x<200);
  combat.dash({x:1,y:0});assert(p.dashVx<0);assert(Math.abs(p.dashVy)<1e-8);
  p.dashTime=0;p.buff.timer=0.01;updatePlayer(0.02);assert.equal(p.buff,null);assert(p.vx>0);
});

test('mob contact follows the animated body, and disabled enemies cannot deal touch damage', () => {
  for (const [type, dx, dy, state] of [
    ['bat', 0, 13, 'chase'], ['knight', 21, 0, 'chase'], ['gravelord', -28, -19, 'chase'],
    ['minotaur', 0, 0, 'stunned'], ['wraith', 0, 0, 'materializing']
  ]) {
    const {player, enemy, combat} = meleeFixture('sword', type);
    Object.assign(enemy, {x: 240, y: 240, spd: 0, atkCd: 10, state, stateT: 1, animT: 0.57});
    Object.assign(player, {x: 240 + dx, y: 240 + dy, invuln: 0});
    const hp = player.hp;
    combat.updateEnemies(1/60);
    assert.equal(player.hp, hp, type);
    assert(!player.grabbedBy, type);
    player.x = enemy.x;
    player.y = enemy.y;
    enemy.state = 'chase';
    combat.updateEnemies(1/60);
    assert(type === 'knight' ? player.grabbedBy === enemy : player.hp < hp, type);
  }
});

test('Zombie claws miss across the old gap and connect inside the visible swipe for every variant', () => {
  for (const [initial, crowned] of [[false,false], [true,false], [true,true]]) {
    for (const buffs of [['hp','dmg'], ['hp','spd'], ['dmg','spd']]) {
      for (const [distance, shouldHit] of [[35,false], [32,true]]) {
        const {player, game, combat} = meleeFixture('sword');
        const mob = makeEnemy('zombie', {x: player.x - distance, y: player.y}, 1, initial, false, crowned);
        Object.assign(mob, {atkCd: 0, animT: 0, spd: 0, wardenBuffs: initial ? buffs : null});
        game.curFloor.enemies = [mob];
        player.invuln = 0;
        const hp = player.hp;
        combat.updateEnemies(1/60);
        assert.equal(game.slashes.length, 1);
        assert.equal(player.hp < hp, shouldHit, mob.name + ' at ' + distance);
      }
    }
  }
});

test('both facings of the Warden and Crowned Zombie include the embedded cleaver in their hitbox', async () => {
  const {bodyHitTime} = await import('../src/enemy-body.js?v=12');
  for (const boss of [false,true]) {
    const mob = makeEnemy('zombie', {x: 240, y: 240}, 1, true, false, boss);
    mob.animT = 0;
    for (const facing of [-1,1]) {
      mob.facing = facing;
      const size = Math.round(mob.size * 18 / 16);
      const top = Math.floor(-size / 2);
      const x = mob.x + facing * (top + Math.floor(size * 13 / 18) + 0.5);
      const y = mob.y + top + 0.5;
      assert.equal(bodyHitTime(mob, x, y, 0, 0, 0), 0);
      assert.equal(bodyHitTime(mob, x, y - 1, 0, 0, 0), Infinity);
    }
  }
});

test('a swing can hit the visible edge of a large enemy while aiming at another mob', () => {
  const {player, enemy, game, combat} = meleeFixture('sword', 'bat');
  enemy.x = player.x + 12;
  const boss = makeEnemy('gravelord', {x: player.x + 10, y: player.y + 28}, 1);
  game.curFloor.enemies.push(boss);
  combat.attack();
  assert.equal(game.slashes[0].angle, 0);
  assert(boss.hp < boss.maxHp);
});

test('player shots sweep from launch to impact in travel order and stop at walls', () => {
  const {player, enemy, game, combat} = meleeFixture('bow', 'bat');
  enemy.x = player.x + 1;
  enemy.animT = 0;
  combat.attack();
  combat.updateProjectiles(1/60);
  assert(enemy.hp < enemy.maxHp, 'point-blank target between the archer and muzzle');

  const nearer = makeEnemy('bat', {x: 245, y: 240}, 1);
  const behindWall = makeEnemy('bat', {x: 296, y: 240}, 1);
  Object.assign(enemy, {x: 258, y: 240});
  game.curFloor.enemies = [behindWall, enemy, nearer];
  game.curFloor.grid[9][11] = game.curFloor.grid[10][11] = T.WALL;
  for (const hits of [1, 2, 3]) {
    game.projectiles = [{from:'player', kind:'bullet', weaponId:'colt', x:228, y:237,
      vx:430, vy:0, hit:new Set(), dmg:1, pierce:hits, life:1}];
    for (const mob of game.curFloor.enemies) Object.assign(mob, {hp: 10, animT: 0, knockResist: 1});
    combat.updateProjectiles(0.18);
    assert.deepEqual(game.curFloor.enemies.map(mob => mob.hp), [10, hits > 1 ? 9 : 10, 9]);
    assert.equal(game.projectiles.length, 0);
  }
});

test('Knight seizes and holds without contact spam or knockback, remains attackable and releases on death or phase', () => {
  const {player:p,enemy,game,combat}=meleeFixture('sword','knight');
  enemy.x=p.x+10;enemy.atkCd=0;enemy.shieldUp=true;enemy.vx=100;enemy.vy=30;
  freezeFloorArea(game.curFloor,enemy.x,enemy.y,50,16);
  combat.updateEnemies(1/60);
  assert.equal(p.grabbedBy,enemy);assert.equal(enemy.grabbing,true);assert.equal(enemy.shieldUp,false);
  assert.equal(enemy.vx,0);assert.equal(enemy.vy,0);const pos=[enemy.x,enemy.y];
  p.invuln=0;const hp=p.hp;combat.updateEnemies(0.1);assert.equal(p.hp,hp);
  enemy.atkCd=0;combat.updateEnemies(1/60);assert.equal(p.hp,hp-enemy.dmg);
  assert.deepEqual([enemy.x,enemy.y],pos);
  p.dashCd=0;combat.dash({x:1,y:0});assert.equal(p.dashTime,0);
  combat.damageEnemy(enemy,1,1000,1000);assert.deepEqual([enemy.x,enemy.y],pos);
  p.atkCd=game.hitStop=0;const before=enemy.hp;combat.attack();assert(enemy.hp<before);
  combat.damageEnemy(enemy,999);assert.equal(p.grabbedBy,null);assert.equal(enemy.grabbing,false);
  const second=makeEnemy('knight',{x:p.x+10,y:p.y},1);game.curFloor.enemies=[second];p.invuln=0;
  combat.updateEnemies(1/60);assert.equal(p.grabbedBy,second);
  p.buff={id:'phase'};combat.updateEnemies(1/60);assert.equal(p.grabbedBy,null);assert.equal(second.grabbing,false);
  p.grabbedBy=second;game.curFloor.enemies=[];combat.updateEnemies(1/60);assert.equal(p.grabbedBy,null);
});

test('grappling prevents walking, Katana steps and Colt recoil but permits attacks, and transitions clear it', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,enterFloor,updatePlayer,input,combat,applyMagicBonus}=await gameFixture();
  game.mode='play';game.player=createPlayer();enterFloor(0,false);const p=game.player;
  p.x=200;p.y=170;const knight=makeEnemy('knight',{x:210,y:170},3);knight.hp=1000;game.curFloor.enemies=[knight];
  combat.updateEnemies(1/60);assert.equal(p.grabbedBy,knight);
  input.movement=()=>({x:1,y:0});input.attacking=()=>true;
  for(const id of ['sword','katana','colt']) {
    p.weapons=[id,null];p.itemLevels[id]=6;p.atkCd=game.hitStop=0;
    updatePlayer(1/60);assert.equal(p.x,200);assert.equal(p.y,170);assert.equal(p.dashTime,0);assert(p.atkCd>0);
  }
  knight.freezeT=7;applyMagicBonus('phase');assert.equal(p.grabbedBy,null);assert.equal(knight.grabbing,false);
  p.grabbedBy=knight;knight.grabbing=true;p.glitchTimer=2.2;
  enterFloor(1,false);assert.equal(p.grabbedBy,null);assert.equal(p.glitchTimer,0);assert.equal(knight.grabbing,false);
});

test('Arbalist bolts glitch only on a landed hit and the timer fades', async () => {
  for(const immune of [false,true]) {
    const {player:p,game,combat}=meleeFixture('sword');p.invuln=immune?1:0;
    game.projectiles=[{from:'enemy',kind:'bolt',ownerName:'Grave Arbalist',x:p.x,y:p.y,vx:0,vy:0,dmg:2,life:2,color:'#fff'}];
    combat.updateProjectiles(1/60);assert.equal(p.glitchTimer||0,immune?0:2.2);
    assert.equal(game.projectiles.length,0);
  }
  const {gameFixture}=await import('./game-fixture.mjs');const {game,updatePlayer}=await gameFixture();
  game.mode='play';game.player.glitchTimer=2.2;updatePlayer(0.2);assert.equal(game.player.glitchTimer,2);
});

test('scroll quest rolls all name forms within inclusive floor and coin bounds, hiding exactly one normal chest', async () => {
  const {rollScrollQuest}=await import('../src/content.js?v=39');const random=Math.random;
  try {
    Math.random=()=>0;assert.deepEqual(rollScrollQuest(),{itemName:'Scroll of Magic Glaciers',reward:7,targetFloor:4,found:false,delivered:false});
    Math.random=()=>0.999999;assert.deepEqual(rollScrollQuest(),{itemName:'Book of Humongous Oddities',reward:3999,targetFloor:8,found:false,delivered:false});
  } finally {Math.random=random;}
  for(let target=4;target<=8;target++)for(let depth=1;depth<=10;depth++) {
    const f=generateDungeonFloor(depth,null,target);const hidden=f.props.filter(pr=>pr.containsScroll);
    assert.equal(hidden.length,depth===target?1:0);
    assert(hidden.every(pr=>pr.type==='chest'&&pr.hp===1&&!collidesWorld(f,pr.x,pr.y,4)));
    assert.equal(f.pickups.some(pk=>pk.kind==='scroll'),false);
  }
});

test('Archivist quest chest drops normal treasure plus the relic, delivers once and persists across revisits', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  const {game,createPlayer,enterFloor,interact,findInteraction,usePickup,combat,elements}=await gameFixture();
  game.mode='play';game.player=createPlayer();const p=game.player;
  game.scrollQuest={itemName:'Book of Elden Oddities',reward:3999,targetFloor:5,found:false,delivered:false};
  enterFloor(0,false);p.x=game.curFloor.scholar.x;p.y=game.curFloor.scholar.y;game.time=game.nextInteraction;
  assert.equal(findInteraction().type,'scholar');interact();
  assert(elements.get('toastDesc').textContent.includes('3999'));assert(game.toastTimer>=5.2);
  enterFloor(5,false);const f=game.curFloor;const chest=f.props.find(pr=>pr.containsScroll);
  f.enemies=[];f.props=[chest];p.x=chest.x-20;p.y=chest.y;p.weapons=['ghostraffe',null];p.fx=1;p.fy=0;
  const count=f.pickups.length;combat.attack();assert.equal(chest.hp,0);
  assert(f.pickups.length>=count+6);
  const relic=f.pickups.find(pk=>pk.kind==='scroll');assert.equal(relic.name,game.scrollQuest.itemName);
  p.x=relic.x;p.y=relic.y;assert(findInteraction().label.includes(relic.name));
  usePickup(relic);assert.equal(game.scrollQuest.found,true);assert.equal(game.toastTimer,4.5);
  enterFloor(0,true);p.x=game.curFloor.scholar.x;p.y=game.curFloor.scholar.y;game.time=game.nextInteraction;
  const coins=game.coins;assert(findInteraction().label.includes('+3999g'));interact();
  assert.equal(game.coins,coins+3999);assert.equal(game.scrollQuest.delivered,true);
  interact();assert.equal(game.coins,coins+3999);
  enterFloor(5,false);assert.equal(game.curFloor,f);assert.equal(chest.hp,0);
});

test('victorious return automatically pays an undelivered relic once and reports it, while defeat does not', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  for(const [victory,found,delivered,bonus] of [[true,true,false,777],[true,true,true,0],[true,false,false,0],[false,true,false,0]]) {
    const {game,createPlayer,finishRun,elements}=await gameFixture();game.mode='play';game.player=createPlayer();
    game.scrollQuest={itemName:'Scroll of Bizarre Glaciers',reward:777,targetFloor:6,found,delivered};game.coins=10;
    finishRun(victory,'test');assert.equal(game.coins,10+(victory?5600:0)+bonus);
    assert.equal(elements.get('endNote').textContent.includes('Scroll of Bizarre Glaciers'),bonus>0);
    const paid=game.coins;finishRun(victory,'test');assert.equal(game.coins,paid);
  }
});

test('deep-floor hearts become Diamonds at the one-third boundary, and Diamonds always collect for exactly 200g', async () => {
  const random=Math.random;
  try {
    for(const [depth,roll,kind] of [[4,0,'heart'],[5,1/3-0.001,'diamond'],[5,1/3,'heart'],[10,0.2,'diamond']]) {
      const {player:p,game,combat}=meleeFixture('sword');const f=game.curFloor;f.enemies=[];f.depth=depth;
      const prop={type:'barrel',x:p.x+20,y:p.y,hp:1};f.props=[prop];
      const seq=[0.65,roll];Math.random=()=>seq.length?seq.shift():0.5;
      combat.attack();assert.equal(prop.hp,0);assert.equal(f.pickups[0].kind,kind);
      if(kind==='diamond')assert.equal(f.pickups[0].val,200);
    }
    for(const depth of [4,5]) {
      const {enemy,game,combat}=meleeFixture('sword');game.curFloor.depth=depth;
      Math.random=()=>0.1;combat.damageEnemy(enemy,999);
      assert.equal(game.curFloor.pickups.some(pk=>pk.kind==='diamond'),depth>=5);
      assert.equal(game.curFloor.pickups.some(pk=>pk.kind==='heart'),depth<5);
    }
  } finally {Math.random=random;}
  const {gameFixture}=await import('./game-fixture.mjs');const {game,updatePickups}=await gameFixture();
  game.mode='play';const p=game.player;p.x=200;p.y=170;p.headgear='hat';p.shoes='nokia3310';
  p.itemLevels={hat:6,nokia3310:6};p.buff={id:'luck'};
  game.curFloor.pickups=[{kind:'diamond',val:200,x:p.x,y:p.y},{kind:'coin',val:100,x:p.x,y:p.y}];
  const coins=game.coins;updatePickups(1/60);assert.equal(game.coins,coins+200+155);
  assert.equal(game.curFloor.pickups.length,0);
});

test('room, random loot, barrel and enemy vials all carry a valid bonus identity, with optional quest state safe', async () => {
  const {MAGIC_BONUSES}=await import('../src/content.js?v=39');const ids=new Set(MAGIC_BONUSES.map(b=>b.id));
  const {spawnLootAt}=await import('../src/world.js?v=98');let rooms=0;
  for(let depth=1;depth<=10;depth++)for(const pk of generateDungeonFloor(depth).pickups) {
    if(pk.kind==='vial'){rooms++;assert(ids.has(pk.bonusId));}
  }
  assert(rooms>0);const random=Math.random;
  try {
    Math.random=()=>0.65;const drops=[];spawnLootAt(drops,200,200,5);
    assert.equal(drops[0].kind,'vial');assert(ids.has(drops[0].bonusId));
    const {player:p,game,combat}=meleeFixture('sword');game.curFloor.enemies=[];
    const prop={type:'barrel',x:p.x+20,y:p.y,hp:1};game.curFloor.props=[prop];
    const seq=[0.8,0.999];Math.random=()=>seq.length?seq.shift():0.5;
    combat.attack();assert.equal(game.curFloor.pickups[0].bonusId,'healFull');
    const {enemy,game:g,combat:c}=meleeFixture('sword');Math.random=()=>0.18;c.damageEnemy(enemy,999);
    assert(ids.has(g.curFloor.pickups.find(pk=>pk.kind==='vial').bonusId));
    delete game.scrollQuest;p.atkCd=game.hitStop=0;prop.type='chest';prop.hp=1;prop.containsScroll=true;
    assert.doesNotThrow(()=>combat.attack());
    assert.equal(game.curFloor.pickups.some(pk=>pk.kind==='scroll'),false);
  } finally {Math.random=random;}
});

test('flask colors cache once per palette, Archivist and relic pickups render, and Owlseye expands the lamp', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {MAGIC_BONUSES}=await import('../src/content.js?v=39');
  const {SPRITES}=await import('../src/sprites.js?v=36');const {game,renderer,metrics}=await gameFixture();
  game.mode='play';game.curFloor.enemies=[];game.player.x=game.camX=200;game.player.y=game.camY=170;
  game.curFloor.pickups=MAGIC_BONUSES.map((b,i)=>({kind:'vial',bonusId:b.id,x:150+i*5,y:180,bob:0}));
  game.curFloor.pickups.push({kind:'diamond',x:200,y:200},{kind:'scroll',x:220,y:200});
  const creates=metrics.canvasCreates;renderer.draw(game);assert.equal(metrics.canvasCreates,creates+12);
  assert(metrics.draws.some(d=>d.source===SPRITES.scholar));
  assert(metrics.draws.some(d=>d.source===SPRITES.scroll_quest));assert(metrics.draws.some(d=>d.source===SPRITES.diamond));
  const cached=metrics.canvasCreates;
  for(let i=0;i<30;i++){game.time=i/60;renderer.draw(game);}
  assert.equal(metrics.canvasCreates,cached);
  metrics.draws.length=0;renderer.draw(game);
  const normal=metrics.draws.find(d=>d.source.width===128&&d.source.height===128).args[2];
  game.player.buff={id:'nightvision'};game.horrorFlicker=1;metrics.captureFills=true;metrics.draws.length=0;renderer.draw(game);
  const owl=metrics.draws.find(d=>d.source.width===128&&d.source.height===128).args[2];
  assert(owl>normal*1.5);assert(metrics.fills.some(f=>f.style==='rgba(4,24,10,0.24)'));
  game.player.buff={id:'drunk'};metrics.fills=[];renderer.draw(game);
  assert(metrics.fills.some(f=>f.style==='#ffba52'));
});

test('glitch reuses a half-resolution buffer and reduced-motion mode uses a static tint', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  for(const reducedMotion of [false,true]) {
    const {game,renderer,metrics,elements}=await gameFixture({reducedMotion});game.mode='play';
    const canvas=elements.get('gameCanvas');game.player.glitchTimer=2.2;metrics.captureFills=true;
    const creates=metrics.canvasCreates;renderer.draw(game);
    const reads=metrics.draws.filter(d=>d.source===canvas);
    if(reducedMotion) {
      assert.equal(reads.length,0);
      assert(metrics.fills.some(f=>f.style==='rgba(130, 42, 165, 0.22)'));
    } else {
      assert.equal(reads.length,1);
      assert.deepEqual(reads[0].args,[0,0,Math.round(canvas.width/2),Math.round(canvas.height/2)]);
      const slices=metrics.draws.filter(d=>d.source.getContext?.('2d').contextId===reads[0].contextId);
      assert.equal(slices.length,8);
    }
    for(let i=0;i<20;i++){game.time=i/60;renderer.draw(game);}
    assert.equal(metrics.canvasCreates,creates);
    game.player.glitchTimer=0;metrics.draws=[];renderer.draw(game);
    assert.equal(metrics.draws.filter(d=>d.source===canvas).length,0);
  }
});

test('all six dungeon themes can roll and the selected theme and Snail floor persist until a new run', async () => {
  const {DUNGEON_PALETTES,rollDungeonTheme}=await import('../src/content.js?v=39');const random=Math.random;
  assert.equal(DUNGEON_PALETTES.length,6);assert.equal(new Set(DUNGEON_PALETTES.map(th=>th.id)).size,6);
  try {
    for(let i=0;i<6;i++){Math.random=()=>(i+0.5)/6;assert.equal(rollDungeonTheme(),DUNGEON_PALETTES[i]);}
  } finally {Math.random=random;}
  const {gameFixture}=await import('./game-fixture.mjs');const {game,createPlayer,enterFloor,startNewRun}=await gameFixture();
  game.mode='play';game.player=createPlayer();const theme=game.dungeonTheme,snailFloor=game.snailFloor;
  assert(DUNGEON_PALETTES.includes(theme));assert(snailFloor>=1&&snailFloor<=10);
  enterFloor(1,false);enterFloor(0,true);assert.equal(game.dungeonTheme,theme);assert.equal(game.snailFloor,snailFloor);
  try {Math.random=()=>0.999;game.mode='gameover';startNewRun();}
  finally {Math.random=random;}
  assert.equal(game.dungeonTheme,DUNGEON_PALETTES.at(-1));assert.equal(game.snailFloor,10);assert.equal(game.snailFound,false);
});

test('dungeon themes interpolate floors, walls, pillars, flecks and fog through depth while the Tavern stays warm', async () => {
  const {DUNGEON_PALETTES}=await import('../src/content.js?v=39');const {gameFixture}=await import('./game-fixture.mjs');
  const {game,renderer,metrics}=await gameFixture();metrics.captureFills=true;
  game.curFloor.enemies=[];game.player.x=game.camX=204;game.player.y=game.camY=156;
  const rgb=c=>'rgb('+c.join(',')+')';
  for(const th of DUNGEON_PALETTES)for(const depth of [1,5,10]) {
    game.curFloor.depth=depth;game.dungeonTheme=th;metrics.fills=[];renderer.draw(game);
    const t=(depth-1)/9,mix=k=>th.shallow[k].map((v,i)=>Math.round(v+(th.deep[k][i]-v)*t));
    const styles=new Set(metrics.fills.map(f=>f.style));
    for(const k of ['floorA','floorB','wallFace','wallTop','voidBg','pillarBody','pillarTop'])assert(styles.has(rgb(mix(k))),th.id+' '+depth+' '+k);
    assert(styles.has('rgba('+mix('accent').join(',')+','+(0.18+t*0.14)+')'));
    assert(styles.has('rgba('+mix('fog').join(',')+','+Math.min(0.88,0.56+depth*0.036)+')'));
  }
  game.curFloor.depth=0;metrics.fills=[];renderer.draw(game);
  assert(metrics.fills.some(f=>f.style==='#6e4529'));assert(metrics.fills.some(f=>f.style==='rgba(8,5,16,0.24)'));
  game.curFloor.depth=3;game.dungeonTheme=null;assert.doesNotThrow(()=>renderer.draw(game));
});

test('floor palettes are computed once for each theme and depth and cached for tiles and lighting together', async () => {
  const {DUNGEON_PALETTES}=await import('../src/content.js?v=39');const {gameFixture}=await import('./game-fixture.mjs');
  const {game,renderer,metrics}=await gameFixture();const base=DUNGEON_PALETTES[0];let reads=0;
  game.dungeonTheme={id:'cache-probe',get shallow(){reads++;return base.shallow;},get deep(){reads++;return base.deep;}};
  game.curFloor.depth=4;game.curFloor.enemies=[];
  renderer.draw(game);assert.equal(reads,2);const creates=metrics.canvasCreates;
  for(let i=0;i<60;i++){game.time=i/60;renderer.draw(game);}
  assert.equal(reads,2);assert.equal(metrics.canvasCreates,creates);
  game.curFloor.depth=10;renderer.draw(game);assert.equal(reads,4);
  game.curFloor.depth=4;renderer.draw(game);assert.equal(reads,4);
});

test('one reachable Snail spawns openly on its chosen floor, outside props, pickups and the start room', () => {
  const random=Math.random;
  try {
    for(let seed=0;seed<30;seed++) {
      let state=seed;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
      const target=seed%10+1;
      for(let depth=1;depth<=10;depth++) {
        const f=generateDungeonFloor(depth,null,6,target),snails=f.pickups.filter(pk=>pk.kind==='snail');
        assert.equal(snails.length,depth===target?1:0,'seed '+seed+' depth '+depth);
        if(!snails.length)continue;
        const snail=snails[0],nav=getNavigation(f,f.spawnUp);assert(nav.cost[tileIndex(f,snail)]>=0);
        assert.equal(collidesWorld(f,snail.x,snail.y,9),false);
        assert.equal(f.props.some(pr=>pr.x===snail.x&&pr.y===snail.y),false);
        assert.equal(f.pickups.some(pk=>pk!==snail&&pk.x===snail.x&&pk.y===snail.y),false);
        const tx=Math.floor(snail.x/24),ty=Math.floor(snail.y/24),room=f.rooms.find(r=>tx>=r.x&&tx<r.x+r.w&&ty>=r.y&&ty<r.y+r.h);
        assert(room);assert.notEqual(room,f.rooms[0]);
        assert(tx===room.x+1||tx===room.x+room.w-2||ty===room.y+1||ty===room.y+room.h-2);
      }
    }
  } finally {Math.random=random;}
});

test('the hidden Snail ignores magnet pull and walls, pays exactly 100g once, and stays collected on revisits', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {game,createPlayer,enterFloor,updatePickups,startNewRun,elements}=await gameFixture();
  game.mode='play';game.player=createPlayer();game.snailFloor=2;enterFloor(2,false);const f=game.curFloor;
  const snail=f.pickups.find(pk=>pk.kind==='snail'),p=game.player;assert(snail);
  p.headgear='hat';p.itemLevels.hat=6;p.shoes='nokia3310';p.itemLevels.nokia3310=6;p.buff={id:'luck'};
  // Use an open test patch so magnet distance and the wall check are independent of map geometry.
  for(let y=4;y<=8;y++)for(let x=4;x<=8;x++)f.grid[y][x]=T.FLOOR;
  snail.x=156;snail.y=156;f.pickups=[snail];p.x=200;p.y=156;
  for(let i=0;i<60;i++)updatePickups(1/60);
  assert.equal(snail.x,156);assert.equal(snail.y,156);assert.equal(game.snailFound,false);
  p.x=166;f.grid[6][6]=T.WALL;updatePickups(1/60);assert.equal(game.snailFound,false);
  f.grid[6][6]=T.FLOOR;const coins=game.coins;updatePickups(1/60);
  assert.equal(game.coins,coins+100);assert.equal(game.snailFound,true);assert.equal(f.pickups.length,0);
  assert.equal(elements.get('toastTitle').textContent,'YOU FOUND THE SNAIL!');
  updatePickups(1/60);assert.equal(game.coins,coins+100);
  enterFloor(3,false);assert.equal(game.curFloor.pickups.some(pk=>pk.kind==='snail'),false);
  enterFloor(2,true);assert.equal(game.curFloor,f);assert.equal(f.pickups.some(pk=>pk.kind==='snail'),false);
  game.mode='gameover';startNewRun();assert.equal(game.snailFound,false);
});

test('Snail stays tiny and floor-bound with a faint glimmer and reuses its compiled sprite', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,renderer,metrics}=await gameFixture();const snail={kind:'snail',x:200,y:170,bob:0};game.curFloor.pickups=[snail];
  game.player.x=game.camX=200;game.player.y=game.camY=170;
  assert.equal(SPRITES.snail.width,10);assert.equal(SPRITES.snail.height,8);
  const creates=metrics.canvasCreates;metrics.draws=[];renderer.draw(game);
  const sprite=metrics.draws.find(d=>d.source===SPRITES.snail);assert.deepEqual(sprite.args,[195,169,10,8]);
  const glowSizes=metrics.draws.filter(d=>d.source.width===128&&d.source.height===128).map(d=>d.args[2]);
  const expected=16*(375/240)*(Math.round(375*.5)/375)*2;assert(glowSizes.some(s=>Math.abs(s-expected)<1e-8));
  snail.bob=3;game.time=1;metrics.draws=[];renderer.draw(game);
  assert.deepEqual(metrics.draws.find(d=>d.source===SPRITES.snail).args,sprite.args);
  assert.equal(metrics.canvasCreates,creates);
});

test('Wardens retain species palettes and bake armor, fangs and weapons once into padded sprites', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {ENEMY_TYPES}=await import('../src/content.js?v=39');
  const {game,renderer,metrics}=await gameFixture();metrics.captureFills=true;const body=(14*18+9)*4;
  const highs={zombie:[142,186,112],sludge:[138,232,92],spitter:[138,232,92],wolf:[148,104,92],bear:[148,104,92],bat:[148,104,92],ogre:[148,166,134],mummy:[196,184,156],minotaur:[174,142,118],knight:[166,174,188],crossbowman:[166,174,188],thief:[166,174,188],dynamiter:[166,174,188],lich:[194,232,248]};
  for(const type of Object.keys(ENEMY_TYPES).filter(id=>!ENEMY_TYPES[id].specialOnly&&!['vampire','knight','skeleton','cultist','voidWarlock','thief','dynamiter'].includes(id))) {
    const e=makeEnemy(type,{x:200,y:170},4,true);e.wardenBuffs=['hp','dmg'];e.animT=0;e.hurtFlash=0;
    game.curFloor.enemies=[e];metrics.fills=[];const before=metrics.imageReads;renderer.draw(game);
    assert.equal(metrics.imageReads,before+1,type);const img=metrics.images.at(-1);
    assert.equal(img.width,18);assert.equal(img.height,18);
    if(highs[type])assert.deepEqual([...img.data.slice(body,body+3)],highs[type],type);
    if(!['skeleton','dreadSkeleton','wraith'].includes(type)) {
      assert(metrics.fills.some(f=>f.args[0]>=0&&f.args[0]<=16&&f.args[1]>=0&&f.args[1]<=11&&f.args[2]<=10&&f.args[3]<=4),type);
    }
    const creates=metrics.canvasCreates,reads=metrics.imageReads;
    e.wardenBuffs.reverse();renderer.draw(game);assert.equal(metrics.imageReads,reads);assert.equal(metrics.canvasCreates,creates);
    const ws=Math.round(e.size*18/16);
    assert(metrics.draws.some(d=>d.source.width===18&&d.source.height===18&&d.args[2]===ws&&d.args[3]===ws));
  }
});

test('bespoke Cultist palettes and Void Warlock weave are compiled exactly, with the original Vampire frame preserved', async () => {
  const {SPRITES,buildAllSprites}=await import('../src/sprites.js?v=36');
  const previous=globalThis.document;
  try {
    globalThis.document={createElement(){
      const c={width:0,height:0,pixels:new Map()};
      const g={fillStyle:'',fillRect(x,y){c.pixels.set(x+','+y,this.fillStyle);}};
      c.getContext=()=>g;return c;
    }};
    buildAllSprites();
    const px=(id,x,y)=>SPRITES[id].pixels.get(x+','+y);
    for(const [suffix,robe,eye] of [['','#5e2826','#d8bb7e'],['_hp_dmg','#591d22','#ff4238'],['_hp_spd','#452642','#d18cff'],['_dmg_spd','#4a433d','#ff9c42']]) {
      const id='en_cultist'+suffix;assert.equal(SPRITES[id].width,16);assert.equal(SPRITES[id].height,16);
      assert.equal(px(id,4,11),robe);assert.equal(px(id,6,5),eye);
    }
    const weave={hp_dmg:['dttd','tddt','tddt','dttd'],hp_spd:['tddt','dttd','tddt','dttd'],dmg_spd:['tddt','tddt','tddt','tddt']};
    for(const [key,rows] of Object.entries(weave))for(let y=0;y<4;y++)for(let x=0;x<4;x++) {
      assert.equal(px('en_void_warlock_'+key,6+x,9+y),rows[y][x]==='t'?'#a66bff':'#1b0b2e');
    }
    assert.equal(px('en_void_warlock',10,3),'#7d2ae8');assert.equal(px('en_void_warlock',11,3),'#090412');
    for(let y=9;y<=12;y++)for(let x=6;x<=9;x++)assert.equal(px('en_void_warlock',x,y),'#1b0b2e');
    const palette=new Set(['#0e0814','#1f1829','#e8e0eb','#d1263d','#ffffff']);
    for(const id of ['en_vampire','en_vampire1']) {
      assert.equal(SPRITES[id].width,16);assert.equal(SPRITES[id].height,16);
      assert([...SPRITES[id].pixels.values()].every(col=>palette.has(col)));
    }
    assert.equal(px('en_vampire',7,4),'#ffffff');assert.equal(px('en_vampire',8,4),'#ffffff');
    assert.equal(px('en_vampire1',6,4),'#ffffff');assert.equal(px('en_vampire1',7,4),'#0e0814');
    assert.equal(px('en_vampire1',8,4),'#0e0814');assert.equal(px('en_vampire1',9,4),'#ffffff');
  } finally {globalThis.document=previous;if(previous)buildAllSprites();}
});

test('Cultist and Void Warlock Wardens use every bespoke pair at ordinary and Crowned sizes without recolor work', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,renderer,metrics}=await gameFixture();
  const pairs=[['hp_dmg',['hp','dmg']],['hp_spd',['hp','spd']],['dmg_spd',['dmg','spd']]];
  for(const type of ['cultist','voidWarlock'])for(const boss of [false,true])for(const [key,buffs] of pairs) {
    const e=makeEnemy(type,{x:200,y:170},8,true,false,boss);e.wardenBuffs=[...buffs];e.hurtFlash=0;
    game.curFloor.enemies=[e];const creates=metrics.canvasCreates,reads=metrics.imageReads;
    for(let frame=0;frame<4;frame++) {
      e.wardenBuffs.reverse();metrics.draws=[];renderer.draw(game);
      const draws=metrics.draws.filter(d=>d.source===SPRITES[e.sprite+'_'+key]);
      assert.equal(draws.length,1);assert.deepEqual(draws[0].args,[Math.floor(-e.size/2),Math.floor(-e.size/2),e.size,e.size]);
      assert.equal(metrics.draws.filter(d=>d.source===SPRITES.gear_crown).length,boss?1:0);
    }
    assert.equal(metrics.canvasCreates,creates);assert.equal(metrics.imageReads,reads);
  }
  // Ordinary non-Wardens retain the classic sprite.
  for(const type of ['cultist','voidWarlock']) {
    const e=makeEnemy(type,{x:200,y:170},8);e.hurtFlash=0;game.curFloor.enemies=[e];metrics.draws=[];
    renderer.draw(game);assert(metrics.draws.some(d=>d.source===SPRITES[e.sprite]));
  }
});

test('Vampires animate Closed and Tight Bite without any Warden recolor, while bat timing stays unchanged', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,renderer,metrics}=await gameFixture();
  for(const initial of [false,true])for(const boss of [false,true])for(const buffs of [['hp','dmg'],['hp','spd'],['dmg','spd']]) {
    const e=makeEnemy('vampire',{x:200,y:170},5,initial,false,boss);e.wardenBuffs=buffs;e.hurtFlash=0;
    game.curFloor.enemies=[e];const creates=metrics.canvasCreates,reads=metrics.imageReads;
    for(const [time,sprite] of [[0,'en_vampire'],[0.3,'en_vampire1'],[0.6,'en_vampire']]) {
      e.animT=time;metrics.draws=[];renderer.draw(game);
      const d=metrics.draws.find(d=>d.source===SPRITES[sprite]);assert(d);assert.equal(d.args[2],e.size);
    }
    assert.equal(metrics.imageReads,reads);assert.equal(metrics.canvasCreates,creates);
  }
  const bat=makeEnemy('bat',{x:200,y:170},2);bat.hurtFlash=0;game.curFloor.enemies=[bat];
  for(const [time,sprite] of [[0,'en_bat0'],[0.125,'en_bat1'],[0.25,'en_bat0']]) {
    bat.animT=time;metrics.draws=[];renderer.draw(game);assert(metrics.draws.some(d=>d.source===SPRITES[sprite]));
  }
});

test('hurt flashes take priority over bespoke and Vampire frames and reuse their cached flash canvases', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,renderer,metrics}=await gameFixture();
  for(const [type,base,animT] of [['cultist','en_cultist',0],['voidWarlock','en_void_warlock',0],['vampire','en_vampire1',0.3]]) {
    const e=makeEnemy(type,{x:200,y:170},8,true);e.wardenBuffs=['hp','dmg'];e.hurtFlash=0.1;e.animT=animT;
    game.curFloor.enemies=[e];metrics.draws=[];const creates=metrics.canvasCreates;renderer.draw(game);
    assert.equal(metrics.canvasCreates,creates+1);assert(metrics.draws.some(d=>d.source===SPRITES[base]&&d.args.length===2));
    assert.equal(metrics.draws.some(d=>d.source===SPRITES[e.sprite+'_hp_dmg']),false);
    const reads=metrics.imageReads;renderer.draw(game);assert.equal(metrics.canvasCreates,creates+1);assert.equal(metrics.imageReads,reads);
  }
});

test('Tick-Drone sprites have symmetric mechanical bodies, three core colors and two distinct leg frames', async () => {
  const {SPRITES,buildAllSprites}=await import('../src/sprites.js?v=36');const previous=globalThis.document;
  try {
    globalThis.document={createElement(){const c={width:0,height:0,pixels:new Map()};const g={fillStyle:'',fillRect(x,y){c.pixels.set(x+','+y,this.fillStyle);}};c.getContext=()=>g;return c;}};
    buildAllSprites();
    const px=(s,x,y)=>s.pixels.get(x+','+y);
    for(const [suffix,core] of [['','#ff2b3d'],['_hp_dmg','#ff2b3d'],['_hp_spd','#ff991f'],['_dmg_spd','#b54dff']]) {
      const frames=[SPRITES['en_dynamiter'+suffix+'0'],SPRITES['en_dynamiter'+suffix+'1']];
      for(const s of frames) {
        assert.equal(s.width,16);assert.equal(s.height,16);assert.equal(px(s,6,3),core);
        assert.equal(px(s,1,3),'#7e7891');
        for(let y=0;y<16;y++)for(let x=0;x<8;x++)assert.equal(px(s,x,y),px(s,15-x,y));
      }
      for(let y=0;y<10;y++)for(let x=0;x<16;x++)assert.equal(px(frames[0],x,y),px(frames[1],x,y));
      assert.equal(px(frames[0],4,10),undefined);assert.equal(px(frames[1],4,10),'#0d0912');
      assert.notDeepEqual([...frames[0].pixels],[...frames[1].pixels]);
    }
    assert.equal(SPRITES.en_dynamiter,undefined);
  } finally {globalThis.document=previous;if(previous)buildAllSprites();}
});

test('Thief carpet variants preserve upper bodies with Moss Cloak, Gilded Bandolier and Silver Harness details', async () => {
  const {SPRITES,buildAllSprites}=await import('../src/sprites.js?v=36');const previous=globalThis.document;
  try {
    globalThis.document={createElement(){const c={width:0,height:0,pixels:new Map()};const g={fillStyle:'',fillRect(x,y){c.pixels.set(x+','+y,this.fillStyle);}};c.getContext=()=>g;return c;}};
    buildAllSprites();const px=(id,x,y)=>SPRITES[id].pixels.get(x+','+y);
    for(const [suffix,cloth,outline] of [['','#2f293d','#100c17'],['_hp_dmg','#243b33','#0c1210'],['_hp_spd','#292438','#100c17'],['_dmg_spd','#282538','#100c17']]) {
      for(const frame of [0,1]) {
        const id='en_thief'+suffix+frame;assert.equal(SPRITES[id].width,16);assert.equal(SPRITES[id].height,16);
        assert.equal(px(id,5,1),cloth);
      }
      for(let y=0;y<10;y++)for(let x=0;x<16;x++)assert.equal(px('en_thief'+suffix+'0',x,y),px('en_thief'+suffix+'1',x,y));
      assert.equal(px('en_thief'+suffix+'0',1,11),'#d9a841');assert.equal(px('en_thief'+suffix+'1',0,10),'#d9a841');
      assert.equal(px('en_thief'+suffix+'0',3,11),'#6e192a');assert.equal(px('en_thief'+suffix+'1',3,11),'#6e192a');
    }
    assert.equal(px('en_thief_hp_spd0',6,6),'#b88a3d');assert.equal(px('en_thief_hp_spd1',6,6),'#b88a3d');
    assert.equal(px('en_thief_dmg_spd0',6,6),'#8e9eb5');assert.equal(px('en_thief_dmg_spd1',9,6),'#8e9eb5');
    assert.deepEqual([...SPRITES.en_thief.pixels],[...SPRITES.en_thief0.pixels]);
  } finally {globalThis.document=previous;if(previous)buildAllSprites();}
});

test('Thief and Tick-Drone Wardens select the matching buff and walk frame without runtime recoloring', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,renderer,metrics}=await gameFixture();
  for(const type of ['thief','dynamiter'])for(const boss of [false,true])for(const [key,buffs] of [['hp_dmg',['hp','dmg']],['hp_spd',['hp','spd']],['dmg_spd',['dmg','spd']]]) {
    const e=makeEnemy(type,{x:200,y:170},6,true,false,boss);e.wardenBuffs=[...buffs];e.hurtFlash=0;
    game.curFloor.enemies=[e];const creates=metrics.canvasCreates,reads=metrics.imageReads;
    for(const [animT,frame] of (type==='dynamiter'?[[0,0],[0.1,1],[0.2,0]]:[[0,0],[0.2,1],[0.4,0]])) {
      e.animT=animT;e.wardenBuffs.reverse();metrics.draws=[];renderer.draw(game);
      const s=SPRITES['en_'+type+'_'+key+frame];assert(s);
      const drawn=metrics.draws.filter(d=>d.source===s);assert.equal(drawn.length,1);
      assert.deepEqual(drawn[0].args,[Math.floor(-e.size/2),Math.floor(-e.size/2),e.size,e.size]);
      assert.equal(metrics.draws.filter(d=>d.source===SPRITES.gear_crown).length,boss?1:0);
    }
    assert.equal(metrics.canvasCreates,creates);assert.equal(metrics.imageReads,reads);
  }
});

test('ordinary Thieves walk at five frames per second and flee at ten; Tick-Drones cycle at eleven', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,renderer,metrics}=await gameFixture();const creates=metrics.canvasCreates,reads=metrics.imageReads;
  for(const [type,state,time,frame] of [['thief','chase',0.15,0],['thief','flee',0.15,1],['thief','chase',0.25,1],['thief','flee',0.25,0],['dynamiter','idle',0.05,0],['dynamiter','idle',0.1,1],['dynamiter','idle',0.2,0]]) {
    const e=makeEnemy(type,{x:200,y:170},6);e.hurtFlash=0;e.state=state;e.animT=time;game.curFloor.enemies=[e];
    metrics.draws=[];renderer.draw(game);assert(metrics.draws.some(d=>d.source===SPRITES['en_'+type+frame]));
  }
  assert.equal(metrics.canvasCreates,creates);assert.equal(metrics.imageReads,reads);
});

test('Thief and Tick-Drone hurt flashes use each current walk frame and cache each flash once', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,renderer,metrics}=await gameFixture();
  for(const type of ['thief','dynamiter'])for(const [animT,frame] of [[0,0],[type==='dynamiter'?0.1:0.2,1]]) {
    const e=makeEnemy(type,{x:200,y:170},6,true);e.hurtFlash=0.1;e.animT=animT;e.wardenBuffs=['hp','spd'];
    game.curFloor.enemies=[e];metrics.draws=[];const creates=metrics.canvasCreates;renderer.draw(game);
    assert.equal(metrics.canvasCreates,creates+1);
    assert(metrics.draws.some(d=>d.source===SPRITES['en_'+type+frame]&&d.args.length===2));
    assert.equal(metrics.draws.some(d=>d.source===SPRITES['en_'+type+'_hp_spd'+frame]),false);
    renderer.draw(game);assert.equal(metrics.canvasCreates,creates+1);
  }
});

test('Grass strike odds preserve every tier bucket and gear luck shifts rolls without unlocking higher tiers', async () => {
  const {getWeaponStats,rollGrassHits}=await import('../src/content.js?v=39');
  const tables=[[.55,.35,.10,0,0],[.40,.44,.16,0,0],[.24,.46,.23,.07,0],[.12,.42,.30,.16,0],[0,.36,.38,.19,.07],[0,.22,.38,.26,.14]];
  const random=Math.random;
  try {
    for(let level=1;level<=6;level++) {
      const w=getWeaponStats({itemLevels:{grass:level}},'grass');assert.deepEqual(w.strikeOdds,tables[level-1]);
      let lo=0;
      for(let i=0;i<5;i++) {
        const probability=w.strikeOdds[i];
        if(probability>0) {Math.random=()=>lo+probability/2;assert.equal(rollGrassHits(w),i+1);}
        lo+=probability;
      }
      Math.random=()=>.99999;assert.equal(rollGrassHits(w,10),level<3?3:level<5?4:5);
    }
    Math.random=()=>.50;assert.equal(rollGrassHits({}),1);assert.equal(rollGrassHits({},.12),2);
    assert.equal(rollGrassHits({},-1),1);
    Math.random=()=>.95;assert.equal(rollGrassHits({strikeOdds:[.1,.1,0,0,0]}),2);
    const {player,game,combat}=meleeFixture('grass');player.headgear='hat';player.itemLevels={hat:6};player.buff={id:'luck'};
    Math.random=()=>.8;combat.attack();assert.equal(game.vines[0].hitsLeft,3);
  } finally {Math.random=random;}
});

test('five-hit Grass chains emit each milestone, use short coils and retain Berserk damage', () => {
  const random=Math.random;
  try {
    const {player,enemy,game}=meleeFixture('grass');player.itemLevels={grass:6};player.buff={id:'berserk'};
    enemy.x=player.x+40;const labels=[];
    const combat=createCombat(game,{floatText(x,y,text,color){labels.push([text,color]);}});
    Math.random=()=>.99;combat.attack();assert.equal(game.vines[0].dmg,7*2);
    let coils=0;
    for(let i=0;i<180&&game.vines.length;i++) {
      combat.updateVines(1/60);
      if(game.vines[0]?.coilT===.04)coils++;
    }
    assert.equal(game.vines.length,0);assert(coils>=4);
    assert(Math.abs(enemy.hp-(200-[14,11.2,9.5,8.1,7].reduce((a,b)=>a+b,0)))<1e-8);
    for(const entry of [['DOUBLE PIERCE!','#b9ff78'],['TRIPLE PIERCE!','#ffd84d'],['QUAD PIERCE!','#ff9c52'],['PENTA PIERCE!','#ffffff']])assert(labels.some(l=>l[0]===entry[0]&&l[1]===entry[1]));
  } finally {Math.random=random;}
});

test('flying enemies cannot trigger mines but remain vulnerable to a grounded-triggered blast', () => {
  for(const type of ['dynamiter','wraith','vampire','bat','thief','glTickDrone','zombie','skeleton','knight']) {
    const {player,enemy,game,combat}=meleeFixture('sword',type);player.x=100;player.y=100;
    game.mines=[{x:enemy.x,y:enemy.y,r:12,blastR:44,armT:0,life:28,kind:'mine',ownerName:'Tick-Drone'}];
    const flying=['dynamiter','wraith','vampire','bat','thief','glTickDrone'].includes(type);
    combat.updateMines(1/60);assert.equal(game.mines.length,flying?1:0,type);
    if(flying) {
      const grounded=makeEnemy('zombie',{x:enemy.x+2,y:enemy.y},1);game.curFloor.enemies.push(grounded);
      combat.updateMines(1/60);assert.equal(game.mines.length,0);assert.equal(enemy.hp,190);
    }
  }
});

test('Tick-Drone speed, faster Arbalist bolts and fifteen-second Moonshine apply in gameplay', async () => {
  const {ENEMY_TYPES,MAGIC_BONUSES}=await import('../src/content.js?v=39');
  assert.equal(ENEMY_TYPES.dynamiter.spd,136);assert.equal(ENEMY_TYPES.dynamiter.name,'Tick-Drone');
  assert.equal(makeEnemy('dynamiter',{x:100,y:100},6).spd,136*1.075);
  const {enemy,game,combat}=meleeFixture('sword','crossbowman');enemy.state='aiming';enemy.stateT=0;
  enemy.telegraphX=game.player.x;enemy.telegraphY=game.player.y;combat.updateEnemies(1/60);
  const bolt=game.projectiles.find(s=>s.kind==='bolt');assert(bolt);assert(Math.abs(Math.hypot(bolt.vx,bolt.vy)-371)<1e-8);
  const drunk=MAGIC_BONUSES.find(b=>b.id==='drunk');assert.equal(drunk.dur,15);assert(drunk.desc.includes('15 seconds'));
  const {gameFixture}=await import('./game-fixture.mjs');const host=await gameFixture();host.applyMagicBonus('drunk');
  assert.equal(host.game.player.buff.timer,15);host.updatePlayer(1);assert.equal(host.game.player.buff.timer,14);
});

test('Owlseye thermal frames cache without pixel scans and align exactly with animated actors under shake', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,renderer,metrics,elements}=await gameFixture();game.mode='play';game.curFloor.pickups=[];
  game.player.buff={id:'nightvision'};game.camX=200.7;game.camY=175.3;game.shake=8;
  metrics.captureTransforms=true;metrics.captureFills=true;
  const mainId=elements.get('gameCanvas').getContext('2d').contextId;
  const types=['bat','vampire','thief','dynamiter','lich'];
  game.curFloor.enemies=types.map((type,i)=>{const e=makeEnemy(type,{x:190.8+i*12,y:170.6+i*4},6);e.hurtFlash=0;e.facing=i%2?-1:1;e.state='flee';return e;});
  const reads=metrics.imageReads,creates=metrics.canvasCreates;
  for(const time of [0,.15,0,.15]) {
    game.time=time;for(const e of game.curFloor.enemies)e.animT=time;
    metrics.draws=[];renderer.draw(game);
    const thermal=metrics.draws.filter(d=>d.contextId===mainId&&d.alpha===.62);assert.equal(thermal.length,5);
    for(let i=0;i<types.length;i++) {
      const names=['en_bat'+(Math.floor(time*8)%2),'en_vampire'+(Math.floor(time*3.5)%2?'1':''),'en_thief'+(Math.floor(time*10)%2),'en_dynamiter'+(Math.floor(time*11)%2),'en_lich'];
      const normal=metrics.draws.find(d=>d.contextId===mainId&&d.source===SPRITES[names[i]]);
      assert(normal,names[i]);assert.deepEqual(thermal[i].matrix,normal.matrix);assert.deepEqual(thermal[i].args,normal.args);
    }
  }
  // Five base frames plus the second bat, thief and drone frames, all reused thereafter.
  assert.equal(metrics.canvasCreates,creates+8);assert.equal(metrics.imageReads,reads);
  assert(metrics.fills.some(f=>f.style==='#ff2a3c'&&f.composite==='source-atop'));
  assert(metrics.fills.some(f=>f.style==='#9cf5ad'&&f.composite==='multiply'));
  assert(metrics.fills.some(f=>f.style==='rgba(12, 48, 22, 0.26)'&&f.composite==='screen'));
  game.curFloor.enemies[0].hp=0;metrics.draws=[];renderer.draw(game);
  assert.equal(metrics.draws.filter(d=>d.contextId===mainId&&d.alpha===.62).length,4);
  game.player.buff=null;metrics.draws=[];renderer.draw(game);
  assert.equal(metrics.draws.filter(d=>d.contextId===mainId&&d.alpha===.62).length,0);
});

test('Iron-Claw frames and silvery Skeleton Wardens use the exact palettes with dripping blood only on HP+DMG', async () => {
  const {SPRITES,buildAllSprites}=await import('../src/sprites.js?v=36');const previous=globalThis.document;
  try {
    globalThis.document={createElement(){const c={width:0,height:0,pixels:new Map()};c.getContext=()=>({fillStyle:'',fillRect(x,y){c.pixels.set(x+','+y,this.fillStyle);}});return c;}};
    buildAllSprites();const px=(id,x,y)=>SPRITES[id].pixels.get(x+','+y);
    assert.deepEqual([...SPRITES.en_knight.pixels],[...SPRITES.en_knight0.pixels]);
    const knightPal=new Set(['#0e0b14','#363d4d','#6b778c','#bac6db','#bf8a39','#6e4918','#d92b40','#ff99a8']);
    for(const frame of [0,1])assert([...SPRITES['en_knight'+frame].pixels.values()].every(col=>knightPal.has(col)));
    assert.notDeepEqual([...SPRITES.en_knight0.pixels],[...SPRITES.en_knight1.pixels]);
    assert.equal(px('en_knight0',1,7),'#bac6db');assert.equal(px('en_knight1',3,7),'#bac6db');
    for(const key of ['hp_dmg','hp_spd','dmg_spd']) {
      assert.equal(SPRITES['en_knight_'+key],undefined);
      const id='en_skeleton_'+key;const colors=new Set(SPRITES[id].pixels.values());
      assert([...colors].every(col=>['#0e0d17','#bac6d9','#f01e34','#9e1124'].includes(col)));
      assert.equal(px(id,6,3),'#f01e34');assert.equal(px(id,9,3),'#f01e34');
      assert.equal(colors.has('#9e1124'),key==='hp_dmg');
    }
    assert.equal(px('en_skeleton_hp_dmg',7,8),'#9e1124');
    assert.equal(px('en_skeleton_hp_spd',7,8),'#bac6d9');
    assert.equal(px('en_skeleton',7,3),'#e6e1d3');
  } finally {globalThis.document=previous;if(previous)buildAllSprites();}
});

test('Knight grip frames bypass all Warden recolors and match thermal frames, while Skeletons use pre-baked pairs', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,renderer,metrics,elements}=await gameFixture();metrics.captureTransforms=true;
  const mainId=elements.get('gameCanvas').getContext('2d').contextId;game.mode='play';
  for(const boss of [false,true])for(const buffs of [['hp','dmg'],['hp','spd'],['dmg','spd']]) {
    const e=makeEnemy('knight',{x:200.8,y:170.4},6,true,false,boss);e.wardenBuffs=buffs;e.hurtFlash=0;
    game.curFloor.enemies=[e];game.player.buff=null;const reads=metrics.imageReads,creates=metrics.canvasCreates;
    for(const grabbing of [false,true]) {
      e.grabbing=grabbing;metrics.draws=[];renderer.draw(game);
      assert(metrics.draws.some(d=>d.source===SPRITES['en_knight'+Number(grabbing)]&&d.contextId===mainId));
      assert.equal(metrics.draws.filter(d=>d.source===SPRITES.gear_crown).length,boss?1:0);
    }
    assert.equal(metrics.imageReads,reads);assert.equal(metrics.canvasCreates,creates);
    game.player.buff={id:'nightvision'};game.shake=5;
    for(const grabbing of [false,true]) {
      e.grabbing=grabbing;metrics.draws=[];renderer.draw(game);
      const normal=metrics.draws.find(d=>d.source===SPRITES['en_knight'+Number(grabbing)]&&d.contextId===mainId);
      const thermal=metrics.draws.find(d=>d.alpha===.62&&d.contextId===mainId);
      assert.deepEqual(normal.matrix,thermal.matrix);assert.deepEqual(normal.args,thermal.args);
    }
    game.player.buff=null;e.type='skeleton';e.sprite='en_skeleton';metrics.draws=[];
    const before=metrics.imageReads;renderer.draw(game);
    assert(metrics.draws.some(d=>d.source===SPRITES['en_skeleton_'+buffs.join('_')]));assert.equal(metrics.imageReads,before);
  }
});

test('five eerie Archivist requests show real quest values without floor numbers and stay stable during each visit', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {TAVERN_NPC_LINES,BARKEEP_RUMORS}=await import('../src/content.js?v=39');
  assert.equal(TAVERN_NPC_LINES.length,5);const samples=new Set(TAVERN_NPC_LINES.map(line=>line('Book of Bizarre Glaciers','3999 coins')));assert.equal(samples.size,5);
  assert(BARKEEP_RUMORS.every(line=>!(/Floor\s*-?\d/i.test(line))));
  const {game,startNewRun,enterFloor,interact,elements,update}=await gameFixture();startNewRun();
  game.gravelordRun=false;const q=game.scrollQuest;q.itemName='Book of Bizarre Glaciers';q.reward=3999;
  for(let i=0;i<5;i++) {
    game.tavernSpeechIdx=i;game.player.x=game.curFloor.scholar.x;game.player.y=game.curFloor.scholar.y;game.time=game.nextInteraction;
    interact();const speech=elements.get('toastDesc').textContent;
    assert(speech.includes(q.itemName));assert(speech.includes('3999 coins'));assert(!/undefined|Floor\s*-?\d/i.test(speech));
    assert.equal(speech,'"'+TAVERN_NPC_LINES[i](q.itemName,'3999 coins')+'"');
    update(1/60);assert.equal(game.tavernSpeechIdx,i);game.time=game.nextInteraction;interact();assert.equal(elements.get('toastDesc').textContent,speech);
  }
  enterFloor(1,false);const random=Math.random;
  try {Math.random=()=>.01;enterFloor(0,true);assert.equal(game.tavernSpeechIdx,0);Math.random=()=>.99;enterFloor(1,false);enterFloor(0,true);assert.equal(game.tavernSpeechIdx,4);}
  finally {Math.random=random;}
});

test('pausing freezes every simulation timer, grapple, mine, projectile and effect, with no rendering or input leakage', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();const {game,startNewRun,update,frame,input,combat,elements,browser,metrics}=h;
  startNewRun();const p=game.player;const knight=makeEnemy('knight',{x:p.x+15,y:p.y},3);knight.grabbing=true;p.grabbedBy=knight;
  game.curFloor.enemies=[knight];p.buff={id:'luck',timer:60,dur:60};p.freezeTimer=.5;p.glitchTimer=2.2;p.poisonTimer=4;
  game.mines=[{x:p.x,y:p.y,r:12,blastR:44,armT:0,life:28}];game.projectiles=[{from:'enemy',x:p.x,y:p.y,vx:100,vy:0,life:2}];
  game.curFloor.iceTimers=new Float32Array(game.curFloor.w*game.curFloor.h).fill(10);game.curFloor.hasIce=true;
  game.particles=[{x:1,y:1,life:1,maxLife:1}];game.hitStop=.1;
  browser.dispatch('keydown',{code:'KeyW'});elements.get('btnAttack').dispatch('pointerdown',{pointerId:10});
  elements.get('joystickZone').dispatch('pointerdown',{pointerId:20,clientX:80,clientY:50});
  assert(input.attacking());assert.notDeepEqual(input.movement(),{x:0,y:0});
  const pauseEvent=elements.get('btn-pause').dispatch('pointerdown',{pointerId:30,isPrimary:false});
  assert(pauseEvent.defaultPrevented&&pauseEvent.propagationStopped);assert(game.paused);
  assert.equal(input.attacking(),false);assert.deepEqual(input.movement(),{x:0,y:0});
  assert.equal(elements.get('joystickKnob').style.transform,'');assert.equal(elements.get('btnAttack').hasPointerCapture(10),false);
  assert.equal(elements.get('joystickZone').hasPointerCapture(20),false);assert.equal(elements.get('btn-pause').getAttribute('aria-pressed'),'true');
  assert.equal(elements.get('pause-overlay').classList.contains('hidden'),false);
  const snapshot=()=>JSON.stringify([game.time,p,knight,game.mines,game.projectiles,game.particles,[...game.curFloor.iceTimers],game.toastTimer,game.hitStop]);
  const before=snapshot(),draws=metrics.draws.length;
  for(let i=0;i<10;i++){update(60);frame(3600000+i*1000);}
  combat.attack();combat.dash({x:1,y:0});browser.dispatch('keydown',{code:'KeyW'});browser.dispatch('keydown',{code:'KeyJ'});
  assert.equal(snapshot(),before);assert.equal(metrics.draws.length,draws);assert.equal(input.attacking(),false);assert.deepEqual(input.movement(),{x:0,y:0});
  elements.get('btn-resume').dispatch('click');assert.equal(game.paused,false);assert.equal(elements.get('pause-overlay').classList.contains('hidden'),true);
  assert.equal(elements.get('btn-pause').getAttribute('aria-pressed'),'false');assert.deepEqual(input.movement(),{x:0,y:0});
  // Resume clock starts now, not at the last timestamp hours earlier.
  const now=performance.now();game.hitStop=0;game.projectiles=[];game.mines=[];game.particles=[];p.grabbedBy=null;game.curFloor.enemies=[];
  const time=game.time;frame(now+17);assert(game.time-time<=2/60);assert(game.time>=time);
});

test('pause shortcuts, touch controls and auto-pause work on repeat and visibility changes without accidental resume actions', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {game,startNewRun,browser,dom,elements,input,finishRun}=await gameFixture();
  game.togglePause();assert.equal(game.paused,false);assert.equal(game.mode,'title');
  startNewRun();assert.equal(elements.get('btn-pause').classList.contains('hidden'),false);
  for(const resumeKey of ['KeyP','Escape','Enter','Space']) {
    browser.dispatch('keydown',{code:'KeyP'});assert(game.paused);
    browser.dispatch('keydown',{code:'KeyP',repeat:true});assert(game.paused);
    const before=game.slashes.length;browser.dispatch('keydown',{code:resumeKey});assert.equal(game.paused,false);
    assert.equal(game.slashes.length,before);assert.equal(input.attacking(),false);
  }
  browser.dispatch('keydown',{code:'Escape'});assert(game.paused);elements.get('btn-resume').dispatch('click');assert.equal(game.paused,false);
  elements.get('btn-pause').dispatch('pointerdown',{pointerId:1});elements.get('btn-pause').dispatch('click',{detail:1});assert(game.paused);
  elements.get('btn-resume').dispatch('click');elements.get('btn-pause').dispatch('click',{detail:0});assert(game.paused);game.setPaused(false);
  dom.hidden=true;dom.dispatch('visibilitychange');assert(game.paused);game.setPaused(false);assert(game.paused);
  dom.hidden=false;dom.dispatch('visibilitychange');assert(game.paused);browser.dispatch('keydown',{code:'Space'});assert.equal(game.paused,false);
  browser.dispatch('blur');assert(game.paused);game.setPaused(false);finishRun(false,'test');assert.equal(game.paused,false);
  assert.equal(elements.get('btn-pause').classList.contains('hidden'),true);assert.equal(elements.get('pause-overlay').classList.contains('hidden'),true);
  game.togglePause();assert.equal(game.paused,false);startNewRun();assert.equal(game.paused,false);
});

test('game and input modules import safely in a DOM-free Node process', async () => {
  const {execFileSync}=await import('node:child_process');
  const result=execFileSync(process.execPath,['--input-type=module','-e',"await import('./src/game.js?v=160'); const {bindInputs}=await import('./src/input.js?v=90'); const {createRenderer}=await import('./src/render.js?v=109'); createRenderer(null).draw({}); const i=bindInputs({}); i.reset(); if(i.attacking() || i.movement().x || i.movement().y)process.exit(1);"],{cwd:new URL('..',import.meta.url),encoding:'utf8'});
  assert.equal(result,'');
});

test('Grass allows three active vines below Legendary and four at Legendary, evicting retracting vines first', () => {
  for(const level of [1,5,6]) {
    const {player,game,combat}=meleeFixture('grass');game.curFloor.enemies=[];player.itemLevels={grass:level};
    const cap=level===6?4:3;
    const launch=()=>{player.atkCd=game.hitStop=0;combat.attack();};
    for(let i=0;i<cap;i++)launch();assert.equal(game.vines.length,cap);
    const originals=[...game.vines];originals[1].phase='retract';launch();
    assert.equal(game.vines.length,cap);assert(game.vines.includes(originals[0]));assert(!game.vines.includes(originals[1]));
    const oldest=game.vines[0];for(const v of game.vines)v.phase='extend';launch();
    assert.equal(game.vines.length,cap);assert(!game.vines.includes(oldest));
    game.vines.push(...originals);launch();assert.equal(game.vines.length,cap);
    assert(game.vines.every(v=>v.life===2.2));
  }
});

test('vine trails store points at least seven pixels apart and stay within 28 points without losing the player anchor', () => {
  const {player,game,combat}=meleeFixture('grass');player.x=60;player.y=60;game.curFloor.enemies=[];
  combat.attack();const v=game.vines[0];v.waypoints=[{x:420,y:60}];v.speed=60;v.life=100;
  let capped=false;
  for(let i=0;i<330;i++) {
    combat.updateVines(1/60);assert.equal(game.vines[0],v);assert(v.points.length<=28);
    assert.deepEqual(v.points[0],{x:player.x,y:player.y});
    for(let j=1;j<v.points.length;j++) {
      const dx=v.points[j].x-v.points[j-1].x,dy=v.points[j].y-v.points[j-1].y;
      assert(dx*dx+dy*dy>=49);
    }
    if(v.points.length===28)capped=true;
  }
  assert(capped);assert(v.points[1].x>68);assert.equal(v.phase,'extend');
  const count=v.points.length;v.waypoints=[{x:v.tipX+3,y:v.tipY}];
  // Put the last stored point at the current tip to exercise a short final waypoint.
  v.points[v.points.length-1]={x:v.tipX,y:v.tipY};combat.updateVines(1/60);assert.equal(v.points.length,count);
});

test('Grass hit particles use five leaves and follow-up strikes taper without the old three-hit damage bonus', () => {
  const random=Math.random;
  try {
    const {player,enemy,game}=meleeFixture('grass');player.itemLevels={grass:6};enemy.x=player.x+40;
    const bursts=[];const combat=createCombat(game,{particles(x,y,color,count){bursts.push({color,count});}});
    Math.random=()=>.99;combat.attack();assert.equal(game.vines[0].dmg,7);
    const damages=[];let hp=enemy.hp;
    for(let frame=0;frame<180&&game.vines.length;frame++) {
      combat.updateVines(1/60);
      if(enemy.hp!==hp){damages.push(Math.round((hp-enemy.hp)*10)/10);hp=enemy.hp;}
    }
    assert.deepEqual(damages,[7,5.6,4.8,4.1,3.5]);
    const leaves=bursts.filter(b=>b.color==='#5ee663');assert.equal(leaves.length,6);assert(leaves.every(b=>b.count===5));
  } finally {Math.random=random;}
});

test('crowded combat never exceeds 140 particles or 28 floating labels and retains the newest text', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {game,spawnParticles,floatText}=await gameFixture();
  for(let i=0;i<1000;i++){spawnParticles(100,100,'#5ee663',5,85);floatText(100,100,'hit '+i,'#ffffff');}
  assert.equal(game.particles.length,140);assert.equal(game.floatingTexts.length,28);
  assert.equal(game.floatingTexts[0].text,'hit 972');assert.equal(game.floatingTexts.at(-1).text,'hit 999');
});

test('lighting reuses one white glow stamp on a half-CSS-resolution buffer, supports native Retina DPR and restores crisp sprite sampling', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');
  for(const dpr of [1,1.25,2,3]) {
    const {game,renderer,metrics,elements}=await gameFixture({width:401,height:653,devicePixelRatio:dpr});
    const canvas=elements.get('gameCanvas');assert.equal(canvas.width,Math.round(401*dpr));assert.equal(canvas.height,Math.round(653*dpr));
    const gradient=metrics.gradients[0];assert.deepEqual(gradient.args,[64,64,0,64,64,64]);
    assert.deepEqual(gradient.stops,[[0,'rgba(255, 255, 255, 1)'],[.45,'rgba(255, 255, 255, 0.45)'],[1,'rgba(255, 255, 255, 0)']]);
    const creates=metrics.canvasCreates,gradients=metrics.gradients.length;metrics.draws=[];
    for(let i=0;i<60;i++){game.time=i/60;renderer.draw(game);}
    assert.equal(metrics.canvasCreates,creates);assert.equal(metrics.gradients.length,gradients);
    const mainId=canvas.getContext('2d').contextId;
    const lightDraw=metrics.draws.find(d=>d.contextId===mainId&&d.source.width===201&&d.source.height===327);
    assert(lightDraw);assert.equal(lightDraw.smoothing,true);assert.equal(canvas.getContext('2d').imageSmoothingEnabled,false);
    assert.deepEqual(lightDraw.args,[0,0,401,653]);
    const stamps=metrics.draws.filter(d=>d.source.width===128&&d.source.height===128);
    assert(stamps.length>0);assert(stamps.every(d=>d.source===stamps[0].source));
  }
});

test('Grass rendering uses only two bevel-joined strokes per vine without gradients or blur', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {game,renderer,metrics}=await gameFixture();
  game.curFloor.enemies=[];game.vines=[false,true].map(critical=>({points:[{x:200,y:170},{x:220,y:170},{x:240,y:180}],tipX:250,tipY:180,critical}));
  metrics.captureStrokes=true;const gradients=metrics.gradients.length,creates=metrics.canvasCreates;renderer.draw(game);
  const strokes=metrics.strokes.filter(s=>['rgba(72, 230, 96, 0.28)','#d6ff9e','#6dff72'].includes(s.style));
  assert.equal(strokes.length,4);assert(strokes.every(s=>s.join==='bevel'));assert.deepEqual(strokes.map(s=>s.width),[6,2.4,6,2.4]);
  assert.equal(metrics.gradients.length,gradients);assert.equal(metrics.canvasCreates,creates);
  const {readFile}=await import('node:fs/promises');const source=await readFile(new URL('../src/render.js?v=109',import.meta.url),'utf8');assert.equal(source.includes('shadowBlur'),false);
});

test('Gravelord enemies have exact unscaled encounter stats and never enter random floor pools', async () => {
  const {ENEMY_TYPES}=await import('../src/content.js?v=39');const {pickEnemyTypeForDepth}=await import('../src/world.js?v=98');
  assert.equal(ENEMY_TYPES.gravelord.hp,Math.round(ENEMY_TYPES.lich.hp*15));assert.equal(ENEMY_TYPES.glArbalist.hp,ENEMY_TYPES.crossbowman.hp*2);
  assert.equal(ENEMY_TYPES.glArbalist.spd,Math.round(ENEMY_TYPES.crossbowman.spd*1.5));assert.equal(ENEMY_TYPES.glSludge.hp,ENEMY_TYPES.sludge.hp*2);
  assert.equal(ENEMY_TYPES.glSludge.spd,Math.round(ENEMY_TYPES.sludge.spd*1.5));assert.equal(ENEMY_TYPES.glTickDrone.hp,ENEMY_TYPES.dynamiter.hp*2);assert.equal(ENEMY_TYPES.glTickDrone.spd,170);
  const types=['gravelord','glArbalist','glSludge','glTickDrone'];
  for(const type of types)for(const depth of [2,6,9,120]) {
    assert(ENEMY_TYPES[type].specialOnly);const e=makeEnemy(type,{x:200,y:200},depth,true,false,true);
    assert.equal(e.hp,ENEMY_TYPES[type].hp);assert.equal(e.spd,ENEMY_TYPES[type].spd);assert.equal(e.wardenBuffs,null);assert.equal(e.isInitial,false);assert.equal(e.isFloorBoss,false);
  }
  for(const depth of [1,2,6,9,10,120])for(let i=0;i<100;i++)assert(!types.includes(pickEnemyTypeForDepth(depth)));
  for(let depth=1;depth<=10;depth++)assert(generateDungeonFloor(depth).enemies.every(e=>!types.includes(e.type)));
});

test('new runs roll a strict one-in-four Gravelord flag, playable shrine depth and fresh Snail consumption state', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {game,startNewRun}=await gameFixture();const random=Math.random;
  try {
    for(const [roll,flag,floorRoll,floor] of [[.24999,true,0,2],[.25,false,.99999,9],[.9,false,.5,6]]) {
      game.mode='gameover';game.gravelordAwakened=game.gravelordDefeated=game.snailConsumed=true;
      const seq=[roll,floorRoll];Math.random=()=>seq.length?seq.shift():.5;startNewRun();
      assert.equal(game.gravelordRun,flag);assert.equal(game.gravelordFloor,floor);assert.equal(game.gravelordAwakened,false);assert.equal(game.gravelordDefeated,false);assert.equal(game.snailConsumed,false);
    }
  } finally {Math.random=random;}
});

test('the secret shrine appears only on its selected floor in a clear reachable room, away from loot, props and stairs', async () => {
  const {getNavigation,tileIndex}=await import('../src/world.js?v=98');
  for(let i=0;i<80;i++) {
    const depth=2+i%8,f=generateDungeonFloor(depth,null,null,null,depth),shrine=f.gravelordShrine;assert(shrine);
    assert.equal(shrine.state,'idle');assert.equal(shrine.animT,0);assert.equal(collidesWorld(f,shrine.x,shrine.y,9),false);
    assert(getNavigation(f,f.spawnUp).cost[tileIndex(f,shrine)]>=0);
    assert([...f.props,...f.pickups].every(o=>Math.hypot(o.x-shrine.x,o.y-shrine.y)>=24));
    const room=f.rooms.find(r=>shrine.x/24>r.x&&shrine.x/24<r.x+r.w&&shrine.y/24>r.y&&shrine.y/24<r.y+r.h);assert(room);
    assert(Array.isArray(f.blightTiles));assert(Array.isArray(f.treasureFountains));
  }
  assert.equal(generateDungeonFloor(2).gravelordShrine,undefined);assert.equal(generateDungeonFloor(10,null,null,null,10).gravelordShrine,undefined);
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.game.mode='play';h.game.gravelordRun=true;h.game.gravelordFloor=3;
  h.enterFloor(2,false);assert.equal(h.game.curFloor.gravelordShrine,undefined);h.enterFloor(3,false);assert(h.game.curFloor.gravelordShrine);
});

test('every Archivist dialogue appends the exact snaily tell only on a Gravelord run', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {game,startNewRun,interact,elements}=await gameFixture();startNewRun();
  game.player.x=game.curFloor.scholar.x;game.player.y=game.curFloor.scholar.y;game.time=game.nextInteraction;
  for(const flag of [false,true])for(const state of ['request','found','delivered']) {
    game.gravelordRun=flag;game.scrollQuest.found=state!=='request';game.scrollQuest.delivered=state==='delivered';interact();
    const text=elements.get('toastDesc').textContent;assert.equal(text.endsWith("\nHmm, I'm feelin' snaily today..."),flag);
    assert.equal((text.match(/feelin' snaily/g)||[]).length,flag?1:0);
  }
});

test('shrine USE confirmation pauses safely, cancellation preserves the Snail, and acceptance consumes it exactly once', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {hasCollectedSnail,consumeSnailForShrine}=await import('../src/content.js?v=39');
  const {game,startNewRun,enterFloor,findInteraction,interact,update,elements,browser,combat}=await gameFixture();startNewRun();game.gravelordRun=true;game.gravelordFloor=2;enterFloor(2,false);
  const f=game.curFloor,s=f.gravelordShrine;game.player.x=s.x;game.player.y=s.y;game.time=game.nextInteraction;f.enemies=[];f.pickups=[];
  assert.notEqual(findInteraction()?.type,'gravelordShrine');game.snailFound=true;
  assert(hasCollectedSnail(game));assert.equal(findInteraction().type,'gravelordShrine');interact();
  assert(game.paused);assert.equal(elements.get('shrine-confirm').classList.contains('hidden'),false);
  const time=game.time;update(10);assert.equal(game.time,time);assert.equal(s.state,'idle');
  elements.get('btn-shrine-cancel').dispatch('click');assert.equal(game.paused,false);assert(hasCollectedSnail(game));
  interact();browser.dispatch('keydown',{code:'Escape'});assert.equal(game.paused,false);assert(hasCollectedSnail(game));
  interact();browser.dispatch('keydown',{code:'Enter'});assert(game.paused);assert.equal(s.state,'idle');
  elements.get('btn-shrine-accept').dispatch('click');assert.equal(game.paused,false);assert.equal(s.state,'awakening');assert.equal(s.animT,0);
  assert(game.snailFound);assert(game.snailConsumed);assert(game.gravelordAwakened);assert.equal(hasCollectedSnail(game),false);assert.equal(consumeSnailForShrine(game),false);
  combat.updateGravelord(.79);assert.equal(s.state,'awakening');assert.equal(f.enemies.length,0);
  combat.updateGravelord(1.01);assert.equal(s.state,'done');assert.equal(f.enemies.filter(e=>e.type==='gravelord').length,1);
  assert.deepEqual(new Set(f.enemies.filter(e=>e.type!=='gravelord').map(e=>e.type)),new Set(['glArbalist','glSludge','glTickDrone']));
  assert(f.blightTiles.length>=4&&f.blightTiles.length<=6);assert(f.blightTiles.every(t=>isWalkableTile(f,t.tx,t.ty)));
  for(const e of f.enemies) {
    assertSpawnClear(e, game.player);
    assert.equal(collidesWorld(f,e.x,e.y,9),false);
  }
  combat.updateGravelord(2);assert.equal(f.enemies.filter(e=>e.type==='gravelord').length,1);
  enterFloor(0,true);enterFloor(2,false);assert.equal(game.curFloor,f);assert.equal(s.state,'done');
});

test('Gravelord summons two, then three below 35%, caps at eight, and retains ninety percent knockback resistance', () => {
  const {player,game,combat}=meleeFixture('sword');const f=game.curFloor;player.x=100;player.y=100;
  const boss=makeEnemy('gravelord',{x:250,y:250},9);boss.state='chase';f.enemies=[boss];
  const x=boss.x;combat.damageEnemy(boss,1,100,0);assert(Math.abs(boss.x-x-.6)<1e-8);
  boss.poisonCd=boss.summonCd=0;combat.updateEnemies(1/60);
  assert(f.blightTiles.length>=4&&f.blightTiles.length<=6);assert(f.blightTiles.every(t=>t.life===8.5&&isWalkableTile(f,t.tx,t.ty)));
  assert.equal(boss.poisonCd,2);assert.equal(f.enemies.length,3);assert.equal(boss.summonCd,4);
  for(const e of f.enemies.filter(e=>e!==boss))assert(Math.hypot(e.x-boss.x,e.y-boss.y)>=55&&Math.hypot(e.x-boss.x,e.y-boss.y)<=105);
  boss.hp=boss.maxHp*.49;boss.summonCd=0;combat.updateEnemies(1/60);assert.equal(boss.summonCd,2.8);assert.equal(f.enemies.length,5);
  boss.hp=boss.maxHp*.34;boss.summonCd=0;combat.updateEnemies(1/60);assert.equal(f.enemies.length,8);
  for(let i=0;i<12;i++){boss.poisonCd=boss.summonCd=0;combat.updateEnemies(1/60);}
  assert.equal(f.enemies.filter(e=>e.hp>0&&e.type!=='gravelord').length,8);assert(f.blightTiles.length<=36);
  const arbalist=f.enemies.find(e=>e.type==='glArbalist')||makeEnemy('glArbalist',{x:250,y:250},9);
  f.enemies=[arbalist];arbalist.state='aiming';arbalist.stateT=0;arbalist.telegraphX=player.x;arbalist.telegraphY=player.y;
  combat.updateEnemies(1/60);const bolt=game.projectiles.find(s=>s.kind==='bolt');assert(bolt);assert.equal(bolt.color,'#b8ffd0');assert(Math.abs(Math.hypot(bolt.vx,bolt.vy)-371)<1e-8);
});

test('blight rejects every non-floor tile, refreshes duplicates, caps temporary tiles, and preserves permanent clusters', () => {
  const {game}=meleeFixture('sword'),f=game.curFloor;
  for(const type of [T.WALL,T.PILLAR,T.BAR,T.FIRE,T.DOWN,T.UP,T.BOARD,undefined]) {
    f.grid[2][2]=type;assert.equal(addBlightTile(f,2,2),undefined);
  }
  for(const [tx,ty] of [[-1,2],[2,-1],[f.w,2],[2,f.h],[1.5,2]])assert.equal(addBlightTile(f,tx,ty),undefined);
  assert.equal(f.blightTiles,undefined);
  f.grid[2][2]=T.FLOOR;const tile=addBlightTile(f,2,2,4);assert(tile);
  assert.equal(addBlightTile(f,2,2,8.5),tile);assert.equal(tile.life,8.5);assert.equal(f.blightTiles.length,1);
  addBlightTile(f,2,2,2,true);assert(tile.permanent);assert.equal(tile.life,8.5);
  const oldest=addBlightTile(f,3,2);
  for(let y=3;y<7;y++)for(let x=1;x<18;x++)addBlightTile(f,x,y);
  assert.equal(f.blightTiles.filter(t=>!t.permanent).length,36);
  assert(!f.blightTiles.includes(oldest));assert(f.blightTiles.includes(tile));assert.equal(f.blightLookup.size,37);
  assert.equal(new Set(f.blightTiles.map(t=>t.tx+','+t.ty)).size,37);
  const before=f.blightTiles.length;stampBlightCluster(f,10,10,5);
  assert(f.blightTiles.length<=before);assert(f.blightTiles.every(t=>isWalkableTile(f,t.tx,t.ty)));
});

test('blight expires, ticks once per occupied tile and respects pause, walls, phase, Hazmat and normal invulnerability', () => {
  const {player:p,game,combat}=meleeFixture('sword');const f=game.curFloor;f.enemies=[];p.invuln=0;
  const tx=Math.floor(p.x/24),ty=Math.floor(p.y/24);
  const tile=addBlightTile(f,tx,ty);addBlightTile(f,tx,ty);
  combat.updateBlightTiles(.01);assert.equal(p.hp,7);assert.equal(p.poisonGroundT,.85);assert.equal(f.blightTiles.length,1);
  p.invuln=0;combat.updateBlightTiles(.84);assert.equal(p.hp,7);combat.updateBlightTiles(.02);assert.equal(p.hp,6);
  game.paused=true;const life=tile.life;combat.updateBlightTiles(3);assert.equal(tile.life,life);game.paused=false;
  for(const protectedBy of ['invuln','phase','hazmat']) {
    p.poisonGroundT=0;p.invuln=protectedBy==='invuln'?10:0;p.buff=protectedBy==='phase'?{id:'phase'}:null;p.shoes=protectedBy==='hazmat'?'hazmat':null;
    combat.updateBlightTiles(.01);assert.equal(p.hp,6);
  }
  p.shoes=null;p.buff=null;p.invuln=0;p.x+=24;f.grid[ty][tx+1]=T.WALL;
  assert.equal(addBlightTile(f,tx+1,ty),undefined);combat.updateBlightTiles(.01);assert.equal(p.hp,6);
  combat.updateBlightTiles(9);assert.equal(f.blightTiles.length,0);assert.equal(f.blightLookup.size,0);
  delete f.blightTiles;delete f.blightLookup;assert.doesNotThrow(()=>combat.updateBlightTiles(1));
  delete f.treasureFountains;assert.doesNotThrow(()=>combat.updateGravelord(1));
});

test('Gravelord death crumbles only its minions and pays a wall-safe 6800–7300g fountain over 1.4 seconds exactly once', () => {
  const random=Math.random;
  try {
    for(const roll of [.01,.5,.99]) {
      const {enemy:normal,game,combat}=meleeFixture('sword');const f=game.curFloor;
      const boss=makeEnemy('gravelord',{x:39,y:39},9);f.enemies.push(boss,...['glArbalist','glSludge','glTickDrone'].map(t=>makeEnemy(t,{x:100,y:100},9)));
      const blight=addBlightTile(f,4,4);const permanent=addBlightTile(f,5,4,8.5,true);
      boss.laser={phase:'fire'};Math.random=()=>roll;
      combat.damageEnemy(boss,999);assert(game.gravelordDefeated);assert.equal(normal.hp,200);assert(f.enemies.filter(e=>e.type.startsWith('gl')).every(e=>e.hp===0));
      assert.equal(boss.laser,null);assert.equal(blight.life,.5);assert.equal(permanent.life,8.5);assert.equal(f.pickups.length,0);assert.equal(f.treasureFountains.length,1);
      combat.updateGravelord(.7);assert(f.pickups.length>=12&&f.pickups.length<27);combat.updateGravelord(.7);assert.equal(f.treasureFountains.length,0);
      const diamonds=f.pickups.filter(p=>p.kind==='diamond'),coins=f.pickups.filter(p=>p.kind==='coin');
      assert(diamonds.length===12||diamonds.length===13);assert.equal(coins.length,14);assert(diamonds.every(p=>p.val===500&&p.sprite==='item_diamond'));assert(coins.every(p=>p.val>=50&&p.val<=75));
      const total=f.pickups.reduce((sum,p)=>sum+p.val,0);assert(total>=6800&&total<=7300,total);
      for(const p of f.pickups){assert.equal(collidesWorld(f,p.x,p.y,4),false);assert.equal(p.arcT,0);assert.equal(p.arcDuration,.5);}
      assert.equal(combat.damageEnemy(boss,999),false);combat.updateGravelord(2);assert.equal(f.pickups.length,diamonds.length+coins.length);
    }
  } finally {Math.random=random;}
});

test('boss Diamonds award exactly 500g even with gold buffs and use the crystalline pickup feedback', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {game,updatePickups}=await gameFixture();game.mode='play';const p=game.player;
  p.headgear='hat';p.itemLevels.hat=6;p.buff={id:'luck'};
  game.curFloor.pickups=[{kind:'diamond',sprite:'item_diamond',val:500,x:p.x,y:p.y,arcT:0,arcDuration:.5,arcHeight:20}];
  const before=game.coins;updatePickups(1/60);assert.equal(game.coins,before+500);assert.equal(game.curFloor.pickups.length,0);
  assert(game.floatingTexts.some(t=>t.text==='+500g'&&t.color==='#b8f4ff'));assert(game.particles.some(p=>p.color==='#ffffff'));
});

test('Gravelord sprites retain natural shrine and boss dimensions, fixed minion palettes and cached animation rendering', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game,renderer,metrics,elements}=await gameFixture();game.mode='play';metrics.captureLabels=true;metrics.captureTransforms=true;
  for(const state of ['idle','snail','awake']){assert.equal(SPRITES['obj_gl_shrine_'+state].width,16);assert.equal(SPRITES['obj_gl_shrine_'+state].height,18);}
  for(const id of ['en_gravelord','en_gravelord0','en_gravelord1']){assert.equal(SPRITES[id].width,32);assert.equal(SPRITES[id].height,32);}
  assert.equal(SPRITES.item_diamond.height,16);assert.equal(SPRITES.en_gl_arbalist.height,14);assert.equal(SPRITES.en_gl_sludge.height,13);assert.equal(SPRITES.en_gl_tickdrone0.height,14);
  assert.equal(SPRITES.en_thief0.height,16);assert.equal(SPRITES.en_lich.height,16);
  const f=game.curFloor,s=f.gravelordShrine={x:200,y:170,state:'idle',animT:0};game.player.x=game.camX=200;game.player.y=game.camY=170;
  f.pickups=[{kind:'diamond',sprite:'item_diamond',val:500,x:200,y:170}];addBlightTile(f,8,7);
  const boss=makeEnemy('gravelord',{x:220.5,y:180.6},6);boss.hurtFlash=0;boss.animT=0;f.enemies=[boss];
  const reads=metrics.imageReads,creates=metrics.canvasCreates;renderer.draw(game);
  assert(metrics.draws.some(d=>d.source===SPRITES.obj_gl_shrine_idle&&d.args[2]===32&&d.args[3]===36));
  assert(metrics.draws.some(d=>d.source===SPRITES.en_gravelord0&&d.args[2]===64));assert(metrics.draws.some(d=>d.source===SPRITES.item_diamond));
  assert(metrics.labels.some(t=>t.text==='Gravelord Asylum'));assert(metrics.labels.some(t=>t.text==='THE GRAVELORD'));assert(metrics.labels.some(t=>t.text==='585 / 585'));
  s.state='awakening';s.animT=.7;metrics.draws=[];renderer.draw(game);assert(metrics.draws.some(d=>d.source===SPRITES.obj_gl_shrine_snail));
  s.animT=.9;boss.animT=.34;metrics.draws=[];renderer.draw(game);assert(metrics.draws.some(d=>d.source===SPRITES.obj_gl_shrine_awake));assert(metrics.draws.some(d=>d.source===SPRITES.en_gravelord1));
  assert.equal(metrics.imageReads,reads);assert.equal(metrics.canvasCreates,creates);
  game.player.buff={id:'nightvision'};metrics.draws=[];renderer.draw(game);const main=elements.get('gameCanvas').getContext('2d').contextId;
  const ordinary=metrics.draws.find(d=>d.contextId===main&&d.source===SPRITES.en_gravelord1),thermal=metrics.draws.find(d=>d.contextId===main&&d.alpha===.62);
  assert.deepEqual(ordinary.matrix,thermal.matrix);assert.deepEqual(ordinary.args,thermal.args);
  s.state='done';boss.hp=0;metrics.labels=[];metrics.draws=[];renderer.draw(game);assert(!metrics.draws.some(d=>d.source===SPRITES.obj_gl_shrine_awake));assert(!metrics.labels.some(t=>t.text==='THE GRAVELORD'));
});

test('Crown Vault stairs require the actual Legendary collectible Crown, throttle sealed messages and return beside the royal stairs', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {isWearingLegendaryCrown}=await import('../src/content.js?v=39');
  const h=await gameFixture();h.startNewRun();h.enterFloor(10,false);const {game}=h,f=game.curFloor,p=game.player;
  assert(f.crownStairs);assert.equal(collidesWorld(f,f.crownStairs.x,f.crownStairs.y,9),false);assert.equal(f.stairsDownPos,null);
  assert.equal(isWearingLegendaryCrown({crownLevel:5}),false);assert.equal(isWearingLegendaryCrown({crownLevel:6,headgear:'hood'}),true);
  p.crownLevel=5;p.x=f.crownStairs.x;p.y=f.crownStairs.y;game.time=game.nextInteraction;
  assert.equal(h.findInteraction().type,'crownStairs');h.interact();assert.equal(game.curFloor.depth,10);
  const labels=game.floatingTexts.length;h.interact();assert.equal(game.floatingTexts.length,labels);
  game.time+=1.6;h.interact();assert.equal(game.floatingTexts.length,labels+1);
  p.crownLevel=6;h.interact();assert(game.crownVaultUnlocked);assert.equal(game.curFloor.depth,11);
  assert.equal(h.elements.get('toastTitle').textContent,'THE CROWN VAULTS OPEN!');
  h.enterFloor(10,true);assert.equal(game.curFloor,f);assert.equal(p.x,f.crownReturnPos.x);assert.equal(p.y,f.crownReturnPos.y);
  assert(Math.hypot(p.x-f.crownStairs.x,p.y-f.crownStairs.y)>=24);
  h.enterFloor(16,false);assert.equal(game.curFloor,f);
});

test('all five Crown Vault biomes generate reachable exclusive pools, bounded rooms, their hazards and no equipment', async () => {
  const {CROWN_VAULT_FLOORS,ENEMY_TYPES,MAX_BONUS_DEPTH}=await import('../src/content.js?v=39');const {getNavigation,tileIndex}=await import('../src/world.js?v=98');
  assert.equal(MAX_BONUS_DEPTH,15);const random=Math.random;
  try {
    for(let seed=0;seed<25;seed++) {
      let state=seed;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
      for(let depth=11;depth<=15;depth++) {
        const f=generateDungeonFloor(depth),cfg=CROWN_VAULT_FLOORS[depth],nav=getNavigation(f,f.spawnUp);assert.equal(f.vaultConfig,cfg);
        assert(f.pickups.every(p=>!['weapon','gear','shoes','lamp'].includes(p.kind)));
        const pool=cfg.pool.map(id=>id==='arbalist'?'crossbowman':id);assert(f.enemies.every(e=>pool.includes(e.type)));
        for(const pt of [...f.enemies,...f.props,...f.pickups,f.stairsUpPos,f.stairsDownPos].filter(Boolean)){assert.equal(collidesWorld(f,pt.x,pt.y,9),false);assert(nav.cost[tileIndex(f,pt)]>=0);}
        for(const room of f.rooms)assert(f.enemies.filter(e=>e.x/24>=room.x&&e.x/24<room.x+room.w&&e.y/24>=room.y&&e.y/24<room.y+room.h).length<=8);
        for(const e of f.enemies.filter(e=>!e.isInitial)){const base=ENEMY_TYPES[e.type];assert.equal(e.hp,Math.round(base.hp*cfg.hpMult));assert.equal(e.spd,Math.round(base.spd*cfg.spdMult));assert.equal(e.dmg,base.dmg+cfg.dmgBonus);}
        if(depth<15){assert(f.stairsDownPos);assert.equal(f.props.filter(p=>p.crownJewelChance).length,1);}
        if(depth===11){assert(f.vaultMines.length>=4&&f.vaultMines.length<=6);assert(f.vaultMines.every(m=>m.armT===0&&Math.hypot(m.x-f.spawnUp.x,m.y-f.spawnUp.y)>=120));}
        if(depth===12){assert(f.emberVents.length>=6&&f.emberVents.length<=9);assert(f.emberVents.every(v=>v.period===4.2&&Math.hypot(v.x-f.spawnUp.x,v.y-f.spawnUp.y)>=120));}
        if(depth===13){assert(f.blightTiles.length>=3&&f.blightTiles.length<=30);assert(f.blightTiles.every(t=>t.permanent&&isWalkableTile(f,t.tx,t.ty)));assert.equal(f.blightTiles.length,f.blightLookup.size);}
        if(depth===14){const bosses=f.enemies.filter(e=>e.isFloorBoss);assert.equal(bosses.length,2);assert.notEqual(bosses[0].roomIndex,bosses[1].roomIndex);assert(f.pickups.filter(p=>p.kind==='vial').length>=3);}
        if(depth===15){assert.equal(f.stairsDownPos,null);const guards=f.enemies.filter(e=>e.sovereignGuard);assert.equal(guards.length,4);assert.equal(guards.filter(e=>e.type==='lich').length,2);assert(guards.some(e=>e.type==='knight'&&e.isFloorBoss));assert(guards.some(e=>e.type==='voidWarlock'&&e.isInitial));assert(f.props.some(p=>p.sovereignChest&&p.locked));}
      }
    }
  } finally {Math.random=random;}
});

test('vault loot, breakables and all elite drops forbid equipment and reserve at most ten Jewels', async () => {
  const {spawnLootAt}=await import('../src/world.js?v=98');const {canSpawnCrownJewel}=await import('../src/content.js?v=39');const random=Math.random;
  try {
    for(const roll of [0,.049,.12,.249,.35,.5,.99]) {
      Math.random=()=>roll;
      for(let depth=11;depth<=15;depth++) {
        const pickups=[];spawnLootAt(pickups,240,240,depth,{headgear:'hat',itemLevels:{hat:6}},true);assert(pickups.every(p=>!['weapon','gear','shoes','lamp'].includes(p.kind)));
        for(const elite of [false,true]) {
          const {game,player,enemy,combat}=meleeFixture('ghostraffe');game.curFloor.depth=depth;player.crownJewels=9;enemy.isInitial=!elite;enemy.isFloorBoss=elite;
          combat.damageEnemy(enemy,999);assert(game.curFloor.pickups.every(p=>!['weapon','gear','shoes','crown','lamp'].includes(p.kind)));assert(game.curFloor.pickups.filter(p=>p.kind==='crownJewel').length<=1);
          game.curFloor.pickups=[{kind:'crownJewel',x:240,y:240}];assert.equal(canSpawnCrownJewel(game),false);
          enemy.hp=200;combat.damageEnemy(enemy,999);assert.equal(game.curFloor.pickups.filter(p=>p.kind==='crownJewel').length,1);
        }
        const {game,player,combat}=meleeFixture('ghostraffe');game.curFloor.depth=depth;game.curFloor.enemies=[];player.crownJewels=9;
        const chest={type:'chest',x:player.x+20,y:player.y,hp:1,crownJewelChance:1};game.curFloor.props=[chest];combat.attack();assert.equal(chest.hp,0);
        assert.equal(game.curFloor.pickups.filter(p=>p.kind==='crownJewel').length,1);assert(game.curFloor.pickups.every(p=>!['weapon','gear','shoes','lamp'].includes(p.kind)));
      }
    }
  } finally {Math.random=random;}
});

test('Crown Jewels heal one, persist through gear HP recalculation, cap at ten and salvage extras for 500g', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.game.mode='play';const p=h.game.player,f=h.game.curFloor;p.hp=8;
  for(let n=1;n<=12;n++) {
    f.pickups=[{kind:'crownJewel',x:p.x,y:p.y}];h.updatePickups(1/60);
    assert.equal(p.crownJewels,Math.min(n,10));assert.equal(p.maxHp,12+Math.min(n,10));assert.equal(p.hp,8+Math.min(n,10));
  }
  assert.equal(h.game.coins,1000);assert.equal(h.elements.get('jewelPill').textContent,'10/10');assert.equal(h.elements.get('jewelPill').getAttribute('aria-label'),'Crown Jewels: +10 Max HP, +10 Attack');
  const helmet={kind:'gear',gearId:'helmet',x:p.x,y:p.y};f.pickups=[helmet];h.usePickup(helmet);assert.equal(p.maxHp,23);
  const hood={kind:'gear',gearId:'hood',x:p.x,y:p.y};f.pickups=[hood];h.usePickup(hood);assert.equal(p.maxHp,22);
});

test('Jewels add flat damage exactly once to melee, projectiles, laser, vines, burn and player novas', () => {
  const random=Math.random;
  try {
    for(const weapon of ['sword','bow','colt','laser','grass','flame']) {
      const totals=[];
      for(const jewels of [0,1]) {
        const {player,enemy,game,combat}=meleeFixture(weapon);player.crownJewels=jewels;enemy.x=player.x+22;Math.random=()=>.99;
        if(weapon==='grass'){player.itemLevels={grass:6};}
        if(weapon==='flame')player.heat=80;
        combat.attack();
        if(weapon==='bow'||weapon==='colt')combat.updateProjectiles(.03);
        if(weapon==='grass')advanceVine(combat,game);
        totals.push(200-enemy.hp);
      }
      assert(Math.abs(totals[1]-totals[0]-(weapon==='grass'?5:weapon==='flame'?2:1))<1e-8,weapon+': '+totals);
    }
    const {player,enemy,combat}=meleeFixture('sword');player.crownJewels=3;combat.damageEnemy(enemy,1.2,0,0,false,0,true);assert.equal(enemy.hp,195.8);
    combat.damageEnemy(enemy,3,0,0,false,0,true,false);assert.equal(enemy.hp,192.8);
  } finally {Math.random=random;}
});

test('Ember Vents cycle idle, warning and burst, damage grounded enemies without Jewel bonuses, and freeze on pause', () => {
  const {game,player,enemy,combat}=meleeFixture('sword');player.crownJewels=10;player.invuln=0;const f=game.curFloor;
  const bat=makeEnemy('bat',{x:player.x,y:player.y},12);bat.hp=200;enemy.x=player.x;enemy.y=player.y;f.enemies.push(bat);
  const vent={x:player.x,y:player.y,r:30,timer:2.49,period:4.2,phase:'idle'};f.emberVents=[vent];
  combat.updateEmberVents(.02);assert.equal(vent.phase,'warn');assert.equal(player.hp,8);
  vent.timer=3.49;combat.updateEmberVents(.02);assert.equal(vent.phase,'burst');assert.equal(player.hp,6);assert.equal(enemy.hp,197);assert.equal(bat.hp,200);
  player.invuln=0;combat.updateEmberVents(.59);assert.equal(player.hp,6);combat.updateEmberVents(.02);assert.equal(player.hp,4);assert.equal(enemy.hp,194);
  game.paused=true;const t=vent.timer;combat.updateEmberVents(1);assert.equal(vent.timer,t);game.paused=false;combat.updateEmberVents(.1);assert.equal(vent.phase,'idle');
  const permanent=addBlightTile(f,4,4,8.5,true);combat.updateBlightTiles(100);assert.equal(permanent.life,8.5);
  delete f.emberVents;assert.doesNotThrow(()=>combat.updateEmberVents(1));
});

test('Sovereign Court seals its chest, unlocks six Diamonds and a Jewel, then returns all progress to the Tavern', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();h.enterFloor(15,false);const {game}=h,p=game.player,f=game.curFloor;
  const guards=f.enemies.filter(e=>e.sovereignGuard),chest=f.props.find(p=>p.sovereignChest);f.enemies=guards;f.props=[chest];f.pickups=[];
  p.weapons=['ghostraffe',null];p.fx=1;p.fy=0;p.x=chest.x-20;p.y=chest.y;p.crownLevel=6;p.crownJewels=9;
  for(const g of guards){g.x=10000;g.y=10000;}
  h.combat.attack();assert.equal(chest.hp,1);assert.equal(f.pickups.length,0);
  for(const g of guards)h.combat.damageEnemy(g,999);
  assert(f.royalPortal?.active);assert.equal(chest.locked,false);assert(f.portalAnnounced);
  f.pickups=[];p.atkCd=game.hitStop=0;p.fx=1;p.fy=0;h.combat.attack();assert.equal(chest.hp,0);
  assert.equal(f.pickups.filter(p=>p.kind==='diamond').length,6);assert.equal(f.pickups.filter(p=>p.kind==='diamond').reduce((s,p)=>s+p.val,0),3000);
  assert.equal(f.pickups.filter(p=>p.kind==='crownJewel').length,1);assert(f.pickups.every(p=>!['weapon','gear','shoes','lamp'].includes(p.kind)));
  game.coins=777;p.buff={id:'armor',name:'IRONSKIN',timer:50,dur:60};p.x=f.royalPortal.x;p.y=f.royalPortal.y;
  h.updatePlayer(1/60);assert.equal(game.curFloor.depth,0);assert(game.sovereignConquered);assert.equal(p.crownJewels,9);assert.equal(p.buff.id,'armor');assert(p.weapons.includes('ghostraffe'));assert(game.coins>=777);
  h.finishRun(true);assert.equal(h.elements.get('sovereignBadge').classList.contains('hidden'),false);
});

test('Crown Vault palettes and assets render without new per-frame canvases, and arrival announcements name each biome', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');const {CROWN_VAULT_FLOORS}=await import('../src/content.js?v=39');
  const h=await gameFixture();h.startNewRun();const {game,renderer,metrics}=h;
  for(const id of ['item_crown_jewel','tile_crown_stairs_locked','tile_crown_stairs_open','tile_royal_portal0','tile_royal_portal1']){assert.equal(SPRITES[id].width,16);assert.equal(SPRITES[id].height,16);}
  h.enterFloor(10,false);game.curFloor.enemies=[];game.player.x=game.camX=game.curFloor.crownStairs.x;game.player.y=game.camY=game.curFloor.crownStairs.y;
  for(const level of [5,6]){game.player.crownLevel=level;metrics.draws=[];renderer.draw(game);assert(metrics.draws.some(d=>d.source===SPRITES[level===6?'tile_crown_stairs_open':'tile_crown_stairs_locked']&&d.args[2]===32));}
  metrics.captureFills=true;
  for(let depth=11;depth<=15;depth++) {
    h.enterFloor(depth,false);game.curFloor.enemies=[];metrics.draws=[];metrics.fills=[];renderer.draw(game);
    const pal=CROWN_VAULT_FLOORS[depth].palette;assert(metrics.fills.some(f=>f.style===pal.floor||f.style===pal.floorAlt));assert(metrics.fills.some(f=>f.style===pal.wall||f.style===pal.wallTop));
    assert(h.elements.get('toastTitle').textContent.includes(CROWN_VAULT_FLOORS[depth].name));
    assert.equal(h.elements.get('currentFloor').textContent, String(-depth));
  }
  game.curFloor.royalPortal={x:game.player.x,y:game.player.y,active:true};game.curFloor.pickups=[{kind:'crownJewel',x:game.player.x,y:game.player.y}];
  const creates=metrics.canvasCreates,reads=metrics.imageReads;
  for(const time of [0,.25,0,.25]){game.time=time;metrics.draws=[];renderer.draw(game);assert(metrics.draws.some(d=>d.source===SPRITES[time===0?'tile_royal_portal0':'tile_royal_portal1']));assert(metrics.draws.some(d=>d.source===SPRITES.item_crown_jewel));}
  assert.equal(metrics.canvasCreates,creates);assert.equal(metrics.imageReads,reads);
});

test('vault mines persist across visits, clearing every defender unlocks royal descent, and vault Thieves steal only coins', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();h.enterFloor(11,false);
  const f=h.game.curFloor;assert.equal(h.game.mines,f.vaultMines);const mines=h.game.mines.length;h.game.mines.splice(0,1);
  h.enterFloor(12,false);h.enterFloor(11,true);assert.equal(h.game.mines.length,mines-1);assert.equal(h.game.curFloor,f);
  for(const e of [...f.enemies])h.combat.damageEnemy(e,999);assert.equal(f.initialFoes,0);assert(f.stairsOpen);
  f.stairsOpen=false;f.enemies=[makeEnemy('knight',f.spawnUp,11,true)];updateFloorClearance(f);assert.equal(f.initialFoes,0);assert(f.stairsOpen);
  const fixture=meleeFixture('grass','thief'),{player:p,enemy,game,combat}=fixture;game.curFloor.depth=11;
  p.invuln=0;p.weapons=['grass','sword'];p.headgear='helmet';p.shoes='jordans';game.coins=100;enemy.x=p.x+5;enemy.y=p.y;
  const random=Math.random;
  try {Math.random=()=>0;combat.updateEnemies(1/60);assert.equal(enemy.state,'flee');assert.equal(enemy.stolenItem,null);assert(enemy.stolenCoins>0);assert.deepEqual(p.weapons,['grass','sword']);assert.equal(p.headgear,'helmet');assert.equal(p.shoes,'jordans');}
  finally {Math.random=random;}
});

test('salvage pays the displayed price and consumes the item exactly once', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {game, startNewRun, findInteraction, usePickup} = await gameFixture();
  startNewRun();
  const player = game.player;
  player.headgear = 'helmet';
  player.shoes = 'hazmat';
  Object.assign(player.itemLevels, {sword: 6, helmet: 6, hazmat: 6});
  player.lampLevel = player.crownLevel = 6;
  for (const [item, price] of [
    [{kind: 'weapon', weaponId: 'sword'}, 35],
    [{kind: 'gear', gearId: 'helmet'}, 35],
    [{kind: 'shoes', shoeId: 'hazmat'}, 35],
    [{kind: 'lamp'}, 35],
    [{kind: 'crown'}, 150]
  ]) {
    Object.assign(item, {x: player.x, y: player.y});
    const other = {kind: 'coin', x: player.x, y: player.y};
    game.curFloor.pickups = [item, other];
    const action = findInteraction();
    assert.equal(action.ref, item);
    assert(action.label.startsWith('Salvage '));
    assert(action.label.endsWith('+' + price + 'g'));
    const before = game.coins;
    usePickup(item);
    usePickup(item);
    assert.equal(game.coins, before + price);
    assert.deepEqual(game.curFloor.pickups, [other]);
  }
});

test('talking to the barkeep cancels the active location-title fade', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {game, startNewRun, interact, elements} = await gameFixture();
  let active = false;
  const title = elements.get('toastTitle');
  title.animate = () => {
    active = true;
    return {cancel() { active = false; }};
  };
  startNewRun();
  assert(active);
  const {x, y} = game.curFloor.barkeep;
  Object.assign(game.player, {x, y});
  game.time = game.nextInteraction;
  interact();
  assert.equal(title.textContent, 'BARKEEP');
  assert.equal(active, false);
});

test('Gravelord laser tracks for 0.35s, locks for 0.40s, fires for 0.50s and scales its cooldown at half HP', () => {
  const {game,player:p,combat}=meleeFixture('sword'),f=game.curFloor;
  const boss=makeEnemy('gravelord',{x:132,y:150},6);boss.spd=0;boss.state='chase';f.enemies=[boss];
  p.x=300;p.y=144;boss.laserCd=0;
  combat.updateEnemies(.01);assert.equal(boss.laser.phase,'telegraph');assert.equal(boss.laser.t,.75);
  const first=boss.laser.angle;p.y=210;combat.updateEnemies(.20);assert.notEqual(boss.laser.angle,first);
  combat.updateEnemies(.15);assert(Math.abs(boss.laser.t-.40)<1e-8);const locked=boss.laser.angle;
  p.y=80;combat.updateEnemies(.20);assert.equal(boss.laser.angle,locked);
  combat.updateEnemies(.201);assert.equal(boss.laser.phase,'fire');assert.equal(boss.laser.t,.50);assert.equal(boss.laser.angle,locked);
  combat.updateEnemies(.26);assert(boss.laser.blightStamped);assert(f.blightTiles.length>=1&&f.blightTiles.length<=2);
  const count=f.blightTiles.length;combat.updateEnemies(.01);assert.equal(f.blightTiles.length,count);
  combat.updateEnemies(.24);assert.equal(boss.laser,null);assert.equal(boss.laserCd,4.8);
  boss.hp=boss.maxHp*.49;boss.laser={phase:'fire',angle:0,t:.01,maxT:.5,hitCd:1,blightStamped:true};
  combat.updateEnemies(.02);assert.equal(boss.laser,null);assert.equal(boss.laserCd,3.6);
});

test('wall-stopped Gravelord beam damages on its visible segment, ticks at 0.35s, and cannot hit through cover', () => {
  const {game,player:p}=meleeFixture('sword'),f=game.curFloor,labels=[];
  const combat=createCombat(game,{floatText:(x,y,text)=>labels.push(text)});
  const boss=makeEnemy('gravelord',{x:132,y:150},6);boss.spd=0;boss.state='chase';f.enemies=[boss];p.x=300;p.y=144;
  const fire=()=>{boss.laser={phase:'fire',angle:0,t:.5,maxT:.5,hitCd:0};};
  const clear=raycastBeam(f,boss.x,boss.y-6,0);assert.equal(clear.hitWall,true);assert(clear.endX<19*24);
  for(let ty=1;ty<f.h-1;ty++)f.grid[ty][10]=T.WALL;
  const blocked=raycastBeam(f,boss.x,boss.y-6,0);assert(blocked.hitWall);assert(blocked.endX<240&&blocked.endX>=232);
  p.invuln=0;fire();combat.updateEnemies(.01);assert.equal(p.hp,8);
  assert.equal(boss.laser.endX,blocked.endX);assert(!labels.includes('VENOM BEAM!'));
  p.x=200;p.invuln=0;fire();combat.updateEnemies(.01);assert.equal(p.hp,6);assert(labels.includes('VENOM BEAM!'));
  p.invuln=0;combat.updateEnemies(.34);assert.equal(p.hp,6);combat.updateEnemies(.02);assert.equal(p.hp,4);
  p.invuln=100;fire();combat.updateEnemies(.01);assert.equal(p.hp,4);
  p.invuln=0;p.buff={id:'phase'};fire();combat.updateEnemies(.01);assert.equal(p.hp,4);
  p.buff=null;p.y+=40;fire();combat.updateEnemies(.01);assert.equal(p.hp,4);
  const short=raycastBeam(f,132,144,Math.PI,19);assert.equal(short.endX,113);assert.equal(short.endY,144);assert.equal(short.hitWall,false);
});

test('blight and laser render with flat pixels and cached lighting, with no frame-time gradients, clipping or canvas allocations', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {readFile}=await import('node:fs/promises');
  const {game,renderer,metrics,elements}=await gameFixture();game.mode='play';const f=game.curFloor;f.depth=6;
  game.player.x=game.camX=200;game.player.y=game.camY=170;
  const boss=makeEnemy('gravelord',{x:220,y:170},6);boss.hurtFlash=0;
  f.enemies=[boss,...['glArbalist','glSludge','glTickDrone'].map(t=>makeEnemy(t,{x:240,y:190},6))];
  // Use known floor cells and inject a stale wall entry to verify the draw guard too.
  f.grid[6][8]=T.FLOOR;f.grid[6][9]=T.WALL;addBlightTile(f,8,6);
  f.blightLookup.set(6*f.w+9,{tx:9,ty:6,life:8.5});
  metrics.captureFills=metrics.captureStrokes=true;
  game.player.buff={id:'nightvision'};renderer.draw(game);game.player.buff=null; // Warm existing thermal sprite caches.
  const creates=metrics.canvasCreates,gradients=metrics.gradients.length;
  const main=elements.get('gameCanvas').getContext('2d').contextId;
  for(const phase of ['telegraph','fire']) {
    boss.laser={phase,t:.3,maxT:phase==='fire'?.5:.75,angle:0,endX:280,endY:164,hitCd:0};
    metrics.fills=[];metrics.draws=[];metrics.strokes=[];renderer.draw(game);
    const blight=metrics.fills.filter(fill=>fill.style==='rgba(10,18,14,0.8)'&&fill.contextId===main);
    assert.equal(blight.length,1);assert.deepEqual(blight[0].args,[192,144,24,24]);
    assert(metrics.fills.some(fill=>fill.style==='rgba(6,15,11,0.88)'&&fill.contextId!==main));
    assert(metrics.strokes.some(stroke=>stroke.width===(phase==='fire'?14:2)&&stroke.contextId===main));
    const glowDraws=metrics.draws.filter(draw=>draw.contextId!==main);
    assert(glowDraws.some(draw=>draw.alpha===.96));assert.equal(glowDraws.filter(draw=>draw.alpha===.80).length,3);
    assert.equal(glowDraws.filter(draw=>draw.alpha===.70).length,phase==='fire'?4:0);
    assert.equal(metrics.canvasCreates,creates);assert.equal(metrics.gradients.length,gradients);
  }
  game.player.buff={id:'nightvision'};metrics.fills=[];renderer.draw(game);renderer.draw(game);
  assert(metrics.fills.some(fill=>fill.style==='rgba(4,24,10,0.24)'));
  assert.equal(metrics.gradients.length,gradients);assert.equal(metrics.canvasCreates,creates);
  const source=await readFile(new URL('../src/render.js?v=109',import.meta.url),'utf8');
  assert(!source.includes('shadowBlur'));assert(!/\.clip\s*\(/.test(source));
  assert(!source.slice(source.indexOf('  function drawTiles(')).includes('createRadialGradient'));
});

test('achievement registry has ninety-two unique surprise definitions, positive points and safe persistence', async () => {
  const a=await import('../src/achievements.js?v=38');
  assert.equal(a.ACHIEVEMENTS.length,92);assert.equal(new Set(a.ACHIEVEMENTS.map(x=>x.id)).size,92);
  assert(a.ACHIEVEMENTS.every(x=>x.pts>0&&['base','silver','gold','odd'].includes(x.tier)&&x.desc&&x.title));
  const previous=globalThis.localStorage;
  try {
    delete globalThis.localStorage;assert.deepEqual(a.loadSavedAchievements(),[]);assert.equal(a.getHighScore(),0);
    const data=new Map();globalThis.localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
    a.saveUnlockedAchievements(['snail_find','bogus']);a.saveUnlockedAchievements(['gravelord_wake','snail_find']);
    assert.deepEqual(a.loadSavedAchievements().map(x=>x.id),['snail_find','gravelord_wake']);
    assert.equal(a.updateHighScore(100),100);assert.equal(a.updateHighScore(20),100);
    data.set('cask_catacomb_achievements_v1','{');assert.deepEqual(a.loadSavedAchievements(),[]);
    globalThis.localStorage={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
    assert.doesNotThrow(()=>a.saveUnlockedAchievements(['snail_find']));assert.equal(a.updateHighScore(42),42);
  } finally {if(previous===undefined)delete globalThis.localStorage;else globalThis.localStorage=previous;}
});

test('achievement chains unlock at exact Tick-Drone and cat thresholds, once per run with fresh restart state', async () => {
  const {createAchievementState,recordAchievementEvent:r}=await import('../src/achievements.js?v=38');
  const g={achievements:createAchievementState(),player:{hp:10},curFloor:{depth:1}};
  for(let n=1;n<=50;n++){
    r(g,'enemyKill',{enemy:{type:n%2?'dynamiter':'glTickDrone'},cause:'weapon',weaponId:'sword'});
    for(const [id,t] of [['spider_hater_1',10],['spider_hater_2',25],['spider_hater_3',50]])assert.equal(g.achievements.unlockedIds.has(id),n>=t);
  }
  for(let n=1;n<=30;n++){
    r(g,'catPet',{cat:{sprite:n%2?'cat_tux':'cat_orange',achievementId:String(n%2)}});
    for(const [id,t] of [['meow_1',5],['meow_2',15],['meow_3',30]])assert.equal(g.achievements.unlockedIds.has(id),n>=t);
  }
  assert(g.achievements.unlockedIds.has('all_cats_met'));assert.equal(g.achievements.counters.distinctCats.size,2);
  assert.equal(g.achievements.runPoints,g.achievements.unlockedList.reduce((sum,a)=>sum+a.pts,0));
  assert.equal(new Set(g.achievements.unlockedList.map(a=>a.id)).size,g.achievements.unlockedList.length);
  const old=g.achievements;g.achievements=createAchievementState();assert.equal(g.achievements.runPoints,0);assert.notEqual(old.unlockedIds,g.achievements.unlockedIds);
});

test('Snail and Gravelord trio, naked vows and victory weapons contribute to coins plus points', async () => {
  const {createAchievementState,recordAchievementEvent:r,getRunAchievementPoints}=await import('../src/achievements.js?v=38');
  const g={coins:321,achievements:createAchievementState(),player:{hp:1,weapons:['grass'],activeSlot:0},curFloor:{depth:3}};
  r(g,'snailCollect');r(g,'gravelordAwaken');r(g,'enemyKill',{enemy:{type:'gravelord'},cause:'weapon',weaponId:'grass'});r(g,'victory');
  for(const id of ['snail_find','gravelord_wake','gravelord_kill','win_no_shoes','win_no_hat','win_naked','win_grass'])assert(g.achievements.unlockedIds.has(id));
  assert.equal(g.coins+getRunAchievementPoints(g),321+g.achievements.unlockedList.reduce((sum,a)=>sum+a.pts,0));
  g.achievements=createAchievementState();r(g,'equip',{kind:'shoes'});r(g,'equip',{kind:'gear'});r(g,'victory');
  assert(!g.achievements.unlockedIds.has('win_naked'));assert(!g.achievements.unlockedIds.has('win_no_shoes'));
});

test('floor achievements cannot farm revisits; damage, hazards and the single stillness timer obey run state', async () => {
  const {createAchievementState,recordAchievementEvent:r,tickAchievementTimers:tick}=await import('../src/achievements.js?v=38');
  const g={mode:'play',coins:5000,achievements:createAchievementState(),player:{hp:1,x:12,y:12,vx:0,vy:0},curFloor:{depth:1}};
  r(g,'floorChange',{from:0,to:1});r(g,'floorClear');assert.equal(g.achievements.counters.hitlessFloors,1);
  r(g,'floorChange',{from:1,to:0});r(g,'floorChange',{from:0,to:1});r(g,'floorClear');assert.equal(g.achievements.counters.hitlessFloors,1);
  r(g,'playerHit',{cause:'selfFire'});r(g,'playerHit',{cause:'blight'});r(g,'playerHit',{cause:'mine'});assert(g.achievements.unlockedIds.has('hazard_trio'));
  tick(g,14);assert(!g.achievements.unlockedIds.has('stand_still'));g.paused=true;tick(g,100);assert.equal(g.achievements.counters.runElapsedSec,14);
  g.paused=false;g.player.x++;tick(g,1);assert.equal(g.achievements.counters.stillTimer,0);tick(g,15);assert(g.achievements.unlockedIds.has('stand_still'));
  r(g,'coinsChange');assert(g.achievements.unlockedIds.has('rich_5k'));
});

test('real gameplay equips, potions, petting, damage, floor kills and end overlays feed achievement state', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();const {game:g}=h;
  const pick=item=>{g.curFloor.pickups.push(item);h.usePickup(item);};
  pick({kind:'shoes',shoeId:'hazmat'});pick({kind:'gear',gearId:'hood'});
  assert.equal(g.achievements.flags.neverEquippedShoes,false);assert.equal(g.achievements.flags.neverEquippedHat,false);
  h.applyMagicBonus('fast');h.applyMagicBonus('heal2');assert(g.achievements.unlockedIds.has('double_elixir'));
  const cat=g.curFloor.cats[0];g.player.x=cat.x;g.player.y=cat.y;g.time=100;h.interact();assert.equal(g.achievements.counters.catPets,1);
  h.enterFloor(1,false);g.curFloor.enemies=[];const e=makeEnemy('dynamiter',{x:g.player.x+60,y:g.player.y},1,true);e.hp=1;g.curFloor.enemies.push(e);g.curFloor.initialFoes=1;
  h.combat.damageEnemy(e,999);assert.equal(g.achievements.counters.tickDrones,1);assert.equal(g.achievements.counters.hitlessFloors,1);
  g.player.invuln=0;h.combat.damagePlayer(1,'Flame Sword Overheat',true,'selfFire');assert.equal(g.achievements.counters.selfFire,1);
  g.coins=6000;h.finishRun(false,'test');assert.equal(Number(h.elements.get('endScore').textContent),g.coins+g.achievements.runPoints);
  assert.equal(h.elements.get('endGold').children[0].textContent,'6k');assert(h.elements.get('endAchievements').textContent.includes(String(g.achievements.runPoints)));
  h.startNewRun();assert.equal(g.achievements.runPoints,0);assert.equal(g.achievements.counters.tickDrones,0);
});

test('surprise DOM trophies show saved unlocks only and recycle one timed toast without stacking', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();
  const a=await import('../src/achievements.js?v=38'),{createAchievementUI}=await import('../src/ui.js?v=42');
  const storage=globalThis.localStorage,timeout=globalThis.setTimeout,clear=globalThis.clearTimeout;
  try {
    const db=new Map();globalThis.localStorage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
    const timers=[];globalThis.setTimeout=(fn,ms)=>{timers.push({fn,ms});return 1;};globalThis.clearTimeout=()=>{};
    const g={mode:'title',coins:123,player:{hp:12,weapons:['sword']},achievements:a.createAchievementState()};
    const el=id=>document.getElementById(id);
    for(const id of ['lifetime-trophies','run-trophies']){const c=el(id);c.children=[];c.appendChild=row=>c.children.push(row);}
    el('trophy-modal').classList.add('hidden');const ui=createAchievementUI(g);g.onAchievementUnlock=ui.notify;
    el('pause-trophies').dispatch('click');assert.equal(el('trophy-empty').style.display,'');assert.equal(el('lifetime-trophies').children.length,0);
    el('trophy-close').dispatch('click');assert(el('trophy-modal').classList.contains('hidden'));
    a.recordAchievementEvent(g,'snailCollect');a.recordAchievementEvent(g,'gravelordAwaken');
    assert.equal(el('ach-title').textContent,'Wet Friend');assert.equal(g.achievements.toastQueue.length,1);assert.equal(timers.shift().ms,2200);
    // Reset and exercise the real queued callbacks with both short and long titles.
    ui.reset();g.achievements=a.createAchievementState();a.recordAchievementEvent(g,'victory');
    const first=timers.pop();assert.equal(el('ach-title').textContent,'Raw Dogs');first.fn();assert(!el('ach-toast').classList.contains('show'));
    timers.shift().fn();assert.equal(el('ach-title').textContent,'Bald');timers.shift().fn();timers.shift().fn();
    assert(el('ach-title').textContent.startsWith('I Came Into This Basement'));assert.equal(timers.shift().ms,2200);
    ui.showEnd();assert.equal(Number(el('endScore').textContent),123+a.getRunAchievementPoints(g));assert(!el('newHighScore').classList.contains('hidden'));
    el('pause-trophies').dispatch('click');
    const titles=el('lifetime-trophies').children.map(row=>row.textContent).join('\n');
    assert(titles.includes('Wet Friend'));assert(!titles.includes('Spider-Hater'));assert(!titles.includes('???'));assert(!titles.includes('/ 70'));
    ui.reset();
  } finally {globalThis.setTimeout=timeout;globalThis.clearTimeout=clear;if(storage===undefined)delete globalThis.localStorage;else globalThis.localStorage=storage;}
});

test('all achievement definitions have reachable event routes, including gear, hazards, portal and victory categories', async () => {
  const {ACHIEVEMENTS,createAchievementState,recordAchievementEvent:r,tickAchievementTimers:tick}=await import('../src/achievements.js?v=38');
  const g={mode:'play',coins:6000,player:{hp:1,x:12,y:12,vx:0,vy:0,weapons:['flame'],activeSlot:0,crownJewels:10,itemLevels:{sword:6,hood:6,jordans:6}},curFloor:{depth:1,enemies:[{hp:1,x:12,y:12}]},achievements:createAchievementState()};
  for(let n=0;n<55;n++){
    r(g,'enemyKill',{enemy:{type:'dynamiter',isInitial:true},weaponId:'flame',cause:'weapon'});
    r(g,'enemyKill',{enemy:{type:'bat'},cause:'jordans'});
    r(g,'enemyKill',{enemy:{type:'thief',state:'flee'},cause:'mine'});
    g.player.buff={id:'drunk'};r(g,'enemyKill',{enemy:{type:'bat'},cause:'weapon'});
    g.player.buff={id:'nightvision'};r(g,'enemyKill',{enemy:{type:'vampire'},cause:'vent'});
  }
  for(let n=0;n<30;n++){
    r(g,'catPet',{cat:{sprite:n%2?'cat_tux':'cat_orange'}});r(g,'chestOpen');r(g,'upgrade');r(g,'bearhugEscape');r(g,'pause');r(g,'npcTalk');
    g.curFloor.depth=0;r(g,'npcTalk');g.curFloor.depth=1;
    r(g,'elixirDrink',{hadActiveBuff:true});r(g,'playerHit',{cause:'selfFire'});
  }
  r(g,'playerHit',{cause:'mine'});r(g,'playerHit',{cause:'blight'});
  for(let depth=1;depth<=5;depth++){
    r(g,'floorChange',{from:depth-1,to:depth});g.curFloor.depth=depth;r(g,'floorClear');
  }
  g.player.hasSunlitDew=g.player.hasVaultRelic=true;
  for(const event of ['vesperWon','ashWon','meridianWon','snailCollect','gravelordAwaken','sovereignClear','pentaPierce','crownJewel','coinsChange','jordanDouble','tungSwarm','invaderSlain','soulAbsorb','housePour','goldRatSlain','tabSettled','meadowCleared','unicornSkewer','vaultCleared'])r(g,event);
  r(g,'gambleSave',{streak:3});g.player.ultra=true;g.player.headgear='clover';r(g,'floorChange',{from:5,to:10});g.curFloor.depth=10;r(g,'floorClear');g.player.ultra=false;g.player.headgear=null;
  r(g,'enemyKill',{enemy:{type:'gravelord'}});
  r(g,'enemyKill',{enemy:{isInitial:true},cause:'tung'});
  r(g,'enemyKill',{enemy:{},cause:'spectralCud'});
  for(let n=0;n<5;n++)r(g,'ghostGulp');
  for(const id of ['sword','bow','flame','grass']){g.player.weapons=[id];r(g,'victory');}
  r(g,'floorChange',{from:10,to:11});g.achievements.counters.totalKills=0;g.achievements.flags.visitedFloor1=true;r(g,'floorChange',{from:1,to:0});
  g.curFloor.depth=1;tick(g,1);tick(g,15);
  assert.deepEqual(ACHIEVEMENTS.filter(a=>!g.achievements.unlockedIds.has(a.id)).map(a=>a.id),[]);
});

test('second-finger DASH latches on contact while the joystick stays captured and movement resumes after dash', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();
  const {game:g,input,elements,updatePlayer}=h,p=g.player;
  p.x=200;p.y=170;p.dashCd=0;p.stun=0;p.freezeTimer=0;
  const zone=elements.get('joystickZone'),button=elements.get('btnDash');
  zone.dispatch('pointerdown',{pointerId:101,clientX:80,clientY:50,isPrimary:true});
  assert(zone.hasPointerCapture(101));assert.deepEqual(input.movement(),{x:1,y:0});
  const down=button.dispatch('pointerdown',{pointerId:202,isPrimary:false});assert(down.defaultPrevented);assert(button.hasPointerCapture(202));
  assert(p.dashTime > 0);
  assert(button.classList.contains('unavailable'));
  assert.equal(elements.get('dashCooldownRing').getAttribute('stroke-dashoffset'), '1');
  zone.dispatch('pointermove',{pointerId:202,clientX:0,clientY:0});assert.deepEqual(input.movement(),{x:1,y:0});
  // Releasing between frames leaves the active dash and joystick intact.
  button.dispatch('pointerup',{pointerId:202,isPrimary:false});button.dispatch('click',{detail:1});
  assert(!button.hasPointerCapture(202));assert(zone.hasPointerCapture(101));
  updatePlayer(1/60);assert(p.dashTime>0);assert(Math.abs(p.dashVx-290)<1e-8);assert(Math.abs(p.dashVy)<1e-8);
  assert.deepEqual(input.movement(),{x:1,y:0});
  p.dashTime=0;p.dashCd=0;updatePlayer(1/60);assert.equal(p.dashTime,0);assert(p.vx>0); // No click duplicate.
  zone.dispatch('pointermove',{pointerId:101,clientX:50,clientY:20});assert.deepEqual(input.movement(),{x:0,y:-1});
  button.dispatch('pointerdown',{pointerId:203,isPrimary:false});updatePlayer(1/60);assert(p.dashVy<0);assert(Math.abs(p.dashVx)<1e-8);
  button.dispatch('pointercancel',{pointerId:203});assert(zone.hasPointerCapture(101));assert.deepEqual(input.movement(),{x:0,y:-1});
  zone.dispatch('pointerup',{pointerId:101});assert.deepEqual(input.movement(),{x:0,y:0});
});

test('all mobile actions accept independent pointers, keyboard activation stays single, and reset releases captured touches', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');await gameFixture();const {bindInputs}=await import('../src/input.js?v=90');
  const calls={dash:0,attack:0,use:0,swap:0};let active=true;
  const input=bindInputs({playing:()=>active,attack:()=>calls.attack++,dash:()=>calls.dash++,interact:()=>calls.use++,swap:()=>calls.swap++,enableSound(){}});
  const el=id=>document.getElementById(id),zone=el('joystickZone');
  zone.dispatch('pointerdown',{pointerId:1,clientX:80,clientY:50});
  for(const [id,key,pointerId] of [['btnAttack','attack',2],['btnInteract','use',3],['btnSwap','swap',4],['btnDash','dash',5]]){
    el(id).dispatch('pointerdown',{pointerId,isPrimary:false});
    el(id).dispatch('pointerdown',{pointerId:999,isPrimary:false}); // Extra finger on the same button ignored.
    el(id).dispatch('pointerup',{pointerId:999});
    el(id).dispatch('pointerup',{pointerId});el(id).dispatch('click',{detail:1});
    assert.equal(calls[key],1);
    assert.deepEqual(input.movement(),{x:1,y:0});
  }
  el('btnDash').dispatch('click',{detail:0});assert.equal(calls.dash,2);
  window.dispatch('keydown',{code:'ShiftLeft'});window.dispatch('keydown',{code:'ShiftLeft',repeat:true});assert.equal(calls.dash,3);
  el('btnDash').dispatch('pointerdown',{pointerId:6,isPrimary:false});input.reset();assert.equal(calls.dash,4);
  assert(!zone.hasPointerCapture(1));assert(!el('btnDash').hasPointerCapture(6));assert.deepEqual(input.movement(),{x:0,y:0});
  active=false;el('btnDash').dispatch('pointerdown',{pointerId:7});assert.equal(calls.dash,4);
});

test('a held Attack can aim at Use and confirm on release while steering', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {input, elements, game, startNewRun, update} = await gameFixture();
  startNewRun();
  const attack = elements.get('btnAttack');
  const use = elements.get('btnInteract');
  const stick = elements.get('joystickZone');
  const finger = {pointerType: 'touch', pointerId: 2};
  let target = use;
  document.elementFromPoint = () => target;
  Object.assign(game.player, {x: game.curFloor.barkeep.x, y: game.curFloor.barkeep.y, hp: 1});
  game.time = game.nextInteraction;
  update(0);
  assert.equal(use.disabled, false);
  stick.dispatch('pointerdown', {pointerId: 1, clientX: 80, clientY: 50});

  for (const end of ['pointercancel', 'lostpointercapture', 'outside', 'disabled', 'confirm']) {
    attack.dispatch('pointerdown', finger);
    target = use;
    attack.dispatch('pointermove', finger);
    assert(input.attacking());
    assert(use.classList.contains('slide-target'));
    if (end === 'outside') {
      target = attack;
      attack.dispatch('pointermove', finger);
      assert(!use.classList.contains('slide-target'));
    }
    use.disabled = end === 'disabled';
    attack.dispatch(end === 'pointercancel' || end === 'lostpointercapture' ? end : 'pointerup', finger);
    assert.equal(game.player.hp, end === 'confirm' ? game.player.maxHp : 1);
    assert(!input.attacking());
    assert(!use.classList.contains('slide-target'));
    assert.equal(input.movement().x, 1);
    use.disabled = false;
  }
});

test('compact side achievement badges omit gameplay spoilers and use fixed snappy queue timing', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');await gameFixture();
  const {createAchievementState,recordAchievementEvent:r}=await import('../src/achievements.js?v=38');
  const {createAchievementUI}=await import('../src/ui.js?v=42');const {readFile}=await import('node:fs/promises');
  const timeout=globalThis.setTimeout,clear=globalThis.clearTimeout;
  try {
    const timers=[];globalThis.setTimeout=(fn,ms)=>{timers.push({fn,ms});return 1;};globalThis.clearTimeout=()=>{};
    const g={coins:0,player:{hp:12,weapons:['sword']},achievements:createAchievementState()};const ui=createAchievementUI(g);g.onAchievementUnlock=ui.notify;
    r(g,'snailCollect');r(g,'gravelordAwaken');
    const el=id=>document.getElementById(id);
    assert.equal(el('ach-title').textContent,'Wet Friend');assert.equal(el('ach-points').textContent,'+300');assert.equal(el('ach-glyph').textContent,'✦');
    assert.equal(el('ach-toast').style.borderLeftColor,'#7be89c');
    const show=timers.shift();assert.equal(show.ms,2200);show.fn();const gap=timers.shift();assert.equal(gap.ms,150);gap.fn();assert.equal(el('ach-title').textContent,'Oh.');
    ui.reset();
    const html=await readFile(new URL('../index.html',import.meta.url),'utf8'),css=await readFile(new URL('../style.css',import.meta.url),'utf8');
    const markup=html.match(/<div id="ach-toast"[\s\S]*?<\/div>/)[0];assert(!markup.includes('ach-desc'));assert(!markup.includes('ach-header'));
    const rules=css.slice(css.indexOf('#ach-toast {'),css.indexOf('.trophy-list {'));
    assert(rules.includes('translateX(115%)'));assert(rules.includes('pointer-events:none'));assert(rules.includes('-webkit-line-clamp:2'));assert(rules.includes('max-height:42px'));
    assert(!rules.includes('backdrop-filter'));assert(!rules.includes('box-shadow'));
  } finally {globalThis.setTimeout=timeout;globalThis.clearTimeout=clear;}
});

test('a second finger can tap a menu button once while a drag or cancellation leaves it alone', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {elements, dom} = await gameFixture();
  const root = elements.get('game-root');
  const button = elements.get('pauseSettings');
  let clicks = 0;
  button.click = () => clicks++;
  button.closest = () => button;
  button.matches = () => false;
  button.contains = node => node === button;
  dom.elementFromPoint = () => button;
  const thumb = {identifier: 1};
  const tap = {identifier: 2, clientX: 45, clientY: 10, target: button};
  const start = () => root.dispatch('touchstart', {touches: [thumb, tap], changedTouches: [tap]});
  const end = () => root.dispatch('touchend', {touches: [thumb], changedTouches: [tap]});

  start();
  assert(end().defaultPrevented);
  assert.equal(clicks, 1);
  start();
  root.dispatch('touchmove', {changedTouches: [{...tap, clientX: 70}]});
  end();
  start();
  root.dispatch('touchcancel', {changedTouches: [tap]});
  end();
  root.dispatch('touchstart', {touches: [tap], changedTouches: [tap]});
  assert(!end().defaultPrevented);
  assert.equal(clicks, 1);
});

test('panning reuses the terrain bitmap while stairs can unlock on the same floor', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {game, renderer, metrics} = await gameFixture();
  const floor = game.curFloor;
  game.camX = floor.stairsDownPos.x;
  game.camY = floor.stairsDownPos.y;
  metrics.captureFills = true;
  floor.stairsOpen = false;
  renderer.draw(game);
  const wood = metrics.fills.find(fill => fill.style === '#6e4529');
  assert.ok(wood);
  assert.ok(metrics.fills.some(fill => fill.style === '#ff4252'));

  game.camY -= 6;
  floor.stairsOpen = true;
  metrics.fills = [];
  metrics.draws = [];
  renderer.draw(game);
  assert.ok(metrics.draws.some(draw => draw.source.getContext('2d').contextId === wood.contextId));
  assert.ok(metrics.fills.every(fill => fill.contextId !== wood.contextId));
  assert.ok(metrics.fills.some(fill => fill.style === '#6b5542'));
  assert.ok(metrics.fills.every(fill => fill.style !== '#ff4252'));
});

test('walking advances visually between fixed updates and snaps to the new floor on arrival', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {TILE} = await import('../src/util.js?v=26');
  const {SPRITES} = await import('../src/sprites.js?v=36');
  const {game, metrics, frame, startNewRun, enterFloor, browser} = await gameFixture({width:400, reducedMotion:true});
  startNewRun();
  metrics.captureTransforms = true;
  function renderedPositions(timestamp) {
    metrics.draws = [];
    frame(timestamp);
    const terrain = metrics.draws.find(d => d.source.width === game.curFloor.w * TILE);
    const actor = metrics.draws.find(d => d.source === SPRITES.player0 || d.source === SPRITES.player1);
    const [zoom, , , , left] = terrain.matrix;
    return {cameraX:(200 - left) / zoom, playerX:(actor.matrix[4] - left) / zoom};
  }
  browser.dispatch('keydown', {code:'KeyD'});
  renderedPositions(1000);
  const a = renderedPositions(1017);
  const tickX = game.player.x, tickCam = game.camX;
  const b = renderedPositions(1025);
  assert.equal(game.player.x, tickX);
  assert.equal(game.camX, tickCam);
  assert.ok(a.cameraX < b.cameraX && b.cameraX < tickCam);
  assert.ok(a.playerX < b.playerX && b.playerX < tickX);
  enterFloor(1, false);
  const arrival = renderedPositions(1026);
  assert.ok(Math.abs(arrival.playerX - game.player.x) < 1e-8);
  assert.ok(Math.abs(arrival.cameraX - game.camX) < 1e-8);
});

test('Performance mode limits extra scene pixels on large high-DPI viewports', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  for (const [width, height] of [[1440, 900], [1920, 1080], [2560, 1440]]) {
    const {elements, renderer} = await gameFixture({width, height, devicePixelRatio:2});
    renderer.setDisplayOptions({highDpi:true, performanceMode:true});
    const canvas = elements.get('gameCanvas');
    assert.equal(canvas.style.width, width + 'px');
    assert.equal(canvas.style.height, height + 'px');
    const density = Math.max(1, Math.sqrt(1920 * 1080 / (width * height)));
    assert.equal(canvas.width, Math.round(width * density));
    assert.equal(canvas.height, Math.round(height * density));
  }
});

test('scene resolution responds to sustained slow frames and recovers after smooth play', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {elements, renderer} = await gameFixture({width:800, height:600, devicePixelRatio:1});
  const canvas = elements.get('gameCanvas');
  function frames(count, interval) {
    for (let i = 0; i < count; i++) renderer.observeFrame(interval);
  }
  renderer.setDisplayOptions({highDpi:true, performanceMode:true});
  frames(1, 150);
  frames(30, 16);
  assert.equal(canvas.width, 800);
  frames(100, 1000); // Inactive tab or system sleep.
  assert.equal(canvas.width, 800);
  frames(60, 34);
  assert.equal(canvas.width, 520);
  assert.equal(canvas.height, 390);
  assert.equal(canvas.style.width, '800px');
  frames(2000, 8);
  assert.equal(canvas.width, 640);
  frames(2000, 8);
  assert.equal(canvas.width, 800);
});

test('the compass only builds a route to the tavern stairs when visibility requires it', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {game, renderer} = await gameFixture();
  const floor = game.curFloor;
  game.mode = 'play';
  for (const y of [6, 7, 8]) {
    game.player.x = floor.stairsDownPos.x;
    game.player.y = (y + 0.5) * 24;
    renderer.draw(game);
    assert.equal(floor.navigation, undefined);
  }
  game.player.x = 2.5 * 24;
  game.player.y = 3.5 * 24;
  renderer.draw(game);
  assert.ok(floor.navigation);
});

test('HUD artwork covers equipment, quest items, stats and every elixir effect', async () => {
  const {readdir} = await import('node:fs/promises');
  const {WEAPONS, HEADGEAR, SHOES, MAGIC_BONUSES} = await import('../src/content.js?v=39');
  const files = new Set(await readdir(new URL('../assets/hud/', import.meta.url)));
  const equipment = [...Object.values(WEAPONS), ...Object.values(HEADGEAR), ...Object.values(SHOES)];
  const sprites = [...equipment.map(item => item.sprite), ...MAGIC_BONUSES.map(bonus => 'effect_' + bonus.id),
    'item_lamp', 'gear_crown', 'heart', 'gold', 'depth', 'clock', 'jewel', 'reliquary', 'scroll_quest', 'book_quest', 'snail'];
  const {SPRITES}=await import('../src/sprites.js?v=36');
  for (const id of sprites) assert(files.has(id + '.png') || (id==='gear_clover' && SPRITES[id]), 'Missing HUD icon for ' + id);
});

test('the belt follows weapon swaps, carried quest items and expiring elixirs', async () => {
  const {gameFixture} = await import('./game-fixture.mjs');
  const {game, elements, refreshHud, startNewRun, finishRun, applyMagicBonus, updatePlayer} = await gameFixture();
  startNewRun();
  game.player.weapons = ['sword', 'colt'];
  game.player.itemLevels.colt = 3;
  game.escapeMode = true;
  game.snailFound = true;
  Object.assign(game.scrollQuest, {found: true, itemName: 'Book of Elden Oddities'});
  applyMagicBonus('armor');
  assert.match(elements.get('reserveWeapon').title, /STEAM COLT.*Level 3/);
  const icon = id => elements.get(id).children[0].src;
  assert.match(icon('reliquarySlot'), /reliquary\.png$/);
  assert.match(icon('questSlot'), /book_quest\.png$/);
  assert.match(icon('snailSlot'), /snail\.png$/);
  assert.match(icon('effectSlot'), /effect_armor\.png$/);
  game.player.activeSlot = 1;
  game.scrollQuest.itemName = 'Scroll of Bizarre Glaciers';
  refreshHud();
  assert.match(icon('questSlot'), /scroll_quest\.png$/);
  assert.match(icon('reserveWeapon'), /wpn_sword\.png$/);
  game.snailConsumed = true;
  game.scrollQuest.delivered = true;
  game.player.buff.timer = .01;
  updatePlayer(.02);
  for (const id of ['effectSlot', 'snailSlot', 'questSlot']) assert.equal(elements.get(id).hidden, true);
  finishRun(false, 'rat');
  startNewRun();
  for (const id of ['reserveWeapon', 'reliquarySlot']) assert.equal(elements.get(id).hidden, true);
});

test('HUD meters switch with equipped weapons and track attack, dash and reload through recovery', async () => {
  const {getWeaponStats} = await import('../src/content.js?v=39');
  const {gameFixture} = await import('./game-fixture.mjs');
  const {game, elements, startNewRun, usePickup, update, combat} = await gameFixture();
  startNewRun();
  const meter = elements.get('weaponMeter');
  const dash = elements.get('dashCooldownRing');
  const attack = elements.get('attackCooldownRing');
  function equip(weaponId) {
    const pickup = {kind: 'weapon', weaponId, x: game.player.x, y: game.player.y};
    game.curFloor.pickups.push(pickup);
    usePickup(pickup);
  }
  assert.equal(meter.hidden, true);
  equip('flame');
  game.player.heat = 30;
  combat.attack();
  combat.dash({x:1, y:0});
  update(1 / 60);
  assert.equal(meter.hidden, false);
  assert.equal(meter.value, game.player.heat / 100);
  assert(Math.abs(Number(dash.getAttribute('stroke-dashoffset')) - game.player.dashCd / game.player.dashCooldownDuration) < 1e-6);
  assert.equal(attack.getAttribute('stroke-dashoffset'), '0');
  assert.equal(elements.get('btnAttack').classList.contains('unavailable'), false);
  assert.equal(elements.get('btnDash').classList.contains('unavailable'), true);
  equip('laser');
  game.player.instability = 80;
  update(1 / 60);
  assert.equal(meter.hidden, false);
  assert.equal(meter.value, game.player.instability / 100);
  assert.equal(meter.style.color, '#ff3bff');
  equip('colt');
  game.player.coltAmmo = 2;
  for (let i = 0; i < 7; i++) update(1 / 60);
  const colt = getWeaponStats(game.player, 'colt');
  assert.equal(meter.hidden, false);
  assert.equal(meter.value, 2 / colt.maxAmmo);
  while (game.player.atkCd > 0) update(1 / 60);
  combat.attack();
  update(1 / 60);
  assert.equal(Number(attack.getAttribute('stroke-dashoffset')), 1 - meter.value);
  assert.equal(meter.value, 1 / colt.maxAmmo);
  assert.equal(elements.get('btnAttack').classList.contains('unavailable'), true);
  while (game.player.atkCd > 0) update(1 / 60);
  assert.equal(elements.get('btnAttack').classList.contains('unavailable'), false);
  combat.attack();
  update(1 / 60);
  assert.equal(meter.value, 1 - game.player.reloadTimer / colt.reloadTime);
  assert.equal(meter.title, 'Reloading');
  assert.equal(elements.get('btnAttack').classList.contains('unavailable'), true);
  while (game.player.reloadTimer > 0) {
    assert.equal(Number(attack.getAttribute('stroke-dashoffset')), 1 - meter.value);
    assert(elements.get('btnAttack').classList.contains('unavailable'));
    update(1 / 60);
  }
  assert.equal(attack.getAttribute('stroke-dashoffset'), '0');
  assert.equal(elements.get('btnAttack').classList.contains('unavailable'), false);
  assert.equal(meter.value, 1);
  equip('bow');
  assert.equal(meter.hidden, true);
  assert.equal(dash.getAttribute('stroke-dashoffset'), '0');
  assert.equal(attack.getAttribute('stroke-dashoffset'), '0');
});

test('canonical sport shoe tables share stable stats and keep stacked dash recovery bounded', async () => {
  const {jordanStats,rollerStats,isRollerProtected,dashCooldown,dashSpeed}=await import('../src/content.js?v=39');
  const p={shoes:'jordans',itemLevels:{jordans:1},weapons:['sword'],activeSlot:0};
  for(let l=1;l<=6;l++){p.itemLevels.jordans=l;assert.equal(jordanStats(p).dmg,[4,5,6,7,8,10][l-1]);assert.equal(jordanStats(p),jordanStats(p));}
  p.headgear='hood';p.weapons=['vampire'];p.itemLevels.hood=p.itemLevels.vampire=6;assert.equal(dashCooldown(p),Math.max(.25,1.05*.55*.56*.85));
  assert(Math.abs(dashSpeed(p)-290*1.2*1.28)<1e-8);
  p.shoes='rollers';p.itemLevels.rollers=6;assert.equal(dashSpeed(p),290*1.2);p.vx=102;p.vy=0;assert(isRollerProtected(p));
  p.vx=0;p.rollerGrace=.1;assert(isRollerProtected(p));p.shoes=null;assert(!isRollerProtected(p));assert.equal(rollerStats(p),null);
});

test('solid props block actors by opt-in, allow outward escape, and leave walls and weapon sightlines unchanged', async () => {
  const {moveWithCollision,collidesProps,hasLineOfSight}=await import('../src/world.js?v=98');
  const {game}=meleeFixture('sword'),f=game.curFloor;
  for(const type of ['barrel','chest']){
    const prop={type,x:240,y:240,hp:1};f.props=[prop];
    const actor={x:200,y:240};moveWithCollision(f,actor,80,0,6,true);assert(actor.x<=227);
    const flying={x:200,y:240};moveWithCollision(f,flying,80,0,6);assert.equal(flying.x,280);
    assert(!collidesWorld(f,240,240,6));assert(hasLineOfSight(f,200,240,280,240));assert(collidesProps(f,240,240,6));
    const stuck={x:240,y:240};moveWithCollision(f,stuck,40,0,6,true);assert.equal(stuck.x,280);
    prop.hp=0;moveWithCollision(f,actor,80,0,6,true);assert(actor.x>280);
  }
});

test('Jordans swept sprite strikes hit once, scale independently of the held weapon, and break elite guards', async () => {
  const random=Math.random;Math.random=()=>.99;
  try {
    for(const level of [1,6]){
      const {player:p,enemy:e,game,combat}=meleeFixture('flame');p.shoes='jordans';p.itemLevels={jordans:level};p.crownJewels=2;p.buff={id:'berserk'};
      p.dashCd=0;combat.dash({x:1,y:0});const hp=e.hp;const prevX=p.x;p.x+=44;combat.dashStrike(prevX,p.y);
      assert.equal(hp-e.hp,(level===1?4:10)*2+2);combat.dashStrike(prevX,p.y);assert.equal(hp-e.hp,(level===1?4:10)*2+2);
      p.dashTime=0;combat.dashStrike(prevX,p.y);assert.equal(hp-e.hp,(level===1?4:10)*2+2);
    }
    for(const level of [3,4]){
      const {player:p,enemy:e,combat}=meleeFixture('sword','knight');p.shoes='jordans';p.itemLevels={jordans:level};e.shieldUp=true;
      combat.dash({x:1,y:0});const prev=p.x;p.x+=40;combat.dashStrike(prev,p.y);assert.equal(e.shieldUp,level<4);assert.equal(e.hp<200,level>=4);
    }
  } finally {Math.random=random;}
});

test('pure Jordan kills award all sneaker tiers and a double-dash trophy without Fire Sword credit', async () => {
  const {createAchievementState}=await import('../src/achievements.js?v=38');const {player:p,game,combat}=meleeFixture('flame');const f=game.curFloor;
  game.achievements=createAchievementState();p.shoes='jordans';f.enemies=[];
  for(let n=0;n<35;n++){
    if(n%2===0){p.dashCd=0;combat.dash({x:1,y:0});}
    const e=makeEnemy('bat',{x:262,y:240},1);e.hp=1;f.enemies.push(e);p.x=284;p.y=240;
    combat.dashStrike(240,240);
  }
  for(const id of ['jordan_kills_1','jordan_kills_2','jordan_kills_3','jordan_bowling'])assert(game.achievements.unlockedIds.has(id),id);
  assert.equal(game.achievements.counters.fireSwordKills,0);
});

test('Jordan dashes smash barrels and chests before moving but stop cleanly at a sealed Sovereign Chest', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();const {game:g,combat,updatePlayer}=h,p=g.player,f=g.curFloor;
  f.props=[];f.enemies=[];p.x=200;p.y=170;p.shoes='jordans';
  const barrel={type:'barrel',x:218,y:170,hp:1},chest={type:'chest',x:240,y:170,hp:1};f.props=[barrel,chest];
  combat.dash({x:1,y:0});updatePlayer(.15);assert.equal(barrel.hp,0);assert.equal(chest.hp,0);assert(p.x>240);
  p.x=200;p.y=170;p.dashCd=0;p.dashTime=0;
  const locked={type:'chest',sovereignChest:true,locked:true,x:225,y:170,hp:1};f.props=[locked];f.enemies=[{hp:100,sovereignGuard:true,x:330,y:200}];
  combat.dash({x:1,y:0});updatePlayer(.15);assert.equal(locked.hp,1);assert(p.x<=225-13.2);
});

test('Roller shield blocks body contacts, grabs and theft but not active Zombie swipes or projectiles', async () => {
  for(const type of ['thief','knight','vampire','bear','mummy']){
    const {player:p,enemy:e,game,combat}=meleeFixture('sword',type);p.shoes='rollers';p.vx=200;p.vy=0;p.invuln=0;p.dashTime=0;e.x=p.x;e.y=p.y;e.atkCd=0;
    game.coins=100;combat.updateEnemies(.01);assert.equal(p.hp,8,type);assert(!p.grabbedBy,type);assert.equal(game.coins,100,type);
  }
  const {player:p,enemy:e,game,combat}=meleeFixture('sword','zombie');p.shoes='rollers';p.vx=200;p.invuln=0;e.x=p.x+12;e.y=p.y;e.atkCd=0;
  combat.updateEnemies(.01);assert(p.hp<8);const before=p.hp;p.invuln=0;game.curFloor.enemies=[];
  game.projectiles=[{from:'enemy',kind:'bolt',x:p.x,y:p.y,vx:0,vy:0,life:2,dmg:1,color:'#fff'}];combat.updateProjectiles(.01);assert(p.hp<before);
});

test('Rollers bounce on crates with intact tangent momentum, turn grace and a Legendary speed burst', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {rollerStats,isRollerProtected}=await import('../src/content.js?v=39');
  const h=await gameFixture();h.startNewRun();const {game:g,input,updatePlayer}=h,p=g.player,f=g.curFloor;
  f.props=[{type:'barrel',x:225,y:170,hp:1}];p.shoes='rollers';p.itemLevels.rollers=6;p.x=210;p.y=170;p.vx=200;p.vy=80;
  input.movement=()=>({x:0,y:0});const decay=Math.pow(.85,1);updatePlayer(1/60);
  assert(Math.abs(p.vx+200*decay*.96)<1e-8);assert(Math.abs(p.vy-80*decay)<1e-8);assert.equal(p.rollerBoostT,.25);assert(isRollerProtected(p));
  f.props=[];p.vx=p.vy=0;p.rollerGrace=.4;updatePlayer(.1);assert(Math.abs(p.rollerGrace-.3)<1e-8);
  input.movement=()=>({x:1,y:0});p.vx=0;p.vy=0;p.rollerBoostT=.25;updatePlayer(.01);assert(Math.abs(p.vx-108*rollerStats(p).moveMult*1.15*.085)<1e-8);
  p.shoes=null;updatePlayer(.01);assert.equal(p.rollerGrace,0);assert.equal(p.rollerBoostT,0);
});

test('grounded enemy chase stops at crates while flying species cross them, and ordinary weapons can still smash them', () => {
  for(const type of ['zombie','knight','bat','thief','dynamiter']){
    const {player:p,enemy:e,game,combat}=meleeFixture('sword',type);const f=game.curFloor;
    p.x=360;p.y=240;e.x=180;e.y=240;e.spd=100;e.atkCd=100;e.state='chase';
    if(type==='dynamiter'){e.mineCd=100;e.roamT=100;e.roamAngle=0;p.x=420;}
    f.props=[{type:'barrel',x:240,y:240,hp:1}];
    for(let i=0;i<100;i++)combat.updateEnemies(.02);
    if(['zombie','knight'].includes(type))assert(e.x<227,type);else assert(e.x>250,type);
  }
  const {player:p,game,combat}=meleeFixture('sword');game.curFloor.enemies=[];
  const crate={type:'barrel',x:p.x+18,y:p.y,hp:1};game.curFloor.props=[crate];combat.attack();assert.equal(crate.hp,0);
});

test('pettable cats obey the same solid-crate layer as walking actors', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();const g=h.game,f=g.curFloor;
  g.player.x=300;g.player.y=200;f.enemies=[];f.props=[{type:'barrel',x:220,y:170,hp:1}];
  const cat=f.cats[0];f.cats=[cat];cat.x=200;cat.y=170;cat.vx=60;cat.vy=0;cat.moveT=100;cat.petCd=100;
  for(let n=0;n<30;n++)h.update(1/60);assert(cat.x<=207);assert.equal(cat.y,170);
  f.props[0].hp=0;for(let n=0;n<30;n++)h.update(1/60);assert(cat.x>220);
});

test('Tung and Sahur crate pixel art compiles with exact dimensions and warm wood palette', async () => {
  const {defineSprites}=await import('../src/sprite-art.js?v=10');const sprites=new Map();
  defineSprites((id,palette,rows,height=rows.length,width=rows[0].length)=>sprites.set(id,{palette,rows,height,width}));
  for(const id of ['tung0','tung1','tung_bonk']){
    const s=sprites.get(id);assert.equal(s.width,16);assert.equal(s.height,18);assert.equal(s.palette.l,'#c47239');assert.equal(s.palette.w,'#f4eee6');assert.equal(s.palette.c,'#8f1b26');
  }
  assert.equal(sprites.get('tung0').rows[0],'....oooooooo....');assert.equal(sprites.get('tung1').rows[0],'................');
  const crate=sprites.get('prop_sahur_crate');assert.equal(crate.width,16);assert.equal(crate.height,12);assert.equal(crate.palette.l,'#c4925a');
});

test('mud club summons safely from minimal fixtures, shaves active cooldown and caps live Tungs at every tier', async () => {
  const {sahurStats}=await import('../src/content.js?v=39');
  for(let level=1;level<=6;level++){
    const {player:p,enemy:e,game,combat}=meleeFixture('mudmud');p.itemLevels={mudmud:level};
    combat.attack();assert.equal(game.tungs.length,1);assert.equal(p.sahurCd,sahurStats(p).cd);assert.equal(game.tungs[0].hp,sahurStats(p).hp);
    p.sahurCd=5;p.atkCd=0;game.hitStop=0;e.x=p.x+22;e.y=p.y;e.hp=200;combat.attack();assert.equal(p.sahurCd,4.4);
    for(let n=0;n<6;n++){p.sahurCd=p.atkCd=game.hitStop=0;e.x=p.x+22;e.y=p.y;e.hp=200;combat.attack();}
    assert.equal(game.tungs.length,sahurStats(p).maxTungs);
  }
  const {game,player:p,combat}=meleeFixture('mudmud');game.curFloor.depth=0;p.itemLevels={mudmud:6};
  for(let n=0;n<4;n++){p.atkCd=p.sahurCd=game.hitStop=0;combat.attack();}
  assert.equal(game.tungs.length,1);assert.equal(game.tungs[0].life,2.5);assert(!game.tungs[0].canPlaceCrates);assert(!game.tungs[0].swingsBat);
  combat.updateTungs(3);assert.equal(game.tungs.length,0);assert.equal(game.curFloor.props.length,0);
});

test('Sahur crates plant on safe floors, recycle a ten-crate budget and expire without dropping loot', () => {
  const {game,player:p,combat}=meleeFixture('mudmud');game.curFloor.enemies=[];p.itemLevels={mudmud:6};combat.attack();
  const t=game.tungs[0],f=game.curFloor;t.spd=0;t.roamAngle=0;t.roamT=100;t.life=100;
  for(let n=0;n<14;n++){t.x=96+(n%7)*40;t.y=96+Math.floor(n/7)*60;t.crateCd=0;combat.updateTungs(.01);}
  assert.equal(f.props.filter(pr=>pr.summoned&&pr.hp>0).length,10);assert.equal(f.props.length,10);assert.equal(f.pickups.length,0);
  const count=f.props.length;t.canPlaceCrates=false;combat.updateTungs(11);assert(f.props.every(pr=>pr.hp===0));assert.equal(f.pickups.length,0);
  t.x=136;t.y=96;t.crateCd=0;t.canPlaceCrates=true;f.grid[4][5]=T.DOWN;combat.updateTungs(.01);assert.equal(f.props.length,count);assert(f.props.every(pr=>pr.hp===0));
});

test('Splinter Golf launches exactly three wood shards from a zero-loot crate and shards hit foes without chaining crates', () => {
  const {player:p,enemy:e,game,combat}=meleeFixture('mudmud');const f=game.curFloor;f.enemies=[];
  const crate={type:'sahurCrate',summoned:true,x:p.x+18,y:p.y,hp:1,life:10};f.props=[crate];combat.attack();
  assert.equal(crate.hp,0);assert.equal(f.pickups.length,0);assert.equal(game.projectiles.length,3);assert(game.projectiles.every(s=>s.kind==='splinter'&&s.dmg===2.5));
  const second={...crate,x:p.x+25,hp:1};f.props.push(second);e.x=p.x+45;e.y=p.y;e.hp=200;f.enemies=[e];combat.updateProjectiles(.10);
  assert(e.hp<200);assert.equal(second.hp,1);assert.equal(f.pickups.length,0);
});

test('Tungs redirect visible melee, Knight grabs, ranged aim and hexes without populating a navigation cache', () => {
  for(const type of ['zombie','knight','skeleton','cultist']){
    const {player:p,enemy:e,game,combat}=meleeFixture('mudmud',type);p.itemLevels={mudmud:6};
    combat.attack();const t=game.tungs[0];t.x=300;t.y=240;t.hurtFlash=0;e.x=310;e.y=240;e.state='chase';e.atkCd=0;e.spd=0;
    p.x=100;p.y=100;p.invuln=0;const hp=t.hp;combat.updateEnemies(.02);
    assert.equal(game.curFloor.navigation,undefined);
    assert.equal(p.hp,8,type);assert(!p.grabbedBy,type);
    if(type==='zombie'||type==='knight')assert(t.hp<hp,type);
    if(type==='skeleton'){const shot=game.projectiles.find(s=>s.from==='enemy');assert(shot);assert(shot.vx<0);}
    if(type==='cultist'){assert.equal(game.hexes[0].x,t.x);assert.equal(game.hexes[0].y,t.y);}
  }
});

test('grounded enemies break summoned crates under pressure and a lunging Minotaur shatters and stuns', () => {
  for(const type of ['zombie','minotaur']){
    const {player:p,enemy:e,game,combat}=meleeFixture('sword',type);const f=game.curFloor;
    p.x=360;p.y=240;e.x=221;e.y=240;e.spd=80;e.state='chase';e.atkCd=100;
    const crate={type:'sahurCrate',summoned:true,x:240,y:240,hp:1,life:10};f.props=[crate];
    if(type==='minotaur'){e.state='lunge';e.stateT=1;e.chargeAngle=0;}
    for(let i=0;i<60&&crate.hp>0;i++)combat.updateEnemies(.02);
    assert.equal(crate.hp,0,type);if(type==='minotaur')assert.equal(e.state,'stunned');assert.equal(f.pickups.length,0);
  }
});

test('Legendary Tungs deal four flat bat damage without Jewel scaling and earn both surprise unlocks', async () => {
  const {createAchievementState}=await import('../src/achievements.js?v=38');const {player:p,enemy:e,game,combat}=meleeFixture('mudmud');
  game.achievements=createAchievementState();game.curFloor.enemies=[];p.itemLevels={mudmud:6};p.crownJewels=10;
  for(let n=0;n<3;n++){p.atkCd=p.sahurCd=game.hitStop=0;combat.attack();}
  assert(game.achievements.unlockedIds.has('tung_swarm'));const t=game.tungs[0];game.tungs=[t];t.x=300;t.y=240;t.spd=0;t.batCd=0;t.roamT=100;
  e.x=315;e.y=240;e.hp=20;game.curFloor.enemies=[e];combat.updateTungs(.01);assert.equal(e.hp,16);assert.equal(t.bonkAnim,.22);
  e.hp=1;e.isInitial=true;t.batCd=0;combat.updateTungs(.01);assert(e.hp<=0);assert(game.achievements.unlockedIds.has('osha_violation'));
});

test('enemy projectiles and explosions damage Tungs and shatter Sahur crates without loot', () => {
  const {game,combat,player:p}=meleeFixture('mudmud');game.curFloor.enemies=[];combat.attack();const t=game.tungs[0];t.x=300;t.y=240;t.hp=20;
  game.projectiles=[{from:'enemy',x:270,y:240,vx:340,vy:0,life:1,dmg:3,color:'#fff',kind:'bolt'}];combat.updateProjectiles(.1);assert.equal(t.hp,17);assert.equal(game.projectiles.length,0);
  const crate={type:'sahurCrate',summoned:true,x:320,y:240,hp:1,life:10};game.curFloor.props=[crate];
  game.hexes=[{x:310,y:240,r:38,dmg:2,life:0,maxLife:1}];combat.updateHexes(.01);assert.equal(t.hp,15);assert.equal(crate.hp,0);assert.equal(game.curFloor.pickups.length,0);
  p.x=100;p.y=100;t.hurtFlash=0;game.mines=[{x:t.x,y:t.y,r:12,blastR:44,life:10,armT:0}];combat.updateMines(.01);assert.equal(t.hp,11);
});

test('Sahur HUD charge, simulation lifecycle and pre-baked companion rendering remain Node safe', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const h=await gameFixture();h.startNewRun();const {game:g,elements,combat,renderer,metrics}=h,p=g.player;
  p.weapons=['mudmud'];h.refreshHud();assert.equal(elements.get('weaponMeter').hidden,false);assert.equal(elements.get('weaponMeter').title,'Tung ready');
  combat.attack();h.refreshHud();assert.equal(elements.get('weaponMeter').title,'Tung recharging');assert.equal(elements.get('weaponMeter').value,0);
  g.tungs[0].life=2;h.updatePlayer(.5);h.refreshHud();assert(elements.get('weaponMeter').value>0);
  metrics.draws=[];renderer.draw(g);assert(metrics.draws.some(d=>d.source===SPRITES.tung0||d.source===SPRITES.tung1));
  h.enterFloor(1,false);assert.equal(g.tungs.length,0);g.mode='gameover';h.startNewRun();assert.equal(g.tungs.length,0);assert.equal(g.player.sahurCd,0);
  const minimal=meleeFixture('sword');assert.doesNotThrow(()=>minimal.combat.updateTungs(.01));
});

test('aggro ignores dead, distant and walled-off Tungs and paused companion timers stay frozen', () => {
  const {player:p,enemy:e,game,combat}=meleeFixture('mudmud','cultist');game.curFloor.enemies=[];combat.attack();const t=game.tungs[0];game.curFloor.enemies=[e];
  p.x=240;p.y=240;e.x=340;e.y=240;e.atkCd=0;e.state='chase';t.x=400;t.y=240;
  for(const kind of ['dead','far','wall']){
    t.hp=40;t.life=18;t.x=400;t.y=240;e.atkCd=0;e.state='chase';game.hexes=[];
    if(kind==='dead')t.hp=0;if(kind==='far')t.x=550;
    if(kind==='wall')game.curFloor.grid[10][15]=T.WALL;
    combat.updateEnemies(.01);assert.equal(game.hexes[0].x,p.x,kind);assert.equal(game.hexes[0].y,p.y,kind);
    game.curFloor.grid[10][15]=T.FLOOR;
  }
  game.paused=true;const life=t.life;combat.updateTungs(100);assert.equal(t.life,life);
});

test('Snack-Phase sprites have exact dimensions and the held totem disappears for active chomps', async () => {
  const {defineSprites}=await import('../src/sprite-art.js?v=10');const sprites=new Map();
  defineSprites((id,palette,rows,height=rows.length,width=rows[0].length)=>sprites.set(id,{palette,rows,width,height}));
  for(const [id,w,h] of [['wpn_ghostraffe',16,16],['fx_ghostraffe_head_open',18,12],['fx_ghostraffe_head_shut',18,12],['proj_cud',12,9]]){
    assert.equal(sprites.get(id).width,w);assert.equal(sprites.get(id).height,h);
  }
  assert.equal(sprites.get('wpn_ghostraffe').palette.o,'#141712');assert.equal(sprites.get('wpn_ghostraffe').palette.e,'#54ff9f');
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game:g,renderer,metrics}=await gameFixture();g.player.weapons=['ghostraffe'];g.curFloor.enemies=[];g.player.x=g.camX=200;g.player.y=g.camY=170;
  metrics.draws=[];renderer.draw(g);assert(metrics.draws.some(d=>d.source===SPRITES.wpn_ghostraffe));
  const gradients=metrics.gradients.length,creates=metrics.canvasCreates;metrics.captureFills=true;metrics.fills=[];metrics.draws=[];
  g.slashes=[{weaponId:'ghostraffe',x:200,y:170,angle:0,range:150,life:.11,maxLife:.22}];renderer.draw(g);
  assert(!metrics.draws.some(d=>d.source===SPRITES.wpn_ghostraffe));assert.equal(metrics.draws.filter(d=>d.source===SPRITES.fx_ghostraffe_head_shut).length,1);
  assert(metrics.fills.some(f=>f.style==='#9cf5b2'&&f.args[3]===2));assert(metrics.fills.some(f=>f.style==='#e3c76b'&&f.args[3]===6));
  g.slashes[0].angle=Math.PI;g.slashes[0].swallowed=true;g.slashes[0].life=.20;renderer.draw(g);
  assert.equal(metrics.gradients.length,gradients);assert.equal(metrics.canvasCreates,creates);
});

test('Ghostraffe tip jaws guarantee a 1.6x chomp while neck hits use normal damage', () => {
  const random=Math.random;Math.random=()=>.99;
  try {
    for(const tip of [false,true]){
      const {player:p,enemy:e,game,combat}=meleeFixture('ghostraffe');e.x=p.x+(tip?118:55);e.y=p.y;
      combat.attack();assert(Math.abs(200-e.hp-(tip?8.8:5.5))<1e-8);assert.equal(Boolean(game.slashes[0].tipChomp),tip);
      if(tip)assert.equal(e.slowT,.35);
    }
  } finally {Math.random=random;}
});

test('Ghostraffe swallows shots up to tier caps, cracks Void Orbs three times, and fires loaded Cud before reloading', async () => {
  for(const [level,cap] of [[1,1],[4,2],[6,3]]){
    const {player:p,game,combat}=meleeFixture('ghostraffe');game.curFloor.enemies=[];p.itemLevels={ghostraffe:level};
    game.projectiles=Array.from({length:5},(_,n)=>({from:'enemy',x:p.x+40+n*8,y:p.y,hp:1,color:'#fff'}));
    combat.attack();assert.equal(p.ghostCud,cap);assert(game.slashes[0].swallowed);assert.equal(game.slashes[0].cudFired,false);
    p.atkCd=game.hitStop=0;combat.attack();assert.equal(p.ghostCud,cap-1);assert(game.projectiles.some(s=>s.kind==='spectralCud'&&s.phasing));assert(game.slashes.at(-1).cudFired);
  }
  const {player:p,game,combat}=meleeFixture('ghostraffe');game.curFloor.enemies=[];
  const orb={from:'enemy',kind:'voidOrb',x:p.x+60,y:p.y,hp:3,color:'#a83dff'};game.projectiles=[orb];
  for(let n=0;n<3;n++){p.atkCd=game.hitStop=0;combat.attack();assert.equal(p.ghostCud||0,n===2?1:0);}
});

test('Spectral Cud pierces stone and enemies, earns Chew Your Food, and updates the HUD charge meter', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {game:g,combat,refreshHud,elements}=await gameFixture();
  g.mode='play';const p=g.player,f=g.curFloor;p.x=180;p.y=170;p.weapons=['ghostraffe'];p.fx=1;p.fy=0;f.props=[];f.enemies=[];g.arrival=null;
  g.projectiles=[{from:'enemy',x:220,y:170,hp:1,color:'#fff'}];combat.attack();refreshHud();assert.equal(elements.get('weaponMeter').title,'Spectral Cud 1/1');assert.equal(elements.get('weaponMeter').value,1);
  for(let ty=0;ty<f.h;ty++)f.grid[ty][10]=T.WALL;
  const e=makeEnemy('zombie',{x:350,y:170},1);e.hp=6;f.enemies=[e];p.atkCd=g.hitStop=0;combat.attack();refreshHud();
  assert.equal(elements.get('weaponMeter').title,'Eat shots to charge Cud');combat.updateProjectiles(.5);assert(e.hp<=0);assert(g.achievements.unlockedIds.has('cud_spitter'));
});

test('wall-phase vacuum tags and pulls only eligible consumables while preserving special pickups and exact coin values', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {game:g,combat,updatePickups}=await gameFixture();g.mode='play';
  const p=g.player,f=g.curFloor;p.x=180;p.y=170;p.weapons=['ghostraffe'];p.fx=1;p.fy=0;p.hp=5;p.maxHp=12;f.props=[];f.enemies=[];g.arrival=null;
  for(let ty=0;ty<f.h;ty++)f.grid[ty][9]=T.WALL;
  f.pickups=['coin','gem','diamond','vial','heart','snail','crownJewel','reliquary','scroll','weapon','gear','shoes','lamp','crown'].map(kind=>({kind,x:270,y:170,val:kind==='diamond'?200:10,bonusId:'heal2'}));
  combat.attack();assert(f.pickups.slice(0,5).every(i=>i.yoinked));assert(f.pickups.slice(5).every(i=>!i.yoinked));
  const protectedItems=f.pickups.slice(5);updatePickups(.25);assert.equal(g.coins,220);assert.equal(f.pickups.length,protectedItems.length);assert(protectedItems.every(i=>i.x===270&&i.y===170));
  p.hp=p.maxHp;const heart={kind:'heart',x:270,y:170};f.pickups.push(heart);p.atkCd=g.hitStop=0;combat.attack();assert(!heart.yoinked);
  p.ultra=true;p.hp=0;p.maxHp=1;p.atkCd=g.hitStop=0;combat.attack();assert(!heart.yoinked);
});

test('Legendary jaws execute five eligible foes, heal every fourth gulp, respect Ultra and never execute bosses', async () => {
  const {createAchievementState}=await import('../src/achievements.js?v=38');const {player:p,game,combat}=meleeFixture('ghostraffe');
  p.itemLevels={ghostraffe:6};p.hp=5;game.achievements=createAchievementState();game.curFloor.enemies=[];
  const eat=(e)=>{e.x=p.x+154;e.y=p.y;game.curFloor.enemies=[e];p.atkCd=game.hitStop=0;combat.attack();};
  for(let n=0;n<5;n++){const e=makeEnemy('zombie',{x:0,y:0},1);e.hp=10;e.maxHp=100;eat(e);assert(e.hp<=0);}
  assert.equal(p.ghostGulps,5);assert.equal(p.hp,6);assert(game.achievements.unlockedIds.has('swallow_whole'));
  for(const flags of [{isFloorBoss:true},{type:'lich'},{isGravelord:true},{sovereignGuard:true}]){
    const e=makeEnemy('zombie',{x:0,y:0},1);Object.assign(e,flags,{hp:100,maxHp:1000});eat(e);assert(e.hp>0);assert.equal(p.ghostGulps,5);
  }
  p.ultra=true;p.hp=1;p.maxHp=2;p.ghostGulps=7;const e=makeEnemy('zombie',{x:0,y:0},1);e.hp=1;eat(e);assert.equal(p.hp,1);
});

test('crimson invader frames and Phantom Soul compile with exact pixels and fixed hitbox skins', async () => {
  const {defineSprites}=await import('../src/sprite-art.js?v=10');
  const {getEnemySprite,usesWardenSkin,bodyHitTime}=await import('../src/enemy-body.js?v=12');
  const art=new Map();defineSprites((id,palette,rows,h=rows.length,w=rows[0].length)=>art.set(id,{palette,rows,w,h}));
  for(const id of ['en_invader','en_invader0','en_invader1']){
    const a=art.get(id);assert.equal(a.w,16);assert.equal(a.h,16);assert.equal(a.palette.e,'#ff243c');assert.equal(a.palette.c,'#961c2e');
    assert(a.rows.every(row=>[...row].every(px=>px==='.'||a.palette[px])));
  }
  assert.equal(art.get('item_soul').w,14);assert.equal(art.get('item_soul').h,14);
  const e=makeEnemy('invader',{x:200,y:200},1,true,false,true);
  assert.equal(e.isInitial,false);assert.equal(e.isFloorBoss,false);assert.equal(e.isInvader,true);
  e.isInitial=true;e.wardenBuffs=['hp','spd'];assert.equal(usesWardenSkin(e),false);
  e.walkAnim=1;assert.equal(getEnemySprite(e),'en_invader1');e.walkAnim=2;assert.equal(getEnemySprite(e),'en_invader0');
  assert.notEqual(bodyHitTime(e,150,200,100,0,2),Infinity);
});

test('invader selection excludes self, deduplicates nicknames, respects mode and samples only three distinct others', async () => {
  const {normalizeNick,pickInvaderProfile}=await import('../src/invaders.js?v=9');
  const random=Math.random;
  const pool=[{name:' ANDRZEJ ',weapon:'laser'}, {name:'Alpha',weapon:'grass'}, {name:'alpha',weapon:'colt'},
    {name:'Beta',weapon:'ghostraffe'},{name:'Gamma',weapon:'constructor',hat:'invalid',shoes:'invalid'}, {name:'Fourth',weapon:'flame'},
    {name:'Ultra Stranger',mode:'ultra',weapon:'sword'}];
  try {
    assert.equal(normalizeNick(' AnDrZeJ '),'andrzej');
    for(const [roll,name] of [[0,'Alpha'],[.34,'Beta'],[.9999,'Gamma']]){
      Math.random=()=>roll;const profile=pickInvaderProfile('normal','andrzej',pool);assert.equal(profile.name,name);assert.equal(profile.mode,'normal');
      if(name==='Gamma'){assert.equal(profile.weapon,'sword');assert.equal(profile.hat,null);assert.equal(profile.shoes,null);}
    }
    for(const mode of ['normal','ultra']){
      const p=pickInvaderProfile(mode,' Ashen Pip ',[{name:'ashen pip',mode}]);assert.notEqual(normalizeNick(p.name),'ashen pip');
    }
    for(const nick of ['Sir Cask','Old Maren','Wick','Ashen Pip'])assert.notEqual(normalizeNick(pickInvaderProfile('normal',nick,[]).name),normalizeNick(nick));
  } finally {Math.random=random;}
});

test('invader pools sort and sanitize saved runs, survive corrupt storage, and make only one silent prefetch', async t => {
  const {cacheInvaderRuns,loadCachedInvaders,loadLocalOtherRuns,pickInvaderProfile,prefetchInvaders}=await import('../src/invaders.js?v=9');
  const {lootLocker}=await import('../src/lootlocker-config.js');const {runScore}=await import('../src/ranking.js?v=40');
  const saved=globalThis.localStorage,key=lootLocker.gameKey;const values=new Map();
  globalThis.localStorage={get length(){return values.size;},key:i=>[...values.keys()][i],getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  const run=(name,depth,mode='normal')=>({id:name,name,mode,depth,coins:12,elapsedMs:1000,victory:false,fate:'Lost',weapon:'katana',hat:'hood',shoes:'jordans'});
  try {
    values.set('cask_catacomb_runs/old',JSON.stringify(run('Other',3)));values.set('cask_catacomb_runs/self',JSON.stringify(run('Me',6)));
    values.set('cask_catacomb_runs/ultra',JSON.stringify(run('Ultra',8,'ultra')));values.set('cask_catacomb_runs/bad','!');
    assert.deepEqual(loadLocalOtherRuns('normal').map(p=>p.name),['Me','Other']);
    assert.equal(pickInvaderProfile('normal','me').name,'Other');
    cacheInvaderRuns('normal',[run('Low',1),run('Top',9)]);assert.deepEqual(loadCachedInvaders('normal').map(p=>p.name),['Top','Low']);
    assert.equal(JSON.parse(values.get('cask_catacomb_invaders_v1')).normal[0].rank,1);
    let requests=0,boards=0;const top=run('Online',8);
    t.mock.method(globalThis,'fetch',async url=>{requests++;if(url.endsWith('/session/guest'))return Response.json({session_token:'invasion-test'});
      boards++;assert.equal(new URL(url).searchParams.get('count'),'15');return Response.json({items:[{member_id:top.id,metadata:JSON.stringify(top),score:runScore(top)}],pagination:{next_cursor:0,total:1}});});
    lootLocker.gameKey='';await prefetchInvaders('normal');assert.equal(requests,0);
    lootLocker.gameKey='test-invaders';await prefetchInvaders('normal');await prefetchInvaders('normal');await prefetchInvaders('ultra');assert.equal(boards,1);
    assert.equal(loadCachedInvaders('normal')[0].name,'Online');
    values.set('cask_catacomb_invaders_v1','{broken');assert.doesNotThrow(()=>pickInvaderProfile('normal','Online'));
    delete globalThis.localStorage;assert.doesNotThrow(()=>pickInvaderProfile('ultra','Ashen Pip'));assert.deepEqual(loadLocalOtherRuns('normal'),[]);
  } finally {globalThis.localStorage=saved;lootLocker.gameKey=key;}
});

test('invasion rolls use a strict ten-percent boundary on boot and every fresh run, reset Souls, and sync renamed players', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const random=Math.random;
  try {
    Math.random=()=>.0999;const h=await gameFixture();assert.equal(h.game.invasionRun,true);assert.equal(h.game.invasionFloor,1);
    for(const [roll,floorRoll,flag,floor] of [[.0999,0,true,1],[.10,.99999,false,10],[.9,.5,false,6]]){
      h.game.mode='gameover';h.game.invaderSoul={name:'Past Soul'};h.game.invasionTriggered=h.game.invasionDefeated=true;
      const seq=[.5,.5,roll,floorRoll];Math.random=()=>seq.length?seq.shift():.5;h.startNewRun();
      assert.equal(h.game.invasionRun,flag);assert.equal(h.game.invasionFloor,floor);assert.equal(h.game.invaderSoul,null);
      assert.equal(h.game.invasionTriggered,false);assert.equal(h.game.invasionDefeated,false);
    }
    const name=h.elements.get('playerName');name.value='  Andrzej  ';name.dispatch('change');assert.equal(h.game.playerName,'Andrzej');
  } finally {Math.random=random;}
});

test('the Barkeep hints at a Dark Spirit only on invasion runs, with or without healing', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();const g=h.game,p=g.player,k=g.curFloor.barkeep;
  p.x=k.x+30;p.y=k.y;
  for(const active of [false,true])for(const hurt of [false,true]){
    g.invasionRun=active;g.time=g.nextInteraction;p.hp=hurt?2:p.maxHp;h.interact();
    const text='"'+(hurt?'Drink up. ':'')+k.rumor+'"'+(active?'\nOh, did you just feel a cold breeze, too?':'');
    assert.equal(h.elements.get('toastDesc').textContent,text);assert.equal(g.toastTimer,active?6.6:4.8);assert.equal(p.hp,p.maxHp);
  }
});

test('only the selected dungeon floor has a non-start trigger and arrival never spawns an invader', async () => {
  for(let depth=1;depth<=10;depth++){
    const f=generateDungeonFloor(depth,null,null,null,null,depth),trig=f.invasionTrigger;
    assert(trig);assert(trig.roomIndex>=1);assert.equal(trig.room,f.rooms[trig.roomIndex]);assert.equal(trig.triggered,false);
    assert.equal(f.enemies.some(e=>e.isInvader),false);
    assert.equal(generateDungeonFloor(depth,null,null,null,null,depth===10?1:depth+1).invasionTrigger,undefined);
  }
  assert.equal(generateDungeonFloor(11,null,null,null,null,11).invasionTrigger,undefined);
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();const g=h.game;
  g.invasionRun=true;g.invasionFloor=4;g.gravelordRun=false;g.invaderProfileOverride={name:'Andrzej',weapon:'grass',hat:'hood',shoes:'rollers',rank:2};
  h.enterFloor(4,false);h.combat.updateInvasion(.01);assert.equal(g.curFloor.enemies.some(e=>e.isInvader),false);
  const trig=g.curFloor.invasionTrigger;g.player.x=trig.x;g.player.y=trig.y;g.arrival=null;
  g.paused=true;h.combat.updateInvasion(.01);assert.equal(g.invasionTriggered,false);g.paused=false;
  h.combat.updateInvasion(.01);const inv=g.curFloor.enemies.find(e=>e.isInvader);assert(inv);assert.equal(inv.invaderName,'Andrzej');
  assert.equal(inv.hp,44);assert.equal(inv.dmg,2);assert.equal(inv.spd,114);assert.equal(inv.archetype,'poker');assert.equal(inv.isInitial,false);assert.equal(inv.isFloorBoss,false);
  h.combat.updateInvasion(.01);assert.equal(g.curFloor.enemies.filter(e=>e.isInvader).length,1);
  for(const e of g.curFloor.enemies)if(e!==inv)e.hp=0;g.curFloor.stairsOpen=false;updateFloorClearance(g.curFloor);assert.equal(g.curFloor.stairsOpen,true);
  assert.equal(g.invasionTriggered,true);assert.equal(trig.triggered,true);
});

function invasionFighter(weapon='katana') {
  const h=meleeFixture('sword','invader'),e=h.enemy;
  Object.assign(e,{name:'Dark Spirit Andrzej',invaderName:'Andrzej',invaderRank:2,weaponId:weapon,headgear:'hood',shoes:'jordans',archetype:['grass','ghostraffe'].includes(weapon)?'poker':['bow','crossbow','colt','laser'].includes(weapon)?'ranged':'melee',state:'chase',spd:86,atkCd:0,walkAnim:0,dashCd:100,dashT:0});
  h.player.invuln=0;return h;
}

test('invader archetypes telegraph attacks, respect Tung aggro, and never invoke player weapon trees', () => {
  for(const w of ['katana','mudmud','vampire','icehammer','flame']){
    const {player:p,enemy:e,game:g,combat}=invasionFighter(w);combat.updateEnemies(.01);assert(p.hp<8,w);assert(e.swingAnim>0);
    assert.equal(g.tungs,undefined);assert.equal(g.curFloor.hasIce,undefined);assert.equal(g.vines.length,0);assert.equal(g.iceBursts.length,0);
    if(w==='mudmud')assert.equal(p.slowTimer,1.2);
    if(w==='vampire')assert(e.hp<=e.maxHp);
  }
  for(const w of ['grass','ghostraffe']){
    const {player:p,enemy:e,game:g,combat}=invasionFighter(w);e.x=p.x+60;combat.updateEnemies(.01);assert.equal(e.state,'aiming');assert.equal(p.hp,8);
    const locked=e.telegraphX;p.y+=40;combat.updateEnemies(.50);assert.equal(e.state,'chase');assert.equal(p.hp,8);assert.equal(e.telegraphX,locked);
    assert.equal(g.vines.length,0);assert.equal(g.tungs,undefined);
  }
  for(const w of ['crossbow','colt','laser','bow']){
    const {player:p,enemy:e,game:g,combat}=invasionFighter(w);e.x=p.x+110;combat.updateEnemies(.01);assert.equal(e.state,'aiming');
    const aimY=e.telegraphY;p.y+=30;combat.updateEnemies(.51);assert.equal(g.projectiles.length,w==='crossbow'?2:1);
    assert(g.projectiles.every(s=>s.kind==='invaderShot'&&s.ownerName===e.name));assert.equal(e.telegraphY,aimY);
  }
  const {player:p,enemy:e,game:g,combat}=invasionFighter();const t={x:e.x-12,y:e.y,hp:20,life:10,hurtFlash:0};g.tungs=[t];p.x-=100;
  combat.updateEnemies(.01);assert(t.hp<20);assert.equal(p.hp,8);
});

test('a coin-gremlin invader leaves special loot alone and drops safe gear, exact stolen gold and a collectible Soul', async () => {
  const {createAchievementState}=await import('../src/achievements.js?v=38');
  const {player:p,enemy:e,game:g,combat}=invasionFighter('colt');g.achievements=createAchievementState();p.x-=110;
  g.curFloor.pickups=[{kind:'coin',val:17,x:e.x+2,y:e.y},{kind:'gem',val:45,x:e.x,y:e.y},{kind:'diamond',val:200,x:e.x,y:e.y},{kind:'soul',soulName:'Other',x:e.x,y:e.y}];
  combat.updateEnemies(.01);assert.equal(e.stolenCoins,62);assert.deepEqual(g.curFloor.pickups.map(i=>i.kind),['diamond','soul']);
  g.curFloor.pickups=[];e.x=24;e.y=24;combat.damageEnemy(e,1000);assert.equal(g.invasionDefeated,true);assert(g.achievements.unlockedIds.has('invader_slain'));
  const drops=g.curFloor.pickups;assert.equal(drops.filter(i=>['coin','gem'].includes(i.kind)).reduce((n,i)=>n+i.val,0),522);
  assert(drops.some(i=>i.kind==='weapon'&&i.weaponId==='colt'));assert(drops.some(i=>i.kind==='soul'&&i.soulName==='Andrzej'&&i.soulRank===2));
  assert(drops.every(i=>!collidesWorld(g.curFloor,i.x,i.y,4)));
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();const game=h.game,f=game.curFloor;const player=game.player;
  player.x=200;player.y=170;const soul={kind:'soul',soulName:'Andrzej',soulRank:2,x:240,y:170,bob:0};f.pickups=[soul];
  h.updatePickups(1);assert.equal(soul.x,240);assert.equal(game.invaderSoul,null);player.x=240;h.updatePickups(.01);
  assert.deepEqual(game.invaderSoul,{name:'Andrzej',rank:2});assert(game.achievements.unlockedIds.has('soul_eater'));assert.equal(h.elements.get('soulSlot').hidden,false);
  const enemy=makeEnemy('zombie',{x:320,y:170},1);enemy.hp=100;f.enemies=[enemy];h.combat.damageEnemy(enemy,3);assert.equal(enemy.hp,95.5);
  enemy.hp=100;h.combat.damageEnemy(enemy,3,0,0,false,0,false,false);assert.equal(enemy.hp,97);
  const zone=h.elements.get('joystickZone');zone.dispatch('pointerdown',{pointerId:601,clientX:80,clientY:50,isPrimary:true});
  player.x=200;player.y=170;h.updatePlayer(.01);assert(Math.abs(player.vx-108*1.12)<1e-8);
  game.mode='gameover';h.startNewRun();assert.equal(game.invaderSoul,null);assert.equal(h.elements.get('soulSlot').hidden,true);
});

test('invaders render real gear, nicknames and Souls using pre-baked sprites without frame-time canvas work', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {game:g,renderer,metrics}=await gameFixture();const e=makeEnemy('invader',{x:210,y:170},1);
  Object.assign(e,{invaderName:'Andrzej',weaponId:'grass',headgear:'hat',shoes:'rollers',walkAnim:1,facing:1});
  g.curFloor.enemies=[e];g.curFloor.pickups=[{kind:'soul',x:200,y:180,bob:0}];g.player.x=g.camX=200;g.player.y=g.camY=170;
  renderer.draw(g);const reads=metrics.imageReads,creates=metrics.canvasCreates,gradients=metrics.gradients.length;
  metrics.captureLabels=true;metrics.draws=[];renderer.draw(g);
  for(const spr of ['en_invader1','wpn_grass','gear_hat','item_soul'])assert(metrics.draws.some(d=>d.source===SPRITES[spr]),spr);
  assert(metrics.labels.some(l=>l.text==='Andrzej'));assert.equal(metrics.imageReads,reads);assert.equal(metrics.canvasCreates,creates);assert.equal(metrics.gradients.length,gradients);
});

test('invader epitaphs preserve the Dark Spirit nickname for contact, slashes and shots', async () => {
  const {runFate}=await import('../src/fate.js?v=87');
  assert.equal(runFate(false,{type:'invader',name:'Dark Spirit Andrzej'}),'Vanquished by Dark Spirit Andrzej');
  assert.equal(runFate(false,{kind:'invaderShot',ownerName:'Dark Spirit Andrzej'}),'Felled by Dark Spirit Andrzej');
  assert.equal(runFate(false,{kind:'invaderSlash',ownerName:'Dark Spirit Andrzej'}),'Cut down by Dark Spirit Andrzej');
});

test('an offline title prefetch fails silently once and never retries during dungeon updates', async t => {
  const {lootLocker}=await import('../src/lootlocker-config.js');
  const url=new URL('../src/invaders.js?v=9',import.meta.url);url.searchParams.set('test','network-failure');
  const {prefetchInvaders,pickInvaderProfile}=await import(url.href);const key=lootLocker.gameKey;let requests=0;
  t.mock.method(globalThis,'fetch',async()=>{requests++;throw new Error('offline');});
  try {
    lootLocker.gameKey='invasion-offline';await assert.doesNotReject(prefetchInvaders('normal'));await prefetchInvaders('normal');assert.equal(requests,1);
    assert(pickInvaderProfile('normal','Sir Cask').name!=='Sir Cask');
    lootLocker.gameKey='';const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();
    h.game.invasionRun=false;h.enterFloor(1,false);for(let n=0;n<10;n++)h.update(.01);assert.equal(requests,1);
  } finally {lootLocker.gameKey=key;}
});

test('approaching within 68 pixels triggers an invasion before entering its room, without accepting a self-profile override', () => {
  const {player:p,game:g,combat}=meleeFixture('sword');g.playerName='ANDRZEJ';g.invaderProfileOverride={name:' andrzej ',weapon:'laser'};
  p.x=315;p.y=252;g.curFloor.enemies=[];g.curFloor.depth=3;
  const room={x:14,y:9,w:3,h:3};g.curFloor.invasionTrigger={x:372,y:252,room,roomIndex:1,triggered:false};
  assert(p.x/24<room.x);combat.updateInvasion(.01);
  const inv=g.curFloor.enemies[0];assert(inv.isInvader);assert.notEqual(inv.invaderName.trim().toLowerCase(),'andrzej');
});

test('single-tier weapon weights cover twelve distinct weapons, boost Arrow and Ghostraffe, and retain Floor-1 Sahur', async () => {
  const {WEAPONS,weaponDropWeights,pickWeightedWeapon}=await import('../src/content.js?v=39');
  const base=weaponDropWeights(1),deep=weaponDropWeights(5);
  assert.equal(WEAPONS.mudmud.minFloor,1);assert.equal(deep.entries.length,12);assert.equal(new Set(deep.entries.map(w=>w.id)).size,12);
  assert.deepEqual(Object.fromEntries(Object.values(WEAPONS).map(w=>[w.id,[w.lootTier,w.lootWeight]])),{
    sword:['common',10],icehammer:['uncommon',9],mudmud:['rare',5],vampire:['uncommon',9],katana:['uncommon',9],flame:['uncommon',9],ghostraffe:['rare',8],crossbow:['common',9],grass:['uncommon',9],bow:['uncommon',12],colt:['uncommon',9],laser:['rare',6]});
  const weights=table=>Object.fromEntries(table.entries.map(w=>[w.id,w.weight]));const first=weights(base),later=weights(deep);
  assert('mudmud' in first);for(const id of ['sword','bow','katana','flame','colt','laser'])assert(first.mudmud<first[id]);
  assert.equal(Math.max(...Object.values(later)),later.bow);assert(later.ghostraffe>later.laser);assert(later.ghostraffe>later.mudmud);assert.equal(Math.min(...Object.values(later)),later.mudmud);
  for(const [depth,luck] of [[1,0],[5,0],[10,.5],[10,100]]){
    const table=weaponDropWeights(depth,luck);let before=0;
    for(const entry of table.entries){assert(entry.weight>0);assert.equal(pickWeightedWeapon(depth,luck,(before+entry.weight/2)/table.total),entry.id);before+=entry.weight;}
    assert(Math.abs(before-table.total)<1e-8);
  }
  assert.equal(pickWeightedWeapon(0), 'sword');assert.equal(pickWeightedWeapon(10,.5,-10),'sword');assert.equal(pickWeightedWeapon(10,.5,10),'laser');
});

function equipMaxLootLuck(p) {
  Object.assign(p,{weapons:['sword'],headgear:'hat',shoes:'nokia3310',lampLevel:6,itemLevels:{sword:6,hat:6,nokia3310:6},buff:{id:'luck'}});
}

function luckyLootFixture() {
  const h=meleeFixture('sword');h.game.floats=[];h.game.chips=[];
  h.combat=createCombat(h.game,{floatText:(x,y,text,color)=>h.game.floats.push({x,y,text,color}),particles:(x,y,color,count,speed)=>h.game.chips.push({x,y,color,count,speed})});
  return h;
}

test('max Luck and depth preserve exact category windows and both common weapon intervals', async () => {
  const {spawnLootAt}=await import('../src/world.js?v=98');const {playerLuck}=await import('../src/content.js?v=39');
  const p={};equipMaxLootLuck(p);p.lampLevel=1;assert.equal(playerLuck(p),.5);
  const random=Math.random,counts={weapon:0,gear:0,shoes:0,lamp:0},weapons=new Set();
  try {
    for(let i=0;i<500;i++){
      const seq=[.999,(i+.5)/500,((i%100)+.5)/100,.999];Math.random=()=>{assert(seq.length);return seq.shift();};
      const pickups=[],dropped=spawnLootAt(pickups,100,100,10,p,true);assert.equal(dropped,pickups[0]);assert.equal(pickups.length,1);
      counts[dropped.kind]++;if(dropped.kind==='weapon')weapons.add(dropped.weaponId);
    }
    assert.deepEqual(counts,{weapon:280,gear:85,shoes:85,lamp:50});assert(weapons.has('sword'));assert(weapons.has('crossbow'));
    p.lampLevel=6;Math.random=()=>.95;const pickups=[];assert.equal(spawnLootAt(pickups,100,100,10,p,true).kind,'shoes');
  } finally {Math.random=random;}
});

test('resonance scales from eleven to twenty-three percent, tags the returned duplicate and excludes Legendary items', async () => {
  const {resonanceChance}=await import('../src/content.js?v=39');const {spawnLootAt}=await import('../src/world.js?v=98');
  assert.equal(resonanceChance({}),.11);const p={};equipMaxLootLuck(p);assert(Math.abs(resonanceChance(p)-.23)<1e-12);
  const random=Math.random;
  try {
    for(const [luck,roll,lucky] of [[false,.1099,true],[false,.11,false],[true,.2299,true],[true,.2301,false]]){
      const player={weapons:['sword'],lampLevel:6,itemLevels:{sword:1}};if(luck){equipMaxLootLuck(player);player.itemLevels.sword=1;}
      const seq=[roll,0,0];Math.random=()=>seq.length?seq.shift():.5;const pickups=[];const dropped=spawnLootAt(pickups,100,100,2,player,true);
      assert.equal(Boolean(dropped.lucky),lucky);assert.equal(dropped.weaponId,'sword');assert.equal(dropped,pickups[0]);
    }
    for(const kind of ['weapon','gear','shoes','lamp']){
      const player={weapons:[],lampLevel:6};
      if(kind==='weapon')player.weapons=['sword'];if(kind==='gear')player.headgear='helmet';if(kind==='shoes')player.shoes='jordans';if(kind==='lamp')player.lampLevel=1;
      Math.random=()=>0;const pickups=[];const dropped=spawnLootAt(pickups,100,100,5,player,true);assert.equal(dropped.kind,kind);assert.equal(dropped.lucky,true);
    }
    const maxed={};equipMaxLootLuck(maxed);Math.random=()=>0;const pickups=[];assert.equal(Boolean(spawnLootAt(pickups,100,100,10,maxed,true).lucky),false);
  } finally {Math.random=random;}
});

test('Vampire Merchant bargains offer Arrow instead of Sahur and reserve Sahur for six HP', async () => {
  const {rollVampireMerchantOffer}=await import('../src/world.js?v=98');const random=Math.random;
  try {
    const pool=(tier,n)=>Array.from({length:n},(_,i)=>{const seq=[tier,(i+.5)/n];Math.random=()=>seq.shift();return rollVampireMerchantOffer();});
    const bargains=pool(.1,3),premium=pool(.95,7);assert(bargains.every(p=>p.cost===4));assert.deepEqual(bargains.map(p=>p.id),['bow','crossbow','elixir']);
    assert(premium.some(p=>p.id==='mudmud'&&p.cost===6));assert(!premium.some(p=>p.id==='bow'));assert(!bargains.some(p=>p.id==='mudmud'));
  } finally {Math.random=random;}
});

test('barrel Luck borrows only from coins, keeps heart and vial shares fixed, and announces only lucky equipment', () => {
  const random=Math.random;
  try {
    for(const boosted of [false,true]){
      const h=luckyLootFixture(),p=h.player,g=h.game;g.curFloor.enemies=[];
      if(boosted)equipMaxLootLuck(p);else Object.assign(p,{weapons:['sword'],headgear:'helmet',shoes:'jordans',lampLevel:6,itemLevels:{sword:6,helmet:6,jordans:6}});
      const counts={coin:0,heart:0,vial:0,equipment:0};let lucky=0;
      for(let i=0;i<100;i++){
        const roll=(i+.5)/100;let first=true;Math.random=()=>{if(first){first=false;return roll;}return .5;};
        const prop={type:'barrel',x:260,y:240,hp:1};g.curFloor.props=[prop];g.curFloor.pickups=[];g.floats=[];g.chips=[];
        h.combat.smashPropsAlong(260,240,260,240);const drop=g.curFloor.pickups[0];assert(drop);
        counts[['coin','gem'].includes(drop.kind)?'coin':['heart','vial'].includes(drop.kind)?drop.kind:'equipment']++;
        const shown=g.floats.filter(f=>f.text==='LUCKY!');lucky+=shown.length;
        for(const text of shown){assert.equal(text.color,'#ffe375');assert(g.chips.some(c=>c.color==='#ffe375'&&c.count===5));}
      }
      assert.deepEqual(counts,boosted?{coin:45,heart:17,vial:13,equipment:25}:{coin:55,heart:17,vial:13,equipment:15});assert.equal(lucky,boosted?10:0);
    }
  } finally {Math.random=random;}
});

test('enemy Luck slices and chest or enemy resonance emit one event-driven LUCKY popup', () => {
  const random=Math.random;
  try {
    for(const boosted of [false,true]){
      const h=luckyLootFixture();if(boosted)equipMaxLootLuck(h.player);Math.random=()=>.35;h.combat.damageEnemy(h.enemy,999);
      assert.equal(h.game.floats.filter(f=>f.text==='LUCKY!').length,boosted?1:0);
      assert.equal(h.game.curFloor.pickups.some(pk=>['weapon','gear','shoes','lamp'].includes(pk.kind)),boosted);
    }
    const chest=luckyLootFixture();chest.game.curFloor.enemies=[];chest.player.lampLevel=6;
    chest.game.curFloor.props=[{type:'chest',hp:1,x:260,y:240}];Math.random=()=>.1;chest.combat.smashPropsAlong(260,240,260,240);
    assert(chest.game.curFloor.pickups.some(p=>p.lucky));assert.equal(chest.game.floats.filter(f=>f.text==='LUCKY!').length,1);
    const h=luckyLootFixture();h.enemy.coins=0;h.player.lampLevel=6;
    const seq=[.5,...Array(6).fill(.5),.24,.10,0];Math.random=()=>seq.length?seq.shift():.5;h.combat.damageEnemy(h.enemy,999);
    assert(h.game.curFloor.pickups.some(p=>p.lucky));assert.equal(h.game.floats.filter(f=>f.text==='LUCKY!').length,1);
  } finally {Math.random=random;}
});

test('only vault chest Diamonds gain Luck odds and LUCKY feedback; Crown Jewel sources and rolls stay unchanged', async () => {
  const {spawnVaultLootAt}=await import('../src/world.js?v=98');const random=Math.random;
  try {
    const p={};equipMaxLootLuck(p);
    for(const [roll,baseKind,luckyKind,lucky] of [[.1199,'diamond','diamond',false],[.12,'vial','diamond',true],[.1999,'vial','diamond',true],[.2001,'vial','vial',false]]){
      Math.random=()=>roll;
      for(let depth=11;depth<=15;depth++){
        let pickups=[];const base=spawnVaultLootAt(pickups,100,100,depth,{},'chest');assert.equal(base.kind,baseKind);assert.equal(base,pickups[0]);
        pickups=[];const boosted=spawnVaultLootAt(pickups,100,100,depth,p,'chest');assert.equal(boosted.kind,luckyKind);assert.equal(Boolean(boosted.lucky),lucky);
        if(boosted.kind==='diamond')assert.equal(boosted.val,500);
        for(const source of ['floor','barrel','enemy']){const a=[],b=[];spawnVaultLootAt(a,100,100,depth,{},source);spawnVaultLootAt(b,100,100,depth,p,source);assert.deepEqual(a,b);assert(a.every(pk=>pk.kind!=='crownJewel'));}
      }
    }
    for(const boosted of [false,true]){
      const h=luckyLootFixture();h.game.curFloor.depth=12;h.game.curFloor.enemies=[];if(boosted)equipMaxLootLuck(h.player);
      h.game.curFloor.props=[{type:'chest',x:260,y:240,hp:1}];Math.random=()=>.16;h.combat.smashPropsAlong(260,240,260,240);
      assert.equal(h.game.curFloor.pickups.filter(p=>p.kind==='diamond').length,boosted?1:0);assert.equal(h.game.floats.filter(f=>f.text==='LUCKY!').length,boosted?1:0);
    }
    for(const roll of [.04,.10,.26,.44,.46,.74,.76])for(const elite of [false,true])for(const source of ['chest','enemy']){
      const results=[];
      for(const boosted of [false,true]){
        const h=luckyLootFixture();h.game.curFloor.depth=11;if(boosted)equipMaxLootLuck(h.player);Math.random=()=>roll;
        if(source==='chest'){
          h.game.curFloor.enemies=[];h.game.curFloor.props=[{type:'chest',x:260,y:240,hp:1,crownJewelChance:.45}];h.combat.smashPropsAlong(260,240,260,240);
        }else{h.enemy.isInitial=!elite;h.enemy.isFloorBoss=elite;h.combat.damageEnemy(h.enemy,999);}
        results.push(h.game.curFloor.pickups.filter(p=>p.kind==='crownJewel').length);
      }
      assert.equal(results[0],results[1],source+' '+roll);
    }
  } finally {Math.random=random;}
});

test('Clover Bow has a padded sixteen-pixel ribbon sprite, four-hat pool and cached sprite-backed HUD icon', async () => {
  const {HEADGEAR}=await import('../src/content.js?v=39');const {defineSprites}=await import('../src/sprite-art.js?v=10');
  let art;defineSprites((id,palette,rows,h=rows.length,w=rows[0].length)=>{if(id==='gear_clover')art={palette,rows,h,w};});
  assert.equal(art.h,16);assert.equal(art.w,16);assert.equal(art.rows.length,6);assert.equal(art.rows[0],'................');assert.equal(art.palette.e,'#2ecc5e');
  assert.equal(Object.keys(HEADGEAR).length,4);
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();
  const p=h.game.player;p.headgear='clover';h.refreshHud();const slot=h.elements.get('headPill');assert.equal(slot.children[0].width,16);assert.equal(slot.children[0].height,16);
  const creates=h.metrics.canvasCreates;h.refreshHud();assert.equal(h.metrics.canvasCreates,creates);
  h.game.curFloor.enemies=[];h.game.curFloor.pickups=[];h.renderer.draw(h.game);p.gambleSafe=false;h.metrics.captureFills=true;h.metrics.fills=[];h.renderer.draw(h.game);const fills=h.metrics.fills.length;
  p.gambleSafe=true;h.metrics.fills=[];h.renderer.draw(h.game);assert.equal(h.metrics.fills.length,fills);
});

test('Clover odds and side perks scale at exact tier thresholds without rolling in stat helpers', async () => {
  const {gambleSaveChance,rollGambleSafe,goldMultiplier,cloverCritBonus,playerLuck}=await import('../src/content.js?v=39');
  const expected=[.10,.16,.22,.28,.34,.40];
  for(let lvl=1;lvl<=6;lvl++){
    const p={headgear:'clover',itemLevels:{clover:lvl}};assert.equal(gambleSaveChance(p),expected[lvl-1]);
    assert.equal(rollGambleSafe(p,expected[lvl-1]-.00001),true);assert.equal(rollGambleSafe(p,expected[lvl-1]),false);
    assert.equal(goldMultiplier(p),lvl>=5?1.15:lvl>=3?1.10:1);assert.equal(cloverCritBonus(p),lvl>=4?.08:0);
  }
  const p={headgear:'clover',shoes:'nokia3310',itemLevels:{clover:6,nokia3310:6},buff:{id:'luck'}};
  assert(Math.abs(gambleSaveChance(p)-(.4+playerLuck(p)*.16))<1e-12);assert(gambleSaveChance(p)<=.5);
  // Clover occupies the hat slot: its attainable Luck is .35, not Wizard Hat's .50.
  assert.equal(playerLuck(p),.35);assert(Math.abs(gambleSaveChance(p)-.456)<1e-12);
  assert.equal(gambleSaveChance(null),0);assert.equal(rollGambleSafe(null,0),false);
});

test('Clover equip and upgrade rolls are discrete, preserve a winning roll, and unequip clears all hidden state', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();const p=h.game.player,f=h.game.curFloor,random=Math.random;
  const take=id=>{const item={kind:'gear',gearId:id,x:p.x,y:p.y};f.pickups=[item];h.usePickup(item);};
  try {
    Math.random=()=>0;take('clover');assert.equal(p.gambleSafe,true);assert.equal(p.gambleStreak,0);
    Math.random=()=>.99;take('clover');assert.equal(p.itemLevels.clover,2);assert.equal(p.gambleSafe,true);
    p.gambleSafe=false;Math.random=()=>0;take('clover');assert.equal(p.gambleSafe,true);assert.equal(p.itemLevels.clover,3);
    p.gambleStreak=2;p.gambleCritTimer=2;take('helmet');assert.equal(p.gambleSafe,false);assert.equal(p.gambleStreak,0);assert.equal(p.gambleCritTimer,0);
    Math.random=()=>.99;take('clover');assert.equal(p.gambleSafe,false);h.updatePlayer(.01);assert.equal(p.gambleSafe,false);
    const m=f.merchant;p.x=m.x;p.y=m.y;p.hp=p.maxHp=12;m.offer={kind:'weapon',id:'crossbow',cost:4};m.sold=false;p.gambleSafe=true;h.game.time=h.game.nextInteraction;h.interact();assert.equal(p.hp,8);assert.equal(p.gambleSafe,true);
  } finally {Math.random=random;}
});

test('hidden Clover saves block lethal hits and backfires, reroll after impact, and ignore invulnerability, phase and payments', async () => {
  const random=Math.random;
  try {
    for(const backfire of [false,true]){
      const {player:p,game:g,combat}=luckyLootFixture();Object.assign(p,{headgear:'clover',itemLevels:{clover:6},ultra:true,hp:1,maxHp:1,invuln:0,gambleSafe:true});
      Math.random=()=>.99;assert.equal(combat.damagePlayer(9,backfire?'laserBackfire':{kind:'invaderShot'},backfire),false);
      assert.equal(p.hp,1);assert.equal(p.invuln,.70);assert.equal(p.gambleSafe,false);assert.equal(p.gambleStreak,1);assert.equal(g.coins,35);assert.equal(p.gambleCritTimer,2.5);
      p.gambleSafe=true;assert.equal(combat.damagePlayer(9,'flameOverheat',true),false);assert.equal(p.gambleSafe,true);assert.equal(g.coins,35);
      p.invuln=0;p.buff={id:'phase'};combat.damagePlayer(1);assert.equal(p.gambleSafe,true);p.buff=null;
      combat.damagePlayer(0);assert.equal(p.gambleSafe,true);combat.damagePlayer(1,{bypassGamble:true});assert.equal(p.hp,0);assert.equal(p.gambleSafe,true);
    }
    for(const weapon of ['flame','laser']){
      const {player:p,game:g,combat}=meleeFixture(weapon);g.curFloor.enemies=[];Object.assign(p,{headgear:'clover',itemLevels:{clover:1},ultra:true,hp:1,maxHp:1,invuln:0,gambleSafe:true,heat:99,instability:99});Math.random=()=>.99;combat.attack();assert.equal(p.hp,1,weapon);assert.equal(p.invuln,.7);assert.equal(p.gambleSafe,false);
    }
  } finally {Math.random=random;}
});

test('Legendary Jackpot counters make melee, ranged, laser, grass and Cud attacks critical at exactly twice base damage', async () => {
  const {getWeaponStats}=await import('../src/content.js?v=39');const random=Math.random;Math.random=()=>.99;
  try {
    for(const weapon of ['sword','bow','crossbow','colt','laser','grass','ghostraffe']){
      const {player:p,enemy:e,game:g,combat}=meleeFixture(weapon);p.headgear='clover';p.itemLevels={clover:6};p.gambleCritTimer=2.5;e.x=p.x+22;
      if(weapon==='ghostraffe')p.ghostCud=1;
      combat.attack();assert.equal(p.gambleCritTimer,0,weapon);const w=getWeaponStats(p,weapon);
      if(['sword','laser','ghostraffe'].includes(weapon))assert(Math.abs(200-e.hp-2*w.dmg)<1e-8,weapon);
      else if(weapon==='grass'){assert.equal(g.vines[0].dmg,2*w.dmg);assert.equal(g.vines[0].critical,true);}
      else{const shot=g.projectiles[0];assert.equal(shot.dmg,2*w.dmg);assert.equal(shot.critical,true);}
      if(weapon==='ghostraffe'){assert.equal(g.projectiles[0].dmg,12);assert.equal(g.projectiles[0].critical,true);}
    }
  } finally {Math.random=random;}
});

test('three consecutive saves earn Card Counter, a landed hit resets the streak, and Nightmare Floor 10 earns House Always Wins', async () => {
  const {createAchievementState,recordAchievementEvent:r}=await import('../src/achievements.js?v=38');const random=Math.random;
  const {player:p,game:g,combat}=meleeFixture('sword');g.achievements=createAchievementState();p.headgear='clover';p.itemLevels={clover:1};
  try {
    Math.random=()=>0;
    for(let i=0;i<3;i++){p.invuln=0;p.gambleSafe=true;combat.damagePlayer(1);}
    assert(g.achievements.unlockedIds.has('card_counter'));p.invuln=0;p.gambleSafe=false;Math.random=()=>.99;combat.damagePlayer(1);assert.equal(p.gambleStreak,0);
    for(const ultra of [false,true])for(const depth of [9,10]){
      g.achievements=createAchievementState();p.ultra=ultra;g.curFloor.depth=depth;r(g,'floorClear');assert.equal(g.achievements.unlockedIds.has('house_always_wins'),ultra&&depth===10);
    }
  } finally {Math.random=random;}
});

test('Spice sprites have exact dimensions and gold rats use fixed pre-baked body spans', async () => {
  const {defineSprites}=await import('../src/sprite-art.js?v=10');const {usesWardenSkin,getEnemySprite}=await import('../src/enemy-body.js?v=12');const art=new Map();
  defineSprites((id,pal,rows,h=rows.length,w=rows[0].length)=>art.set(id,{pal,rows,h,w}));
  for(const [id,w,h] of [['item_pour',16,16],['prop_twitch',16,16],['en_goldrat0',14,12],['en_goldrat1',14,12],['prop_tab',16,12]]){
    const a=art.get(id);assert.equal(a.w,w);assert.equal(a.h,h);assert(a.rows.every(r=>[...r].every(c=>c==='.'||a.pal[c])));
  }
  const rat=makeEnemy('goldrat',{x:200,y:200},1,true,false,true);assert.equal(rat.isInitial,false);assert.equal(rat.isFloorBoss,false);rat.isInitial=true;rat.wardenBuffs=['hp','spd'];assert.equal(usesWardenSkin(rat),false);rat.animT=.1;assert.equal(getEnemySprite(rat),'en_goldrat1');
});

test('prefix odds favor underdogs and each twisted modifier has its stated upside and catch at level one and six', async () => {
  const {PREFIX_CHANCE_BY_TIER,rollWeaponMod,getWeaponStats,weaponDisplayName}=await import('../src/content.js?v=39');
  assert.deepEqual(PREFIX_CHANCE_BY_TIER,{common:.24,uncommon:.14,rare:.07});
  const random=Math.random;Math.random=()=>0;
  try{for(const [id,chance] of [['sword',.24],['bow',.14],['ghostraffe',.07],['laser',.07],['mudmud',.07]]){
    assert.equal(rollWeaponMod(id,0,1,chance),null);assert.equal(rollWeaponMod(id,0,1,chance-.00001),'rabid');}
    for(const level of [1,6]){
      const p={itemLevels:{sword:level}};const base=getWeaponStats(p,'sword');
      const mod=id=>getWeaponStats({...p,weaponMods:{sword:id}},'sword');
      assert.equal(mod('rabid').cooldown,base.cooldown*.78);assert.equal(mod('rabid').range,Math.round(base.range*.85));
      assert.equal(mod('cruel').dmg,base.dmg+2);assert.equal(mod('cruel').cooldown,base.cooldown*1.22);
      assert.equal(mod('greedy').dmg,Math.max(1.5,base.dmg-.5));assert.equal(mod('greedy').greedyGold,1.5);
      assert.equal(mod('long').range,Math.round(base.range*1.28));assert.equal(mod('long').knock,Math.round(base.knock*.9));
      assert.equal(mod('violent').knock,Math.round(base.knock*2.2));assert.equal(mod('violent').recoil,75);
      assert.equal(mod('hollow').dmg,base.dmg+2.5);assert.equal(mod('hollow').hollowDim,.82);
    }assert.equal(weaponDisplayName('sword','rabid'),'RABID IRON SWORD');
  }finally{Math.random=random;}
});

test('all eight House Pours resolve once, prefixes survive upgrades and the hangover shield precedes Clover', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {HOUSE_POURS}=await import('../src/content.js?v=39');const random=Math.random;
  try{
    for(let n=0;n<8;n++){
      const h=await gameFixture();h.startNewRun();const g=h.game,p=g.player,spot=g.curFloor.housePour;assert(spot);
      p.x=spot.x;p.y=5*24+8;g.time=g.nextInteraction;Math.random=()=>(n+.5)/8;h.interact();assert.equal(p.pourId,HOUSE_POURS[n].id);assert(spot.drunk);assert(g.achievements.unlockedIds.has('bottoms_up'));
      if(n===0)assert.notEqual(p.weapons[0],'sword');if(n===1)assert(p.hangoverShield);if(n===2)assert(g.curFloor.pickups.some(i=>['gear','shoes'].includes(i.kind)));if(n===3)assert.equal(g.coins,250);if(n===6)assert.equal(p.barrelRotCharges,4);if(n===7)assert(p.weaponMods.sword);
      g.time=g.nextInteraction;h.interact();assert.equal(p.pourId,HOUSE_POURS[n].id);
    }
    const h=await gameFixture();h.startNewRun();const p=h.game.player,f=h.game.curFloor;
    p.weaponMods.sword='rabid';let pk={kind:'weapon',weaponId:'sword',mod:'cruel'};f.pickups=[pk];h.usePickup(pk);assert.equal(p.weaponMods.sword,'rabid');
    p.weapons=['sword','bow'];pk={kind:'weapon',weaponId:'bow',mod:'hollow'};f.pickups=[pk];h.usePickup(pk);assert.equal(p.weaponMods.bow,'hollow');
    Object.assign(p,{ultra:true,hp:1,maxHp:1,headgear:'clover',itemLevels:{clover:6},gambleSafe:true,hangoverShield:true,invuln:0});
    h.combat.damagePlayer(9,'flameOverheat',true);assert.equal(p.hp,1);assert.equal(p.hangoverShield,false);assert.equal(p.gambleSafe,true);assert.equal(h.game.coins,0);assert.equal(p.invuln,.75);
    p.invuln=0;p.hangoverShield=true;h.combat.damagePlayer(1,{bypassGamble:true});assert.equal(p.hp,0);assert.equal(p.hangoverShield,true);assert.equal(p.gambleSafe,true);
  }finally{Math.random=random;}
});

test('blood debt adds two required Wardens while early shiny spawns are optional and walkable', async () => {
  const random=Math.random;let state;
  const seed=()=>{state=1234;Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};};
  try{
    seed();const base=generateDungeonFloor(1);seed();const debt=generateDungeonFloor(1,{pourId:'blood_debt'});assert.equal(debt.initialFoes,base.initialFoes+2);assert(debt.props.filter(p=>p.type==='chest').length>base.props.filter(p=>p.type==='chest').length);
    let rats=0,casks=0;seed();for(let n=0;n<30;n++){const f=generateDungeonFloor(1+n%4);for(const e of f.enemies)if(e.isGoldRat){rats++;assert.equal(e.isInitial,false);assert.equal(e.isFloorBoss,false);assert(!collidesWorld(f,e.x,e.y,9));}casks+=f.props.filter(p=>p.twitching).length;}assert(rats>0);assert(casks>0);
  }finally{Math.random=random;}
});

test('twitching casks pay jackpots or spawn optional Imps with guaranteed twisted steel, while Barrel Rot doubles four barrels', () => {
  const random=Math.random;
  try{for(const imp of [false,true]){
    const {game:g,combat,player:p}=luckyLootFixture();g.curFloor.enemies=[];const prop={type:'barrel',x:260,y:240,hp:1,twitching:true};g.curFloor.props=[prop];Math.random=()=>imp?.9:.1;combat.smashPropsAlong(260,240,260,240);
    if(imp){const e=g.curFloor.enemies[0];assert(e.isCaskImp);assert.equal(e.isInitial,false);assert.equal(e.isFloorBoss,false);combat.damageEnemy(e,999);assert(g.curFloor.pickups.some(i=>i.kind==='weapon'&&i.mod));}
    else{assert(g.curFloor.pickups.some(i=>i.kind==='vial'));assert(g.curFloor.pickups.some(i=>['weapon','gear','shoes','lamp'].includes(i.kind)));assert(g.curFloor.pickups.filter(i=>['coin','gem'].includes(i.kind)).reduce((a,i)=>a+i.val,0)>=80);}
  }
  const {game:g,combat,player:p}=luckyLootFixture();g.curFloor.enemies=[];p.barrelRotCharges=4;Math.random=()=>.9;
  for(let n=0;n<5;n++){g.curFloor.props=[{type:'barrel',x:260,y:240,hp:1}];combat.smashPropsAlong(260,240,260,240);}assert.equal(p.barrelRotCharges,0);assert.equal(g.floats.filter(t=>t.text==='ROT DOUBLE!').length,4);
  }finally{Math.random=random;}
});

test('gold rats flee, shed breadcrumbs, escape without kill credit, and yield equipment and gold when slain', () => {
  const {player:p,enemy:e,game:g,combat}=meleeFixture('sword','goldrat');e.hp=e.maxHp=8;e.x=p.x+60;e.alert=false;e.trailCd=0;e.escapeT=5.5;
  combat.updateEnemies(.1);assert(e.alert);assert(e.x>p.x+60);assert(g.curFloor.pickups.some(i=>i.kind==='coin'&&i.val===5));assert.equal(p.hp,8);
  e.escapeT=.01;combat.updateEnemies(.02);assert(!g.curFloor.enemies.includes(e));assert.equal(g.kills,0);
  const h=meleeFixture('sword','goldrat');h.combat.damageEnemy(h.enemy,999);assert.equal(h.game.curFloor.pickups.filter(i=>['coin','gem'].includes(i.kind)).reduce((a,i)=>a+i.val,0),155);assert(h.game.curFloor.pickups.some(i=>['weapon','gear','shoes','lamp'].includes(i.kind)));
});

test('Unpaid Tabs persist per mode, reappear on the matching floor, and reclaim bounded gold with Blood Grudge', async () => {
  const {saveUnpaidTab,loadUnpaidTab,clearUnpaidTab}=await import('../src/spice.js?v=1');const saved=globalThis.localStorage,values=new Map();globalThis.localStorage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
  const random=Math.random;
  try{
    saveUnpaidTab('ultra',{depth:3,coins:900,weaponId:'bow'});
    const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();h.enterFloor(2,false);h.game.coins=2000;h.game.player.weaponMods.sword='greedy';h.finishRun(false,{type:'zombie',name:'Zombie'});
    const tab=loadUnpaidTab('normal');assert.equal(tab.depth,2);assert.equal(tab.coins,2000);assert.equal(tab.weaponMod,'greedy');assert.equal(loadUnpaidTab('ultra').depth,3);
    h.startNewRun();assert(h.game.unpaidTab);h.enterFloor(1,false);assert(!h.game.curFloor.pickups.some(i=>i.kind==='unpaidTab'));h.enterFloor(2,false);const item=h.game.curFloor.pickups.find(i=>i.kind==='unpaidTab');assert(item);
    const p=h.game.player;p.x=item.x;p.y=item.y;h.game.curFloor.pickups=[item];Math.random=()=>.9;h.updatePickups(.01);assert.equal(h.game.coins,400);assert.equal(p.grudgeTimer,14);assert.equal(loadUnpaidTab('normal'),null);assert(h.game.achievements.unlockedIds.has('tab_settled'));
    const e=makeEnemy('zombie',{x:p.x+24,y:p.y},2);e.hp=100;h.game.curFloor.enemies=[e];h.combat.damageEnemy(e,3);assert.equal(e.hp,95);
    clearUnpaidTab('ultra');assert.equal(loadUnpaidTab('ultra'),null);delete globalThis.localStorage;assert.doesNotThrow(()=>saveUnpaidTab('normal',tab));assert.equal(loadUnpaidTab('normal'),null);
  }finally{globalThis.localStorage=saved;Math.random=random;}
});

test('Spice combat bonuses and backlash are bounded, Black Bile ends after Floor 3, and alerted rats still expire far away', async () => {
  const {goldMultiplier}=await import('../src/content.js?v=39');
  for(const depth of [0,1,2,3,4,11])assert.equal(goldMultiplier({pourId:'black_bile'},depth),depth>=1&&depth<=3?2:1);
  for(const [rage,grudge,damage] of [[false,false,3],[true,false,5],[false,true,5],[true,true,7]]){
    const {player:p,enemy:e,combat}=meleeFixture('sword');p.pourId=rage?'rage':null;p.grudgeTimer=grudge?14:0;combat.damageEnemy(e,3);assert.equal(e.hp,200-damage);
  }
  const {player:p,enemy:e,game:g,combat}=meleeFixture('sword','goldrat');e.x=p.x+50;e.alert=false;e.escapeT=.5;combat.updateEnemies(.1);p.x=24;p.y=24;e.x=500;e.y=500;combat.updateEnemies(.6);assert(!g.curFloor.enemies.includes(e));assert.equal(g.kills,0);
  const random=Math.random;Math.random=()=>.99;
  try{const h=meleeFixture('sword');h.player.weaponMods={sword:'violent'};const x=h.player.x;h.combat.attack();assert(h.player.x<x);}
  finally{Math.random=random;}
});

test('House Pour rests on the beer-mug counter baseline and interacts from the south without stealing Barkeep focus', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {SPRITES}=await import('../src/sprites.js?v=36');
  const h=await gameFixture();h.startNewRun();const g=h.game,f=g.curFloor,p=g.player,spot=f.housePour;
  assert.equal(spot.y,4*24+3);assert.equal(f.grid[Math.floor(spot.y/24)][Math.floor(spot.x/24)],T.BAR);assert.equal(spot.drawY,undefined);
  assert(spot.x>4*24+9+2*24);p.x=spot.x;p.y=5*24+8;g.time=g.nextInteraction;
  assert(!collidesWorld(f,p.x,p.y,6.2));assert.equal(h.findInteraction().type,'housePour');assert.equal(h.findInteraction().icon,'ui_pour');
  h.update(.01);
  const button=h.elements.get('interactGlyph'),pill=h.elements.get('promptGlyph');
  assert.equal(button.getAttribute('src'),pill.getAttribute('src'));assert.match(button.getAttribute('src'),/assets\/hud\/ui_pour\.png/);assert.equal(h.elements.get('interactLabel').textContent,'Drink the House Pour');assert.equal(h.elements.get('btnInteract').disabled,false);
  p.x=f.barkeep.x;p.y=5*24+8;assert.equal(h.findInteraction().type,'barkeep');p.y=f.barkeep.y+10;assert.equal(h.findInteraction().type,'barkeep');
  p.x=spot.x;p.y=5*24+8;g.camX=p.x;g.camY=p.y;
  h.metrics.captureTransforms=true;h.metrics.draws=[];h.renderer.draw(g);const first=h.metrics.draws.find(d=>d.source===SPRITES[spot.sprite]);assert(first);
  g.time+=.7;h.metrics.draws=[];h.renderer.draw(g);const second=h.metrics.draws.find(d=>d.source===SPRITES[spot.sprite]);assert.deepEqual(first.args,second.args);
  h.interact();assert(spot.drunk);assert.equal(h.findInteraction()?.type==='housePour',false);
});

test('new HUD PNGs match authoritative sprite pixels and unknown static art uses a cached runtime image fallback', async () => {
  const {existsSync,readFileSync}=await import('node:fs');const {inflateSync}=await import('node:zlib');
  const {defineSprites}=await import('../src/sprite-art.js?v=10');const {SPRITES}=await import('../src/sprites.js?v=36');const {spriteIconUrl,setSpriteImage}=await import('../src/item-icons.js?v=93');
  const wanted=new Set(['ui_vault_portal','item_vaultkey','item_vaultrelic','item_pour','ui_pour','gear_clover','item_soul','wpn_ghostraffe']);const art=new Map();defineSprites((id,palette,rows,h=rows.length,w=rows[0].length)=>{if(wanted.has(id))art.set(id,{palette,rows,h,w});});
  for(const [id,a] of art){
    const path=new URL('../assets/hud/'+id+'.png',import.meta.url);assert(existsSync(path));assert(SPRITES[id]);
    const png=readFileSync(path);assert.equal(png.readUInt32BE(16),a.w);assert.equal(png.readUInt32BE(20),a.h);
    const chunks=[];for(let off=8;off<png.length;){const n=png.readUInt32BE(off),type=png.toString('ascii',off+4,off+8);if(type==='IDAT')chunks.push(png.subarray(off+8,off+8+n));off+=12+n;}
    const raw=inflateSync(Buffer.concat(chunks));let off=0;for(let y=0;y<a.h;y++){assert.equal(raw[off++],0);for(let x=0;x<a.w;x++){const col=a.palette[a.rows[y]?.[x]];const expected=col?Buffer.from(col.slice(1)+'ff','hex'):Buffer.alloc(4);assert.deepEqual(raw.subarray(off,off+4),expected,id+' '+x+','+y);off+=4;}}
    assert.match(spriteIconUrl(id),/\.png\?v=/);
  }
  const {WEAPONS,HEADGEAR,SHOES}=await import('../src/content.js?v=39');
  for(const def of [...Object.values(WEAPONS),...Object.values(HEADGEAR),...Object.values(SHOES)])assert(existsSync(new URL('../assets/hud/'+def.sprite+'.png',import.meta.url))||SPRITES[def.sprite]);
  let calls=0;SPRITES.test_icon={toDataURL:()=>{calls++;return 'data:image/png;base64,dGVzdA==';}};
  assert.equal(spriteIconUrl('test_icon'),spriteIconUrl('test_icon'));assert.equal(calls,1);
  const old=SPRITES.item_pour.toDataURL;SPRITES.item_pour.toDataURL=()=>{calls++;return 'data:image/png;base64,cG91cg==';};
  const attrs=new Map(),img={setAttribute:(k,v)=>attrs.set(k,v)};setSpriteImage(img,'item_pour');assert.match(img.src,/item_pour\.png/);img.onerror();assert.equal(img.src,'data:image/png;base64,cG91cg==');assert.equal(img.onerror,null);
  assert.equal(spriteIconUrl('item_pour'),img.src);assert.equal(calls,2);SPRITES.item_pour.toDataURL=old;delete SPRITES.test_icon;
  assert.match(spriteIconUrl('nonexistent-icon'),/^data:image\/svg\+xml/);
});

test('all grounded vessels and the White Chalice glyph compile as sixteen-pixel sprites with a true chalice alias', async () => {
  const {HOUSE_POUR_SPRITES}=await import('../src/content.js?v=39');const {SPRITES}=await import('../src/sprites.js?v=36');const {defineSprites}=await import('../src/sprite-art.js?v=10');const {existsSync}=await import('node:fs');
  const art=new Map();defineSprites((id,palette,rows,h=rows.length,w=rows[0].length)=>art.set(id,{palette,rows,h,w}));
  assert.deepEqual(HOUSE_POUR_SPRITES,['item_pour_tankard','item_pour_bottle','item_pour_chalice','item_pour_dram']);
  for(const id of [...HOUSE_POUR_SPRITES,'item_pour','ui_pour']){
    const a=art.get(id);assert.equal(a.w,16);assert.equal(a.h,16);assert.equal(a.rows.length,16);assert.equal(SPRITES[id].width,16);assert.equal(SPRITES[id].height,16);
    assert(a.rows.every(row=>row.length===16&&[...row].every(px=>px==='.'||a.palette[px])));
    // All four feet end at the same row, sharing the beer mug's counter baseline.
    if(id!=='ui_pour')assert.equal(a.rows.slice(13).every(row=>row==='................'),true);
  }
  assert.equal(SPRITES.item_pour,SPRITES.item_pour_chalice);assert.deepEqual(art.get('ui_pour').palette,{w:'#f5f2eb'});
  assert(existsSync(new URL('../assets/hud/ui_pour.png',import.meta.url)));assert(existsSync(new URL('../assets/hud/item_pour.png',import.meta.url)));
});

test('every vessel can conceal every House Pour effect, with the same White Chalice prompt and steady counter render', async () => {
  const {gameFixture}=await import('./game-fixture.mjs');const {createTavernFloor}=await import('../src/world.js?v=98');const {HOUSE_POUR_SPRITES,HOUSE_POURS}=await import('../src/content.js?v=39');const {SPRITES}=await import('../src/sprites.js?v=36');const random=Math.random;
  const seen=new Set();
  try {
    for(let v=0;v<4;v++)for(let effect=0;effect<8;effect++){
      const h=await gameFixture();h.startNewRun();Math.random=()=>(v+.5)/4;const f=createTavernFloor();h.game.curFloor=f;h.game.floors[0]=f;
      const spot=f.housePour;assert.equal(spot.sprite,HOUSE_POUR_SPRITES[v]);seen.add(spot.sprite);assert.equal(spot.drunk,false);
      const p=h.game.player;p.x=spot.x;p.y=5*24+8;h.game.time=h.game.nextInteraction;
      assert.equal(h.findInteraction().type,'housePour');assert.equal(h.findInteraction().icon,'ui_pour');
      h.metrics.draws=[];h.renderer.draw(h.game);const idx=h.metrics.draws.findIndex(d=>d.source===SPRITES[spot.sprite]);assert(idx>=0);
      const terrain=h.metrics.draws.findIndex(d=>d.source.width===f.w*24&&d.source.height===f.h*24);assert(terrain>=0&&terrain<idx);
      const draw=h.metrics.draws[idx];assert.equal(draw.args[1]+12,4*24+7); // Last opaque row equals the existing mug's last pixel.
      Math.random=()=>(effect+.5)/8;h.interact();assert.equal(p.pourId,HOUSE_POURS[effect].id);assert.equal(spot.sprite,HOUSE_POUR_SPRITES[v]);assert(spot.drunk);
    }
    assert.equal(seen.size,4);
  } finally {Math.random=random;}
});

async function meadowFixture() {
  const {gameFixture}=await import('./game-fixture.mjs');
  const h=await gameFixture();h.startNewRun();h.game.meadowTargetFloor=2;h.enterFloor(2,false);
  const portal=h.game.curFloor.portal;assert(portal);h.enterPocketRealm(portal);
  h.game.player.invuln=0;h.game.nextInteraction=0;
  return h;
}

test('meadow art is pre-baked at sixteen pixels, fixed skins stay authentic, and both exported icons match exact pixels', async () => {
  const h=await meadowFixture();
  const {defineSprites}=await import('../src/sprite-art.js?v=10');const {SPRITES}=await import('../src/sprites.js?v=36');
  const {usesWardenSkin,getEnemySprite}=await import('../src/enemy-body.js?v=12');
  const art=new Map();defineSprites((id,palette,rows,h=rows.length,w=rows[0].length)=>art.set(id,{palette,rows,h,w}));
  for(const id of ['en_ent0','en_ent1','en_unicorn0','en_unicorn1','prop_portal_meadow','prop_shrine_meadow','item_dew','ui_portal']){
    const a=art.get(id);assert.equal(a.w,16);assert.equal(a.h,16);assert.equal(SPRITES[id].width,16);assert.equal(SPRITES[id].height,16);
    assert(a.rows.every(row=>row.length===16&&[...row].every(px=>px==='.'||a.palette[px])),id);
  }
  for(const e of h.game.curFloor.enemies){e.wardenBuffs=['hp','dmg'];assert.equal(usesWardenSkin(e),false);assert.match(getEnemySprite(e),e.isEnt?/^en_ent[01]$/:/^en_unicorn[01]$/);}
  const {readFileSync,existsSync}=await import('node:fs');const {inflateSync}=await import('node:zlib');
  const {spriteIconUrl}=await import('../src/item-icons.js?v=93');
  for(const id of ['ui_portal','item_dew']){
    const path=new URL('../assets/hud/'+id+'.png',import.meta.url);assert(existsSync(path));assert.match(spriteIconUrl(id),new RegExp(id+'\\.png'));
    const png=readFileSync(path),a=art.get(id),chunks=[];assert.equal(png.readUInt32BE(16),16);assert.equal(png.readUInt32BE(20),16);
    for(let off=8;off<png.length;){const n=png.readUInt32BE(off);if(png.toString('ascii',off+4,off+8)==='IDAT')chunks.push(png.subarray(off+8,off+8+n));off+=n+12;}
    const raw=inflateSync(Buffer.concat(chunks));let off=0;
    for(let y=0;y<16;y++){assert.equal(raw[off++],0);for(let x=0;x<16;x++){const col=a.palette[a.rows[y][x]];assert.deepEqual(raw.subarray(off,off+4),col?Buffer.from(col.slice(1)+'ff','hex'):Buffer.alloc(4));off+=4;}}
  }
});

test('meadow roll has the exact eighty-five percent boundary, uniform floor-two/three split and fresh-run reset', async () => {
  const {MEADOW_PORTAL_CHANCE,MEADOW_PORTAL_MIN_FLOOR,MEADOW_PORTAL_MAX_FLOOR,rollMeadowTargetFloor}=await import('../src/content.js?v=39');
  assert.equal(MEADOW_PORTAL_CHANCE,.85);assert.equal(MEADOW_PORTAL_MIN_FLOOR,2);assert.equal(MEADOW_PORTAL_MAX_FLOOR,3);
  for(const r of [0,.5,.849999]){assert.equal(rollMeadowTargetFloor(r,0),2);assert.equal(rollMeadowTargetFloor(r,.49999),2);assert.equal(rollMeadowTargetFloor(r,.5),3);assert.equal(rollMeadowTargetFloor(r,.99999),3);}
  for(const r of [.85,.9,1])assert.equal(rollMeadowTargetFloor(r,0),null);
  const h=await meadowFixture(),random=Math.random;
  try{for(const r of [.849999,.85]){h.game.mode='gameover';Math.random=()=>r;h.startNewRun();assert.equal(h.game.returnFloor,null);assert.equal(h.game.meadowTargetFloor,r<.85?3:null);assert.equal(h.game.player.hasSunlitDew,false);assert.equal(h.game.player.sunlitDewCharges,0);}}
  finally{Math.random=random;}
});

test('Verdant Rifts occupy non-start walkable tiles only on their target, and the compact island reuses solid-water collision', async () => {
  const {generateMeadowPocketFloor,isTileSolid}=await import('../src/world.js?v=98');
  for(let n=0;n<20;n++){
    const depth=2+n%2,f=generateDungeonFloor(depth,null,null,null,null,null,{meadowTargetFloor:depth});assert(f.portal);assert.equal(f.portal.realmId,'meadow');assert(!collidesWorld(f,f.portal.x,f.portal.y,9));
    const r=f.rooms[0];assert(!(f.portal.x/24>=r.x&&f.portal.x/24<r.x+r.w&&f.portal.y/24>=r.y&&f.portal.y/24<r.y+r.h));
    assert.equal(generateDungeonFloor(depth,null,null,null,null,null,{meadowTargetFloor:depth===2?3:2}).portal,null);
  }
  assert(generateDungeonFloor(2,null,null,null,null,null,{forceMeadowPortal:true}).portal);
  const f=generateMeadowPocketFloor(2);assert.equal(f.w,13);assert.equal(f.h,11);assert(f.isPocket&&f.daylight);assert.equal(f.realmId,'meadow');assert.equal(f.totems.length,4);assert.equal(f.plates.length,4);
  assert.equal(f.enemies.length,3);assert.equal(f.enemies[0].ironbark,2);assert.equal(f.enemies[0].hp,24);assert.equal(f.enemies.filter(e=>e.isUnicorn).length,2);assert(f.shrine.locked&&!f.shrine.opened);assert(f.returnPortal);
  for(let y=0;y<11;y++)for(let x=0;x<13;x++){
    const tile=f.grid[y][x];if(x===0||y===0||x===12||y===10)assert.equal(tile,0);
    assert.equal(isTileSolid(f,x,y),tile===0||tile===3);assert(f.explored[y][x]);
  }
  assert(!collidesWorld(f,f.start.x,f.start.y,6.2));assert(f.totems.every(t=>f.grid[t.ty][t.tx]===3));
});

test('pocket traversal preserves an uncleared encounter, always allows retreat at one HP and seals a cleared entrance', async () => {
  const h=await meadowFixture(),g=h.game,p=g.player,pocket=g.curFloor,saved=g.returnFloor;
  const dungeon=saved.floor,portal=saved.portal,x=saved.x,y=saved.y;
  assert.equal(portal.pocketFloor,pocket);assert.equal(g.projectiles.length,0);assert.equal(p.x,pocket.start.x);
  pocket.enemies[0].hp-=3;pocket.plates[0].cooldown=.9;p.ultra=true;p.hp=p.maxHp=1;
  p.x=pocket.returnPortal.x;p.y=pocket.returnPortal.y;assert.equal(h.findInteraction().type,'pocketExit');assert.equal(h.findInteraction().icon,'ui_portal');
  g.projectiles.push({});assert(h.exitPocketRealm());assert.equal(g.curFloor,dungeon);assert.equal(p.x,x);assert.equal(p.y,y);assert.equal(g.returnFloor,null);assert.equal(g.projectiles.length,0);assert(!portal.cleared);
  assert(h.enterPocketRealm(portal));assert.equal(g.curFloor,pocket);assert.equal(pocket.enemies[0].hp,21);assert.equal(pocket.plates[0].cooldown,.9);
  assert.equal(h.enterPocketRealm(portal),false);pocket.cleared=true;pocket.shrine.opened=true;h.exitPocketRealm();assert(portal.cleared);assert.equal(h.enterPocketRealm(portal),false);assert.equal(h.exitPocketRealm(),false);
});

test('stone plates telegraph wall-stopped darts that crack Ironbark twice, stun the Ent and skewer Unicorns', async () => {
  const h=await meadowFixture(),g=h.game,p=g.player,f=g.curFloor,e=f.enemies[0],plate=f.plates[0];
  assert.equal(h.combat.damageEnemy(e,10),false);assert.equal(e.hp,24);
  for(let n=0;n<2;n++){
    p.x=4*24+12;p.y=5*24+12;plate.cooldown=plate.windup=0;h.combat.updateMeadowTraps(.01);assert.equal(plate.windup,.38);
    p.y-=24;h.combat.updateMeadowTraps(.38);assert.equal(g.projectiles.length,1);assert(g.projectiles[0].isSunDart);
    h.combat.updateProjectiles(.35);assert.equal(g.projectiles.length,0);assert.equal(e.ironbark,1-n);assert.equal(e.hp,20-n*4);assert(e.stunT>0);assert.equal(e.hurtFlash,.25);
  }
  const x=e.x,y=e.y;h.combat.updateEnemies(.1);assert.equal(e.x,x);assert.equal(e.y,y);
  assert(h.combat.damageEnemy(e,3));assert.equal(e.hp,10);
  const u=f.enemies.find(a=>a.isUnicorn);p.x=f.start.x;p.y=f.start.y;
  g.projectiles.push({isSunDart:true,x:u.x-22,y:u.y,vx:290,vy:0,life:1.6});h.combat.updateProjectiles(.12);
  assert(u.hp<=0);assert(g.achievements.unlockedIds.has('unicorn_skewer'));
  const hp=e.hp;g.projectiles.push({isSunDart:true,x:36,y:132,vx:290,vy:0,life:1.6});h.combat.updateProjectiles(.5);assert.equal(e.hp,hp);assert.equal(g.projectiles.length,0);
  p.x=108;p.y=132;p.invuln=0;g.projectiles.push({isSunDart:true,x:85,y:132,vx:290,vy:0,life:1.6});const before=p.hp;h.combat.updateProjectiles(.1);assert.equal(p.hp,before-1);
});

test('Hangover, Dew and Clover resolve in order, ignore payments and preserve permanent Dew after enemy or backfire absorption', async () => {
  const {isMovementInverted}=await import('../src/content.js?v=39');
  const {player:p,combat}=meleeFixture('sword');p.invuln=0;p.ultra=true;p.hp=p.maxHp=1;p.hangoverShield=true;p.hasSunlitDew=true;p.sunlitDewCharges=1;p.headgear='clover';p.gambleSafe=true;
  assert(isMovementInverted(p));p.buff={id:'drunk'};assert(isMovementInverted(p));p.buff=null;
  assert.equal(combat.damagePlayer(9),false);assert.equal(p.hangoverShield,false);assert(!isMovementInverted(p));assert.equal(p.sunlitDewCharges,1);assert(p.gambleSafe);assert.equal(p.invuln,.75);
  combat.damagePlayer(2);assert.equal(p.sunlitDewCharges,1);p.invuln=0;
  assert.equal(combat.damagePlayer(9,{kind:'overheat'},true),false);assert.equal(p.hp,1);assert.equal(p.sunlitDewCharges,0);assert(p.hasSunlitDew&&p.gambleSafe);assert.equal(p.invuln,.75);
  p.invuln=0;p.sunlitDewCharges=1;assert.equal(combat.damagePlayer(1,{bypassGamble:true}),true);assert.equal(p.hp,0);assert.equal(p.sunlitDewCharges,1);assert(p.gambleSafe);
  p.hp=1;p.invuln=0;p.sunlitDewCharges=1;p.headgear=null;assert.equal(combat.damagePlayer(1),false);assert.equal(p.hp,1);assert.equal(p.sunlitDewCharges,0);assert(p.hasSunlitDew);
});

test('the unlocked Shrine grants one glowing charge, gold and guaranteed resonance; the spent relic keeps attack, speed and belt icon', async () => {
  const h=await meadowFixture(),g=h.game,p=g.player,f=g.curFloor;
  for(const e of [...f.enemies]){e.ironbark=0;e.shieldUp=false;h.combat.damageEnemy(e,1000);}
  assert(f.cleared&&!f.shrine.locked);p.x=f.shrine.x;p.y=f.shrine.y;g.time=g.nextInteraction;
  assert.equal(h.findInteraction().type,'sunlitShrine');const coins=g.coins;h.interact();
  assert(f.shrine.opened);assert.equal(g.coins-coins,330);assert(p.hasSunlitDew);assert.equal(p.sunlitDewCharges,1);assert(f.pickups.some(i=>i.lucky));assert(g.achievements.unlockedIds.has('meadow_cracker'));
  const slot=h.elements.get('dewSlot');assert.equal(slot.hidden,false);assert.equal(slot.getAttribute('data-dew'),'active');assert.equal(slot.children.length,2);
  assert.notEqual(h.findInteraction()?.type,'sunlitShrine');
  p.invuln=0;h.combat.damagePlayer(1);assert.equal(p.sunlitDewCharges,0);assert(p.hasSunlitDew);assert.equal(slot.hidden,false);assert.equal(slot.getAttribute('data-dew'),'spent');assert.equal(slot.style.opacity,'0.72');assert.equal(slot.children.length,1);
  h.input.movement=()=>({x:1,y:0});p.x=f.start.x;p.y=f.start.y;p.stun=0;h.updatePlayer(.1);assert(Math.abs(p.vx-108*1.08)<1e-8);
  const enemy=makeEnemy('zombie',{x:132,y:156},2);enemy.hp=enemy.maxHp=100;f.enemies=[enemy];h.combat.damageEnemy(enemy,3);assert.equal(enemy.hp,96);
  p.hangoverShield=true;p.x=f.start.x;p.y=f.start.y;h.updatePlayer(.01);assert(p.vx<0);p.hangoverShield=false;h.updatePlayer(.01);assert(p.vx>0);
});

test('daylight uses cached ocean terrain without a lighting cutout or frame allocations, and spent Dew stops its glow while retaining lamp bonus', async () => {
  const h=await meadowFixture(),g=h.game,p=g.player,m=h.metrics;g.shake=0;g.camX=p.x;g.camY=p.y;
  const {SPRITES}=await import('../src/sprites.js?v=36');
  h.renderer.draw(g);const creates=m.canvasCreates,reads=m.imageReads,gradients=m.gradients.length;
  m.captureFills=true;m.fills=[];m.draws=[];p.sunlitDewCharges=1;h.renderer.draw(g);
  assert(m.fills.some(f=>f.style==='#154a7d'));assert(m.fills.some(f=>f.style==='#b8f5ff'));assert(m.draws.some(d=>d.source===SPRITES.prop_portal_meadow));
  assert.equal(m.fills.some(f=>f.composite==='destination-out'),false);
  const main=m.draws.find(d=>d.source===SPRITES.player0)?.contextId;assert.notEqual(main,undefined);
  assert(m.draws.every(d=>d.contextId===main),'daylight must never composite a darkness canvas');
  p.sunlitDewCharges=0;m.fills=[];h.renderer.draw(g);assert(!m.fills.some(f=>f.style==='#b8f5ff'));assert.equal(m.canvasCreates,creates);assert.equal(m.imageReads,reads);assert.equal(m.gradients.length,gradients);
  h.exitPocketRealm();g.shake=0;g.camX=p.x;g.camY=p.y;p.buff=null;p.hasSunlitDew=false;m.draws=[];h.renderer.draw(g);
  const plain=m.draws.filter(d=>d.alpha===1&&d.args.length===4&&d.args[2]===d.args[3]).map(d=>d.args[2]);
  p.hasSunlitDew=true;m.draws=[];h.renderer.draw(g);
  const boosted=m.draws.filter(d=>d.alpha===1&&d.args.length===4&&d.args[2]===d.args[3]).map(d=>d.args[2]);
  assert(boosted.some((v,i)=>plain[i]&&Math.abs(v/plain[i]-1.2)<.01),'spent Dew must still enlarge the lamp stamp');
});

test('all four totem muzzles fire beyond their solid faces and live pocket updates never add respawns', async () => {
  const h=await meadowFixture(),g=h.game,p=g.player,f=g.curFloor;
  f.enemies=[];p.x=f.start.x;p.y=f.start.y;
  for(let i=0;i<4;i++){
    const plate=f.plates[i],tot=f.totems[i];plate.windup=.01;
    h.combat.updateMeadowTraps(.02);assert.equal(g.projectiles.length,1);
    const shot=g.projectiles[0],x=shot.x,y=shot.y;h.combat.updateProjectiles(.05);
    assert.equal(g.projectiles.length,1);assert(Math.abs(shot.x-x-tot.dx*14.5)<1e-8);assert(Math.abs(shot.y-y-tot.dy*14.5)<1e-8);g.projectiles=[];
  }
  f.respawnTimer=0;g.hitStop=0;for(let i=0;i<120;i++)h.update(1/60);
  assert.equal(f.enemies.length,0);assert.equal(g.spawners.length,0);assert(f.cleared);assert(!f.shrine.locked);
});

test('locked shrines give a clear prompt and maxed loadouts receive prefixed rare steel instead of a dead upgrade', async () => {
  const h=await meadowFixture(),g=h.game,p=g.player,f=g.curFloor;
  p.x=f.shrine.x;p.y=f.shrine.y;assert.equal(h.findInteraction().label,'Vine-Sealed Shrine');h.interact();assert.equal(h.elements.get('toastDesc').textContent,'Defeat the Meadow Wardens first.');assert.equal(p.hasSunlitDew,false);
  p.weapons=['sword','bow'];p.headgear='clover';p.shoes='rollers';p.lampLevel=6;p.itemLevels={sword:6,bow:6,clover:6,rollers:6};
  f.shrine.locked=false;f.cleared=true;h.interact();
  const reward=f.pickups.find(i=>i.lucky);assert(reward);assert.equal(reward.kind,'weapon');assert(reward.mod);
  const {WEAPONS}=await import('../src/content.js?v=39');assert.equal(WEAPONS[reward.weaponId].lootTier,'rare');assert.equal(p.sunlitDewCharges,1);
  g.projectiles.push({});const pocket=f;h.exitPocketRealm();assert.equal(g.projectiles.length,0);assert(g.curFloor.portal.cleared);assert.equal(g.curFloor.portal.pocketFloor,pocket);
});

async function vaultFixture(){
  const {gameFixture}=await import('./game-fixture.mjs');const h=await gameFixture();h.startNewRun();
  h.game.meadowTargetFloor=h.game.vaultTargetFloor=2;h.enterFloor(2,false);h.enterPocketRealm(h.game.curFloor.vaultPortal);
  h.game.player.invuln=0;h.game.nextInteraction=0;return h;
}
test('Vault sprites and shipped icons are exact sixteen-pixel pre-baked assets',async()=>{
  const h=await vaultFixture();const {defineSprites}=await import('../src/sprite-art.js?v=10');const {SPRITES}=await import('../src/sprites.js?v=36');const {existsSync,readFileSync}=await import('node:fs');
  const ids=['prop_portal_vault','item_vaultkey','item_vaultrelic','prop_vault_chest','ui_vault_portal'];
  defineSprites((id,pal,rows)=>{if(!ids.includes(id))return;assert.equal(rows.length,16);assert(rows.every(r=>r.length===16&&[...r].every(c=>c==='.'||pal[c])));assert.equal(SPRITES[id].width,16);assert.equal(SPRITES[id].height,16);});
  for(const id of ids.filter(i=>i!=='prop_portal_vault'&&i!=='prop_vault_chest')){const path=new URL('../assets/hud/'+id+'.png',import.meta.url);assert(existsSync(path));const bytes=readFileSync(path);assert.equal(bytes.readUInt32BE(16),16);assert.equal(bytes.readUInt32BE(20),16);}
});
test('independent Vault target rolls preserve exact boundaries and both distinct rifts coexist with safe separation',async()=>{
  const c=await import('../src/content.js?v=39');assert.equal(c.VAULT_PORTAL_CHANCE,.85);assert.equal(c.VAULT_PORTAL_MIN_FLOOR,2);assert.equal(c.VAULT_PORTAL_MAX_FLOOR,3);
  assert.equal(c.rollVaultTargetFloor(.84999,0),2);assert.equal(c.rollVaultTargetFloor(.84999,.5),3);assert.equal(c.rollVaultTargetFloor(.85,.2),null);
  for(let n=0;n<40;n++){const f=generateDungeonFloor(2,null,null,null,null,null,{meadowTargetFloor:2,vaultTargetFloor:2});assert.equal(f.portals.length,2);assert.equal(f.portal.realmId,'meadow');assert.equal(f.vaultPortal.realmId,'vault');assert(Math.hypot(f.portal.x-f.vaultPortal.x,f.portal.y-f.vaultPortal.y)>=48);assert.equal(f.vaultPortal.icon,'ui_vault_portal');assert.equal(f.vaultPortal.label,'Enter Gilded Breach');assert.notEqual(f.portal.sprite,f.vaultPortal.sprite);}
  const f=generateDungeonFloor(3,null,null,null,null,null,{vaultTargetFloor:2});assert.equal(f.portals.length,0);assert.equal(f.vaultPortal,null);
  const h=await vaultFixture(),random=Math.random;try{for(const r of [.8499,.85]){h.game.mode='gameover';Math.random=()=>r;h.startNewRun();assert.equal(h.game.vaultTargetFloor,r<.85?3:null);assert.equal(h.game.player.hasVaultRelic,false);}}finally{Math.random=random;}
});
test('Vault blueprint has three connected chambers, solid gates, alternating spikes and always-open return arches',async()=>{
  const {generateVaultPocketFloor,isTileSolid,getNavigation,tileIndex,setPocketGate}=await import('../src/world.js?v=98');const f=generateVaultPocketFloor(2);
  assert.equal(f.w,21);assert.equal(f.h,11);assert(f.daylight&&f.isPocket);assert.equal(f.slits.length,3);assert.equal(f.plates.length,3);assert.equal(f.spikes.length,6);assert(f.returnPortal&&f.exitPortal);assert.equal(f.gates[0].closed,false);assert.equal(f.gates[1].closed,true);assert(isTileSolid(f,14,5));
  assert(getNavigation(f,f.start).cost[tileIndex(f,f.vaultKey)]>=0);setPocketGate(f,f.gates[1],false);assert(!isTileSolid(f,14,5));assert(getNavigation(f,f.start).cost[tileIndex(f,f.exitPortal)]>=0);
});
test('Vault plates and rhythmic slits fire swept darts, the Brass Key springs four skeletons, and killing them releases the grate',async()=>{
  const h=await vaultFixture(),g=h.game,p=g.player,f=g.curFloor;
  p.x=84;p.y=108;h.combat.updateVaultTraps(.01);assert.equal(f.plates[0].windup,.35);p.x=60;p.y=132;h.combat.updateVaultTraps(.35);assert(g.projectiles[0].isVaultDart);
  const e=f.enemies[0];e.x=84;e.y=156;const before=e.hp;h.combat.updateProjectiles(.4);assert(e.hp<before);
  p.x=132;p.y=120;p.invuln=0;g.projectiles=[{isVaultDart:true,x:132,y:100,vx:0,vy:285,life:1.5}];const hp=p.hp;h.combat.updateProjectiles(.1);assert.equal(p.hp,hp-1);
  p.x=f.vaultKey.x;p.y=f.vaultKey.y;g.projectiles=[];h.combat.updateVaultTraps(.01);assert(f.hasVaultKey&&f.ambushActive&&f.gates[0].closed);assert.equal(f.enemies.filter(e=>e.isAmbushMob).length,4);assert.equal(h.elements.get('vaultKeySlot').hidden,false);
  h.combat.updateVaultTraps(1.1);assert(f.rhythmicSlits[0].windup>0);h.combat.updateVaultTraps(.46);assert(g.projectiles.some(s=>s.isVaultDart));
  for(const mob of [...f.enemies])if(mob.isAmbushMob)h.combat.damageEnemy(mob,1000);
  assert(f.ambushCleared&&!f.ambushActive&&!f.gates[0].closed);assert(f.rhythmicSlits.every(s=>s.windup===0));
  p.x=13*24+12;p.y=132;g.nextInteraction=0;assert.equal(h.findInteraction().type,'vaultGate');h.interact();assert.equal(f.gates[1].closed,false);assert.equal(h.elements.get('vaultKeySlot').hidden,true);
  const {vaultSpikeState}=await import('../src/content.js?v=39');assert.equal(vaultSpikeState(0,0),'down');assert.equal(vaultSpikeState(1.2,0),'warn');assert.equal(vaultSpikeState(1.65,0),'up');assert.equal(vaultSpikeState(1.65,1.2),'down');p.x=372;p.y=132;p.invuln=0;f.spikeTime=1.7;const health=p.hp;h.combat.updateVaultTraps(.01);assert.equal(p.hp,health-1);
});
test('relics stack in either order and permanent Aegis health, gold, critical and attack bonuses survive a spent barrier',async()=>{
  const c=await import('../src/content.js?v=39');
  for(const ultra of [false,true]){
    const h=await vaultFixture(),g=h.game,p=g.player,f=g.curFloor;p.ultra=ultra;if(ultra)p.hp=p.maxHp=1;
    p.hasSunlitDew=true;p.sunlitDewCharges=1;const max=p.maxHp,hp=p.hp;
    p.x=f.vaultChest.x;p.y=f.vaultChest.y;assert.equal(h.findInteraction().type,'vaultChest');h.interact();assert(p.hasVaultRelic);assert.equal(p.vaultAegisCharges,1);assert.equal(p.sunlitDewCharges,1);assert.equal(p.maxHp,max+(ultra?0:1));assert.equal(p.hp,hp+(ultra?0:1));assert(g.achievements.unlockedIds.has('vault_raider'));assert(g.achievements.unlockedIds.has('dual_relics'));
    p.hangoverShield=true;p.headgear='clover';p.gambleSafe=true;
    for(const which of ['hangoverShield','sunlitDewCharges','vaultAegisCharges']){p.invuln=0;h.combat.damagePlayer(50,{kind:'overheat'},true);assert.equal(Boolean(p[which]),false);assert(p.gambleSafe);}
    assert(p.hasSunlitDew&&p.hasVaultRelic);assert.equal(c.goldMultiplier(p),1.15);assert.equal(c.vaultCritBonus(p),.10);assert.equal(h.elements.get('vaultRelicSlot').style.opacity,'0.72');assert.equal(h.elements.get('vaultRelicSlot').hidden,false);
    p.invuln=0;assert.equal(h.combat.damagePlayer(1),false);assert.equal(p.hp,hp+(ultra?0:1));
    p.invuln=0;p.sunlitDewCharges=p.vaultAegisCharges=1;const health=p.hp;h.combat.damagePlayer(1,{bypassGamble:true});assert.equal(p.hp,health-1);assert.equal(p.sunlitDewCharges,1);assert.equal(p.vaultAegisCharges,1);
  }
  const {player:p,enemy,combat}=meleeFixture('sword');p.hasVaultRelic=p.hasSunlitDew=true;combat.damageEnemy(enemy,3);assert.equal(enemy.hp,195);
  const {createAchievementState,recordAchievementEvent}=await import('../src/achievements.js?v=38');const g={player:{hasSunlitDew:true,hasVaultRelic:true},achievements:createAchievementState()};recordAchievementEvent(g,'meadowCleared');assert(g.achievements.unlockedIds.has('dual_relics'));
});
test('Vault caches one static backdrop, skips lighting and preserves both pocket instances on round trips',async()=>{
  const h=await vaultFixture(),g=h.game,f=g.curFloor,m=h.metrics;h.renderer.draw(g);assert.equal(f.bgCache.width,504);assert.equal(f.bgCache.height,264);const cache=f.bgCache,creates=m.canvasCreates,reads=m.imageReads,gradients=m.gradients.length;
  m.captureFills=true;m.fills=[];m.draws=[];h.renderer.draw(g);assert.equal(m.draws.filter(d=>d.source===cache).length,1);assert(!m.fills.some(f=>f.composite==='destination-out'));assert.equal(m.canvasCreates,creates);assert.equal(m.imageReads,reads);assert.equal(m.gradients.length,gradients);
  const dungeon=g.returnFloor.floor;h.exitPocketRealm();assert.equal(g.curFloor,dungeon);h.enterPocketRealm(dungeon.portal);assert.equal(g.curFloor.realmId,'meadow');h.exitPocketRealm();h.enterPocketRealm(dungeon.vaultPortal);assert.equal(g.curFloor,f);assert.equal(f.bgCache,cache);
  for(const pt of [f.returnPortal,f.exitPortal]){g.player.x=pt.x;g.player.y=pt.y;assert.equal(h.findInteraction().type,'pocketExit');assert.equal(h.findInteraction().icon,'ui_vault_portal');}
});

test('Meadow retreat preserves an unlocked shrine until the player collects its relic', async () => {
  const h = await meadowFixture();
  const g = h.game, p = g.player, meadow = g.curFloor, portal = g.returnFloor.portal;
  for (const enemy of [...meadow.enemies]) {
    if (enemy.isEnt) {
      h.combat.damageEnemy(enemy, 4, {fromSunDart: true});
      h.combat.damageEnemy(enemy, 4, {fromSunDart: true});
    }
    h.combat.damageEnemy(enemy, 1000);
  }
  assert(meadow.cleared && !meadow.shrine.locked);
  Object.assign(p, {x: meadow.returnPortal.x, y: meadow.returnPortal.y});
  h.interact();
  assert.equal(g.returnFloor, null);
  assert(!portal.cleared && !p.hasSunlitDew);
  assert(h.enterPocketRealm(portal));
  assert.equal(g.curFloor, meadow);
  Object.assign(p, {x: meadow.shrine.x, y: meadow.shrine.y});
  const coins = g.coins;
  g.time = g.nextInteraction;
  h.interact();
  assert.equal(p.sunlitDewCharges, 1);
  assert.equal(g.coins - coins, 330);
  h.exitPocketRealm();
  assert(portal.cleared);
  assert.equal(h.enterPocketRealm(portal), false);
});

test('pause retreat works without movement in either realm or mode and keeps the Vault ambush reachable', async () => {
  const {getNavigation, tileIndex, isTileSolid} = await import('../src/world.js?v=98');
  for (const ultra of [false, true]) {
    for (const realm of ['meadow', 'vault']) {
      const h = realm === 'vault' ? await vaultFixture() : await meadowFixture();
      const g = h.game, p = g.player, pocket = g.curFloor, saved = g.returnFloor;
      const button = h.elements.get('pocketRetreat');
      p.ultra = ultra;
      p.hp = 1;
      if (ultra) p.maxHp = 1;
      if (realm === 'vault') {
        Object.assign(p, {x: pocket.vaultKey.x, y: pocket.vaultKey.y});
        h.combat.updateVaultTraps(1/60);
        assert(pocket.ambushActive && pocket.hasVaultKey && isTileSolid(pocket, 7, 5));
        assert(getNavigation(pocket, pocket.start).cost[tileIndex(pocket, pocket.vaultKey)] < 0);
      } else {
        Object.assign(p, {x: pocket.shrine.x, y: pocket.shrine.y});
      }
      p.freezeTimer = 1;
      assert.notEqual(h.findInteraction()?.type, 'pocketExit');
      g.setPaused(true);
      assert(!button.classList.contains('hidden'));
      h.elements.get('pause-overlay').dispatch('keydown', {target: h.elements.get('btn-resume'), code: 'ArrowDown'});
      assert.equal(h.dom.activeElement, button);
      button.dispatch('click');
      assert(!g.paused && !g.returnFloor && !saved.portal.cleared);
      assert.equal(g.curFloor, saved.floor);
      assert.deepEqual([p.x, p.y, p.hp], [saved.x, saved.y, 1]);
      assert(p.invuln >= 0.8 && !p.hasVaultRelic && !p.hasSunlitDew);
      g.setPaused(true);
      assert(button.classList.contains('hidden'));
      button.dispatch('click');
      assert(g.paused);
      g.setPaused(false);
      assert(h.enterPocketRealm(saved.portal));
      assert.equal(g.curFloor, pocket);
      if (realm === 'vault') {
        assert(!isTileSolid(pocket, 7, 5) && isTileSolid(pocket, 14, 5));
        assert(getNavigation(pocket, pocket.start).cost[tileIndex(pocket, pocket.vaultKey)] >= 0);
        h.combat.updateVaultTraps(1/60);
        assert(pocket.ambushActive && pocket.hasVaultKey);
        assert.equal(pocket.enemies.filter(e => e.isAmbushMob).length, 4);
      }
    }
  }
});

import { DEFAULT_CONTROLS, loadControls, rebindControl, resetControls, saveControls, keyboardMap, formatKeyCode } from '../src/controls.js?v=2';
import { setCoopEnabled, getDoorOccupancy, computeCoopCameraTarget, getNearestLivingPlayer, tether } from '../src/coop.js?v=5';

async function twins() {
  const {gameFixture}=await import('./game-fixture.mjs');
  const host=await gameFixture({width:1024,height:640});
  host.startNewRun();
  const g=host.game;
  setCoopEnabled(g,true);
  g.time=1;
  g.controls=loadControls();
  g.keyboard=keyboardMap(g.controls,true,{swap:['KeyQ'],pause:['KeyP']});
  return host;
}

test('desktop controls swap across players, persist and reset with solo arrow fallback', () => {
  const storage={getItem(k){return this[k]},setItem(k,v){this[k]=v}};
  const next=rebindControl(DEFAULT_CONTROLS,'p1','attack','ArrowUp');
  assert.equal(next.p2.up,'Space');
  assert.equal(next.p1.attack,'ArrowUp');
  assert.equal(new Set([...Object.values(next.p1),...Object.values(next.p2)]).size,16);
  saveControls(next,storage);
  assert.deepEqual(loadControls(storage),next);
  const map=keyboardMap(next,false,{swap:[],pause:[]});
  assert.deepEqual(map.up,['KeyW']);
  assert.deepEqual(map.down,['KeyS','ArrowDown']);
  assert.equal(formatKeyCode('ShiftRight'),'R-Shift');
  resetControls(storage);
  assert.deepEqual(loadControls(storage),DEFAULT_CONTROLS);
});

test('two bodies share a pack and scale enemies once while retaining independent inputs',async()=>{
  const {game:g,enterFloor,renderer,metrics,input,browser,update}=await twins();
  const a=g.player,b=g.player2;
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>0);
  assert.ok(!collidesWorld(g.curFloor,b.x,b.y,6.2));
  b.headgear='hat'; a.shoes='rollers';
  assert.equal(a.headgear,'hat');assert.equal(b.shoes,'rollers');
  b.weapons[0]='bow';
  browser.dispatch('keydown',{code:'ArrowRight'});
  assert.equal(input.movement(1).x,0);
  assert.equal(input.movement(2).x,1);
  browser.dispatch('keydown',{code:'Enter'});
  assert.equal(g.projectiles[0].ownerId,2);
  assert.ok(b.atkCd>0 && a.atkCd===0);
  update(.016);
  renderer.draw(g);
  const {SPRITES}=await import('../src/sprites.js?v=36');
  assert.ok(metrics.draws.some(d=>d.source===SPRITES.player2_0 || d.source===SPRITES.player2_1));
  assert.equal(SPRITES.player0.width,SPRITES.player2_0.width);
  const {defineSprites}=await import('../src/sprite-art.js?v=10');
  defineSprites((id,palette)=>{if(id==='player2_0')assert.equal(palette.c,'#9e2a3b');});
  enterFloor(1,false);
  const e=g.curFloor.enemies[0];
  assert.equal(e.maxHp,e.soloMaxHp*1.35);
  const original=e.soloMaxHp;
  setCoopEnabled(g,false);
  assert.equal(e.maxHp,original);
  assert.equal(g.player2,null);assert.equal(g.cam.zoom,1);
  assert.equal(g.coopRun,true);
});

test('Tavern stairs wait for the other player and a lone survivor carries the partner through a rift',async()=>{
  const {game:g,findInteraction,interact,combat}=await twins();
  const f=g.curFloor,a=g.player,b=g.player2;
  Object.assign(a,f.stairsDownPos);
  assert.equal(getDoorOccupancy(g,a.x,a.y).ready,false);
  assert.equal(findInteraction().label,'Waiting for P2 (1/2)');
  interact();assert.equal(g.curFloor,f);
  b.x=a.x+24;b.y=a.y;
  assert.equal(findInteraction(b).label,'Descend Together (2/2)');
  interact(b);assert.equal(g.curFloor.depth,1);
  g.time+=3;g.arrival=null;a.invuln=0;
  combat.damagePlayer(100,null,a);
  assert.ok(a.downed);
  const portal={realmId:'meadow',x:b.x,y:b.y,label:'Enter Verdant Rift',icon:'ui_portal'};
  g.curFloor.portals=[portal];
  assert.equal(getDoorOccupancy(g,b.x,b.y).ready,true);
  interact(b);
  assert.equal(g.curFloor.realmId,'meadow');
  assert.equal(a.hp,1);assert.equal(a.invuln,1);
  assert.equal(a.downed,false);
  const exit=g.curFloor.returnPortal;
  g.time++;
  a.x=exit.x;a.y=exit.y;b.x=a.x+72;b.y=a.y;
  interact();assert.equal(g.curFloor.realmId,'meadow');
  b.x=a.x+24;
  interact();assert.equal(g.curFloor.depth,1);
});

test('camera follows midpoint and survivor, damps zoom and rejects unsafe separation',async()=>{
  const {game:g,update}=await twins();
  const a=g.player,b=g.player2;
  assert.equal(computeCoopCameraTarget(g,400,240).targetZoom,1);
  const x=b.x,y=b.y;
  b.x=a.x+1000;
  assert.equal(computeCoopCameraTarget(g,400,240).targetZoom,.62);
  tether(g,b,x,y);assert.equal(b.x,x);
  assert.equal(collidesWorld(g.curFloor,b.x,b.y,6.2),false);
  a.x=66;b.x=330;g.viewW=300;g.viewH=240;
  update(.016);
  assert.ok(g.cam.zoom<1 && g.cam.zoom>.62);
  assert.equal(computeCoopCameraTarget(g,300,240).x,(a.x+b.x)/2);
  b.downed=true;
  assert.equal(computeCoopCameraTarget(g,300,240).x,a.x);
});

test('co-op defenses, revival and defeat are per body and scores stay separate',async()=>{
  const {game:g,update,combat}=await twins();
  const a=g.player,b=g.player2;
  b.invuln=0;b.sunlitDewCharges=1;
  combat.damagePlayer(2,null,b);
  assert.equal(b.sunlitDewCharges,0);assert.equal(b.hp,b.maxHp);
  b.invuln=0;combat.damagePlayer(100,null,b);
  assert.ok(b.downed);assert.equal(g.mode,'play');
  assert.equal(getNearestLivingPlayer(g,b.x,b.y),a);
  for(let i=0;i<121;i++)update(1/60);
  assert.equal(b.hp,Math.ceil(b.maxHp/2));assert.ok(b.invuln>1.45);
  const old=globalThis.localStorage;
  const store=new Map();
  try {
    globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
    g.coins=77777;
    a.invuln=b.invuln=0;
    combat.damagePlayer(100,null,a);
    combat.damagePlayer(100,null,b);
    assert.equal(g.mode,'gameover');
    assert.ok([...store].some(([k,v])=>k.startsWith('cask_catacomb_runs/')&&JSON.parse(v).coop));
    assert.equal(store.has('cask_catacomb_highscore_v1'),false);
  } finally {globalThis.localStorage=old;}
});

test('P2 can trip vault plates, grab the key and grant both bodies independent Aegis charges',async()=>{
  const {game:g,enterPocketRealm,combat,interact}=await twins();
  const a=g.player,b=g.player2;
  const portal={realmId:'vault',x:a.x,y:a.y};
  assert.ok(enterPocketRealm(portal));
  const f=g.curFloor;
  b.x=84;b.y=108;
  combat.updateVaultTraps(.01);
  assert.equal(f.plates[0].windup,.35);
  b.x=f.vaultKey.x;b.y=f.vaultKey.y;
  combat.updateVaultTraps(.01);
  assert.ok(f.hasVaultKey && f.gates[0].closed);
  assert.ok(!collidesWorld(f,a.x,a.y,6.2));
  b.x=f.vaultChest.x;b.y=f.vaultChest.y;
  g.time++;
  interact(b);
  assert.ok(a.hasVaultRelic && b.hasVaultRelic);
  assert.equal(a.vaultAegisCharges,1);assert.equal(b.vaultAegisCharges,1);
  b.invuln=0;
  combat.damagePlayer(2,null,b);
  assert.equal(a.vaultAegisCharges,1);assert.equal(b.vaultAegisCharges,0);
  assert.equal(a.maxHp,b.maxHp);
});

test('enemy projectiles and loose hearts reach P2 independently of P1',async()=>{
  const {game:g,combat,updatePickups}=await twins();
  const a=g.player,b=g.player2;
  b.invuln=0;
  g.projectiles.push({from:'enemy',x:b.x,y:b.y,vx:0,vy:0,life:1,dmg:2});
  combat.updateProjectiles(.016);
  assert.equal(b.hp,b.maxHp-2);
  assert.equal(a.hp,a.maxHp);
  g.curFloor.pickups.push({kind:'heart',x:b.x,y:b.y});
  updatePickups(.016);
  assert.equal(b.hp,b.maxHp);
});

import { tickParty, setPartyEnabled, loadParty, PARTY_SECONDS } from '../src/party.js?v=4';

test('shared pack allows separate swaps via Q, Slash and remapped codes',async()=>{
  const {game:g,browser,usePickup,combat}=await twins();
  const a=g.player,b=g.player2;
  const pickup={kind:'weapon',weaponId:'bow'};
  g.curFloor.pickups.push(pickup);
  usePickup(pickup,b);
  assert.equal(a.weapons,b.weapons);
  assert.deepEqual([a.activeSlot,b.activeSlot],[0,1]);
  const press=code=>{browser.dispatch('keydown',{code});browser.dispatch('keyup',{code});};
  press('KeyQ');
  assert.deepEqual([a.activeSlot,b.activeSlot],[1,1]);
  press('Slash');
  assert.deepEqual([a.activeSlot,b.activeSlot],[1,0]);
  combat.attack(a);combat.attack(b);
  assert.equal(g.projectiles[0].weaponId,'bow');
  assert.equal(g.slashes[0].weaponId,'sword');
  g.controls=rebindControl(g.controls,'p2','swap','KeyQ');
  g.keyboard=keyboardMap(g.controls,true,{pause:['KeyP']});
  press('KeyQ');
  assert.deepEqual([a.activeSlot,b.activeSlot],[1,1]);
  press('Slash');
  assert.deepEqual([a.activeSlot,b.activeSlot],[0,1]);
});

test('each Sahur wielder owns an independent summon queue in Tavern and dungeon',async()=>{
  const {game:g,combat,enterFloor}=await twins();
  const a=g.player,b=g.player2;
  a.weapons[0]='mudmud';
  combat.attack(a);
  assert.ok(a.sahurCd>0);assert.equal(b.sahurCd,0);
  g.hitStop=.02;
  combat.attack(b);
  assert.deepEqual(g.tungs.map(t=>t.ownerId),[1,2]);
  const partnerTung=g.tungs[1];
  a.sahurCd=a.atkCd=0;combat.attack(a);
  assert.equal(g.tungs.length,2);assert.ok(g.tungs.includes(partnerTung));
  enterFloor(1,false);
  g.curFloor.enemies=[];
  a.itemLevels.mudmud=6;
  for(let i=0;i<6;i++)for(const p of [a,b]) {
    p.sahurCd=p.atkCd=0;
    combat.attack(p);
  }
  for(const id of [1,2])assert.equal(g.tungs.filter(t=>t.ownerId===id).length,4);
  setCoopEnabled(g,false);
  assert.equal(g.tungs.length,4);assert.ok(g.tungs.every(t=>t.ownerId===1));
});

test('party deck cycles 16 distinct combinations, respects pause and never activates solo',async()=>{
  const {game:g,update,combat,elements}=await twins();
  const storage={getItem(k){return this[k]},setItem(k,v){this[k]=v}};
  assert.equal(loadParty(storage),false);
  setPartyEnabled(g,true,storage);
  assert.equal(loadParty(storage),true);
  const seen=new Set();
  for(let i=0;i<16;i++){
    assert.ok(tickParty(g,PARTY_SECONDS,()=>.5));
    seen.add(g.party.attack+'/'+g.party.trick);
  }
  assert.equal(seen.size,16);
  g.paused=true;tickParty(g,5);assert.equal(g.party.remaining,PARTY_SECONDS);
  g.paused=false;
  g.party.attack='fan';g.party.trick='burst';g.party.wild='relay';
  combat.attack(g.player2);
  assert.equal(g.projectiles.length,2);
  combat.dash({x:1,y:0},g.player2);
  assert.equal(g.projectiles.length,10);
  assert.ok(g.projectiles.every(s=>s.ownerId===2 && s.kind==='confetti'));
  update(.01);
  assert.equal(elements.get('partyBanner').hidden,false);
  setCoopEnabled(g,false,storage);
  assert.equal(g.party,null);
  assert.equal(g.partyRun,true);
  setPartyEnabled(g,true,storage);
  assert.equal(tickParty(g,1),false);
});

test('Party wildcards shuffle independently, recast ordinary mobs and restore the whole run on opt-out',async()=>{
  const {game:g,enterFloor,renderer,metrics}=await twins();
  enterFloor(2,false);
  const f=g.curFloor;
  const mob=makeEnemy('zombie',g.player,2,true);
  const boss=makeEnemy('wolf',g.player,2,true,false,true);
  f.enemies.push(mob,boss);
  assert.equal(tickParty(g,.1),false);
  assert.equal(mob.type,'zombie');
  setPartyEnabled(g,true);
  const wild=new Set();
  for(let i=0;i<16;i++){
    tickParty(g,20,()=>0);
    wild.add(g.party.wild);
  }
  assert.equal(wild.size,16);
  assert.equal(mob.type,'bat');
  assert.equal(mob.isInitial,true);
  assert.equal(boss.type,'wolf');
  assert.ok(g.party.show.colors.get(mob));
  renderer.draw(g);
  const {canvasCreates,imageReads}=metrics;
  renderer.draw(g);
  assert.equal(metrics.canvasCreates,canvasCreates);
  assert.equal(metrics.imageReads,imageReads);
  mob.hp=2;
  enterFloor(3,false);
  setPartyEnabled(g,false);
  assert.equal(mob.type,'zombie');
  assert.equal(mob.ai,'zombie');
  assert.equal(mob.hp,2);
  assert.equal(g.party,null);
});

test('Party cats stack with fan, partner echo uses the other body, and opting out clears bonus shots',async()=>{
  const {game:g,combat}=await twins();
  setPartyEnabled(g,true);
  tickParty(g,.01);
  Object.assign(g.party,{wild:'cats',attack:'fan'});
  combat.attack(g.player2);
  assert.equal(g.projectiles.length,3);
  assert.ok(g.projectiles.every(s=>s.cat && s.bounces===2 && s.ownerId===2));
  Object.assign(g.party,{wild:'mirror',attack:'rapid'});
  combat.attack(g.player);
  assert.equal(g.projectiles[3].ownerId,2);
  assert.equal(g.projectiles[3].launchOrigin.x,g.player2.x);
  const ordinary={kind:'arrow'};
  g.projectiles.push(ordinary);
  setPartyEnabled(g,false);
  assert.deepEqual(g.projectiles,[ordinary]);
});

test('Party alternation rewards teamwork and soda refills both dashes on a kill',async()=>{
  const {game:g,combat}=await twins();
  setPartyEnabled(g,true);
  tickParty(g,.01);
  Object.assign(g.party,{wild:'relay',attack:'rapid'});
  const e=makeEnemy('zombie',g.player,1);
  e.hp=e.maxHp=60;
  g.curFloor.enemies.push(e);
  const strike=owner=>combat.damageEnemy(e,2,0,0,false,0,false,true,'weapon','sword',{owner});
  strike(g.player);
  const hp=e.hp;
  strike(g.player);
  strike(g.player2);
  assert.equal(hp-e.hp,9);
  g.party.wild='soda';
  g.player.dashCd=g.player2.dashCd=2;
  e.hp=1;
  strike(g.player2);
  assert.equal(g.player.dashCd,0);
  assert.equal(g.player2.dashCd,0);
});

test('Party beat effects fire at controlled intervals and respect pause and pocket encounters',async()=>{
  const {game:g,combat,enterFloor,enterPocketRealm}=await twins();
  setPartyEnabled(g,true);
  tickParty(g,.01);
  const r=g.party;
  r.wild='lawn';
  tickParty(g,.51);
  combat.updateEnemies(.01);
  assert.equal(g.projectiles.length,6);
  tickParty(g,.1);
  combat.updateEnemies(.01);
  assert.equal(g.projectiles.length,6);
  g.paused=true;
  const before=r.remaining;
  tickParty(g,5);
  assert.equal(r.remaining,before);
  g.paused=false;
  g.meadowTargetFloor=2;
  enterFloor(2,false);
  const {x,y}=g.curFloor.portal;
  for(const body of [g.player,g.player2]) Object.assign(body,{x,y});
  assert.ok(enterPocketRealm(g.curFloor.portal));
  tickParty(g,.01);
  assert.deepEqual(g.curFloor.enemies.map(e=>e.type).sort(),['ent','unicorn','unicorn']);
  assert.ok(g.curFloor.enemies.every(e=>!r.originals.has(e)));
});

function askMaster(h,yes=true) {
  const g=h.game;
  g.time+=1;
  Object.assign(g.player,g.curFloor.master);
  assert.equal(h.findInteraction().type,'master');
  h.interact();
  assert.ok(g.paused);
  assert.match(h.elements.get('toastDesc').textContent,/覚悟/);
  h.elements.get(yes?'shadyYes':'shadyNo').dispatch('click');
  assert.equal(g.paused,false);
}

test('Godforsaken is an optional pre-descent vow, shared in co-op and cleared on replay',async()=>{
  const h=await twins(),g=h.game,p=g.player,b=g.player2;
  const {SPRITES}=await import('../src/sprites.js?v=36');
  for(const name of ['zen_master','samurai0','samurai1','samurai2_0','samurai2_1']){
    assert.equal(SPRITES[name].width,16);
    assert.equal(SPRITES[name].height,16);
  }
  askMaster(h,false);
  assert.equal(p.godforsaken,false);
  p.weapons[1]='mudmud';
  b.activeSlot=1;
  g.curFloor.merchant.offer={kind:'weapon',id:'bow',cost:4};
  g.curFloor.pickups.push({kind:'weapon',weaponId:'flame',mod:'rabid',x:120,y:148});
  h.combat.attack(b);
  askMaster(h);
  assert.equal(g.tungs.length,0);
  assert.equal(g.curFloor.merchant.offer.id,'katana');
  assert.equal(g.curFloor.pickups[0].weaponId,'katana');
  assert.ok(b.godforsaken);
  assert.equal(b.activeSlot,0);
  assert.deepEqual(b.weapons,['katana',null]);
  assert.equal(p.itemLevels.katana,6);
  assert.notEqual(h.findInteraction()?.type,'master');
  h.usePickup(g.curFloor.pickups[0],b);
  assert.equal(p.itemLevels.katana,7);
  g.mode='gameover';
  h.startNewRun();
  assert.equal(g.player.godforsaken,false);
  assert.deepEqual(g.player.weapons,['sword',null]);
  h.enterFloor(1,false);
  h.enterFloor(0,true);
  Object.assign(g.player,g.curFloor.master);
  assert.notEqual(h.findInteraction()?.type,'master');
});

test('Godforsaken gains 24 forms from descents and drops, keeping melee through Lv.30',async()=>{
  const {gameFixture}=await import('./game-fixture.mjs');
  const {activeWeapon,itemLevel}=await import('../src/content.js?v=39');
  const h=await gameFixture(),g=h.game;
  h.startNewRun();
  askMaster(h);
  const p=g.player;
  assert.equal(activeWeapon(p).level,6);
  for(let d=1;d<=10;d++){
    const before=activeWeapon(p);
    h.enterFloor(d,false);
    const w=activeWeapon(p);
    assert.equal(w.level,6+d);
    assert.ok(w.dmg>=before.dmg);
    assert.equal(w.type,'melee');
    assert.equal(w.id,'katana');
    assert.ok(g.curFloor.pickups.every(i=>i.kind!=='weapon'||i.weaponId==='katana'));
    if(d===1){
      h.combat.attack();
      assert.equal(g.projectiles.filter(s=>s.kind==='moonBlade').length,0);
      h.enterFloor(0,true);
      h.enterFloor(1,false);
      assert.equal(activeWeapon(p).level,7);
    }
  }
  assert.equal(activeWeapon(p).level,16);
  for(let level=17;level<=30;level++){
    const blade={kind:'weapon',weaponId:'katana'};
    g.curFloor.pickups.push(blade);
    h.usePickup(blade);
    assert.equal(activeWeapon(p).level,level);
  }
  const w=activeWeapon(p);
  assert.ok(w.breaksShield && w.frostWaves && w.stormBlades===12);
  assert.equal(w.crit,1);
  const drop={kind:'weapon',weaponId:'laser',mod:'cruel'};
  g.curFloor.pickups.push(drop);
  h.usePickup(drop);
  assert.deepEqual(p.weapons,['katana',null]);
  assert.equal(p.itemLevels.katana,30);
  assert.equal(itemLevel({itemLevels:{katana:16}},'katana'),6);
});

test('Godforsaken converts Rotgut, merchant offers and special drops without replacing the katana',async()=>{
  const h=await twins(),g=h.game,p=g.player,f=g.curFloor;
  f.merchant.offer={kind:'weapon',id:'bow',cost:4};
  askMaster(h);
  Object.assign(p,{x:f.housePour.x,y:132});
  g.time++;
  const rng=Math.random;
  try {Math.random=()=>0; h.interact();} finally {Math.random=rng;}
  assert.equal(p.itemLevels.katana,7);
  Object.assign(p,{x:f.merchant.x,y:f.merchant.y});
  g.time++;
  h.interact();
  assert.equal(p.itemLevels.katana,8);
  assert.deepEqual(p.weapons,['katana',null]);
  h.enterFloor(1,false);
  for(const special of [{isCaskImp:true},{isInvader:true,invaderName:'Bob',weaponId:'bow'}]){
    const mob=Object.assign(makeEnemy('zombie',p,1),special);
    g.curFloor.enemies.push(mob);
    h.combat.damageEnemy(mob,1000);
  }
  const weapons=g.curFloor.pickups.filter(i=>i.kind==='weapon');
  assert.ok(weapons.length>=2);
  assert.ok(weapons.every(i=>i.weaponId==='katana'&&!i.mod));
});

test('every Godforsaken form improves the Legendary melee cut without a cap spike',async()=>{
  const {activeWeapon}=await import('../src/content.js?v=39');
  let prev;
  for(let level=6;level<=30;level++){
    const {game,player,combat,enemy}=meleeFixture('katana');
    player.itemLevels={katana:level};
    const normal=activeWeapon(player);
    player.godforsaken=true;
    const w=activeWeapon(player);
    assert.equal(w.type,'melee');
    assert.equal(w.dashStep,normal.dashStep);
    for(const key of ['dmg','range','arc','crit','moveBonus','knock']){
      if(!prev) assert.equal(w[key],normal[key]);
      else assert.ok(w[key]>prev[key] && w[key]<prev[key]*1.15,key);
    }
    if(prev) assert.ok(w.cooldown<prev.cooldown);
    prev=w;
    combat.attack();
    assert.equal(game.slashes.length,1);
    assert.ok(enemy.hp<200);
    assert.equal(player.x,240+w.dashStep);
    assert.equal(game.projectiles.length,0);
  }
});

test('waves supplement swings and only landed cuts build the storm',()=>{
  for(const [level,expected] of [[6,[0,0,1]],[14,[0,1,0]],[16,[0,2,0]],
    [18,[0,2,4]],[22,[0,3,6]],[29,[0,3,11]],[30,[0,3,12]]]){
    const {game,player,combat,enemy}=meleeFixture('katana');
    Object.assign(player,{godforsaken:true,itemLevels:{katana:level}});
    for(const hit of [false,true]){
      for(const [index,count] of expected.entries()){
        Object.assign(player,{x:240,atkCd:0});
        enemy.x=hit?262:420;
        game.hitStop=0;
        game.projectiles.length=0;
        combat.attack();
        assert.equal(game.projectiles.length,hit || level<14 || index===1 ? count : 0);
        assert.ok(game.projectiles.every(s=>s.kind==='moonBlade' && s.dmg<10));
      }
      player.waveCuts=0;
      assert.equal(player.blossomCuts||0,0);
    }
  }
});

test('katana waves respect walls and break guards from Lv.20',()=>{
  for(const level of [19,20]) for(const wall of [false,true]){
    const {game,player,combat,enemy}=meleeFixture('katana','knight');
    Object.assign(player,{godforsaken:true,itemLevels:{katana:level},waveCuts:1});
    Object.assign(enemy,{x:340,y:240,shieldUp:true});
    if(wall)game.curFloor.grid[10][12]=T.WALL;
    combat.attack();
    for(let i=0;i<24;i++)combat.updateProjectiles(.016);
    assert.equal(enemy.shieldUp,wall||level<20);
    if(wall)assert.equal(enemy.hp,200);
  }
});

test('the vow repaints the tavern, caches the manga cut-in and clears the theme on restart',async()=>{
  const h=await twins(),g=h.game,m=h.metrics;
  h.renderer.draw(g);
  askMaster(h);
  assert.ok(h.elements.get('game-root').classList.contains('vow'));
  g.time+=.3;
  h.renderer.draw(g);
  const {canvasCreates,imageReads}=m;
  m.draws=[];
  g.time+=.1;
  h.renderer.draw(g);
  assert.ok(m.draws.some(d=>d.source.width===720 && d.source.height===128));
  assert.equal(m.canvasCreates,canvasCreates);
  assert.equal(m.imageReads,imageReads);
  g.mode='gameover';
  h.startNewRun();
  assert.ok(!h.elements.get('game-root').classList.contains('vow'));
});
