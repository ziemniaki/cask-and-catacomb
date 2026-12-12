import { alive, getNearestLivingPlayer } from './coop.js?v=8';
import { SFX } from './audio.js?v=34';

// The six brass sockets are both the map ornaments and Meridian's landing sites.
export const sockets=[[180,84],[270,121],[270,215],[180,252],[90,215],[90,121]];
export const orbit={x:180,y:168,inner:52,outer:113};
export const markRadius=39, rayWidth=14;
export const readings={
  transit:'TRANSIT · FOLLOW THE STAR',fall:'STARFALL · LEAVE THE MARKS',
  axis:'CROSS · STEP BETWEEN RAYS',orbit:'ECLIPSE · STAY IN THE BLUE RING'
};

function begin(e,state,time){
  e.state=state;
  e.duration=e.stateT=time;
}
function chime(hz) {
  SFX.tone('sine',hz,hz,.35,.08);
  SFX.tone('triangle',hz*1.5,hz*1.5,.32,.035,.075);
}

// Pick once per cast. Escape a crowded corner but stay within a sword
// player's approach distance. Never blink directly onto a waiting player.
function chooseSocket(game,e){
  let score=-Infinity;
  for(const [x,y] of sockets){
    if(x===e.x && y===e.y) continue;
    const p=getNearestLivingPlayer(game,x,y);
    const distance=Math.hypot(p.x-x,p.y-y);
    const rank=-Math.abs(distance-108) + (distance<48?-200:0)
      + ((x-e.x)*(p.x-e.x)+(y-e.y)*(p.y-e.y)<0?16:0);
    if(rank>score){score=rank;e.toX=x;e.toY=y;}
  }
}

function cast(game,e){
  e.x=e.toX;e.y=e.toY;
  const p=getNearestLivingPlayer(game,e.x,e.y);
  e.facing=p.x<e.x?-1:1;
  const fast=e.hp<=e.maxHp/2;
  const beat=e.turn++%3;
  if(beat===0){
    // Snapshot once. The second mark anticipates the lead player's momentum.
    e.marks=[{x:p.x,y:p.y}];
    const other=p===game.player?game.player2:game.player;
    if(game.coop && alive(other)) e.marks.push({x:other.x,y:other.y});
    if(fast) e.marks.push({x:Math.max(32,Math.min(328,p.x+p.vx*.48)),y:Math.max(56,Math.min(280,p.y+p.vy*.48))});
    begin(e,'fall',fast ? .74 : .96);
    chime(523);
  } else if(beat===1){
    e.angle=Math.atan2(p.y-e.y,p.x-e.x);
    begin(e,'axis',fast ? .8 : 1);
    chime(659);
  } else {
    begin(e,'orbit',fast ? .98 : 1.24);
    chime(784);
  }
}

export function inChart(e,p) {
  if(e.state==='fall') return e.marks.some(m=>(m.x-p.x)**2+(m.y-p.y)**2<=markRadius**2);
  if(e.state==='axis'){
    const dx=p.x-e.x,dy=p.y-e.y,c=Math.cos(e.angle),s=Math.sin(e.angle);
    return Math.min(Math.abs(dx*c+dy*s),Math.abs(dy*c-dx*s))<=rayWidth;
  }
  const r2=(p.x-orbit.x)**2+(p.y-orbit.y)**2;
  return r2<orbit.inner**2 || r2>orbit.outer**2;
}

export function updateMeridian(game,e,dt,damagePlayer){
  const slow=e.mudSlowT>0 || e.slowT>0;
  e.stateT=Math.max(0,e.stateT-dt*(slow && e.state!=='open' ? .74 : 1));
  if(e.stateT>0) return;
  if(e.state==='open'||e.state==='salute'){
    chooseSocket(game,e);
    begin(e,'transit',.58);
    return;
  }
  if(e.state==='transit') return cast(game,e);
  for(let i=0;i<(game.coop?2:1);i++){
    const p=i?game.player2:game.player;
    if(alive(p) && inChart(e,p)) damagePlayer(3,e,false,'other',p);
    if(game.mode!=='play') return;
  }
  chime(262);
  begin(e,'open',e.state==='orbit'?1.65:1.15);
}
