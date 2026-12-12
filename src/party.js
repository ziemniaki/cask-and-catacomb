import { ENEMY_TYPES } from './content.js?v=39';

// A separate deck keeps the wildcards independent of the attack/trick pairs.
export const WILDCARDS = [
  ['cats','Cat-apults','Shoot bouncing tuxedo cats'],
  ['mirror','Copycats','Your partner echoes your aim'],
  ['freeze','Musical statues','Mobs freeze on every fourth beat'],
  ['matrix','Molasses','Enemy shots crawl at half speed'],
  ['panic','Stage fright','Nearby mobs flee on the beat'],
  ['payout','Pocket piñatas','Kills spill bonus gold'],
  ['nova','Popcorn','Kills pop into four shots'],
  ['boing','Rubber room','Your shots bounce twice'],
  ['bass','Bass drop','Dashes blast nearby mobs'],
  ['snow','Brain freeze','Dashes freeze nearby mobs'],
  ['jack','Lucky seven','Every seventh strike hits for +17'],
  ['relay','Tag team','Alternate hitters for +5'],
  ['halo','Disco inferno','Both players pulse damage every 2s'],
  ['lawn','Sprinklers','Spin-fire every half second'],
  ['soda','Bottomless cola','Kills refill both dashes'],
  ['yo','Yo-yo','Weapon hits pull mobs toward you']
];

export const NEON = ['#ff4dad','#48edff','#b68aff','#ffac32','#89fa67','#ff655c'];
const casts = [
  ['Bat cave rave','bat','bat','vampire'],
  ['Full moon','wolf','wolf','bear'],
  ['Bone orchestra','skeleton','skeleton','zombie'],
  ['Mummy issues','mummy','mummy','zombie'],
  ['Furry convention','bear','wolf','bat'],
  ['Graveyard shift','vampire','zombie','skeleton']
];
const extras = new Set([...casts.flatMap(c=>c.slice(1)), 'sludge','ogre','crossbowman','spitter','cultist','wraith','dreadSkeleton']);
const choose = (list,rng) => list[Math.floor(rng()*list.length)];

function drawCard(deck, size, last, random) {
  if (!deck.length) {
    for(let i=0;i<size;i++) deck.push(i);
    for(let i=size-1;i>0;i--) {
      const j=Math.floor(random()*(i+1));
      [deck[i],deck[j]]=[deck[j],deck[i]];
    }
    if(deck.at(-1)===last) deck.unshift(deck.pop());
  }
  return deck.pop();
}

// Change the act, never the HP pool, body size, drops or clearance flags.
// Keep each floor's casting across revisits and undo it on leaving the party.
export function partyFloor(game, random=Math.random) {
  const round=game.party, floor=game.curFloor;
  if (!round || !floor || floor===round.floor) return;
  round.floor=floor;
  round.displayed=0;
  let show=round.shows.get(floor);
  if (!show) {
    const cast=choose(casts,random);
    const hue=Math.floor(random()*NEON.length);
    show={hue, title:floor.gallery ? 'Scarlet shuffle' : floor.orrery ? 'Star party' : floor.belfry ? 'Bell rave' : floor.isPocket || !floor.depth ? 'Disco' : cast[0], colors:new WeakMap()};
    round.shows.set(floor,show);
    for (const mob of floor.enemies) {
      show.colors.set(mob,choose(NEON,random));
      if (floor.isPocket || !floor.depth || mob.specialOnly || mob.isFloorBoss ||
          mob.isMini || mob.isCaskImp || mob.sovereignGuard || !extras.has(mob.type)) continue;
      const {type,name,ai,sprite,spd}=mob;
      const pool=cast.slice(1).filter(id=>id!==type);
      const next=choose(pool,random), def=ENEMY_TYPES[next];
      round.originals.set(mob,{type,name,ai,sprite,spd});
      Object.assign(mob,{type:next,name:def.name,ai:def.ai,sprite:def.sprite,
        spd:Math.min(135,(spd+def.spd)/2),state:'idle',stateT:.6,atkCd:1});
    }
  }
  round.show=show;
}

// One attack rule and one movement rule per round. Each pairing appears
// exactly once before the deck is reshuffled. No inventory mutations.
const attacks = [
  ['fan', 'Confetti cannons', 'Two bonus shots per attack'],
  ['rapid', 'Double time', '40% faster attack recovery'],
  ['pinball', 'Pinball', 'Triple knockback'],
  ['duet', 'Duet', '+3 damage within 72px of your partner']
];
const tricks = [
  ['dash', 'Quickstep', 'Half dash cooldown'],
  ['burst', 'Fireworks', 'Dash fires eight sparks'],
  ['rush', 'Sugar rush', '+30% speed'],
  ['magnet', 'Money dance', 'Triple pickup range']
];
export const PARTY_SECONDS = 20;
const key = 'cc_party_v1';

export function loadParty(storage) {
  try { return (storage ?? globalThis.localStorage)?.getItem(key) === 'true'; }
  catch { return false; }
}

export function setPartyEnabled(game, enabled, storage) {
  game.partyEnabled = !!enabled && game.coop;
  if (!game.partyEnabled && game.party) {
    for (const [mob, original] of game.party.originals) {
      Object.assign(mob,original,{state:'idle',stateT:.6,atkCd:1});
    }
    for (const shots of [game.projectiles,game.returnFloor?.effects?.projectiles]) {
      if (!shots) continue;
      for(let i=shots.length-1;i>=0;i--) {
        const shot=shots[i];
        if(shot.kind==='confetti') shots.splice(i,1);
        else if(shot.originalBounces!=null) shot.bounces=Math.min(shot.originalBounces,shot.bounces);
      }
    }
    game.party = null;
  }
  try { (storage ?? globalThis.localStorage)?.setItem(key,String(game.partyEnabled)); } catch {}
}

export function tickParty(game, dt, random = Math.random) {
  if (!game.coop || !game.partyEnabled || game.paused || game.mode !== 'play') return false;
  const round = game.party ??= {
    deck:[], wildDeck:[], remaining:0, originals:new Map(), shows:new WeakMap()
  };
  partyFloor(game,random);
  round.beat=false;
  round.remaining -= dt;
  if (round.remaining > 0) {
    const beat=Math.floor((PARTY_SECONDS-round.remaining)*2);
    round.beat=beat!==round.count;
    round.count=beat;
    return false;
  }
  round.card=drawCard(round.deck,attacks.length*tricks.length,round.card,random);
  round.wildCard=drawCard(round.wildDeck,WILDCARDS.length,round.wildCard,random);
  const [wild,wildName,wildHint]=WILDCARDS[round.wildCard];
  const [attack,name,attackHint]=attacks[Math.floor(round.card/tricks.length)];
  const [trick,title,trickHint]=tricks[round.card%tricks.length];
  Object.assign(round,{attack,trick,wild,wildName,wildHint,count:0,hits:0,lastHit:null,name:name+' + '+title,hint:attackHint+' · '+trickHint,
    remaining:PARTY_SECONDS, displayed:0});
  game.partyRun=true;
  return true;
}
