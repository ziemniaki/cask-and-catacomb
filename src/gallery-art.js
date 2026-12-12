// Fixed scenery is baked into the same cached canvas as the other tower rooms.
export function paintGallery(c,fill,vow){
  fill('#1d1322',0,0,360,312);
  for(let i=0;i<7;i++){
    const x=36+i*48;
    fill('#462537',x-21,0,42,48);
    fill('#c78b56',x-16,5,32,39);
    fill('#271b30',x-14,7,28,35);
    fill('#45425d',x-12,9,24,31);
    for(let k=0;k<11;k++) {
      fill('#85839c',x-11+k*2,30-2*k,2,4);
      fill('#68667f',x-11+k*2,37-2*k,2,1);
    }
    fill('#ffc279',x-3,3,6,3);
    fill('#a96745',x-18,43,36,3);
    fill('#75283d',x+18,0,8,47);
    fill('#cf4152',x+19,0,2,46);
    fill('#ffc379',x+18,30,8,3);
  }
  for(let y=48;y<288;y+=12)for(let x=24;x<336;x+=24){
    const n=(x/24+3*y/12)%5;
    fill(['#663937','#693938','#673638','#5f3334','#623537'][n],x,y,24,11);
    fill('#40252f',x+((y/12)%2?12:0),y,1,11);
    fill('#7e4540',x+2,y+2,9,1);
  }
  for(const x of [0,336]){
    for(let y=48;y<288;y+=48){
      fill('#471d32',x+2,y,20,46);
      fill('#8b263d',x+5,y,14,39);
      fill('#d84b4c',x+7,y,2,37);
      fill('#b87c50',x+3,y+38,18,3);
      fill('#fff2a1',x+11,y+20,3,7);
      fill('#ff9046',x+10,y+23,5,5);
      fill('#462034',x+7,y+28,11,3);
    }
  }
  fill(vow?'#972a34':'#762339',24,138,312,60);
  for(const y of [140,194]) fill('#da905c',24,y,312,2);
  c.save();c.translate(180,168);
  for(const r of [99,94,34,29]){
    c.strokeStyle=r===94?'#bf845d':'#45232b';
    c.lineWidth=r===99?4:2;
    c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
  }
  for(let i=0;i<8;i++){
    fill('#e3ab6e',-2,-101,4,11);
    fill('#e3ab6e',-5,-97,10,3);
    c.rotate(Math.PI/4);
  }
  c.restore();
  fill('#804640',0,288,360,4);
  fill('#c28754',0,288,360,1);
}

export function sash(fill,x,y){
  fill('#711a31',x-7,y-5,14,9);
  fill('#ff5f54',x-7,y-5,14,3);
  fill('#d33944',x-6,y,5,9);
  fill('#ff8c63',x+1,y+1,4,6);
  fill('#ffda86',x-2,y-3,4,5);
}

export function showRelic(c,fill,drop,time){
  const {x,y,item}=drop;
  const h=y-4+Math.round(Math.sin(time*3)*2);
  c.fillStyle='#160f24';c.strokeStyle=item.color;c.lineWidth=2;
  c.beginPath();c.arc(x,y,14,0,2*Math.PI);c.fill();c.stroke();
  fill(item.color,x-1,y-22,2,3);
  fill(item.color,x-3,y-24,6,2);
  if(item.id==='sash') sash(fill,x,h);
  if(item.id==='spur'){
    fill('#cc995c',x-7,h-4,7,10);
    fill('#ffe398',x-7,h+4,15,4);
    fill('#fff2bd',x-10,h+1,7,2);
    fill('#fff2bd',x-8,h-1,2,6);
  }
  if(item.id==='lens'){
    fill('#ffca70',x+2,h+6,3,5);
    c.fillStyle='#24799b';c.beginPath();c.arc(x,h+1,6,0,Math.PI*2);c.fill();c.stroke();
    fill('#fff6de',x-3,h-2,3,3);
  }
}
