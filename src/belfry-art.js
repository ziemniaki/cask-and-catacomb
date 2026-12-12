// Fixed 15 × 13 tower. All masonry, sky and clock markings go into the
// existing terrain canvas once. Only combat cues and actors move.
const gold='#ffc977', ink='#19192d';
export function bell(fill,x,y) {
  fill(ink,x-8,y+3,16,5);
  fill(ink,x-6,y-5,12,10);
  fill(gold,x-1,y-9,3,3);
  fill('#9c5330',x-5,y-4,10,9);
  fill('#e59b48',x-4,y-6,7,10);
  fill('#fff2b0',x-3,y-4,2,6);
  fill(gold,x-7,y+4,14,2);
  fill('#f7ab4c',x-1,y+7,3,2);
}

export function paintBelfry(c,fill,vow) {
  fill('#27233d',0,0,360,312);
  for(let y=48;y<288;y+=24) for(let x=24;x<336;x+=24) {
    fill(((x+y)/24)%2?'#414059':'#393950',x+1,y+1,23,23);
    fill('#514d64',x+1,y+1,22,1);
    fill('#302f48',x+5,y+18,5,1);
  }
  for(const x of [24,329]) fill('#986748',x,48,7,240);
  for(const x of [32,326]) fill('#dba663',x,48,2,240);
  fill(vow?'#682c40':'#263453',148,48,64,240);
  for(const x of [150,207]) {
    fill('#94664c',x,48,3,240);
    fill('#d7a761',x+1,48,1,240);
  }
  for(const x of [36,84,132,180,228,276,324]){
    // Sunset over the roofs beyond the arcade.
    fill(ink,x-23,0,46,48);
    fill('#995776',x-12,3,24,7);
    fill('#d77973',x-17,9,34,10);
    fill('#ffb373',x-19,17,38,12);
    fill('#ffe096',x-19,27,38,14);
    for(let i=0;i<6;i++) {
      const h=4+(Math.floor(x/7)+i*19)%12;
      fill('#6d4864',x-19+i*6,42-h,8,h);
      fill('#412f4e',x-17+i*6,46-h,6,h);
      fill('#ffc57a',x-16+i*6,47-h,1,2);
    }
    fill('#a47256',x-21,42,42,3);
    fill('#cb8f57',x-23,46,46,2);
    fill('#392942',x-24,0,7,42);
    fill('#735064',x-23,7,2,34);
  }
  // Narrow bands of light through the west-facing arches.
  for(const x of [84,132,180,228,276]) {
    for(let i=0;i<18;i++) {
      fill(i<8?'#ffd39116':'#ffd3910b',x-11-3*i,48+i*4,24,4);
      fill('#ffe49913',x+9-3*i,48+i*4,3,4);
    }
  }
  for(const x of [60,108,252,300]){
    fill('#442338',x-10,15,20,44);
    fill(vow?'#bb333d':'#93304a',x-8,16,16,39);
    fill(gold,x-11,14,22,2);
    fill(gold,x-7,50,14,2);
    bell(fill,x,33);
  }
  for(let y=60;y<288;y+=48) for(const x of [0,336]){
    fill('#17192c',x,y,24,43);
    fill('#725261',x+4,y,16,39);
    fill('#44364c',x+9,y,11,39);
    fill('#b27a53',x+1,y,22,5);
    fill('#e2aa68',x+1,y,21,1);
    fill('#91634f',x+1,y+36,22,4);
  }
  c.save();
  c.translate(180,168);
  for(const r of [101,96,34,30]){
    c.strokeStyle=r===96?'#b0845e':'#825c50';
    c.lineWidth=r===101?3:1;
    c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
  }
  for(let i=0;i<60;i++){
    fill(i%5?'#896454':'#e3ac68',i%5?-1:-2,-94,i%5?2:4,i%5?4:11);
    if(i%5===0) fill('#d29a5b',-1,-38,2,9);
    c.rotate(Math.PI/30);
  }
  c.restore();
  fill(ink,162,0,36,6);
  fill('#77472e',178,5,4,10);
  c.save();c.translate(180,26);c.scale(2,2);bell(fill,0,0);c.restore();
  for(let x=0;x<360;x+=24){
    fill('#604958',x,288,23,9);
    fill('#a2795f',x,288,23,2);
  }
}

export function plume(fill,x,y) {
  fill(ink,x-9,y-21,13,7);
  fill('#be394a',x-8,y-20,11,4);
  fill('#ff9363',x-6,y-20,7,1);
  fill('#9b2643',x-11,y-18,5,5);
  fill(gold,x-2,y-16,5,4);
  fill(gold,x-8,y-10,16,2);
}

export function cue(c,e) {
  const state=e.state;
  if(state==='circle' || state==='slip' || state==='charge') return;
  c.save();
  c.translate(e.x,e.y);
  const goldBeat=state==='open',ready=state==='salute';
  c.strokeStyle=goldBeat?gold:ready?'#b2edff':'#ff7966';
  c.lineWidth=2;
  c.fillStyle=goldBeat?'#ffc54735':ready?'#8ce9ff28':'#f4314955';
  if(state==='line'){
    c.rotate(Math.atan2(e.ay,e.ax));
    c.beginPath();
    c.arc(0,0,19,Math.PI/2,Math.PI*1.5);
    c.arc(e.travel,0,19,-Math.PI/2,Math.PI/2);
    c.closePath();c.fill();c.stroke();
    c.fillStyle='#ffcb85';
    c.fillRect(0,-1,e.travel*(1-e.stateT/e.duration),2);
  } else {
    const radius=state==='swing'?55:state==='toll'?103:20;
    c.beginPath();c.arc(0,0,radius,0,Math.PI*2);
    if(state==='toll'){
      c.moveTo(34,0);c.arc(0,0,34,0,Math.PI*2,true);
    }
    c.fill('evenodd');c.stroke();
    if(!goldBeat && !ready){
      c.strokeStyle='#ffdf98';
      c.beginPath();c.arc(0,0,radius-4,-Math.PI/2,Math.PI*(1.5-2*e.stateT/e.duration));c.stroke();
    }
  }
  c.restore();
}

export const cues={
  salute:'SALUTE',circle:'FOOTWORK',slip:'SIDESTEP',line:'LUNGE · STEP ASIDE',
  charge:'LUNGE',swing:'SWEEP · BACK AWAY',toll:'THIRD TOLL · CLOSE IN',
  open:'OPEN · +50% DAMAGE'
};
