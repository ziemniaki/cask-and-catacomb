// One transparent ink panel per renderer, baked on the first vow.
function inkPanel() {
  const panel=document.createElement('canvas');
  panel.width=720;
  panel.height=128;
  const g=panel.getContext('2d');
  const ink='#100e19', paper='#ffefd7', red='#d12340';
  function shape(color,...pts) {
    g.fillStyle=color;
    g.beginPath();
    g.moveTo(pts[0],pts[1]);
    for(let i=2;i<pts.length;i+=2) g.lineTo(pts[i],pts[i+1]);
    g.fill();
  }
  function dot(color,x,y,r) {
    g.fillStyle=color;
    g.beginPath();
    g.arc(x,y,r,0,Math.PI*2);
    g.fill();
  }
  shape(red,62,20,720,1,648,108,0,128);
  shape(paper,70,6,706,0,652,118,12,120);
  shape(ink,74,10,700,4,648,114,20,116);
  shape(paper,170,15,562,10,534,107,148,111);
  shape('#cf9693',179,14,522,11,410,40,354,77,272,46,145,89);
  for(let i=0;i<35;i++) {
    const x=184+i*10;
    for(let j=0;j<4;j++) dot('#301e3544',x+j*2,86+j*6,1.3);
  }
  // Opposing brows, lash strokes, irises and glints.
  for(let i=0;i<2;i++){
    g.save();
    g.translate(351,0);
    if(i) g.scale(-1,1);
    shape(ink,-155,27,-105,34,-18,68,-65,60,-141,42);
    shape('#fffefa',-145,40,-112,82,-48,86,-23,76,-77,56);
    dot(ink,-84,63,26);
    dot(red,-84,63,22);
    dot(ink,-83,63,13);
    dot('#ffbd56',-89,80,3);
    dot('#fffcee',-75,55,7);
    dot('#fffcee',-65,65,2.4);
    shape(ink,-166,33,-99,44,-18,77,-68,60,-135,45,-112,77);
    shape(ink,-118,73,-80,88,-35,83,-80,93);
    shape(ink,-141,14,-85,16,-7,63,-29,59);
    for(let j=0;j<6;j++) shape(ink,-128+j*5,84,-145+j*6,106,-126+j*5,85);
    g.restore();
  }
  shape(ink,160,14,245,13,170,109,205,49,116,112);
  shape(ink,244,14,300,13,233,95,266,37,206,93);
  shape(ink,333,12,357,12,296,73);
  shape(ink,446,12,505,10,410,93,464,29);
  shape(ink,504,10,585,10,571,108,475,109,524,27,453,102);
  for(let i=0;i<16;i++){
    const y=18+i*5.8, len=36+(i*87)%105;
    shape(i%4?paper:red,80-i*3,y,80-i*3+len,y+1,80-i*3,y+3);
    shape(i%3?paper:red,680-i*3,y,680-i*3-len,y+3,680-i*3,y+4);
  }
  shape(red,575,17,638,15,603,103,540,105);
  g.fillStyle='#fff9e6';
  g.font='900 48px "Hiragino Mincho ProN",serif';
  g.fillText('斬',565,76);
  return panel;
}

export function createMangaOverlay(ctx) {
  let panel;
  return function manga(game,width,height,reduced) {
    const t=game.time;
    const age=t-game.bladePanelAt;
    const size=Math.max(2,Math.round(Math.min(width,height)/240));
    ctx.save();
    if(!reduced) {
      // Analytic petals on the margins, with no particle objects or physics.
      for(let i=0;i<16;i++) {
        const y=(i*127+t*(19+i%5*7))%(height+12)-6;
        const x=(i%2?width*.82:0)+width*(.09+.085*Math.sin(i*17+t*.62));
        ctx.fillStyle=i%3?'#ffc2d1bd':'#fb788ca6';
        ctx.fillRect(x,y,size*2,size);
        ctx.fillRect(x+size,y-size,size,size);
      }
    }
    if(age>=0 && age<1.12) {
      panel??=inkPanel();
      const w=Math.min(width*.86,height*.88);
      const slide=reduced?0:Math.max(0,1-age/.17)**2-Math.max(0,(age-.94)/.18)**2;
      ctx.globalAlpha=Math.max(0,Math.min(1,age*12,(1.12-age)*7));
      ctx.drawImage(panel,Math.round((width-w)/2+slide*width),Math.round(height*.66),w,w*128/720);
    }
    ctx.restore();
  };
}

// Painted into the terrain cache on a floor change or on accepting the vow.
// The wall panels repeat a four-tile landscape behind a wooden lattice.
export function paintScreen(fill,x,y) {
  const panel=(x/24)%4, ink='#211727';
  fill(ink,x,y,24,24);
  fill('#674030',x,y+3,24,2);
  fill('#bb4a35',x,y+5,24,1);
  fill('#c78c66',x+1,y+7,22,14);
  for(let i=1;i<23;i++){
    const u=panel*24+i;
    if(Math.abs(u-36)<=5){
      const h=Math.round(Math.sqrt(25-(u-36)**2));
      fill('#bd302a',x+i,y+13-h,1,2*h+1);
    }
    const slope=Math.abs(u-55);
    const mountain=Math.max(0,11-Math.floor(slope*.48));
    if(mountain){
      fill('#61495b',x+i,y+21-mountain,1,mountain);
      if(slope<8)fill('#ffe5bd',x+i,y+21-mountain,1,1+((u*7)%3));
    }
    const h=2+Math.round(Math.sin(u*.21));
    fill('#393044',x+i,y+21-h,1,h);
  }
  for(let i=6;i<24;i+=6)fill('#42202b66',x+i,y+7,1,14);
  fill('#42202b66',x+1,y+14,22,1);
  fill('#9c5339',x,y+21,24,1);
  if(panel===0 || panel===3){
    fill(ink,x+9,y+4,6,16);
    fill('#911e29',x+7,y+8,10,10);
    fill('#e8402a',x+8,y+7,8,11);
    fill('#ff9c4b',x+10,y+8,4,9);
    for(let i=9;i<=15;i+=3)fill('#ae3025',x+8,y+i,8,1);
    fill('#ffd886',x+11,y+19,2,3);
  }
}

export function paintMat(fill,x,y,tavern) {
  const vertical=(Math.floor(x/48)+Math.floor(y/48))%2;
  fill(tavern?'#95603a88':'#89735655',x,y,24,24);
  for(let i=2;i<24;i+=3) {
    if(vertical)fill('#18122630',x+i,y,1,24);
    else fill('#18122630',x,y+i,24,1);
  }
  if(vertical)fill('#201829aa',x,y,2,24);
  else fill('#201829aa',x,y,24,2);
  if((x/24+y/24*5)%9===0){
    fill('#ff99a47a',x+7,y+12,3,1);
    fill('#ffb8be77',x+13,y+8,2,2);
  }
}

export function paintTorii(rect,x,y) {
  for(const dx of [-2,23]){
    rect('#251321',x+dx-1,y-6,5,28);
    rect('#d53820',x+dx,y-6,3,24);
    rect('#ff8c4c',x+dx,y-5,1,22);
  }
  rect('#170f1b',x-8,y-10,40,4);
  rect('#170f1b',x-8,y-12,5,2);
  rect('#170f1b',x+27,y-12,5,2);
  rect('#da3928',x-6,y-6,36,3);
  rect('#c12a21',x-5,y,34,2);
  rect('#ffcf79',x+9,y-6,6,8);
  rect('#211524',x+10,y-5,4,6);
}
