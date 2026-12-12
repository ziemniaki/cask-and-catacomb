// Upstairs counts away from the dungeon. It never advances dungeon depth.
import { T, makeEnemy, moveWithCollision, collidesWorld } from './world.js?v=100';
import { getNearestLivingPlayer, scaleEnemy, alive } from './coop.js?v=8';
import { SFX } from './audio.js?v=34';
import { WEAPONS } from './content.js?v=39';

const relics=[
  {id:'spur',symbol:'✦',name:'Vesper’s Spur',bonus:'+8% movement · −15% dash cooldown',speed:1.08,recovery:.85,color:'#ffd37c'},
  {id:'sash',symbol:'◆',name:'Ash’s Sash',bonus:'+12% dash speed',dash:1.12,color:'#ff716b'},
  {id:'lens',symbol:'✧',name:'Meridian’s Lens',bonus:'+4% movement · −12% attack cooldown',speed:1.04,attack:.88,color:'#80edff'}
];
export const towerNames=['The Last Belfry','The Red Gallery','The Starless Orrery'];

export function restoreWeapons(game){
  const f=game.curFloor;
  if(!f?.storedWeapons) return;
  game.player.weapons=f.storedWeapons;
  f.storedWeapons=null;
}

export function belfry(level=1) {
  const w=15,h=13;
  const grid=Array.from({length:h},(_,y)=>Array.from({length:w},(_,x)=>
    x===0 || x===w-1 || y<2 || y===h-1 ? T.WALL : T.FLOOR));
  grid[11][7]=T.DOWN;
  return {depth:-level,towerLevel:level,daylight:true,belfry:level===1,gallery:level===2,orrery:level===3,w,h,grid,blightTiles:[],blightLookup:new Map(),
    treasureFountains:[],iceTimers:new Float32Array(w*h),iceStyle:new Uint8Array(w*h),
    torches:[],pipes:[],cats:[],props:[],pickups:[],enemies:[],initialFoes:0,
    spawnUp:{x:180,y:240},stairsDownPos:{x:180,y:276},stairsOpen:true,
    bell:{x:180,y:168},stage:'quiet'};
}

function toll(pitch) {
  SFX.tone('sine',pitch,pitch,.94,.11);
  SFX.tone('sine',pitch*2.71,pitch*2.7,.45,.042);
  SFX.tone('sine',pitch*4.2,pitch*4.2,.19,.021);
}

export function challenge(game) {
  const f=game.curFloor;
  if(f.stage!=='quiet') return;
  f.stage='duel';
  f.stairsOpen=false;
  // The inventory is shared in co-op. Keep slot positions, ammo and upgrades.
  const p=game.player;
  if(p.weapons.some(id=>id && WEAPONS[id].type!=='melee')){
    f.storedWeapons=p.weapons;
    p.weapons=p.weapons.map(id=>id && WEAPONS[id].type!=='melee'?'sword':id);
  }
  for(const list of [game.projectiles,game.vines,game.tungs,game.slashes,game.beams]) list.length=0;
  const hp=(p.godforsaken?[134,116,166]:[74,62,90])[f.towerLevel-1];
  const type=f.orrery?'voidWarlock':f.gallery?'invader':'knight';
  const e=Object.assign(makeEnemy(type,{x:180,y:84},1),{
    isFloorBoss:true,isInvader:false,duelist:true,vesper:f.belfry,rival:f.gallery,meridian:f.orrery,
    name:f.orrery?'Sister Meridian':f.gallery?'Ash the Unbound':'Dame Vesper',hp,maxHp:hp,coins:0,
    size:f.gallery?18:30,knockResist:1,state:'salute',stateT:1.15,turn:0,side:1,readCd:0,dodgeCd:0
  });
  scaleEnemy(e,game.coop);
  f.enemies.push(e);
  toll(f.orrery?493.88:293.66);
}

export function yieldDuel(game,enemy) {
  const f=game.curFloor;
  if(f.stage!=='duel') return;
  f.stage='won';
  f.stairsOpen=true;
  restoreWeapons(game);
  if(!f.orrery) {
    f.grid[2][7]=T.UP;
    f.stairsUpPos={x:180,y:60};
    f.fromAbove={x:180,y:108};
  }
  // Leave the relic on the opposite side so even a point-blank win
  // always gives the player a visible pickup to approach.
  const y=game.player.y<168?222:114;
  const x=game.coop && Math.abs(game.player2.y-y)<32 ? (game.player2.x<180?252:108) : 180;
  f.relic={x,y,item:relics[f.towerLevel-1]};
  for(let i=0;i<f.towerLevel;i++) {
    const x=Math.max(36,Math.min(324,enemy.x+24*(i-(f.towerLevel-1)/2)));
    f.pickups.push({kind:'diamond',sprite:'item_diamond',val:500,x,y:enemy.y,bob:i*3});
  }
  toll(440);
}

function phase(e,state,time) {
  e.state=state;
  e.stateT=e.duration=time;
}

// Look ahead at most 180 ms, at most ten times per second. Leave a real
// opening after the sidestep, even against sustained fire.
function evade(game,e,dx,dy,d) {
  let danger=d<42 && e.hurtFlash>0;
  const shots=game.projectiles;
  for(let i=shots.length-1;i>=Math.max(0,shots.length-16);i--) {
    const s=shots[i];
    if(s.from!=='player') continue;
    const x=e.x-s.x,y=e.y-s.y,v2=s.vx*s.vx+s.vy*s.vy;
    if(!v2) continue;
    const t=(x*s.vx+y*s.vy)/v2;
    if(t>0 && t<.18 && (x-t*s.vx)**2+(y-t*s.vy)**2<15**2) {
      const v=Math.sqrt(v2);
      dx=-s.vx/v;dy=-s.vy/v;danger=true;
      break;
    }
  }
  if(!danger) return;
  for(let i=0;i<2;i++) {
    e.side*=-1;
    const x=-dy*e.side,y=dx*e.side;
    if(collidesWorld(game.curFloor,e.x+x*38,e.y+y*38,11)) continue;
    e.ax=x;e.ay=y;e.dodgeCd=2.8;
    phase(e,'slip',.16);
    return;
  }
}

function strike(game,e,damagePlayer) {
  for(let i=0;i<(game.coop?2:1);i++) {
    const p=i?game.player2:game.player;
    if(!alive(p)) continue;
    const dx=p.x-e.x,dy=p.y-e.y,r2=dx*dx+dy*dy;
    const hit=e.state==='charge' ? r2<=19**2 :
      e.state==='swing' ? r2<=55**2 : r2>=34**2 && r2<=103**2;
    if(hit) damagePlayer(e.state==='toll'?2:3,e,false,'other',p);
    if(game.mode!=='play') return;
  }
}

export function updateVesper(game,e,dt,damagePlayer) {
  const p=getNearestLivingPlayer(game,e.x,e.y);
  if(!alive(p)) return;
  const dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy)||.01;
  const x=dx/d,y=dy/d,fast=e.hp<=e.maxHp/2;
  const speed=e.mudSlowT>0 ? e.mudSlowFactor||.6 : e.slowT>0 ? .65 : 1;
  e.dodgeCd-=dt;
  e.readCd-=dt;
  const step=Math.min(dt,e.stateT);
  e.stateT-=dt;
  switch(e.state) {
    case 'salute':
    case 'open':
      if(e.stateT<=0) phase(e,'circle',fast ? .55 : .85);
      break;
    case 'circle': {
      e.facing=dx<0?-1:1;
      if(e.readCd<=0 && e.dodgeCd<=0) {
        e.readCd=.10;
        evade(game,e,x,y,d);
        if(e.state==='slip') break;
      }
      // On beat two she backs out to set up a thrust. A player who
      // pins her against the parapet can force a second sweep instead.
      const backing=e.turn%3===1 && d<105;
      const radial=backing?-148:d>68?86:d<35?-40:8;
      const lateral=e.side*(fast?66:48);
      const mx=(x*radial-y*lateral)*speed*dt,my=(y*radial+x*lateral)*speed*dt;
      if(collidesWorld(game.curFloor,e.x+mx,e.y+my,11)) e.side*=-1;
      moveWithCollision(game.curFloor,e,mx,my,11,true);
      if(e.stateT>0) break;
      // The third toll leaves a quiet eye. Step in and punish her recovery.
      const move=++e.turn%3===0 ? 'toll' : d<52 ? 'swing' : 'line';
      e.ax=x;e.ay=y;
      if(move==='line'){
        // Clip the preview and the actual charge to the same arena walls.
        e.travel=Math.min(134.4, x>0?(325-e.x)/x:x<0?(35-e.x)/x:Infinity,
          y>0?(277-e.y)/y:y<0?(59-e.y)/y:Infinity);
        e.travel=Math.max(0,e.travel);
      }
      e.side*=-1;
      phase(e,move,(move==='toll' ? .95 : move==='swing' ? .64 : .70)*(fast ? .84 : 1));
      toll(move==='toll'?220:329.63);
      break;
    }
    case 'slip':
      moveWithCollision(game.curFloor,e,e.ax*230*step*speed,e.ay*230*step*speed,11,true);
      if(e.stateT<=0) phase(e,'circle',.35);
      break;
    case 'line':
      if(e.stateT<=0) phase(e,'charge',e.travel/420);
      break;
    case 'charge':
      moveWithCollision(game.curFloor,e,e.ax*420*step,e.ay*420*step,11,true);
      strike(game,e,damagePlayer);
      if(e.stateT<=0) phase(e,'open',.85);
      break;
    case 'swing':
    case 'toll':
      if(e.stateT<=0) {
        strike(game,e,damagePlayer);
        toll(146.83);
        phase(e,'open',e.state==='toll'?1.25:.85);
      }
      break;
  }
}
