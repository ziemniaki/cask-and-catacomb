import test from 'node:test';
import assert from 'node:assert/strict';
import {gameFixture} from './game-fixture.mjs';
import {setCoopEnabled} from '../src/coop.js?v=6';
import {setPartyEnabled} from '../src/party.js?v=5';
import {bindBlade} from '../src/godforsaken.js?v=3';
import {dashCooldown} from '../src/content.js?v=39';
import {collidesWorld} from '../src/world.js?v=99';

function use(h,point,type) {
  const g=h.game;
  g.time+=1;
  for(const p of [g.player,g.player2]) if(p) Object.assign(p,{x:point.x,y:point.y});
  assert.equal(h.findInteraction()?.type,type);
  h.interact();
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
    assert.equal(f.pickups.length,0);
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
  use(h,f.stairsDownPos,'down');
  h.input.movement=()=>({x:1,y:0});
  h.updatePlayer(1/60);
  assert.equal(p.vx,base*1.08);
});
