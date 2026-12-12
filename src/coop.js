import { setPartyEnabled } from './party.js?v=6';
import { collidesWorld, collidesProps } from './world.js?v=100';

export const MIN_COOP_ZOOM = 0.62;
export const alive = p => !!p && !p.downed && p.hp > 0;
export const getActivePlayers = g => g.coop && g.player2 ? [g.player, g.player2] : [g.player];
export const getLivingPlayers = g => getActivePlayers(g).filter(alive);

export function getNearestLivingPlayer(g, x, y) {
  const a = g.player, b = g.player2;
  if (!g.coop || !alive(b)) return a;
  return !alive(a) || (x-b.x)**2 + (y-b.y)**2 < (x-a.x)**2 + (y-a.y)**2 ? b : a;
}

// Both players own the same weapons, but choose their active slots independently.
const shared = ['godforsaken','weapons','weaponMods','itemLevels','headgear','shoes','lampLevel',
  'crownLevel','crownJewels','hasSunlitDew','hasVaultRelic','ultra','pourId','barrelRotCharges',
  'weaponUses','hatWear','shoeWear'];
export function syncCoopGear(g) {
  if (!g.player2) return;
  for (const key of shared) g.player2[key] = g.player[key];
}

export function createPlayer2(p) {
  const b = {...p, id:2, sahurCd:0, sahurCdDuration:0, downed:false, reviveT:0, vx:0, vy:0, dashTime:0, dashCd:0, atkCd:0,
    grabbedBy:null, dashHits:new Set(), buff:null, swingAnim:0, poisonTimer:0, freezeTimer:0, stun:0};
  for (const key of shared) Object.defineProperty(b, key, {
    enumerable:true, get:() => p[key], set:value => { p[key] = value; }
  });
  return b;
}

export function scaleEnemy(e, coop) {
  if (!!e.coopScaled === !!coop || e.hp <= 0) return;
  const max = e.maxHp || e.hp;
  if (coop) e.soloMaxHp = max;
  e.maxHp = coop ? max * 1.35 : e.soloMaxHp;
  e.hp = e.hp === max ? e.maxHp : e.hp * e.maxHp / max;
  e.coopScaled = !!coop;
}

export function placePartner(g,joining=false) {
  const a = g.player, b = g.player2, f = g.curFloor;
  for (const e of f?.enemies || []) scaleEnemy(e, g.coop);
  if (!g.coop || !b) return;
  for (const p of joining ? [b] : [a,b]) {
    if (p.grabbedBy) p.grabbedBy.grabbing = false;
    p.grabbedBy = null;
    p.vx = p.vy = p.dashTime = p.reviveT = 0;
    if (p.downed) {
      p.hp = 1;
      p.downed = false;
      p.invuln = 1;
    } else p.invuln = Math.max(.8, p.invuln || 0);
  }
  b.x = a.x; b.y = a.y;
  if (!f?.grid) return;
  for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
    const x = a.x + dx*24, y = a.y + dy*24;
    if (!collidesWorld(f,x,y,6.2) && !collidesProps(f,x,y,6.2) &&
        !f.enemies?.some(e => e.hp > 0 && Math.hypot(x-e.x,y-e.y)<18)) {
      b.x=x; b.y=y; break;
    }
  }
}

export function setCoopEnabled(g, enabled, storage) {
  try { (storage ?? globalThis.localStorage)?.setItem('cc_coop_v1', String(!!enabled)); } catch {}
  g.cam ??= {zoom:1};
  g.coop = !!enabled;
  if (!enabled) g.cam.zoom=1;
  if (enabled && g.player && !g.player2) {
    g.player2 = createPlayer2(g.player);
    if (g.mode === 'play') g.coopRun = true;
    placePartner(g,true);
  } else if (!enabled && g.player2) {
    if (g.player?.downed && alive(g.player2)) {
      Object.assign(g.player, {downed:false, hp:g.player2.hp, x:g.player2.x, y:g.player2.y, reviveT:0});
    }
    if (g.player2.grabbedBy) g.player2.grabbedBy.grabbing=false;
    if (g.partyEnabled) setPartyEnabled(g,false,storage);
    for (const list of [g.tungs,g.returnFloor?.effects?.tungs]) {
      if (list) for (let i=list.length-1;i>=0;i--) if (list[i].ownerId===2) list.splice(i,1);
    }
    g.player2 = null;
    g.cam.zoom = 1;
    g.waitingDoor = null;
    placePartner(g);
  }
}

export function getDoorOccupancy(g,x,y,radius=34) {
  const living = getLivingPlayers(g);
  const waitingForIds = living.filter(p => Math.hypot(x-p.x,y-p.y)>radius).map(p=>p.id);
  const livingCount = living.length;
  return {livingCount, presentCount:livingCount-waitingForIds.length, ready:livingCount>0 && !waitingForIds.length, waitingForIds};
}

export function computeCoopCameraTarget(g,w,h) {
  const a=g.player, b=g.player2;
  if (!g.coop || !alive(a) || !alive(b)) {
    const p = alive(b) && g.coop ? b : a;
    return {x:p.x,y:p.y,targetZoom:1};
  }
  const dx=Math.abs(a.x-b.x), dy=Math.abs(a.y-b.y);
  const targetZoom=dx<=w*.52 && dy<=h*.52 ? 1 : Math.max(MIN_COOP_ZOOM,Math.min(1,w/(dx+112),h/(dy+96)));
  return {x:(a.x+b.x)/2, y:(a.y+b.y)/2,targetZoom};
}

// Reject only outward motion. The previous position was collision-tested.
export function tether(g,p,x,y) {
  const other=p===g.player ? g.player2 : g.player;
  if (!alive(other) || !alive(p)) return;
  const limitX=(g.viewW||400)*.82/MIN_COOP_ZOOM, limitY=(g.viewH||240)*.82/MIN_COOP_ZOOM;
  const overX=Math.abs(p.x-other.x)>Math.max(limitX,Math.abs(x-other.x));
  const overY=Math.abs(p.y-other.y)>Math.max(limitY,Math.abs(y-other.y));
  if (!overX && !overY) return;
  if (overX) p.x=x;
  if (overY) p.y=y;
  const f=g.curFloor;
  if (f?.grid && (collidesWorld(f,p.x,p.y,6.2) || collidesProps(f,p.x,p.y,6.2))) {
    p.x=x; p.y=y;
  }
}

export function updateRevives(g,dt,onRevive) {
  const p=g.player.downed ? g.player : g.player2;
  const other=p===g.player ? g.player2 : g.player;
  if (!p?.downed || !alive(other)) return;
  p.reviveT=Math.max(0,p.reviveT+dt*(Math.hypot(p.x-other.x,p.y-other.y)<=28 ? 1 : -1.5));
  if (p.reviveT>=2) {
    Object.assign(p,{downed:false,hp:p.ultra?1:Math.ceil(p.maxHp/2),invuln:1.5,reviveT:0});
    onRevive?.(p);
  }
}
