import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

import { lootLocker } from '../src/lootlocker-config.js';

// Simulated runs must stay offline even when a developer has configured a game key.
lootLocker.gameKey = '';
let fixtureId = 0;

// A small DOM/canvas host runs the actual game module without an animation loop.
export async function gameFixture({reducedMotion = false, devicePixelRatio = 1, width = 375, height = 634} = {}) {
  const noop = () => {};
  const elements = new Map();
  const metrics = {canvasCreates:0,imageReads:0,imageWrites:0,images:[],draws:[],fills:[],gradients:[],strokes:[],labels:[],nextContext:0};
  const context = () => {
    const id=metrics.nextContext++;
    let matrix=[1,0,0,1,0,0];
    const stack=[];
    return new Proxy({}, { get(target,key) {
    if (key in target) return target[key];
    if (key === 'contextId') return id;
    if (key === 'save') return () => stack.push({matrix:[...matrix],state:{...target}});
    if (key === 'restore') return () => {
      const saved=stack.pop();if(!saved)return;
      matrix=saved.matrix;for(const k of Object.keys(target))delete target[k];Object.assign(target,saved.state);
    };
    if (key === 'setTransform') return (...args) => {matrix=[...args];};
    if (key === 'translate') return (x,y) => {
      matrix[4]+=matrix[0]*x+matrix[2]*y;matrix[5]+=matrix[1]*x+matrix[3]*y;
    };
    if (key === 'scale') return (x,y) => {matrix[0]*=x;matrix[1]*=x;matrix[2]*=y;matrix[3]*=y;};
    if (key === 'rotate') return a => {
      const [m0,m1,m2,m3]=matrix,c=Math.cos(a),s=Math.sin(a);
      matrix[0]=m0*c+m2*s;matrix[1]=m1*c+m3*s;matrix[2]=m2*c-m0*s;matrix[3]=m3*c-m1*s;
    };
    if (key === 'createRadialGradient') return (...args) => {
      const gradient={contextId:id,args,stops:[]};metrics.gradients.push(gradient);
      return {addColorStop:(offset,color)=>gradient.stops.push([offset,color])};
    };
    if (key === 'fillText') return (text,...args) => {if(metrics.captureLabels)metrics.labels.push({text,args,style:target.fillStyle,contextId:id});};
    if (key === 'stroke') return () => {if(metrics.captureStrokes)metrics.strokes.push({contextId:id,style:target.strokeStyle,width:target.lineWidth,join:target.lineJoin});};
    if (key === 'getImageData') return (x,y,w,h) => {
      metrics.imageReads++;
      const data=metrics.pixelSource ? metrics.pixelSource(w,h) : new Uint8ClampedArray(w*h*4).fill(255);
      data[0]=data[1]=data[2]=0;
      return {data,width:w,height:h};
    };
    if (key === 'putImageData') return img => {metrics.imageWrites++;metrics.images.push(img);};
    if (key === 'drawImage') return (source,...args) => {assert(source, 'Missing sprite');metrics.draws.push({source,args,contextId:id,alpha:target.globalAlpha??1,smoothing:target.imageSmoothingEnabled,...(metrics.captureTransforms?{matrix:[...matrix]}:{})});};
    if (key === 'fillRect') return (...args) => {if(metrics.captureFills)metrics.fills.push({style:target.fillStyle,args,contextId:id,composite:target.globalCompositeOperation??'source-over'});};
    if (key === 'arc') return (x,y,r) => assert(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(r) && r >= 0);
    return noop;
  }});
  };
  function classList() {
    const values = new Set();
    return {add:v=>values.add(v),remove:v=>values.delete(v),contains:v=>values.has(v),
      toggle(v,enabled) {const on=enabled ?? !values.has(v);if(on)values.add(v);else values.delete(v);return on;}};
  }
  function eventTarget(target) {
    const handlers = new Map();
    target.addEventListener = (type, handler) => {
      if (!handlers.has(type)) handlers.set(type, []);
      handlers.get(type).push(handler);
    };
    target.dispatch = (type, init = {}) => {
      const event = {type, target, button:0, isPrimary:true, detail:1, ...init,
        preventDefault() {this.defaultPrevented=true;}, stopPropagation() {this.propagationStopped=true;}};
      for (const handler of handlers.get(type) || []) handler(event);
      return event;
    };
    return target;
  }
  function element() {
    const ctx = context();
    const attributes=new Map(), captures=new Set();
    const el=eventTarget({style:{},classList:classList(),textContent:'',children:[],
      append(...nodes) { this.children.push(...nodes); },
      prepend(...nodes) { this.children.unshift(...nodes); },
      replaceChildren(...nodes) { this.children = nodes; },
      showModal() { this.open = true; },
      parentElement:{clientWidth:width,clientHeight:height,classList:classList()},getContext:()=>ctx,
      focus() {document.activeElement=el;}, blur() {if(document.activeElement===el)document.activeElement={blur:noop};},
      setAttribute:(key,value)=>attributes.set(key,value),getAttribute:key=>attributes.get(key),
      setPointerCapture:id=>captures.add(id),hasPointerCapture:id=>captures.has(id),releasePointerCapture:id=>captures.delete(id),
      getBoundingClientRect:()=>({width:100,left:0,top:0,height:100})});
    return el;
  }
  globalThis.document = eventTarget({activeElement:{blur:noop},hidden:false,createElement:()=>{metrics.canvasCreates++;return element();},
    getElementById(id) {if(!elements.has(id))elements.set(id,element());return elements.get(id);}});
  globalThis.window = eventTarget({devicePixelRatio,matchMedia:()=>({matches:reducedMotion})});
  const dom=document, browser=window;
  globalThis.requestAnimationFrame = noop;
  const url = new URL('../src/game.js?v=156', import.meta.url);
  const source = (await readFile(url,'utf8')).replace(/from '(\.\/[^']+)'/g,
    (_,path)=>'from '+JSON.stringify(new URL(path,url).href));
  const exports = '\nexport {enterPocketRealm,exitPocketRealm,game,createPlayer,usePickup,updatePlayer,updatePickups,applyMagicBonus,renderer,input,refreshHud,enterFloor,interact,findInteraction,startNewRun,combat,update,finishRun,frame,spawnParticles,floatText};';
  return {...await import('data:text/javascript;base64,'+Buffer.from(source+exports+'\n// fixture '+(++fixtureId)).toString('base64')),elements,metrics,dom,browser};
}
