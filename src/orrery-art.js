import { sockets, orbit, markRadius, rayWidth } from './orrery.js?v=2';

const brass='#e3b675',ice='#80edff',ink='#11142b',tau=Math.PI*2;
function ring(c,x,y,r,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;
  c.beginPath();c.arc(x,y,r,0,tau);c.stroke();
}
export function star(fill,x,y,size,color=ice){
  fill(color,x-size,y-1,size*2,2);
  fill(color,x-1,y-size,2,size*2);
  fill('#fff4cf',x-2,y-2,4,4);
}
export function halo(c,fill,x,y){
  ring(c,x,y-9,15,brass);
  star(fill,x,y-24,5);
  fill(brass,x-10,y-11,20,2);
  fill(ice,x-2,y-12,4,4);
}

// Static stonework and star chart share the existing terrain cache.
export function paintOrrery(c,fill,vow){
  fill('#0d0e25',0,0,360,312);
  for(let i=0;i<115;i++){
    const x=(i*127)%360,y=(i*i*13+i*19)%47;
    fill(i%4?'#7783bf':'#fbe1b1',x,y,i%4?1:2,1);
  }
  for(let i=0;i<9;i++){
    fill('#222144',i*44,34-(i*7%14),40,18);
    fill('#38355c',i*44+4,30-(i*7%14),32,5);
  }
  for(let y=-15;y<=15;y++){
    const w=Math.floor(Math.sqrt(225-y*y));
    fill('#ffdb98',180-w,22+y,2*w,1);
    fill('#181b39',186-w,19+y,2*w,1);
  }
  for(let y=48;y<288;y+=24)for(let x=24;x<336;x+=24){
    fill(((x+y)/24)%2?'#202844':'#242e4c',x,y,23,23);
    fill('#455271',x+2,y+2,2,2);
  }
  for(const x of [0,336]){
    for(let y=48;y<288;y+=48){
      fill('#3f3964',x+3,y,18,47);fill('#28213e',x+7,y,10,47);
      fill(vow?'#cf4860':'#665891',x+1,y,22,6);
      fill(brass,x+1,y+5,22,1);star(fill,x+12,y+25,5,brass);
    }
  }
  fill('#83634f',24,47,312,2);
  fill('#83634f',24,287,312,2);
  c.save();c.translate(180,168);
  for(const r of [19,23,orbit.inner,86,orbit.outer,117])ring(c,0,0,r,r===86?'#567ba3':'#936d57');
  for(let i=0;i<48;i++){
    fill(i%4?'#69799a':brass,-1,-112,2,i%4?3:8);
    if(i%6===0){
      fill('#465a77',-1,-85,2,60);
      star(fill,0,-68,4,brass);
    }
    c.rotate(tau/48);
  }
  c.restore();
  for(const [x,y] of sockets){
    ring(c,x,y,12,'#74574b',3);ring(c,x,y,10,brass);
    fill(ink,x-6,y-6,12,12);star(fill,x,y,5);
  }
}

export function chart(c,fill,e){
  const t=Math.max(0,Math.min(1,1-e.stateT/e.duration));
  c.save();
  c.beginPath();c.rect(24,48,312,240);c.clip();
  const danger='#ff52734f',edge='#ff8b89';
  if(e.state==='transit'){
    ring(c,e.toX,e.toY,22-10*t,ice,2);
    star(fill,e.toX,e.toY,9);
    star(fill,e.x+(e.toX-e.x)*t,e.y+(e.toY-e.y)*t,4,brass);
  } else if(e.state==='fall'){
    for(const m of e.marks){
      c.fillStyle=danger;c.beginPath();c.arc(m.x,m.y,markRadius,0,tau);c.fill();
      ring(c,m.x,m.y,markRadius,edge,2);ring(c,m.x,m.y,markRadius*(1-t),brass);
      star(fill,m.x,m.y,7,edge);
    }
  } else if(e.state==='axis'){
    c.translate(e.x,e.y);c.rotate(e.angle);
    for(let i=0;i<2;i++){
      fill(danger,-380,-rayWidth,760,rayWidth*2);
      for(const sign of [-1,1]){
        fill(edge,-380,sign*rayWidth-1,760,2);
        fill(brass,-380,sign*rayWidth*(1-t),760,1);
      }
      c.rotate(Math.PI/2);
    }
  } else if(e.state==='orbit'){
    c.translate(orbit.x,orbit.y);
    c.fillStyle=danger;c.beginPath();c.rect(-160,-124,320,248);
    for(const r of [orbit.inner,orbit.outer]) {c.moveTo(r,0);c.arc(0,0,r,0,tau);}
    c.fill('evenodd');
    ring(c,0,0,82,'#44e8ff29',59);
    for(const r of [orbit.inner,orbit.outer]) ring(c,0,0,r,ice,2);
    ring(c,0,0,orbit.inner*t,brass);
    ring(c,0,0,orbit.outer+65*(1-t),brass);
  }
  c.restore();
}
