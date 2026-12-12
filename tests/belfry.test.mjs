import test from 'node:test';
import assert from 'node:assert/strict';
import {gameFixture} from './game-fixture.mjs';
import {setCoopEnabled} from '../src/coop.js?v=8';
import {setPartyEnabled} from '../src/party.js?v=7';
import {bindBlade} from '../src/godforsaken.js?v=3';
import {dashCooldown,dashSpeed} from '../src/content.js?v=39';
import {collidesWorld} from '../src/world.js?v=100';

function use(h,point,type) {
  const g=h.game;
  g.time+=1;
  for(const p of [g.player,g.player2]) if(p) Object.assign(p,{x:point.x,y:point.y});
  assert.equal(h.findInteraction()?.type,type);
  h.interact();
}
function collect(h){
  const g=h.game,f=g.curFloor,body=g.player2||g.player;
  const before=g.trainingRelics.length;
  assert.ok(f.relic);
  h.renderer.draw(g);
  Object.assign(body,{x:f.relic.x,y:f.relic.y});
  h.updatePickups(.016);
  h.updatePickups(.016);
  assert.equal(f.relic,null);
  assert.equal(g.trainingRelics.length,before+1);
}

async function host(options={}) {
  const h=await gameFixture(options);
  h.startNewRun();
  const g=h.game;
  if(options.coop) setCoopEnabled(g,true);
  if(options.party) setPartyEnabled(g,true);
  if(options.vow) bindBlade(g);
  if(options.ultra) Object.assign(g.player,{ultra:true,hp:1,maxHp:1});
  use(h,g.curFloor.stairsUpPos,'up');
  assert.equal(g.curFloor.depth,-1);
  return h;
}

test('the tower is optional, can be inspected safely and cannot farm tonics or dungeon progress',async()=>{
  const h=await host(),g=h.game,f=g.curFloor;
  assert.equal(h.elements.get('currentFloor').textContent,'+1');
  g.player.hp=4;
  for(let i=0;i<180;i++) h.update(1/60);
  assert.equal(f.enemies.length,0);
  use(h,f.stairsDownPos,'down');
  const tavern=g.curFloor;
  h.enterFloor(1,false);
  const dungeon=g.curFloor;
  h.enterFloor(0,true);
  g.player.hp=4;
  use(h,tavern.stairsUpPos,'up');
  use(h,f.stairsDownPos,'down');
  assert.equal(g.curFloor,tavern);
  assert.equal(g.player.hp,4);
  assert.equal(g.maxDepth,1);
  use(h,tavern.stairsDownPos,'down');
  assert.equal(g.curFloor,dungeon);
});

for(const options of [{},{coop:true},{vow:true,ultra:true},{coop:true,party:true,vow:true,reducedMotion:true,width:940,height:580}]) {
  test('one honour duel, one shared relic, no regular drops '+JSON.stringify(options),async()=>{
    const h=await host(options),g=h.game,f=g.curFloor;
    h.renderer.setDisplayOptions({highDpi:false,performanceMode:true});
    h.renderer.draw(g);
    use(h,f.bell,'bell');
    const e=f.enemies[0];
    assert.ok(e.vesper && e.isFloorBoss);
    assert.equal(e.hp,(options.vow?134:74)*(options.coop?1.35:1));
    assert.equal(h.combat.damageEnemy(e,999),false);
    use(h,f.stairsDownPos,'down');
    assert.equal(g.curFloor,f);
    for(let i=0;i<75;i++) h.update(1/60);
    assert.equal(f.enemies.length,1);
    assert.equal(e.type,'knight');
    h.renderer.draw(g);
    const canvases=h.metrics.canvasCreates;
    for(let i=0;i<12;i++)h.renderer.draw(g);
    assert.equal(h.metrics.canvasCreates,canvases);
    h.combat.damageEnemy(e,999);
    h.combat.damageEnemy(e,999);
    assert.equal(f.stage,'won');
    assert.deepEqual(f.pickups.map(i=>i.kind),['diamond']);
    assert.ok(g.achievements.unlockedIds.has('vesper_won'));
    assert.equal(g.trainingRelics.length,0);
    collect(h);
    assert.equal(g.trainingRelics.length,1);
    assert.equal(g.maxDepth,0);
    assert.equal(g.kills,0);
    assert.equal(g.coins,0);
    if(options.vow)assert.equal(g.player.itemLevels.katana,6);
    use(h,f.stairsDownPos,'down');
    use(h,g.curFloor.stairsUpPos,'up');
    assert.equal(f.stage,'won');
    Object.assign(g.player,f.bell);
    assert.notEqual(h.findInteraction()?.type,'bell');
    use(h,f.stairsDownPos,'down');
    use(h,g.curFloor.stairsDownPos,'down');
    for(const p of [g.player,g.player2]) if(p) {
      p.dashCd=0;
      h.combat.dash({x:1,y:0},p);
      assert.equal(p.dashCd,dashCooldown(p)*(g.party?.trick==='dash'?.5:1)*.85);
    }
    g.mode='gameover';
    h.startNewRun();
    assert.equal(g.trainingRelics.length,0);
    assert.equal(g.curFloor.depth,0);
  });
}

test('Vesper reads approaching shots, locks her lunge and offers a counter window',async()=>{
  const h=await host(),g=h.game,f=g.curFloor;
  use(h,f.bell,'bell');
  const e=f.enemies[0];
  Object.assign(e,{state:'circle',stateT:.9});
  g.projectiles.push({from:'player',x:e.x,y:e.y+45,vx:0,vy:-300});
  h.combat.updateEnemies(.016);
  assert.equal(e.state,'slip');
  g.projectiles.length=0;
  Object.assign(g.player,{y:260});
  for(let i=0;i<40;i++)h.combat.updateEnemies(.016);
  assert.equal(e.state,'line');
  const {ax,ay}=e;
  g.player.x=300;
  h.renderer.draw(g);
  for(let i=0;i<70;i++)h.combat.updateEnemies(.016);
  assert.equal(e.ax,ax);assert.equal(e.ay,ay);
  assert.equal(e.state,'open');
  assert.equal(collidesWorld(f,e.x,e.y,11),false);
  const hp=e.hp;
  h.combat.damageEnemy(e,4);
  assert.equal(e.hp,hp-6);
});

test('the third toll has a safe centre, damages the ring only, and respects dash invulnerability',async()=>{
  const h=await host(),g=h.game;
  use(h,g.curFloor.bell,'bell');
  const p=g.player,e=g.curFloor.enemies[0];
  for(const [distance,dash,loss] of [[22,0,0],[64,.1,0],[64,0,2],[115,0,0]]){
    Object.assign(p,{x:e.x,y:e.y+distance,invuln:0,dashTime:dash});
    const hp=p.hp;
    Object.assign(e,{turn:2,state:'circle',stateT:.001});
    h.combat.updateEnemies(.016);
    assert.equal(e.state,'toll');
    h.renderer.draw(g);
    e.stateT=.001;
    h.combat.updateEnemies(.016);
    assert.equal(p.hp,hp-loss);
  }
});

test('Ultra defeat and replay leave no tower state behind',async()=>{
  const h=await host({ultra:true}),g=h.game;
  use(h,g.curFloor.bell,'bell');
  const e=g.curFloor.enemies[0];
  Object.assign(g.player,{x:e.x,y:e.y+30,invuln:0});
  Object.assign(e,{state:'swing',stateT:.01});
  h.combat.updateEnemies(.02);
  assert.equal(g.mode,'gameover');
  h.startNewRun();
  assert.equal(g.curFloor.depth,0);
  use(h,g.curFloor.stairsUpPos,'up');
  assert.equal(g.curFloor.stage,'quiet');
});

test('co-op requires both partners at the stairs and bell, and no active fight can be abandoned',async()=>{
  const h=await host({coop:true}),g=h.game,f=g.curFloor;
  Object.assign(g.player,f.bell);
  g.time++;
  assert.equal(h.findInteraction().waiting,true);
  h.interact();
  assert.equal(f.stage,'quiet');
  use(h,f.bell,'bell');
  h.enterFloor(0,false);
  assert.equal(g.curFloor,f);
  setCoopEnabled(g,false);
  assert.equal(f.enemies[0].maxHp,74);
  setCoopEnabled(g,true);
  assert.equal(f.enemies[0].maxHp,74*1.35);
});

test('the starting sword can win by reading cues and stepping back in, then the spur increases speed',async()=>{
  const h=await host(),g=h.game,p=g.player,f=g.curFloor;
  h.input.movement=()=>({x:1,y:0});
  h.updatePlayer(1/60);
  const base=p.vx;
  use(h,f.bell,'bell');
  const e=f.enemies[0];
  for(let i=0;i<60*60 && g.mode==='play' && e.hp>0;i++){
    const dx=e.x-p.x,dy=e.y-p.y,d=Math.hypot(dx,dy)||1;
    const k=e.state==='swing'?-1:d>25?1:0;
    h.input.movement=()=>e.state==='line'?{x:-dy/d,y:dx/d}:{x:k*dx/d,y:k*dy/d};
    if(d<36 && e.state!=='line' && e.state!=='swing') h.combat.attack();
    h.update(1/60);
  }
  assert.equal(f.stage,'won');
  assert.equal(g.mode,'play');
  collect(h);
  use(h,f.stairsDownPos,'down');
  h.input.movement=()=>({x:1,y:0});
  h.updatePlayer(1/60);
  assert.equal(p.vx,base*1.08);
});

test('side stairs stay accessible and every tavern resident blocks travel without blocking dialogue',async()=>{
  const {moveWithCollision,T}=await import('../src/world.js?v=100');
  const h=await gameFixture();h.startNewRun();
  const g=h.game,f=g.curFloor,p=g.player;
  assert.equal(f.grid[4][8],T.FLOOR);
  assert.equal(f.grid[7][15],T.UP);
  for(const name of ['master','merchant','scholar','shady','barkeep',...f.cats]){
    const npc=f[name]||name;
    const type=typeof name==='string'?name:'cat';
    const side=type==='barkeep';
    Object.assign(p,{x:npc.x+(side?28:0),y:npc.y+(side?0:28)});
    assert.equal(moveWithCollision(f,p,side?-65:0,side?0:-65,6.2,true),true);
    assert.ok(Math.hypot(p.x-npc.x,p.y-npc.y)>=11);
    assert.equal(h.findInteraction()?.type,type);
  }
  setCoopEnabled(g,true);
  for(const player of [g.player,g.player2]){
    Object.assign(player,{x:f.scholar.x,y:f.scholar.y+32,dashCd:0});
    h.combat.dash({x:0,y:-1},player);
    h.updatePlayer(.17,player);
    assert.ok(player.y>=f.scholar.y+14);
  }
  use(h,f.stairsUpPos,'up');
  assert.equal(g.curFloor.depth,-1);
});

async function gallery(options={}){
  const h=await host(options),g=h.game,f=g.curFloor;
  assert.equal(f.stairsUpPos,undefined);
  h.enterFloor(-2,false);
  assert.equal(g.curFloor,f);
  use(h,f.bell,'bell');
  const e=f.enemies[0];
  e.state='open';
  h.combat.damageEnemy(e,999);
  h.renderer.draw(g);
  assert.equal(f.stairsUpPos.y,60);
  Object.assign(g.player,{x:e.x,y:e.y});
  h.updatePickups(1/60);
  assert.equal(g.coins,500);
  collect(h);
  use(h,f.stairsUpPos,'up');
  assert.equal(g.curFloor.depth,-2);
  assert.equal(h.elements.get('currentFloor').textContent,'+2');
  h.renderer.draw(g);
  return h;
}

async function upstairs(options={}){
  const h=await gallery(options),g=h.game,f=g.curFloor;
  assert.ok(f.gallery);
  use(h,f.bell,'bell');
  const e=f.enemies[0];
  e.state='open';
  h.combat.damageEnemy(e,999);
  assert.equal(f.pickups.length,2);
  assert.ok(g.achievements.unlockedIds.has('ash_won'));
  Object.assign(g.player,{x:e.x,y:e.y});
  h.updatePickups(.016);
  collect(h);
  assert.equal(g.coins,1500);
  g.player.dashCd=0;
  h.combat.dash({x:1,y:0});
  assert.equal(g.player.dashVx,dashSpeed(g.player)*1.12);
  use(h,f.stairsUpPos,'up');
  assert.equal(g.curFloor.depth,-3);
  assert.equal(h.elements.get('currentFloor').textContent,'+3');
  return h;
}

for(const options of [{},{coop:true,party:true,vow:true,ultra:true,reducedMotion:true,width:940,height:580}]){
  test('Orrery cycle, shared drops, stacked relics and return '+JSON.stringify(options),async()=>{
    const h=await upstairs(options),g=h.game,f=g.curFloor,p=g.player;
    use(h,f.stairsDownPos,'down');
    assert.equal(g.curFloor.depth,-2);
    use(h,g.curFloor.stairsUpPos,'up');
    use(h,f.bell,'bell');
    use(h,f.stairsDownPos,'down');
    assert.equal(g.curFloor,f);
    const e=f.enemies[0],seen=new Set();
    assert.equal(e.name,'Sister Meridian');
    for(let i=0;i<720;i++){
      p.invuln=1;
      if(g.player2) g.player2.invuln=1;
      h.update(1/60);
      if(!seen.has(e.state)){
        seen.add(e.state);
        h.renderer.draw(g);
      }
    }
    for(const state of ['transit','fall','axis','orbit','open']) assert.ok(seen.has(state),state);
    assert.equal(f.enemies.length,1);
    h.combat.damageEnemy(e,1000);
    h.combat.damageEnemy(e,1000);
    assert.equal(f.stage,'won');
    assert.equal(g.trainingRelics.length,2);
    assert.deepEqual(f.pickups.map(i=>i.val),[500,500,500]);
    collect(h);
    assert.ok(g.achievements.unlockedIds.has('meridian_won'));
    assert.ok(g.achievements.unlockedIds.has('vesper_won'));
    for(const drop of [...f.pickups]){
      Object.assign(p,{x:drop.x,y:drop.y});
      h.updatePickups(.016);
    }
    assert.equal(g.coins,3000);
    use(h,g.curFloor.stairsDownPos,'down');
    use(h,f.stairsDownPos,'down');
    use(h,g.curFloor.stairsDownPos,'down');
    assert.equal(g.curFloor.depth,0);
    use(h,g.curFloor.stairsDownPos,'down');
    assert.equal(g.maxDepth,1);
    if(!options.coop){
      g.hitStop=0;p.atkCd=0;
      h.combat.attack();
      assert.equal(p.atkCd,.3*.88);
      h.input.movement=()=>({x:1,y:0});h.updatePlayer(.016);
      assert.equal(p.vx,108*1.08*1.04);
    }
    h.enterFloor(0,true);
    use(h,g.curFloor.stairsUpPos,'up');
    use(h,g.curFloor.stairsUpPos,'up');
    use(h,g.curFloor.stairsUpPos,'up');
    assert.equal(g.curFloor.stage,'won');
    assert.equal(g.curFloor.pickups.length,0);
    assert.equal(g.trainingRelics.length,3);
  });
}

test('Meridian locks both targets and the painted orbit and rays match hit detection',async()=>{
  const {inChart}=await import('../src/orrery.js?v=2');
  const h=await upstairs({coop:true}),g=h.game,f=g.curFloor;
  use(h,f.bell,'bell');
  const e=f.enemies[0],p=g.player,b=g.player2;
  p.x=96;b.x=226;
  for(let i=0;i<110;i++) h.combat.updateEnemies(1/60);
  assert.equal(e.state,'fall');
  assert.deepEqual(e.marks.map(m=>m.x).sort((a,b)=>a-b),[96,226]);
  p.x=160;
  assert.equal(inChart(e,p),false);
  assert.equal(inChart(e,b),true);
  p.invuln=b.invuln=0;
  e.stateT=.001;
  h.combat.updateEnemies(.016);
  assert.equal(p.hp,12);assert.equal(b.hp,9);
  Object.assign(e,{state:'axis',angle:Math.PI/4,x:180,y:168});
  assert.equal(inChart(e,{x:220,y:208}),true);
  assert.equal(inChart(e,{x:220,y:168}),false);
  e.state='orbit';
  for(const r of [0,51,52,80,113,114,139]) assert.equal(inChart(e,{x:180+r,y:168}),r<52||r>113);
});

test('lethal Starfall renders its final frame and the next run draws a fresh tavern',async()=>{
  const h=await upstairs({ultra:true}),g=h.game,p=g.player;
  use(h,g.curFloor.bell,'bell');
  const e=g.curFloor.enemies[0];
  Object.assign(e,{state:'fall',stateT:.001,duration:.96,marks:[{x:p.x,y:p.y}]});
  p.invuln=0;
  g.hitStop=0;
  h.frame(100);
  h.frame(135);
  assert.equal(g.mode,'gameover');
  h.renderer.draw(g);
  h.startNewRun();
  h.frame(155);
  assert.equal(g.curFloor.depth,0);
  assert.ok(g.curFloor.barkeep);
  assert.equal(g.tower.length,0);
  assert.equal(g.trainingRelics.length,0);
  assert.equal(h.elements.get('currentFloor').textContent,'0');
  use(h,g.curFloor.stairsUpPos,'up');
  assert.equal(g.curFloor.stage,'quiet');
});

test('both ranged slots are loaned swords, projectiles bounce off and original gear returns',async()=>{
  for(const stage of [host,gallery,upstairs]){
    const h=await stage({coop:true}),g=h.game,p=g.player,f=g.curFloor;
    const loadout=p.weapons=['laser','colt'];
    p.weaponMods.laser='long';
    p.coltAmmo=2;
    g.player2.activeSlot=1;
    use(h,f.bell,'bell');
    assert.deepEqual(g.player2.weapons,['sword','sword']);
    const e=f.enemies[0],hp=e.hp;
    Object.assign(e,{state:'open',stateT:1});
    g.projectiles.push({from:'player',ownerId:1,x:e.x-18,y:e.y,vx:300,vy:0,hit:new Set(),life:1,kind:'moonBlade',dmg:50,slow:1,pierce:3});
    for(let i=0;i<6;i++) h.combat.updateProjectiles(.016);
    assert.equal(e.hp,hp);
    assert.equal(e.slowT,0);
    assert.equal(g.projectiles.length,0);
    Object.assign(p,{x:e.x,y:e.y+23,fx:0,fy:-1});
    g.hitStop=0;
    h.combat.attack();
    assert.ok(e.hp<hp);
    h.combat.damageEnemy(e,999);
    assert.equal(p.weapons,loadout);
    assert.equal(g.player2.weapons,loadout);
    assert.equal(p.coltAmmo,2);
    assert.equal(p.weaponMods.laser,'long');
  }
});

test('an uncollected relic waits through a return trip and is claimed only once',async()=>{
  const h=await host(),g=h.game,f=g.curFloor;
  use(h,f.bell,'bell');
  const e=f.enemies[0];
  e.state='open';
  h.combat.damageEnemy(e,999);
  const drop=f.relic;
  use(h,f.stairsUpPos,'up');
  use(h,g.curFloor.stairsDownPos,'down');
  assert.equal(g.curFloor.relic,drop);
  assert.equal(g.trainingRelics.length,0);
  collect(h);
  assert.equal(g.trainingRelics[0].id,'spur');
});

test('Ash reacts to openings, runs, feints and dashes with bounded decision work',async()=>{
  const {updateRival}=await import('../src/rival.js?v=1');
  const h=await gallery(),g=h.game;
  use(h,g.curFloor.bell,'bell');
  const e=g.curFloor.enemies[0],p=g.player;
  let calls=0,seed=56;
  const rng=()=>{calls++;seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  const seen=new Set();
  for(let i=0;i<2400;i++){
    p.swingAnim=(i%60)<10 ? .12 : 0;
    updateRival(g,e,1/60,()=>{},rng);
    if(!seen.has(e.state)){seen.add(e.state);h.renderer.draw(g);}
    assert.ok(!collidesWorld(g.curFloor,e.x,e.y,7));
  }
  for(const state of ['rush','flank','retreat','draw','coil','burst','open'])assert.ok(seen.has(state),state);
  assert.ok(calls<800);
});
