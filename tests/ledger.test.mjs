import { runFate } from '../src/fate.js?v=87';
import { ENEMY_TYPES } from '../src/content.js?v=39';
import { compareRuns, runScore, validRun } from '../src/ranking.js?v=40';
import test from 'node:test';
import assert from 'node:assert/strict';
import { favourite, suggestedName } from '../src/ledger.js?v=115';
import { spawnVaultLootAt } from '../src/world.js?v=98';
import { lootLocker } from '../src/lootlocker-config.js';
import { gameFixture } from './game-fixture.mjs';

test('every creature has a contact epitaph and special attacks keep the identity of their owner', () => {
  for (const [type, {name}] of Object.entries(ENEMY_TYPES)) {
    const line = runFate(false, {type, name});
    assert(line.toLowerCase().includes(name.toLowerCase()), type);
    assert(!line.startsWith('Slain by'), type);
  }
  assert.equal(runFate(false, {kind:'mine', ownerName:'Gravelord Tick-Drone'}),
    'Blasted by Gravelord Tick-Drone');
  assert.equal(runFate(false, {type:'ogre', name:'Ogre'}), 'Clubbed by Ogre');
  assert.equal(runFate(false, 'gravelordBeam'), 'Envenomed by the Gravelord');
  assert.equal(runFate(false, 'emberVent'), 'Scorched by Ember Vent');
  assert.equal(runFate(false, {kind:'royalMine'}), 'Blasted by Royal Mine');
  assert.equal(runFate(true, null, true), 'Returned via Royal Portal');
  assert.equal(runFate(true, null, false), 'Returned the Reliquary');
});

test('a delayed acid death remembers its attacker after changing floors', async () => {
  const {game, startNewRun, enterFloor, combat, updatePlayer, elements} = await gameFixture();
  startNewRun();
  enterFloor(4, false);
  game.time += 2; // The acid hits after the landing grace period.
  const p = game.player;
  p.hp = 2;
  p.invuln = 0;
  game.projectiles.push({from:'enemy', kind:'acid', ownerName:'Warden Sludge', dmg:1,
    x:p.x, y:p.y, vx:0, vy:0, life:1});
  combat.updateProjectiles(0.01);
  assert.equal(p.hp, 1);
  enterFloor(3, true);
  updatePlayer(4);
  assert.equal(elements.get('endSubtitle').children[0].textContent, 'Poisoned by Warden Sludge · Floor −3');
});

test('suggested names distinguish identical word rolls within the name field limit', t => {
  t.mock.method(Math, 'random', () => 0.4); // Both names use Flint Emberkin.
  let draw = 0;
  t.mock.method(crypto, 'getRandomValues', bytes => bytes.fill(draw++));
  assert.equal(suggestedName(), 'Flint Emberkin#00000000');
  assert.equal(suggestedName(), 'Flint Emberkin#11111111');
  Math.random.mock.mockImplementation(() => 0.7);
  assert(suggestedName().length <= 24);
});

test('exact mission ranking refines descending LootLocker scores', () => {
  const base = {id:'run', name:'Ash', mode:'normal', fate:'Lost.',
    depth:10, elapsedMs:120, coins:1, victory:false};
  const won = {...base, victory:true};
  const order = [
    {...won, depth:15, elapsedMs:1e6}, {...won, depth:13, elapsedMs:999},
    {...won, elapsedMs:100, coins:2}, {...won, elapsedMs:100}, won,
    {...base, depth:15}, {...base, depth:13, coins:99999}, {...base, depth:13}, base
  ];
  for (const run of order) {
    assert(validRun(run));
    assert(Number.isSafeInteger(runScore(run)) && runScore(run) <= 2147483647);
  }
  for (let i=1; i<order.length; i++) assert(runScore(order[i-1]) >= runScore(order[i]));
  assert.deepEqual(order.slice().reverse().sort(compareRuns), order);
  assert.equal(compareRuns(base, {...base, elapsedMs:900}), 0);
  assert(compareRuns(won, {...won, elapsedMs:121, coins:999e6}) < 0);
  assert(!validRun({...base, victory:undefined}));
  assert(!validRun({...won, depth:9}));
  assert(!validRun({...base, elapsedMs:-1}));
  assert.equal(compareRuns({...base, floors:19, closestToHome:1}, base), 0);
});

test('new entries use the same LootLocker score bands as published wins and depth-ranked losses', () => {
  const run = {depth:10, victory:true, elapsedMs:3123, coins:27};
  assert.equal(runScore(run), 976_999_996);
  assert.equal(runScore({...run, depth:15}), 981_999_996);
  assert.equal(runScore({...run, victory:false}), 10_000_027);
});

test('a millisecond or coin breaks an otherwise equal rank even beyond the display limits', () => {
  const win = {depth:15, victory:true, coins:999_000_000, elapsedMs:360_000_000};
  const richer = {...win, coins:win.coins + 1};
  const slower = {...richer, elapsedMs:win.elapsedMs + 1};
  assert.deepEqual([slower, win, richer].sort(compareRuns), [richer, win, slower]);
  assert.equal(compareRuns({...win}, win), 0);
  assert.equal(runScore(slower), runScore(win));
  const explorer = {...win, victory:false};
  assert(compareRuns({...explorer, coins:explorer.coins + 1}, explorer) < 0);
  assert.equal(compareRuns({...explorer, elapsedMs:1}, explorer), 0);
});

function openTavernWhiteboard({game, startNewRun, interact}) {
  startNewRun();
  const {x, y} = game.curFloor.whiteboard;
  Object.assign(game.player, {x, y});
  game.time += 1;
  interact();
}

test('a later LootLocker page can supply the fastest millisecond and the richest equal-time win on page one', async t => {
  const base = {mode:'normal', depth:13, victory:true, fate:'Returned.', coins:1};
  const runs = Array.from({length:19}, (_, i) => ({
    ...base, id:String(i), name:'Player ' + i,
    elapsedMs:i === 18 ? 2000 : 1010 - Math.min(i, 10),
    coins:i === 17 ? 999_000_001 : 1
  }));
  const requests = [];
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/session/guest')) return Response.json({session_token:'stub'});
    const query = new URL(url).searchParams;
    const start = Number(query.get('after')), end = start + Number(query.get('count'));
    requests.push(start);
    return Response.json({items:runs.slice(start, end).map(run => ({
      member_id:run.id, metadata:JSON.stringify(run), score:runScore(run)
    })), pagination:{total:runs.length, next_cursor:end < runs.length ? end : 0}});
  });
  const savedKey = lootLocker.gameKey;
  lootLocker.gameKey = 'test';
  t.after(() => { lootLocker.gameKey = savedKey; });
  const fixture = await gameFixture();
  const {elements} = fixture;
  openTavernWhiteboard(fixture);
  await new Promise(resolve => setImmediate(resolve));
  const rows = elements.get('ledgerRows');
  assert.deepEqual(requests, [0, 0, 9, 18]); // One silent title prefetch, followed by ledger pages.
  assert.equal(rows.children[0].children[1].textContent, 'Player 17');
  const stats = rows.children[0].children.at(-1);
  assert.deepEqual(stats.children.map(cell => cell.className), ['ledger-depth', 'ledger-time', 'ledger-coins']);
  assert.deepEqual(rows.children.map(row => row.children[0].textContent), ['01', ...Array(7).fill('02')]);
  elements.get('ledgerNext').dispatch('click');
  assert.equal(rows.children[0].children[0].textContent, '09');
  assert.deepEqual(requests, [0, 0, 9, 18]); // One silent title prefetch, followed by ledger pages.
});

test('Personal uses each shared board place, including outsiders, ties, pending uploads and discarded scores', async t => {
  const run = (id, mode, coins) => ({
    id, name:id, mode, coins, depth:1,
    victory:false, elapsedMs:2000, fate:'Lost.'
  });
  const normal = [run('Visitor','normal',100), run('My normal','normal',70), run('Tied normal','normal',70)];
  const ultra = [run('My ultra','ultra',3), run('Second ultra','ultra',1)];
  const discarded = run('Old scoring formula','ultra',30);
  const pending = {...run('Pending','normal',110), pending:'test/normies'};
  const own = [normal[1], normal[2], ...ultra, discarded, pending];
  const entries = new Map(own.map(r => ['cask_catacomb_runs/' + r.id, JSON.stringify(r)]));
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value:{
    length:entries.size, key:i => [...entries.keys()][i], getItem:k => entries.get(k)
  }});
  t.after(() => original ? Object.defineProperty(globalThis,'localStorage',original) : delete globalThis.localStorage);
  const oldKey = lootLocker.gameKey;
  lootLocker.gameKey = 'test';
  t.after(() => { lootLocker.gameKey = oldKey; });
  const reads = [];
  t.mock.method(globalThis,'fetch',async url => {
    if (url.endsWith('/session/guest')) return Response.json({session_token:'stub'});
    if (url.endsWith('/submit')) return new Response(null, {status:503});
    const mode = url.includes('/normies/') ? 'normal' : 'ultra';
    reads.push(mode);
    const runs = mode === 'normal' ? normal : ultra;
    const items = runs.map(r => ({member_id:r.id, score:runScore(r), metadata:JSON.stringify(r)}));
    if (mode === 'ultra') items.push({member_id:discarded.id, score:101622, metadata:JSON.stringify(discarded)});
    return Response.json({items, pagination:{total:items.length, next_cursor:0}});
  });
  const fixture = await gameFixture();
  const {elements} = fixture;
  openTavernWhiteboard(fixture);
  elements.get('personalBoard').dispatch('click');
  await new Promise(resolve => setImmediate(resolve));
  const rows = elements.get('ledgerRows');
  assert.deepEqual(rows.children.map(r => [r.children[0].textContent,r.children[1].textContent]), [
    ['01','My ultra'], ['02','My normal'], ['02','Tied normal'], ['02','Second ultra'], ['—','Pending']
  ]);
  elements.get('ultraBoard').dispatch('click');
  await new Promise(resolve => setImmediate(resolve));
  elements.get('personalBoard').dispatch('click');
  assert.deepEqual(reads.sort(), ['normal','ultra']);
});

test('the death recap uses the saved Ultra-nightmare run and reads through its full gold tie', async t => {
  const savedKey = lootLocker.gameKey;
  lootLocker.gameKey = 'test';
  t.after(() => { lootLocker.gameKey = savedKey; });
  let submitted;
  const reads = [];
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/session/guest')) return Response.json({session_token:'stub'});
    assert(url.includes('/ultra_nightmare/'));
    if (url.endsWith('/submit')) return Response.json({success:true});
    const start = Number(new URL(url).searchParams.get('after'));
    reads.push(start);
    const items = (start ? [{...submitted, id:'richer', coins:submitted.coins + 1}]
      : Array.from({length:100}, (_, i) => ({...submitted, id:i ? 'tie-' + i : submitted.id})))
      .map(run => ({member_id:run.id, metadata:JSON.stringify(run), score:runScore(run)}));
    return Response.json({items, pagination:{total:101, next_cursor:start ? 0 : 100}});
  });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value:{
    setItem(key, value) { if (key.startsWith('cask_catacomb_runs/')) submitted = JSON.parse(value); }
  }});
  t.after(() => original ? Object.defineProperty(globalThis,'localStorage',original) : delete globalThis.localStorage);
  const {game, startNewRun, enterFloor, usePickup, finishRun, elements} = await gameFixture();
  startNewRun();
  game.player.ultra = true;
  enterFloor(10, false);
  usePickup(game.curFloor.pickups.find(item => item.kind === 'reliquary'));
  enterFloor(11, false);
  enterFloor(10, true);
  game.coins = 1_000_001;
  finishRun(false, {kind:'grapple', ownerName:'Crowned Knight'});
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(reads, [0, 100]);
  assert.equal(elements.get('endRank').textContent, '#2');
  assert.equal(elements.get('endMode').textContent, 'Ultra-nightmare');
  const field = id => elements.get(id).children[0];
  assert.equal(submitted.fate, 'Crushed by Crowned Knight');
  assert.equal(field('endSubtitle').textContent, 'Crushed by Crowned Knight · Floor −10');
  assert(!('floors' in submitted));
  assert(!('closestToHome' in submitted));
  assert.equal(field('endDepth').textContent, '−11');
  assert.equal(field('endGold').title, '1,000,001 gold');
  assert.deepEqual(field('endLoadout').children.map(icon => icon.title.split(' · ')[0]),
    ['Ultra-nightmare', 'Weapon', 'Hat', 'Shoes']);
});

test('record dungeon time and deepest depth across tavern visits, pauses, detours and replay', async t => {
  const {game, startNewRun, enterFloor, usePickup, finishRun, interact, updatePlayer} = await gameFixture();
  const saved = [];
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value:{
    setItem(key, value) { if (key.startsWith('cask_catacomb_runs/')) saved.push(JSON.parse(value)); }
  }});
  t.after(() => original ? Object.defineProperty(globalThis, 'localStorage', original) : delete globalThis.localStorage);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  startNewRun();
  now += 90000;
  enterFloor(1, false);
  now += 4000;
  game.setPaused(true);
  now += 60000;
  game.setPaused(false);
  now += 2000;
  enterFloor(0, true);
  now += 90000;
  game.setPaused(true);
  game.setPaused(false);
  for (let depth = 1; depth <= 10; depth++) enterFloor(depth, false);
  const relic = {kind:'reliquary'};
  game.curFloor.pickups.push(relic);
  usePickup(relic);
  for (const depth of [9, 8, 9, 8, 9, 10, 11]) enterFloor(depth, depth < game.curFloor.depth);
  now += 3047.8;
  finishRun(false, {kind:'grapple', ownerName:'Crowned Knight'});
  assert.deepEqual([saved[0].elapsedMs, saved[0].depth], [9047, 11]);

  const climbToCourt = () => {
    startNewRun();
    enterFloor(10, false);
    usePickup(game.curFloor.pickups.find(item => item.kind === 'reliquary'));
    for (let d = 11; d <= 15; d++) enterFloor(d, false);
  };
  for (const exit of [interact, () => updatePlayer(1/60)]) {
    climbToCourt();
    for (let d = 14; d >= 10; d--) enterFloor(d, true);
    for (let d = 11; d <= 15; d++) enterFloor(d, false);
    game.curFloor.royalPortal = {x:game.player.x, y:game.player.y, active:true};
    game.time += 1;
    now += 7000;
    const before = saved.length;
    exit();
    assert.equal(saved.length, before + 1);
    const run = saved.at(-1);
    assert(validRun(run));
    assert.deepEqual([run.victory, run.depth, run.elapsedMs, run.fate],
      [true, 15, 7000, 'Returned via Royal Portal']);
  }

  climbToCourt();
  for (let d = 14; d >= 0; d--) enterFloor(d, true);
  assert.deepEqual([saved.at(-1).depth, saved.at(-1).fate], [15, 'Returned the Reliquary']);
});

test('a tavern cat grants gold once and still heals on later visits', async () => {
  const {game, startNewRun, interact, enterFloor} = await gameFixture();
  startNewRun();
  const cat = game.curFloor.cats[0];
  function pet() {
    Object.assign(game.player, {x:cat.x, y:cat.y});
    game.time += 5;
    cat.petCd = 0;
    interact();
  }
  pet();
  const purse = game.coins;
  assert(purse >= 5 && purse <= 15);
  enterFloor(1, false);
  enterFloor(0, true);
  pet();
  assert.equal(game.coins, purse);
  game.player.hp--;
  pet();
  assert.equal(game.player.hp, game.player.maxHp);
});

test('pick favourite loadout items', () => {
  assert.equal(favourite({sword: 2, bow: 4}, 'sword'), 'bow');
  assert.equal(favourite({helmet: 2, hood: 2}, 'hood'), 'hood');
  assert.equal(favourite({}, null), null);
});

test('Shady Fella offers the pact before descent, caps upgraded HP, and resets on replay', async () => {
  const {game, startNewRun, interact, findInteraction, elements, usePickup, combat, enterFloor} = await gameFixture();
  startNewRun();
  Object.assign(game.player, game.curFloor.shady);
  game.time = 1;
  interact();
  assert.equal(elements.get('toastTitle').textContent, 'SHADY FELLA IN A TRENCH COAT');
  assert.equal(elements.get('toastDesc').textContent, 'Do you want to have a really bad time out there?');
  assert(elements.get('pause-overlay').classList.contains('hidden'));
  assert(!elements.get('shady-confirm').classList.contains('hidden'));
  elements.get('shadyNo').dispatch('click');
  assert(!elements.get('toastBanner').classList.contains('show'));
  assert.equal(game.player.hp, 12);
  game.time++;
  interact();
  game.curFloor.pickups.push({kind:'heart'});
  elements.get('shadyYes').dispatch('click');
  assert(!elements.get('toastBanner').classList.contains('show'));
  assert.equal(game.paused, false);
  assert.equal(game.curFloor.pickups.some(item => item.kind === 'heart'), false);
  const helmet = {kind:'gear', gearId:'helmet'};
  game.curFloor.pickups.push(helmet);
  usePickup(helmet);
  assert.equal(game.player.hp, 1);
  assert.equal(game.player.maxHp, 1);
  assert.equal(elements.get('hpText').getAttribute('aria-hidden'), 'true');
  assert.match(elements.get('healthIcon').alt, /Ultra-nightmare/);
  combat.damagePlayer(1, 'Grave Arbalist');
  assert.equal(game.mode, 'gameover');
  startNewRun();
  assert.equal(game.player.ultra, false);
  assert.equal(game.player.hp, 12);
  assert.equal(elements.get('hpText').getAttribute('aria-hidden'), 'false');
  assert.equal(elements.get('hpText').textContent, '12 (12)');
  enterFloor(1, false);
  enterFloor(0, true);
  Object.assign(game.player, game.curFloor.shady);
  assert.notEqual(findInteraction()?.type, 'shady');
});

test('a heart roll in the Crown Vaults produces hearts only on normal runs', t => {
  t.mock.method(Math, 'random', () => 0.5);
  for (const ultra of [true, false]) {
    const drops = [];
    spawnVaultLootAt(drops, 120, 120, 11, {ultra});
    assert.equal(drops.some(item => item.kind === 'heart'), !ultra);
  }
});

test('Godforsaken scores rank locally against other vows only',async()=>{
  const {recordRun}=await import('../src/ledger.js?v=115');
  const run={name:'Ronin',godforsaken:true,mode:'normal',elapsedMs:1000,depth:8,
    coins:50,victory:false,fate:'Defeated'};
  assert.equal(await recordRun({...run,id:'vow-a'}),1);
  assert.equal(await recordRun({...run,id:'vow-b',depth:7}),2);
  assert.equal(await recordRun({...run,id:'vow-c',depth:7,coop:true}),1);
});
