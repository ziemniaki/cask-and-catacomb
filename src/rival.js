import { alive, getNearestLivingPlayer } from './coop.js?v=8';
import { collidesWorld, moveWithCollision } from './world.js?v=100';
import { SFX } from './audio.js?v=34';

export const rivalCues={rush:'CLOSING',retreat:'BREAK AWAY',flank:'CIRCLING',draw:'CUT · STEP BEHIND',coil:'DASH · STEP ASIDE',burst:'DASH'};
const reach=39, halfArc=1.16, dashLength=62, dashTime=.18;

function state(e,name,seconds){
  e.state=name;
  e.duration=e.stateT=seconds;
}

// Sample a short steering intent, then reuse it between decisions. No path
// search, projectile scans or random rolls in the movement loop.
function decide(g,e,random){
  const p=getNearestLivingPlayer(g,e.x,e.y);
  const dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy);
  const wounded=e.hp<e.maxHp*.5;
  const threatened=p.dashTime>0 || p.swingAnim>.06 || e.hurtFlash>0;
  const roll=random(), side=random()<.5?-1:1;
  const lead=d>42 ? .13 : 0;
  const angle=Math.atan2(dy+p.vy*lead,dx+p.vx*lead);
  e.facing=dx<0?-1:1;
  const pressed=e.sinceCut>1.65;
  if(d<34 && (pressed || roll<(threatened ? .38 : .73))){
    e.angle=angle;
    state(e,'draw',wounded ? .29 : .36);
    return;
  }
  if(e.dodgeCd<=0 && d>39 && d<89 && (pressed || roll<.48)){
    e.angle=angle;
    e.ax=Math.cos(angle);e.ay=Math.sin(angle);
    e.dodgeCd=1.45;
    state(e,'coil',wounded ? .32 : .41);
    return;
  }
  const retreat=!pressed && d<61 && (threatened || roll>.79);
  const flank=!retreat && !pressed && d<104 && roll>.45;
  let heading=angle+side*(retreat?2.54:flank?1.26:(random()-.5)*.54);
  // A cornered rival can cut across the room instead of running into a wall.
  for(let i=0;i<3;i++){
    e.ax=Math.cos(heading);e.ay=Math.sin(heading);
    if(!collidesWorld(g.curFloor,e.x+e.ax*28,e.y+e.ay*28,8)) break;
    heading=i===0?angle-side*1.12:Math.atan2(168-e.y,180-e.x);
  }
  if(retreat && threatened && e.dodgeCd<=0 && random()<.58){
    e.dodgeCd=1.65;
    e.evading=true;
    state(e,'burst',dashTime);
    return;
  }
  e.speed=(wounded?142:126)*(flank ? .86 : 1);
  state(e,retreat?'retreat':flank?'flank':'rush',.17+random()*.18);
}

function hit(g,e,damagePlayer,dashing){
  for(let i=0;i<(g.coop?2:1);i++){
    const p=i?g.player2:g.player;
    if(!alive(p)) continue;
    const dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy);
    if(dashing ? d<=15 : d<=reach && dx*Math.cos(e.angle)+dy*Math.sin(e.angle)>=d*Math.cos(halfArc))
      damagePlayer(2,e,false,'other',p);
    if(g.mode!=='play') break;
  }
}

export function updateRival(g,e,dt,damagePlayer,random=Math.random){
  const step=Math.min(dt,e.stateT);
  e.stateT=Math.max(0,e.stateT-dt);
  e.dodgeCd-=dt;
  e.sinceCut=(e.sinceCut||0)+dt;
  if(e.state==='draw'){
    if(e.stateT>0) return;
    hit(g,e,damagePlayer,false);
    SFX.sword();
    e.sinceCut=0;
    state(e,'open',.51);
    return;
  }
  if(e.state==='coil'){
    if(e.stateT>0) return;
    e.evading=false;
    state(e,'burst',dashTime);
    SFX.dash();
    return;
  }
  if(e.state==='burst'){
    const travel=step*dashLength/dashTime;
    moveWithCollision(g.curFloor,e,e.ax*travel,e.ay*travel,8,true);
    if(!e.evading) hit(g,e,damagePlayer,true);
    if(!e.stateT){
      if(!e.evading)e.sinceCut=0;
      state(e,'open',e.evading ? .24 : .57);
    }
    return;
  }
  if(e.state!=='salute' && e.state!=='open'){
    const travel=step*e.speed*(e.mudSlowT>0 || e.slowT>0 ? .68 : 1);
    moveWithCollision(g.curFloor,e,e.ax*travel,e.ay*travel,8,true);
    e.walkAnim=(e.walkAnim||0)+travel/10;
  }
  if(!e.stateT) decide(g,e,random);
}

export function drawIntent(c,e){
  if(e.state!=='draw' && e.state!=='coil' && e.state!=='burst')return;
  c.save();
  c.translate(e.x,e.y);
  if(e.state==='burst'){
    c.rotate(Math.atan2(e.ay,e.ax));
    c.fillStyle='#ff8278aa';
    for(let i=-1;i<=1;i++)c.fillRect(-21-i*4,5*i,17,1.5);
  } else {
    c.rotate(e.angle);
    c.fillStyle='#ff493e59';c.strokeStyle='#ffb781';c.lineWidth=1.5;
    c.beginPath();
    if(e.state==='draw'){
      c.moveTo(0,0);c.arc(0,0,reach,-halfArc,halfArc);
    } else {
      c.arc(0,0,15,Math.PI/2,1.5*Math.PI);
      c.arc(dashLength,0,15,-Math.PI/2,Math.PI/2);
    }
    c.closePath();c.fill();c.stroke();
  }
  c.restore();
}
