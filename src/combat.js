import { updateRival } from './rival.js?v=1';
import { updateMeridian } from './orrery.js?v=2';
import { updateVesper, yieldDuel } from './belfry.js?v=3';
import { getNearestLivingPlayer, getLivingPlayers, scaleEnemy, tether, alive } from './coop.js?v=8';
import { pickInvaderProfile } from './invaders.js?v=9';
import { bodyHitTime, swingHitsBody, touchesPlayer } from './enemy-body.js?v=12';
import { recordAchievementEvent } from './achievements.js?v=40';
import { SFX } from './audio.js?v=34';
import { VAULT_RELIC_PASSIVE, vaultCritBonus, vaultSpikeState, SUNLIT_DEW_PASSIVE, isMovementInverted, MAX_ITEM_LEVEL, MAX_CROWN_JEWELS, CROWN_VAULT_FLOORS, canSpawnCrownJewel, MAGIC_BONUSES, HEADGEAR, SHOES, WEAPONS, rollWeaponMod, pickWeightedWeapon, rollGambleSafe, cloverCritBonus, invaderArchetype, canGhostYoink, sahurStats, jordanStats, isRollerProtected, activeWeapon, dashCooldown, dashSpeed, getWeaponStats, hasSlowImmunity, helmetArmor, itemLevel, playerLuck, rollGrassHits, tierName } from './content.js?v=39';
import { TILE, FINAL_DEPTH, clamp, dist, rand, randInt } from './util.js?v=26';
import {
  setPocketGate, T, collidesProps, stampBlightCluster, raycastBeam, isWalkableTile, collidesWorld, findVinePath, freezeFloorArea, getNavigation, hasLineOfSight, isPointOnIce, isPointSolid, isTileSolid, makeEnemy, moveWithCollision,
  enemyRadius, findEnemyPlacement, overlapsSpawnBox, nearestWalkablePoint, pickFleeHeading, spawnLootAt, spawnVaultLootAt, tileIndex, tilePoint, updateFloorClearance
} from './world.js?v=100';

export const FLYING_ENEMIES = new Set(['dynamiter', 'wraith', 'vampire', 'bat', 'thief', 'glTickDrone']);

const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Walk the tile boundaries in travel order so a projectile can hit a body
// before a wall in the same tick, including on a diagonal through a tile corner.
function firstShotWall(floor, x, y, dx, dy) {
  let tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  if (isTileSolid(floor, tx, ty)) return {time: 0, hitX: true, hitY: true};
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const stepX = dx ? TILE / Math.abs(dx) : Infinity;
  const stepY = dy ? TILE / Math.abs(dy) : Infinity;
  let nextX = dx ? ((tx + Number(dx > 0)) * TILE - x) / dx : Infinity;
  let nextY = dy ? ((ty + Number(dy > 0)) * TILE - y) / dy : Infinity;
  while (Math.min(nextX, nextY) <= 1) {
    const time = Math.min(nextX, nextY);
    const crossX = nextX === time, crossY = nextY === time;
    const hitX = crossX && isTileSolid(floor, tx + sx, ty);
    const hitY = crossY && isTileSolid(floor, tx, ty + sy);
    if (hitX || hitY) return {time, hitX, hitY};
    if (crossX) { tx += sx; nextX += stepX; }
    if (crossY) { ty += sy; nextY += stepY; }
    if (crossX && crossY && isTileSolid(floor, tx, ty)) return {time, hitX: true, hitY: true};
  }
  return null;
}

function isImmobilized(player) {
  return player.stun > 0 || player.freezeTimer > 0;
}

export function dashRestricted(player) {
  return isImmobilized(player) || Boolean(player.grabbedBy);
}

export function attackBlocked(game, player = game.player) {
  const reloading = player.reloadTimer > 0 && player.weapons?.[player.activeSlot] === 'colt';
  return !!player.downed || isImmobilized(player) || player.atkCd > 0 || (!game.coop && game.hitStop > 0) || reloading;
}

function pointToSegment(px, py, x1, y1, x2, y2) {
  const lengthSq = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  if (lengthSq === 0) return dist(px, py, x1, y1);
  const t = clamp(((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / lengthSq, 0, 1);
  return dist(px, py, x1 + t * (x2 - x1), y1 + t * (y2 - y1));
}

function pointToSegmentSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq ? clamp(((px - x1) * dx + (py - y1) * dy) / lengthSq, 0, 1) : 0;
  return (px - x1 - t * dx) ** 2 + (py - y1 - t * dy) ** 2;
}

export function createCombat(game, { particles = () => {}, floatText = () => {}, toast = () => {}, refreshHud = () => {}, gameOver = () => {}, syncMaxHp = () => {} } = {}) {

  // Synchronous attack helpers share one origin. Delayed effects retain the owner's id.
  let attacker;
  const owner = effect => effect.ownerId === 2 && game.player2 || game.player;
  function attack(body=game.player) {
    if (body.downed) return;
    const {x,y}=body;
    attacker=body;
    try { return performAttack(); } finally { attacker=null; if (game.coop) tether(game,body,x,y); }
  }

  function checkClearance() {
    const floor = game.curFloor;
    if (floor.isPocket) {
      updateFloorClearance(floor);
      if (floor.realmId === 'meadow' && floor.shrine?.locked && floor.initialFoes === 0) {
        floor.shrine.locked = false;
        floor.cleared = true;
        SFX.victory();
        particles(floor.shrine.x, floor.shrine.y, '#54ff9f', 16, 110);
        toast('THE CLEARING CALMS', 'The vines unwind from the Sunlit Shrine.');
      }
      return;
    }
    if(floor.towerLevel) return;
    const previous = floor.initialFoes;
    if (updateFloorClearance(floor)) {
      SFX.unlock();
      game.shake = 5;
      toast(game.player.godforsaken?'門が開いた':'THE GRATE OPENS', 'Stairs to Floor -' + (floor.depth + 1) + ' are unlocked.');
    }
    if(floor.royalPortal?.active&&!floor.portalAnnounced) {
      recordAchievementEvent(game, 'sovereignClear');
      floor.portalAnnounced=true;SFX.royalChord();
      floatText(floor.royalPortal.x,floor.royalPortal.y-25,'SOVEREIGN VAULT CONQUERED! ROYAL PORTAL OPEN!','#ffe38a');
      toast('SOVEREIGN VAULT CONQUERED!','ROYAL PORTAL OPEN!');
    }
    if (previous > 0 && floor.initialFoes === 0) recordAchievementEvent(game, 'floorClear');
    if (previous !== floor.initialFoes) refreshHud();
  }

  function protectedOnArrival(player = game.player) {
    const landing = game.arrival;
    if (!landing) return false;
    if (game.time < landing.until) {
      if (overlapsSpawnBox(player,landing)) return true;
      if (game.coop) return false;
    }
    game.arrival = null;
    return false;
  }

  function damagePlayer(amount, source = null, backfire = false, cause = 'other', p = attacker || game.player) {
    if (backfire && typeof backfire === 'object') { p=backfire; backfire=false; }
    if (p.downed || (game.coop && p.invuln>0)) return false;
    if (game.mode !== 'play' || (!backfire && (p.invuln > 0 || p.dashTime > 0 || protectedOnArrival(p)))) return false;
    if (amount <= 0 || p.buff?.id === 'phase' || ((p.headgear === 'clover' || p.hangoverShield || (p.sunlitDewCharges||0)>0 || (p.vaultAegisCharges||0)>0) && p.invuln > 0)) return false;
    if (p.hangoverShield && !source?.bypassGamble) {
      p.hangoverShield = false;
      p.invuln = Math.max(p.invuln || 0, 0.75);
      SFX.pourSip();
      particles(p.x, p.y, '#e8a838', 10, 95);
      floatText(p.x, p.y - 18, 'HIC! SOBERED UP!', '#ffe375');
      refreshHud();
      return false;
    }
    if ((p.sunlitDewCharges || 0) > 0 && !source?.bypassGamble) {
      p.sunlitDewCharges -= 1;
      p.invuln = Math.max(p.invuln || 0, 0.75);
      SFX.dewShatter();
      particles(p.x, p.y, '#4ad4ff', 10, 95);
      particles(p.x, p.y, '#ffffff', 6, 80);
      floatText(p.x, p.y - 18, 'DEW SHATTER!', '#9ee8ff');
      refreshHud();
      return false;
    }
    if ((p.vaultAegisCharges||0)>0 && !source?.bypassGamble) {
      p.vaultAegisCharges--;p.invuln=Math.max(p.invuln||0,.75);SFX.aegisShatter();
      particles(p.x,p.y,'#ffd452',10,95);particles(p.x,p.y,'#ff9d3b',6,80);
      floatText(p.x,p.y-18,'AEGIS SHATTER!','#ffe678');refreshHud();return false;
    }
    const gambleEligible = p.headgear === 'clover' && !source?.bypassGamble;
    if (gambleEligible) {
      if (p.gambleSafe) {
        p.invuln = Math.max(p.invuln || 0, 0.70);
        p.gambleStreak = (p.gambleStreak || 0) + 1;
        SFX.jackpotSave();
        particles(p.x, p.y, '#ffe375', 6, 85);
        particles(p.x, p.y, '#d9223a', 4, 70);
        const callout = ['777!', 'JACKPOT!', 'BLUFFED!', 'LUCKY!'][randInt(0, 3)];
        floatText(p.x, p.y - 18, callout, '#ffe375');
        if (itemLevel(p, 'clover') >= MAX_ITEM_LEVEL) {
          game.coins += 35;
          floatText(p.x, p.y - 30, '+35g · 2x CRIT!', '#ff708a');
          p.gambleCritTimer = 2.5;
        }
        recordAchievementEvent(game, 'gambleSave', { streak: p.gambleStreak });
        rollGambleSafe(p);
        refreshHud();
        return false;
      }
      p.gambleStreak = 0;
    }
    const armor = helmetArmor(p);
    const raw = amount * (1 - armor);
    const damage = Math.max(1, Math.floor(raw) + (Math.random() < (raw - Math.floor(raw)) ? 1 : 0));
    p.hp = Math.max(0, p.hp - damage);
    if (gambleEligible) rollGambleSafe(p);
    recordAchievementEvent(game, 'playerHit', {cause});
    const nokiaLv = p.shoes === 'nokia3310' ? itemLevel(p, 'nokia3310') : 0;
    const baseInvuln = 0.72 + (nokiaLv >= 5 ? 0.25 : nokiaLv >= 2 ? 0.10 : 0);
    p.invuln = backfire ? 0.35 : baseInvuln;
    game.shake = Math.max(game.shake, 6);
    SFX.hurt();
    floatText(p.x, p.y - 16, '-' + damage, '#ff4757');
    particles(p.x, p.y, '#ff3d4e', 10, 95);
    refreshHud();
    if (p.hp === 0) {
      if (game.coop) {
        p.downed=true;
        p.reviveT=p.dashTime=p.vx=p.vy=p.poisonTimer=0;
        if (p.grabbedBy) p.grabbedBy.grabbing=false;
        p.grabbedBy=null;
        refreshHud();
        if (getLivingPlayers(game).length) {
          toast('PARTNER DOWN!', 'Stand beside P'+p.id+' for two seconds to revive.');
          return true;
        }
      }
      gameOver(source);
    }
    return true;
  }

  function pushHeartOrDiamond(f, x, y) {
    if (f.depth >= 5 && Math.random() < 1 / 3) {
      f.pickups.push({ kind: 'diamond', val: 200, x, y, vx: rand(-60, 60), vy: rand(-60, 60), bob: rand(0, 6) });
    } else if (!game.player.ultra) {
      f.pickups.push({ kind: 'heart', x, y, bob: 0 });
    }
  }

  function announceLuckyDrop(x, y) {
    floatText(x, y - 16, 'LUCKY!', '#ffe375');
    particles(x, y, '#ffe375', 5, 70);
  }

  function sprayGold(x,y,total){
    const count=8;
    for(let n=0;n<count;n++)game.curFloor.pickups.push({kind:n%3?'coin':'gem',val:Math.floor(total/count)+(n<total%count?1:0),x,y,vx:rand(-70,70),vy:rand(-70,70),bob:0});
  }
  function breakProp(prop, source = null, angle = null) {
    if (prop.hp <= 0) return;
    if(prop.sovereignChest&&game.curFloor.enemies.some(e=>e.sovereignGuard&&e.hp>0)) {
      if((prop.sealToastAt||0)<=game.time){prop.sealToastAt=game.time+1.6;floatText(prop.x,prop.y-18,'COURT SEALED','#ffe38a');}
      return;
    }
    if (prop.summoned) {
      const {x,y}=prop;prop.hp=0;SFX.smash();particles(x,y,'#c4925a',9,95);
      if(source==='mudmud'){
        const p=attacker || game.player,base=angle ?? Math.atan2(p.fy,p.fx);
        const shots=game.projectiles ||= [];
        for(let i=-1;i<=1;i++){const a=base+i*.22;shots.push({from:'player',ownerId:p.id||1,weaponId:'mudmud',kind:'splinter',x,y,launchOrigin:{x,y},
          vx:Math.cos(a)*340,vy:Math.sin(a)*340,hit:new Set(),dmg:2.5*(p.buff?.id==='berserk'?2:1),critical:false,pierce:1,bounces:0,color:'#d9a870',life:.34});}
        floatText(x,y-14,'SPLINTERS!','#f0d4a8');
      }
      return;
    }
    prop.hp = 0;
    SFX.smash();
    const f = game.curFloor;
    const { x, y } = prop;
    const chest = prop.type === 'chest';
    if(chest)recordAchievementEvent(game, 'chestOpen');
    particles(x, y, chest ? '#ffd452' : '#9c6234', 12, 95);
    if(prop.twitching){
      SFX.caskJolt();game.shake=Math.max(game.shake||0,5);
      if(Math.random()<.5){particles(x,y,'#ffd452',16,100);sprayGold(x,y,60+f.depth*20);
        f.pickups.push({kind:'vial',bonusId:MAGIC_BONUSES[randInt(0,MAGIC_BONUSES.length-1)].id,x,y,bob:0});
        spawnLootAt(f.pickups,x,y,f.depth,game.player,true,{prefixMult:2});floatText(x,y-18,'JACKPOT CASK!','#ffd452');
      }else{particles(x,y,'#ff5964',12,100);floatText(x,y-18,'IT BIT BACK!','#ff5964');
        const imp=makeEnemy('zombie',{x,y},f.depth);Object.assign(imp,{name:'Cask Imp',isCaskImp:true,isInitial:false,isFloorBoss:false,hp:Math.max(6,5+f.depth*2),maxHp:Math.max(6,5+f.depth*2),spd:112,hurtFlash:.15});f.enemies.push(imp);}
      return;
    }
    if(!chest&&prop.type==='barrel'&&(game.player.barrelRotCharges||0)>0){game.player.barrelRotCharges--;
      spawnLootAt(f.pickups,x,y,Math.max(1,f.depth),game.player);floatText(x,y-16,'ROT DOUBLE!','#c86bff');}
    if (f.depth>=11) {
      if(prop.sovereignChest) {
        if(canSpawnCrownJewel(game)) f.pickups.push({kind:'crownJewel',x,y,bob:0});
        for(let i=0;i<6;i++)f.pickups.push({kind:'diamond',sprite:'item_diamond',val:500,x,y,vx:rand(-60,60),vy:rand(-60,60),bob:rand(0,6)});
      } else {
        if(prop.crownJewelChance&&Math.random()<prop.crownJewelChance&&canSpawnCrownJewel(game)) f.pickups.push({kind:'crownJewel',x,y,bob:0});
        const dropped = spawnVaultLootAt(f.pickups,x,y,f.depth,game.player,chest?'chest':'barrel');
        if (dropped?.lucky) announceLuckyDrop(x, y);
        if(chest)for(let i=0;i<3;i++)f.pickups.push({kind:'coin',val:randInt(75,180),x,y,vx:rand(-50,50),vy:rand(-50,50),bob:0});
      }
      return;
    }
    if (chest) {
      if (prop.containsScroll && game.scrollQuest && !game.scrollQuest.found) {
        f.pickups.push({ kind: 'scroll', name: game.scrollQuest.itemName, x, y: y + 4, bob: 0 });
        floatText(x, y - 22, game.scrollQuest.itemName.toUpperCase() + '!', '#6be8ff');
      }
      floatText(x, y - 14, 'TREASURE!', '#ffd452');
      const dropped = spawnLootAt(f.pickups, x, y, Math.max(1, f.depth), game.player, true);
      if (dropped?.lucky) announceLuckyDrop(x, y);
      for (let i = 0; i < 4; i++) {
        f.pickups.push({ kind: 'coin', val: 10, x, y, vx: rand(-70, 70), vy: rand(-70, 70), bob: 0 });
      }
      return;
    }

    const roll = Math.random();
    const luck = playerLuck(game.player);
    if (roll < 0.55 - luck * 0.20) {
      const count = randInt(1, 3);
      for (let i = 0; i < count; i++) {
        f.pickups.push({ kind: 'coin', val: 5, x, y, vx: rand(-60, 60), vy: rand(-60, 60), bob: 0 });
      }
    } else if (roll < 0.72 - luck * 0.20) {
      pushHeartOrDiamond(f, x, y);
    } else if (roll < 0.85 - luck * 0.20) {
      f.pickups.push({ kind: 'vial', bonusId: MAGIC_BONUSES[randInt(0, MAGIC_BONUSES.length - 1)].id, x, y, bob: 0 });
    } else if (f.depth > 0) {
      const dropped = spawnLootAt(f.pickups, x, y, f.depth, game.player, true);
      if (roll < 0.85 || dropped?.lucky) announceLuckyDrop(x, y);
    }
  }

  function spawnNearEnemy(type, enemy, spread, mini = false) {
    const f = game.curFloor;
    if(f.depth>=11) {
      const pool=CROWN_VAULT_FLOORS[f.depth]?.pool.map(id=>id==='arbalist'?'crossbowman':id)||[];
      if(!pool.includes(type)||f.enemies.filter(e=>e.hp>0).length>=32)return;
      const room=f.rooms?.find(r=>enemy.x/TILE>=r.x&&enemy.x/TILE<r.x+r.w&&enemy.y/TILE>=r.y&&enemy.y/TILE<r.y+r.h);
      if(room&&f.enemies.filter(e=>e.hp>0&&e.x/TILE>=room.x&&e.x/TILE<room.x+room.w&&e.y/TILE>=room.y&&e.y/TILE<room.y+room.h).length>=8)return;
    }
    const candidate = { x: enemy.x + rand(-spread, spread), y: enemy.y + rand(-spread, spread) };
    const mob = makeEnemy(type, candidate, f.depth, false, mini);
    const position = findEnemyPlacement(f, mob, game.player, enemy, 5);
    if (position) f.enemies.push(Object.assign(mob, position));
  }

  function invaderLootSpot(floor, x, y) {
    const point = { x, y };
    return collidesWorld(floor, x, y, 4) ? nearestWalkablePoint(floor, point, 4) : point;
  }

  function enemySlain(enemy, cause = 'other', weaponId = null, p = game.player) {
    const f = game.curFloor;
    if(enemy.duelist) {
      yieldDuel(game,enemy);
      recordAchievementEvent(game,enemy.meridian?'meridianWon':enemy.rival?'ashWon':'vesperWon');
      particles(enemy.x,enemy.y,'#ffd77c',16,78);
      toast(enemy.name.toUpperCase()+' YIELDS','Walk over the glowing '+f.relic.item.name+' to claim it.');
      refreshHud();
      return;
    }
    const killGoldMult=weaponId&&['weapon','spectralCud','ghostraffeGulp'].includes(cause)?getWeaponStats(p,weaponId).greedyGold||1:1;
    recordAchievementEvent(game, 'enemyKill', {enemy, cause, weaponId});
    if(f.realmId==='vault'&&f.ambushActive&&!f.ambushCleared){
      let alive=false;for(let i=0;i<f.enemies.length;i++)if(f.enemies[i].isAmbushMob&&f.enemies[i].hp>0){alive=true;break;}
      if(!alive){f.ambushActive=false;f.ambushCleared=true;setPocketGate(f,f.gates[0],false);
        for(const rs of f.rhythmicSlits)rs.windup=0;SFX.victory();particles(180,132,'#ffd452',12,95);
        toast('AMBUSH BROKEN','The iron grates lift. Use the Brass Key on the gilded gate.');}
    }
    const captive = game.player2?.grabbedBy === enemy ? game.player2 : game.player;
    if (captive.grabbedBy === enemy) {
      recordAchievementEvent(game, 'bearhugEscape');
      captive.grabbedBy = null;
      enemy.grabbing = false;
      floatText(captive.x, captive.y - 18, 'FREED!', '#59ff88');
    }
    game.kills++;
    switch (game.party?.wild) {
      case 'soda':
        game.player.dashCd=game.player2.dashCd=0;
        floatText(enemy.x,enemy.y-20,'REFILL!', '#77ffff');
        break;
      case 'payout':
        f.pickups.push({kind:'gem',val:33,x:enemy.x,y:enemy.y,bob:0});
        particles(enemy.x,enemy.y,'#ffde47',9,100);
        break;
      case 'nova':
        for(let i=0;i<4;i++) partySpark(p, Math.PI/2*i+game.time,i,enemy);
        break;
    }
    if(enemy.isGoldRat||enemy.isCaskImp){
      const pos=invaderLootSpot(f,enemy.x,enemy.y);
      if(enemy.isGoldRat){particles(pos.x,pos.y,'#ffd452',18,120);SFX.victory();sprayGold(pos.x,pos.y,Math.round((120+f.depth*35)*killGoldMult));
        spawnLootAt(f.pickups,pos.x,pos.y,f.depth,p,true,{prefixMult:2});floatText(pos.x,pos.y-18,'GOLD RAT!','#ffd452');recordAchievementEvent(game,'goldRatSlain');
      }else{const wid=p.godforsaken?'katana':pickWeightedWeapon(f.depth);f.pickups.push({kind:'weapon',weaponId:wid,mod:p.godforsaken?null:rollWeaponMod(wid,0,100,0),x:pos.x,y:pos.y,bob:0});floatText(pos.x,pos.y-18,'TAINTED STEEL!','#c86bff');}
      checkClearance();refreshHud();return;
    }
    if (enemy.isInvader) {
      game.invasionDefeated = true;
      const position = invaderLootSpot(f, enemy.x, enemy.y);
      const total = Math.round((400 + f.depth * 60 + (enemy.stolenCoins || 0))*killGoldMult);
      const count = 12;
      for (let i = 0; i < count; i++) {
        const val = Math.floor(total / count) + (i < total % count ? 1 : 0);
        f.pickups.push({ kind: i % 3 ? 'coin' : 'gem', val, x: position.x, y: position.y,
          vx: rand(-90, 90), vy: rand(-90, 90), bob: rand(0, 6) });
      }
      const weaponSpot = invaderLootSpot(f, position.x - 10, position.y);
      f.pickups.push({ kind: 'weapon', weaponId: p.godforsaken?'katana':enemy.weaponId, ...weaponSpot, bob: 0 });
      if ((enemy.headgear || enemy.shoes) && Math.random() < 0.4) {
        const gearSpot = invaderLootSpot(f, position.x, position.y + 10);
        if (enemy.headgear && (!enemy.shoes || Math.random() < 0.5))
          f.pickups.push({ kind: 'gear', gearId: enemy.headgear, ...gearSpot, bob: 0 });
        else f.pickups.push({ kind: 'shoes', shoeId: enemy.shoes, ...gearSpot, bob: 0 });
      }
      const soulSpot = invaderLootSpot(f, position.x + 10, position.y);
      f.pickups.push({ kind: 'soul', soulName: enemy.invaderName, soulRank: enemy.invaderRank, ...soulSpot, bob: 0 });
      SFX.victory();
      particles(position.x, position.y, '#d92644', 20, 120);
      particles(position.x, position.y, '#ffd86b', 14, 100);
      game.shake = Math.max(game.shake || 0, 9);
      toast('DARK SPIRIT VANQUISHED!', 'Claim ' + enemy.invaderName + "'s gear and lingering Soul.");
      recordAchievementEvent(game, 'invaderSlain');
      checkClearance(); refreshHud(); return;
    }
    if(f.depth>=11) {
      const position=collidesWorld(f,enemy.x,enemy.y,4)?nearestWalkablePoint(f,enemy,4):enemy;
      const {x,y}=position,elite=enemy.isFloorBoss||enemy.sovereignGuard;
      if(Math.random()<(elite ? 0.25 : enemy.isInitial ? 0.05 : 0)&&canSpawnCrownJewel(game))f.pickups.push({kind:'crownJewel',x,y,bob:0});
      if(elite&&Math.random()<.35)f.pickups.push({kind:'diamond',sprite:'item_diamond',val:500,x,y,bob:0});
      spawnVaultLootAt(f.pickups,x,y,f.depth,p,'enemy');
      if(enemy.stolenCoins>0)f.pickups.push({kind:'coin',val:enemy.stolenCoins,x,y,bob:0});
      particles(x,y,'#ffe38a',12,100);checkClearance();refreshHud();return;
    }
    if (enemy.type === 'gravelord') {
      gravelordSlain(enemy);
      checkClearance(); refreshHud(); return;
    }
    if (GRAVELORD_MINIONS.has(enemy.type)) {
      particles(enemy.x, enemy.y, '#b8ffd0', 12, 95);
      checkClearance(); refreshHud(); return;
    }
    particles(enemy.x, enemy.y, enemy.type === 'sludge' ? '#52ff42' : '#d63349', 14, 110);

    if (enemy.type === 'sludge' && !enemy.isMini) {
      spawnNearEnemy('sludge', enemy, 8, true);
      spawnNearEnemy('sludge', enemy, 8, true);
      floatText(enemy.x, enemy.y - 16, 'SPLIT!', '#6eff54');
    }
    const position = collidesWorld(f, enemy.x, enemy.y, 4) ? nearestWalkablePoint(f, enemy) : enemy;
    const { x, y } = position;
    const multiplier = p.buff?.id === 'eclipse' ? 2 : 1;
    const total = Math.round((enemy.coins + enemy.stolenCoins) * multiplier * killGoldMult);
    const count = clamp(Math.ceil(total / 8), 2, 7);
    for (let i = 0; i < count; i++) {
      const val = Math.floor(total / count) + (i < total % count ? 1 : 0);
      f.pickups.push({ kind: val >= 18 ? 'gem' : 'coin', val, x, y, vx: rand(-75, 75), vy: rand(-75, 75), bob: rand(0, 6) });
    }

    if (enemy.stolenItem) {
      const st = enemy.stolenItem;
      let returnedDirect = false;
      if (st.kind === 'weapon') {
        if (p.godforsaken) f.pickups.push({kind:'weapon',weaponId:'katana',x,y,bob:0});
        else if (!p.weapons[1]) { p.weapons[1] = st.id; returnedDirect = true; }
        else f.pickups.push({ kind: 'weapon', weaponId: st.id, x, y, bob: 0 });
      } else if (st.kind === 'gear') {
        if (!p.headgear) { p.headgear = st.id; if (st.id === 'clover') for (const body of getLivingPlayers(game)) { rollGambleSafe(body); body.gambleStreak = 0; } syncMaxHp(p); returnedDirect = true; }
        else f.pickups.push({ kind: 'gear', gearId: st.id, x, y, bob: 0 });
      } else if (st.kind === 'shoes') {
        if (!p.shoes) { p.shoes = st.id; syncMaxHp(p); returnedDirect = true; }
        else f.pickups.push({ kind: 'shoes', shoeId: st.id, x, y, bob: 0 });
      }
      SFX.unlock();
      const label = tierName(st.name, itemLevel(p, st.id));
      floatText(x, y - 20, 'RECOVERED ' + label + '!', '#ffd84d');
      toast(returnedDirect ? 'RECOVERED: ' + label : 'DROPPED: ' + label,
        returnedDirect ? 'Snatched back from the thief!' : 'Pick it back up from the floor.');
    }

    if (enemy.isFloorBoss) {
      f.pickups.push({ kind: 'crown', x, y, bob: 0 });
      SFX.unlock();
      particles(x, y, '#ffd84d', 18, 120);
      floatText(x, y - 22, 'BOSS CROWN!', '#ffd84d');
      toast('STAGE BOSS SLAIN', 'Claim the fallen Boss Crown!');
    }

    const roll = Math.random();
    if (roll < 0.13) pushHeartOrDiamond(f, x, y);
    else if (roll < 0.21) f.pickups.push({ kind: 'vial', bonusId: MAGIC_BONUSES[randInt(0, MAGIC_BONUSES.length - 1)].id, x, y, bob: 0 });
    else {
      // Offset the same roll past the unchanged 13% heart / 8% vial windows.
      const dropRoll = roll - 0.21;
      const baseDrop = 0.06, equipDrop = baseDrop + playerLuck(p) * 0.32;
      if (dropRoll < equipDrop) {
        const dropped = spawnLootAt(f.pickups, x, y, f.depth, p, true);
        if (dropRoll >= baseDrop || dropped?.lucky) announceLuckyDrop(x, y);
      }
    }

    checkClearance();
    refreshHud();
  }

  function damageEnemy(enemy, amount, kx = 0, ky = 0, crit = false, burn = 0, isDot = false, playerAttack = true, cause = playerAttack ? 'weapon' : 'other', weaponId = activeWeapon(attacker || game.player).id, opts = null) {
    scaleEnemy(enemy,game.coop);
    if (enemy.hp <= 0) return false;
    if(kx&&typeof kx==='object'){opts=kx;kx=0;ky=0;playerAttack=false;cause=opts.fromTrap?'trap':'sunDart';weaponId=null;}
    if(enemy.duelist) {
      if(enemy.state==='salute' || enemy.state==='burst') return false;
      const body=opts?.owner || attacker || game.player;
      if(!isDot && (cause==='tung' || cause==='party' || ((attacker || opts?.owner) && dist(body.x,body.y,enemy.x,enemy.y)>64))) return false;
      if(!isDot) amount*=enemy.state==='open' ? 1.5 : .55;
    }
    if(enemy.isEnt){
      if((enemy.ironbark||0)>0){
        if(!opts?.fromSunDart){SFX.plateClick();particles(enemy.x,enemy.y,'#946239',5,50);floatText(enemy.x,enemy.y-18,'THUNK! 0','#d9cfa9');return false;}
        enemy.ironbark--;enemy.stunT=1.1;enemy.hurtFlash=.25;enemy.shieldUp=false;
        SFX.barkCrack();game.shake=Math.max(game.shake||0,5);particles(enemy.x,enemy.y,'#82eb78',10,100);
        floatText(enemy.x,enemy.y-20,enemy.ironbark?'CRACK! ('+enemy.ironbark+' LEFT)':'IRONBARK SHATTERED!',enemy.ironbark?'#ffd452':'#54ff9f');amount=4;
      }else if(!opts?.fromSunDart)amount*=2;
    }
    if (enemy.type === 'knight' && enemy.shieldUp) {
      if (!isDot) SFX.hit();
      floatText(enemy.x, enemy.y - 12, 'BLOCKED!', '#b0c8e8');
      particles(enemy.x, enemy.y, '#dce8ff', 6, 70);
      return false;
    }

    // Flat Jewel power is applied once at impact for every player attack, including vines and AOEs.
    const jewelBonus=playerAttack?Math.min(MAX_CROWN_JEWELS,game.player?.crownJewels||0):0;
    const soulBonus = playerAttack && game.invaderSoul ? 1.5 : 0;
    const spiceBonus=playerAttack?(((opts?.owner || attacker || game.player).grudgeTimer||0)>0?2:0)+(game.player.pourId==='rage'&&game.curFloor.depth===1?2:0):0;
    if(playerAttack&&game.player.pourId==='rage'&&game.curFloor.depth===1){kx*=2.2;ky*=2.2;}
    if (playerAttack && game.party) {
      const a=game.player, b=game.player2;
      const body=opts?.owner || attacker || a;
      const round=game.party;
      if (round.wild==='jack' && !isDot && ++round.hits%7===0) {
        amount+=17;
        floatText(enemy.x,enemy.y-20,'SEVEN!', '#ffd452');
      }
      if (round.wild==='relay' && !isDot) {
        if (round.lastHit && round.lastHit!==body) {
          amount+=5;
          floatText(enemy.x,enemy.y-20,'TAG!', '#ff8bdf');
        }
        round.lastHit=body;
      }
      if (round.wild==='yo') { kx*=-1; ky*=-1; }
      if (game.party.attack==='pinball') { kx*=3; ky*=3; }
      if (game.party.attack==='duet' && alive(a) && alive(b) && (a.x-b.x)**2+(a.y-b.y)**2<=72**2) amount+=3;
    }
    const damage = Math.max(1, Math.round((amount + jewelBonus + soulBonus + spiceBonus + (playerAttack&&game.player.hasSunlitDew?SUNLIT_DEW_PASSIVE.bonusAtk:0) + (playerAttack&&game.player.hasVaultRelic?VAULT_RELIC_PASSIVE.bonusAtk:0)) * 10) / 10);
    enemy.hp -= damage;
    if (!isDot) enemy.hurtFlash = opts?.fromSunDart && enemy.isEnt ? 0.25 : 0.14;
    if (burn > 0) { enemy.burnT = Math.max(enemy.burnT, burn); enemy.burnWeaponId = weaponId; }
    // Knockback respects the same walls as movement.
    const knock = 1 - (enemy.knockResist || 0);
    if (!enemy.grabbing) moveWithCollision(game.curFloor, enemy, kx * 0.06 * knock, ky * 0.06 * knock, enemy.type === 'gravelord' ? enemyRadius(enemy) : enemy.size * 0.35, !FLYING_ENEMIES.has(enemy.type));
    if (!isDot) SFX.hit();
    if (!isDot) game.hitStop = Math.max(game.hitStop, crit ? 0.038 : 0.018);
    floatText(enemy.x + rand(-5, 5), enemy.y - 12, String(Math.ceil(damage)) + (crit ? '!' : ''), crit ? '#ffe14d' : '#ffffff', crit && game.player.godforsaken);
    particles(enemy.x, enemy.y, enemy.type === 'sludge' ? '#6eff54' : '#ff4d5a', isDot ? 2 : (crit ? 10 : 6), 85);
    if (enemy.hp <= 0) enemySlain(enemy, cause, weaponId, opts?.owner || attacker || game.player);
    return true;
  }

  function dash(direction,p=game.player) {
    if(p.downed)return;
    if (game.mode !== 'play' || game.paused || p.dashCd > 0 || dashRestricted(p)) return;
    const dirX = isMovementInverted(p) ? -direction.x : direction.x;
    const dirY = isMovementInverted(p) ? -direction.y : direction.y;
    const hasInput = Math.hypot(dirX, dirY) > 0.08;
    const angle = hasInput ? Math.atan2(dirY, dirX) : Math.atan2(p.fy, p.fx);
    p.fx = Math.cos(angle);
    p.fy = Math.sin(angle);
    const j = jordanStats(p);
    const jordanMult = j ? j.dashMult : 1.0;
    if (p.dashHits) p.dashHits.clear(); else p.dashHits = new Set();
    p.dashKills = 0;
    p.dashCd = dashCooldown(p) * (game.party?.trick==='dash' ? .5 : 1);
    if (game.party?.wild==='bass' || game.party?.wild==='snow') partyPulse(p,game.party.wild);
    if (game.party?.trick==='burst') {
      for (let i=0;i<8;i++) partySpark(p,angle+i*Math.PI/4,i);
    }
    if(game.trainingRelics?.length) {
      for(const relic of game.trainingRelics) p.dashCd*=relic.recovery??1;
    }
    p.dashCooldownDuration = p.dashCd;
    p.dashTime = 0.17 * jordanMult;
    p.invuln = Math.max(p.invuln, 0.24 * jordanMult);
    let spd = dashSpeed(p);
    if(game.trainingRelics?.length) for(const relic of game.trainingRelics) spd*=relic.dash??1;
    p.dashVx = p.fx * spd;
    p.dashVy = p.fy * spd;
    SFX.dash();
    particles(p.x, p.y, '#8ce8ff', 8, 70);
  }

  function smashPropsAlong(x1, y1, x2, y2) {
    const f = game.curFloor;
    const props = f.props;
    if (!props) return;
    for (let i = 0; i < props.length; i++) {
      const prop = props[i];
      if (prop.hp > 0 && pointToSegment(prop.x, prop.y, x1, y1, x2, y2) <= 13.5 &&
          hasLineOfSight(f, x1, y1, prop.x, prop.y)) breakProp(prop);
    }
  }

  function dashStrike(prevX, prevY,p=game.player) {
    const f = game.curFloor;
    if (game.mode !== 'play' || game.paused || p.shoes !== 'jordans' || p.dashTime <= 0) return;
    const j = jordanStats(p), dx = p.x-prevX, dy = p.y-prevY;
    let chance = 0.08 + j.crit + cloverCritBonus(p) + vaultCritBonus(p);
    if (p.headgear === 'hood') { const l=itemLevel(p,'hood'); chance += l>=6 ? 0.15 : l>=4 ? 0.10 : 0; }
    if (p.headgear === 'hat') { const l=itemLevel(p,'hat'); chance += l>=6 ? 0.22 : l>=5 ? 0.15 : 0.08; }
    if (p.buff?.id === 'luck') chance += 0.12;
    const mult = p.buff?.id === 'berserk' ? 2 : 1;
    const hits = p.dashHits ||= new Set();
    // Kills may append summoned foes; only inspect those present at this sweep.
    const count=f.enemies.length;
    for (let i=0; i<count; i++) {
      const e=f.enemies[i];
      if (e.hp<=0 || hits.has(e) || bodyHitTime(e,prevX,prevY,dx,dy,5)===Infinity ||
          !hasLineOfSight(f,prevX,prevY,e.x,e.y)) continue;
      hits.add(e);
      if (j.breaksShield && e.shieldUp) {
        e.shieldUp=false;e.stateT=2.3;floatText(e.x,e.y-18,'GUARD BROKEN','#ff5964');
      }
      const crit=Math.random()<chance;
      damageEnemy(e,j.dmg*mult*(crit?1.65:1),p.fx*190,p.fy*190,crit,0,false,true,'jordans',null);
      if (e.hp<=0) { p.dashKills=(p.dashKills||0)+1; if(p.dashKills===2)recordAchievementEvent(game,'jordanDouble'); }
      particles(e.x,e.y,'#ff4757',6,95);
    }
  }

  function aimAngle(range, allowProjectiles = false, phasing = false) {
    const p = attacker || game.player;
    const f = game.curFloor;
    const facing = Math.atan2(p.fy, p.fx);
    let bestScore = Infinity;
    let angle = facing;
    for (const e of f.enemies) {
      if (e.hp <= 0) continue;
      const distance = dist(p.x, p.y, e.x, e.y);
      if (distance > range || (!phasing && !hasLineOfSight(f, p.x, p.y, e.x, e.y))) continue;
      const direction = angleTo(p, e);
      const error = Math.abs(angleDiff(direction, facing));
      const score = distance + error * 34;
      if (score < bestScore) {
        bestScore = score;
        angle = direction;
      }
    }
    if (bestScore !== Infinity) return angle;
    if (allowProjectiles) {
      let bestShot = null;
      let bestShotDist = phasing ? range : 66;
      for (const shot of (game.projectiles || [])) {
        if (shot.from !== 'enemy') continue;
        const d = dist(p.x, p.y, shot.x, shot.y);
        if (d < bestShotDist && (phasing || hasLineOfSight(f, p.x, p.y, shot.x, shot.y))) {
          bestShotDist = d;
          bestShot = shot;
        }
      }
      if (bestShot) return angleTo(p, bestShot);
    }
    const prop = (f.props || []).find(e => e.hp > 0 && dist(p.x, p.y, e.x, e.y) < (phasing ? range : 50) && (phasing || hasLineOfSight(f, p.x, p.y, e.x, e.y)));
    return prop ? angleTo(p, prop) : facing;
  }

  function releaseMoonWaves(p,w,angle,multiplier,landed) {
    // Count swings once, regardless of how many enemies the arc catches.
    p.waveCuts=(p.waveCuts||0)+1;
    if (landed && w.stormBlades) p.blossomCuts=(p.blossomCuts||0)+1;
    const storm=landed && w.stormBlades && p.blossomCuts>=3;
    if (!storm && p.waveCuts<w.waveInterval) return;
    p.waveCuts=0;
    const count=storm?w.stormBlades:w.moonWaves;
    for(let i=0;i<count;i++) {
      const offset=storm ? i*2*Math.PI/count : count===2 ? i*(p.waveSide ? .34 : -.34) : (i-(count-1)/2)*.34;
      firePlayerShot(angle+offset,315,{
        kind:'moonBlade', precision:count===1, breaksShield:w.breaksShield,
        dmg:w.dmg*multiplier*w.wavePower, critical:false, pierce:w.wavePierce,
        bounces:w.waveBounce?1:0, slow:w.frostWaves ? .8 : 0, color:w.color, life:.54
      });
    }
    if(count===2) p.waveSide=!p.waveSide;
    if(storm) {
      p.blossomCuts=0;
      p.stormAt=game.time;
      particles(p.x,p.y,'#ffb2cd',count,100);
      floatText(p.x,p.y-22,'百花繚乱','#ffe281');
    }
  }

  function meleeAttack(w, angle, critChance, multiplier, jackpot = false) {
    const p = attacker || game.player;
    const f = game.curFloor;
    SFX[w.sound || w.id]();
    if (w.dashStep && !p.grabbedBy) moveWithCollision(f, p, p.fx * w.dashStep, p.fy * w.dashStep, 6.2, true);
    let landed=false;
    if (w.heatPerSwing) p.heat = Math.min(100, p.heat + w.heatPerSwing);
    const slash = { ownerId:p.id||1, x: p.x, y: p.y, angle, arc: w.arc, range: w.range, color: w.color, weaponId: w.id, life: w.id === 'ghostraffe' ? 0.22 : 0.14, maxLife: w.id === 'ghostraffe' ? 0.22 : 0.14 };
    game.slashes?.push(slash);
    slash.swallowed=false;slash.cudFired=false;
    const tipX = p.x + Math.cos(angle) * w.range;
    const tipY = p.y + Math.sin(angle) * w.range;

    if(w.snackPhase && (p.ghostCud||0)>0){
      p.ghostCud--;slash.cudFired=true;SFX.cudSpit();
      const x=p.x+Math.cos(angle)*14,y=p.y+Math.sin(angle)*14;
      (game.projectiles ||= []).push({from:'player',ownerId:p.id||1,weaponId:'ghostraffe',kind:'spectralCud',phasing:true,x,y,launchOrigin:{x:p.x,y:p.y},
        vx:Math.cos(angle)*330,vy:Math.sin(angle)*330,hit:new Set(),dmg:(w.cudDmg||6)*multiplier*(jackpot?2:1),critical:jackpot,pierce:2,bounces:0,color:'#54ff9f',life:.85});
      particles(x,y,'#54ff9f',7,70);
    }

    let cutCount = 0;
    let cracked = false;
    let lastCutX = p.x, lastCutY = p.y;
    for (let i = (game.projectiles || []).length - 1; i >= 0; i--) {
      const shot = game.projectiles[i];
      if (shot.from !== 'enemy') continue;
      let inRange = false;
      if (w.phasing) {
        inRange = pointToSegment(shot.x, shot.y, p.x, p.y, tipX, tipY) <= 15;
      } else {
        const d = dist(p.x, p.y, shot.x, shot.y);
        if (d <= w.range + 10 && hasLineOfSight(f, p.x, p.y, shot.x, shot.y)) {
          inRange = d < 16 || Math.abs(angleDiff(angleTo(p, shot), angle)) <= w.arc * 0.65;
        }
      }
      if (!inRange) continue;
      lastCutX = shot.x;
      lastCutY = shot.y;
      shot.hp = (shot.hp || 1) - 1;
      if (shot.hp <= 0) {
        particles(shot.x, shot.y, '#fff0a8', 7, 95);
        particles(shot.x, shot.y, shot.color, 5, 75);
        game.projectiles.splice(i, 1);
        cutCount++;
        if(w.snackPhase){slash.swallowed=true;p.ghostCud=Math.min(w.maxCud||1,(p.ghostCud||0)+1);}
      } else {
        shot.hitFlash = 0.14;
        shot.x += Math.cos(angle) * 14;
        shot.y += Math.sin(angle) * 14;
        particles(shot.x, shot.y, '#e2a8ff', 5, 75);
        SFX.parry();
        game.hitStop = Math.max(game.hitStop, 0.016);
        floatText(shot.x, shot.y - 12, 'CRACK! (' + shot.hp + ')', '#e2a8ff');
        cracked = true;
      }
    }
    if (cutCount > 0) {
      SFX.parry();
      game.hitStop = Math.max(game.hitStop, 0.02);
      floatText(lastCutX, lastCutY - 12, p.godforsaken ? '斬！' : w.snackPhase ? 'GULPED SHOT!' : cutCount > 1 ? 'CUT x' + cutCount + '!' : 'CUT!', w.snackPhase ? '#9cf5b2' : '#fff0a8');
    } else if (cracked) {
      game.shake = Math.max(game.shake, 2.5);
    }

    for (const e of [...f.enemies]) {
      if (e.hp <= 0) continue;
      if (w.phasing) {
        if (bodyHitTime(e, p.x, p.y, tipX - p.x, tipY - p.y, 8) === Infinity) continue;
      } else {
        if (!swingHitsBody(e, p, angle, w.arc, w.range) || !hasLineOfSight(f, p.x, p.y, e.x, e.y)) continue;
      }
      const inTip = w.snackPhase && dist(e.x,e.y,tipX,tipY)<=(w.tipRadius||17)+e.size*.45;
      if(w.swallowWhole && inTip && !e.isFloorBoss && !e.isGravelord && !e.sovereignGuard && e.type!=='lich' && (e.hp<=10 || e.hp<=e.maxHp*.20)){
        // A whole-body gulp bypasses a regular Knight's raised guard.
        e.shieldUp=false;
        damageEnemy(e,e.hp+1,p.fx*60,p.fy*60,true,0,false,true,'ghostraffeGulp','ghostraffe');
        slash.swallowed=true;slash.tipChomp=true;SFX.gulp();floatText(e.x,e.y-18,'GULP!','#9cf5b2');particles(e.x,e.y,'#54ff9f',10,85);
        p.ghostGulps=(p.ghostGulps||0)+1;
        if(p.ghostGulps%4===0&&!p.ultra&&p.hp<p.maxHp){p.hp=Math.min(p.maxHp,p.hp+1);floatText(p.x,p.y-18,'BURP +1 HP','#59ff88');refreshHud();}
        recordAchievementEvent(game,'ghostGulp');continue;
      }
      const critical = jackpot || inTip || Math.random() < critChance;
      const tipMult = jackpot ? 2 : inTip ? 1.6 : critical ? 1.65 : 1;
      const knockMult = inTip ? 1.35 : 1;
      if(inTip){slash.tipChomp=true;e.slowT=Math.max(e.slowT||0,.35);floatText(e.x,e.y-18,'CHOMP!','#9cf5b2');}
      const fireWeakness = w.id === 'flame' && e.type === 'mummy' ? 1.8 : 1;
      if (w.breaksShield && e.shieldUp) {
        e.shieldUp = false;
        e.stateT = 2.3;
        floatText(e.x, e.y - 18, p.godforsaken?'鎧砕き':'GUARD BROKEN', w.color);
      }
      const dealt = damageEnemy(e, w.dmg * multiplier * tipMult * fireWeakness, p.fx * w.knock * knockMult, p.fy * w.knock * knockMult, critical, w.burn);
      if (dealt) landed=true;
      if (dealt && w.id==='mudmud') p.sahurCd=Math.max(0,(p.sahurCd||0)-.6);
      if (dealt && w.lifesteal && p.hp < p.maxHp) {
        p.hp = Math.min(p.maxHp, p.hp + w.lifesteal);
        floatText(p.x, p.y - 16, '+' + w.lifesteal + ' HP', '#ff4778');
        particles(p.x, p.y, '#e63956', 5, 55);
        refreshHud();
      }
      if (dealt && w.mudSlow && e.hp > 0 && (e.mudSlowT || 0) <= 0) {
        e.mudSlowT = w.mudSlow;
        e.mudSlowFactor = w.mudSlowFactor || 0.5;
        floatText(e.x, e.y - 18, 'MUD SLOW!', '#a8764c');
        particles(e.x, e.y, '#8c5a32', 8, 60);
      }
    }

    if (w.moonWaves) releaseMoonWaves(p,w,angle,multiplier,landed);
    if(w.snackPhase){
      const pickups=f.pickups;let first=null;
      if(pickups)for(let i=0;i<pickups.length;i++){
        const item=pickups[i];
        if(!item.yoinked&&canGhostYoink(p,item)&&pointToSegment(item.x,item.y,p.x,p.y,tipX,tipY)<=18){
          item.yoinked=true;particles(item.x,item.y,'#9cf5b2',2,20);if(!first)first=item;
        }
      }
      if(first)floatText(first.x,first.y-12,'YOINK!','#9cf5b2');
    }

    if (w.freeze) {
      const impactX = p.x + p.fx * 18;
      const impactY = p.y + p.fy * 18;
      freezeFloorArea(f, impactX, impactY, w.iceRadius || 12, w.iceDuration || 16, p);
      game.iceBursts?.push({ x: impactX, y: impactY, r: w.iceRadius || 50, life: 0.28, maxLife: 0.28 });
      particles(impactX, impactY, '#9edff5', 14, 110);
      for (const e of f.enemies) {
        if (e.hp > 0 && dist(p.x, p.y, e.x, e.y) <= (w.freezeRange || 56) + e.size * 0.5 &&
            hasLineOfSight(f, p.x, p.y, e.x, e.y)) {
          if (e.duelist || e.type === 'lich') {
            floatText(e.x, e.y - 18, 'FROST IMMUNE', '#7ef2ff');
          } else {
            e.freezeT = Math.max(e.freezeT || 0, w.freeze);
            e.burnT = 0;
            if (e.ai !== 'thief' || e.state !== 'flee') e.state = 'chase';
            floatText(e.x, e.y - 18, 'FROZEN!', '#7ef2ff');
          }
        }
      }
    }

    for (const prop of (f.props || [])) {
      if (prop.hp <= 0) continue;
      if (w.phasing) {
        if (pointToSegment(prop.x, prop.y, p.x, p.y, tipX, tipY) <= 16) breakProp(prop, w.id, angle);
      } else if (dist(p.x + p.fx * 18, p.y + p.fy * 18, prop.x, prop.y) < 24 &&
          hasLineOfSight(f, p.x, p.y, prop.x, prop.y)) breakProp(prop, w.id, angle);
    }
    if (w.id==='mudmud' && (p.sahurCd||0)<=0) {spawnTung();p.sahurCd=f.depth===0?2.5:sahurStats(p).cd;p.sahurCdDuration=p.sahurCd;}
    if (w.id !== 'flame' || p.heat < 100) return;

    p.heat = 0;
    p.atkCd = 0.55;
    SFX.overheat();
    game.shake = Math.max(game.shake, 7);
    particles(p.x, p.y, '#ff6a1a', 26, 140);
    floatText(p.x, p.y - 22, 'OVERHEAT BACKFIRE!', '#ff5924');
    damagePlayer(1, 'flameOverheat', true, 'selfFire');
    if (game.mode === 'play') nova(58, (5 + (w.novaBonus || 0)) * multiplier, 3, false, 60);
  }

  function nova(radius, damage, knock, critical, burn = 0) {
    const p = attacker || game.player;
    const f = game.curFloor;
    for (const e of [...f.enemies]) {
      if (e.hp > 0 && dist(p.x, p.y, e.x, e.y) < radius && hasLineOfSight(f, p.x, p.y, e.x, e.y)) {
        damageEnemy(e, damage, (e.x - p.x) * knock, (e.y - p.y) * knock, critical, burn);
      }
    }
  }

  function partyPulse(p,mode) {
    const f=game.curFloor, ice=mode==='snow', radius=mode==='halo'?52:76;
    particles(p.x,p.y,ice?'#78faff':'#ff73cf',10,130);
    for(let i=f.enemies.length-1;i>=0;i--) {
      const e=f.enemies[i], dx=e.x-p.x, dy=e.y-p.y;
      if(e.hp<=0 || dx*dx+dy*dy>radius*radius || !hasLineOfSight(f,p.x,p.y,e.x,e.y)) continue;
      if(ice) e.freezeT=Math.max(e.freezeT||0,1.35);
      else damageEnemy(e,mode==='halo'?3:5,dx*5,dy*5,false,0,false,true,'party',null,{owner:p});
    }
  }

  function partySpark(p,angle,index,origin=p) {
    if(game.projectiles.length>=80) return;
    firePlayerShot(angle,225,{
      kind:'confetti', cat:game.party.wild==='cats', dmg:2, critical:false, pierce:1, bounces:game.party.wild==='cats'?2:0,
      color:index%2 ? '#ff72c8' : '#58ffe2', life:.48
    },p,origin);
  }

  function firePlayerShot(angle, speed, props, p=attacker || game.player, origin=p) {
    if(game.party?.wild==='boing') {
      props.originalBounces=props.bounces||0;
      props.bounces=props.originalBounces+2;
    }
    const vx = Math.cos(angle), vy = Math.sin(angle);
    const muzzleX = origin.x + 10 * vx, muzzleY = origin.y + 10 * vy;
    const clear = hasLineOfSight(game.curFloor, origin.x, origin.y, muzzleX, muzzleY);
    game.projectiles?.push({
      from: 'player', ownerId:p.id||1, weaponId: activeWeapon(p).id, x: clear ? muzzleX : origin.x, y: clear ? muzzleY : origin.y,
      launchOrigin: {x: origin.x, y: origin.y},
      vx: vx * speed, vy: vy * speed, hit: new Set(), ...props
    });
  }

  function shootLaser(w, critical, multiplier, jackpot = false) {
    const p = attacker || game.player;
    const f = game.curFloor;
    SFX.laser();
    game.shake = Math.max(game.shake, 4);
    p.instability = Math.min(100, p.instability + w.instabilityPerShot);
    let x = p.x, y = p.y;
    for (let d = 2; d <= w.range; d += 2) {
      const nextX = p.x + p.fx * d, nextY = p.y + p.fy * d;
      if (isPointSolid(f, nextX, nextY)) break;
      x = nextX;
      y = nextY;
    }
    game.beams?.push({ x1: p.x, y1: p.y, x2: x, y2: y, life: 0.17, maxLife: 0.17, color: w.color });
    particles(x, y, '#48f5ff', 10, 100);

    for (const e of [...f.enemies]) {
      if (e.hp > 0 && bodyHitTime(e, p.x, p.y, x - p.x, y - p.y, 3) !== Infinity &&
          hasLineOfSight(f, p.x, p.y, e.x, e.y)) {
        damageEnemy(e, w.dmg * multiplier * (jackpot ? 2 : critical ? 1.5 : 1), p.fx * 110, p.fy * 110, critical);
      }
    }
    for (const prop of (f.props || [])) {
      if (prop.hp > 0 && pointToSegment(prop.x, prop.y, p.x, p.y, x, y) <= 14 &&
          hasLineOfSight(f, p.x, p.y, prop.x, prop.y)) breakProp(prop);
    }

    if (p.instability < 100) return;
    p.instability = 0;
    p.stun = 0.55;
    SFX.overheat();
    game.shake = 10;
    particles(p.x, p.y, '#40f5ff', 32, 175);
    particles(p.x, p.y, '#ff47d7', 16, 130);
    floatText(p.x, p.y - 24, 'PLASMA BACKFIRE!', '#48f5ff');
    damagePlayer(2, 'laserBackfire', true);
    if (game.mode === 'play') nova(84, 14 * multiplier, 4, true);
  }

  const VINE_CHAIN_MULT = [1.0, 0.80, 0.68, 0.58, 0.50];

  function findVineTarget(fromPt, maxRange, exclude = null) {
    const f = game.curFloor;
    const p = attacker || game.player;
    const maxTiles = Math.ceil(maxRange / TILE) + 1;
    const nav = getNavigation(f, p);
    const px = fromPt.x - p.x, py = fromPt.y - p.y;
    const fromPlayer = px * px + py * py < 144;
    const maxDistanceSq = (maxRange + 14) * (maxRange + 14);

    let bestEnemy = null;
    let bestCost = Infinity;
    let bestPath = null;

    for (const e of f.enemies) {
      if (e.hp <= 0 || e === exclude) continue;
      const dx = fromPt.x - e.x, dy = fromPt.y - e.y;
      const straight = dx * dx + dy * dy;
      if (straight > maxDistanceSq) continue;
      if (hasLineOfSight(f, fromPt.x, fromPt.y, e.x, e.y, 2)) {
        if (straight < bestCost) {
          bestCost = straight;
          bestEnemy = e;
          bestPath = [{ x: e.x, y: e.y }];
        }
        continue;
      }
      if (fromPlayer) {
        const eIdx = tileIndex(f, e);
        const steps = nav.cost[eIdx];
        if (steps >= 0 && steps * TILE <= maxRange + 14) {
          const score = (steps * TILE) ** 2;
          if (score < bestCost) {
            const path = [];
            let cur = eIdx;
            while (cur !== nav.start && cur >= 0) {
              path.push(tilePoint(f, cur));
              cur = nav.prev[cur];
            }
            path.reverse();
            if (path.length) path[path.length - 1] = { x: e.x, y: e.y };
            else path.push({ x: e.x, y: e.y });
            bestCost = score;
            bestEnemy = e;
            bestPath = path;
          }
        }
      } else {
        const path = findVinePath(f, fromPt, e, maxTiles);
        if (path && path.length * TILE <= maxRange + 14 && (path.length * TILE) ** 2 < bestCost) {
          bestCost = (path.length * TILE) ** 2;
          bestEnemy = e;
          bestPath = path;
        }
      }
    }
    if (bestEnemy) return { kind: 'enemy', target: bestEnemy, path: bestPath };

    // Fallback: snake to a nearby breakable barrel/chest
    for (const prop of (f.props || [])) {
      if (prop.hp <= 0) continue;
      const dx = fromPt.x - prop.x, dy = fromPt.y - prop.y;
      if (dx * dx + dy * dy > Math.min(maxRange, 88) ** 2) continue;
      const path = findVinePath(f, fromPt, prop, Math.ceil(Math.min(maxRange, 88) / TILE));
      if (path) return { kind: 'prop', target: prop, path };
    }
    return null;
  }

  function launchGrassVine(w, critChance, multiplier, jackpot = false) {
    const p = attacker || game.player;
    const f = game.curFloor;
    if (!game.vines) return;
    const maxVines = itemLevel(p, 'grass') >= 6 ? 4 : 3;
    while (game.vines.length >= maxVines) {
      const retracting = game.vines.findIndex(v => v.phase === 'retract');
      game.vines.splice(retracting >= 0 ? retracting : 0, 1);
    }

    const extraCrit = Math.max(0, critChance - (w.crit || 0.22));
    const hitsTotal = rollGrassHits(w, extraCrit);
    const critical = jackpot || hitsTotal >= 2;
    const found = findVineTarget(p, w.range);
    let waypoints;
    let target = null;
    let targetKind = 'none';

    if (found) {
      target = found.target;
      targetKind = found.kind;
      waypoints = found.path;
      const first = waypoints[0];
      const ang = Math.atan2(first.y - p.y, first.x - p.x);
      p.fx = Math.cos(ang);
      p.fy = Math.sin(ang);
    } else {
      // Blind lash forward along facing direction, stopping before a wall
      let tx = p.x, ty = p.y;
      const lashLen = Math.min(w.range, 68);
      for (let d = 6; d <= lashLen; d += 6) {
        const nx = p.x + p.fx * d, ny = p.y + p.fy * d;
        if (isPointSolid(f, nx, ny)) break;
        tx = nx;
        ty = ny;
      }
      waypoints = [{ x: tx, y: ty }];
    }

    SFX.grassWhip();
    particles(p.x + p.fx * 8, p.y + p.fy * 8, '#5ee663', 5, 65);
    game.vines.push({ownerId:p.id||1,
      tipX: p.x + p.fx * 8,
      tipY: p.y + p.fy * 8,
      points: [{ x: p.x, y: p.y }, { x: p.x + p.fx * 8, y: p.y + p.fy * 8 }],
      waypoints,
      target,
      targetKind,
      phase: 'extend',
      coilT: 0,
      hitsLeft: hitsTotal,
      hitsDone: 0,
      dmg: w.dmg * multiplier * (jackpot ? 2 : 1),
      knock: w.knock,
      critical,
      speed: w.vineSpeed || 504,
      maxRange: w.range,
      life: 2.2
    });
  }

  function recordVinePoint(v) {
    const last = v.points[v.points.length - 1];
    const dx = v.tipX - last.x, dy = v.tipY - last.y;
    if (dx * dx + dy * dy < 49) return;
    v.points.push({ x: v.tipX, y: v.tipY });
    // Preserve the player's anchor and discard the oldest intermediate point.
    if (v.points.length > 28) v.points.splice(1, 1);
  }

  function updateVines(dt) {
    if (!game.vines?.length) return;
    const f = game.curFloor;

    for (let i = game.vines.length - 1; i >= 0; i--) {
      const v = game.vines[i], p=owner(v);
      v.life -= dt;
      if (v.life <= 0) {
        game.vines.splice(i, 1);
        continue;
      }
      v.points[0] = { x: p.x, y: p.y };

      if (v.phase === 'coil') {
        v.coilT -= dt;
        if (v.target && v.target.hp > 0) {
          const away = Math.atan2(v.tipY - v.target.y, v.tipX - v.target.x);
          const nextX = v.tipX + Math.cos(away) * 140 * dt;
          const nextY = v.tipY + Math.sin(away) * 140 * dt;
          if (hasLineOfSight(f, v.tipX, v.tipY, nextX, nextY, 2)) {
            v.tipX = nextX;
            v.tipY = nextY;
          }
          if (v.points.length > 2) v.points[v.points.length - 1] = { x: v.tipX, y: v.tipY };
        }
        if (v.coilT <= 0) {
          if (v.target && v.target.hp > 0) {
            const nextPath = findVinePath(f, { x: v.tipX, y: v.tipY }, v.target, Math.ceil(v.maxRange / TILE) + 1);
            if (nextPath) {
              v.waypoints = nextPath;
              v.phase = 'extend';
              SFX.grassWhip();
            } else {
              v.phase = 'retract';
            }
          } else {
            const retarget = findVineTarget({ x: v.tipX, y: v.tipY }, Math.max(76, v.maxRange * 0.75));
            if (retarget && retarget.kind === 'enemy') {
              v.target = retarget.target;
              v.targetKind = 'enemy';
              v.waypoints = retarget.path;
              v.phase = 'extend';
              SFX.grassWhip();
            } else {
              v.phase = 'retract';
            }
          }
        }
        continue;
      }

      if (v.phase === 'extend') {
        // Cut any enemy projectiles touched by the living grass tip
        for (let j = (game.projectiles || []).length - 1; j >= 0; j--) {
          const shot = game.projectiles[j];
          if (shot.from !== 'enemy') continue;
          const sx = v.tipX - shot.x, sy = v.tipY - shot.y;
          if (sx * sx + sy * sy > 225) continue;
          shot.hp = (shot.hp || 1) - 1;
          if (shot.hp <= 0) {
            particles(shot.x, shot.y, '#b9ff78', 4, 85);
            game.projectiles.splice(j, 1);
            SFX.parry();
            floatText(shot.x, shot.y - 12, 'CUT!', '#b9ff78');
          } else {
            shot.hitFlash = 0.14;
            particles(shot.x, shot.y, '#e2a8ff', 3, 65);
            SFX.parry();
            floatText(shot.x, shot.y - 12, 'CRACK! (' + shot.hp + ')', '#e2a8ff');
          }
        }

        if (v.targetKind === 'enemy' && v.target && v.target.hp > 0) {
          if (hasLineOfSight(f, v.tipX, v.tipY, v.target.x, v.target.y, 2)) {
            v.waypoints = [{ x: v.target.x, y: v.target.y }];
          } else if (v.waypoints.length) {
            const lastFrom = v.waypoints.length > 1 ? v.waypoints[v.waypoints.length - 2] : { x: v.tipX, y: v.tipY };
            if (hasLineOfSight(f, lastFrom.x, lastFrom.y, v.target.x, v.target.y, 2)) {
              v.waypoints[v.waypoints.length - 1] = { x: v.target.x, y: v.target.y };
            } else {
              const nextPath = findVinePath(f, { x: v.tipX, y: v.tipY }, v.target, Math.ceil(v.maxRange / TILE) + 1);
              if (!nextPath) {
                v.phase = 'retract';
                continue;
              }
              v.waypoints = nextPath;
            }
          }
        }

        const wp = v.waypoints[0];
        if (!wp) {
          v.phase = 'retract';
          continue;
        }

        const dx = wp.x - v.tipX, dy = wp.y - v.tipY;
        const distanceSq = dx * dx + dy * dy;
        const step = v.speed * dt;

        if (distanceSq <= (step + 4) ** 2) {
          v.tipX = wp.x;
          v.tipY = wp.y;
          v.waypoints.shift();
          recordVinePoint(v);

          if (v.waypoints.length === 0) {
            if (v.targetKind === 'enemy' && v.target && v.target.hp > 0) {
              const ang = Math.atan2(v.target.y - p.y, v.target.x - p.x);
              const hitDmg = v.dmg * VINE_CHAIN_MULT[Math.min(v.hitsDone, VINE_CHAIN_MULT.length - 1)];
              damageEnemy(v.target, hitDmg, Math.cos(ang) * v.knock, Math.sin(ang) * v.knock, v.critical, 0, false, true, 'weapon', 'grass', {owner:p});
              particles(v.tipX, v.tipY, '#5ee663', 5, 85);
              v.hitsDone++;
              if(v.hitsDone===5)recordAchievementEvent(game, 'pentaPierce');
              v.hitsLeft--;

              if (v.hitsDone === 2) floatText(v.tipX, v.tipY - 18, 'DOUBLE PIERCE!', '#b9ff78');
              else if (v.hitsDone === 3) floatText(v.tipX, v.tipY - 18, 'TRIPLE PIERCE!', '#ffd84d');
              else if (v.hitsDone === 4) floatText(v.tipX, v.tipY - 18, 'QUAD PIERCE!', '#ff9c52');
              else if (v.hitsDone >= 5) floatText(v.tipX, v.tipY - 18, 'PENTA PIERCE!', '#ffffff');

              if (v.hitsLeft > 0) {
                if (v.target.hp > 0) {
                  v.phase = 'coil';
                  v.coilT = 0.04;
                } else {
                  const next = findVineTarget({ x: v.tipX, y: v.tipY }, Math.max(82, v.maxRange * 0.8), v.target);
                  if (next && next.kind === 'enemy') {
                    v.target = next.target;
                    v.targetKind = 'enemy';
                    v.waypoints = next.path;
                    SFX.grassWhip();
                  } else {
                    v.phase = 'retract';
                  }
                }
              } else {
                v.phase = 'retract';
              }
            } else if (v.targetKind === 'prop' && v.target && v.target.hp > 0) {
              breakProp(v.target);
              v.phase = 'retract';
            } else {
              v.phase = 'retract';
            }
          }
        } else {
          const d = Math.sqrt(distanceSq);
          v.tipX += (dx / d) * step;
          v.tipY += (dy / d) * step;
          recordVinePoint(v);
        }
      } else {
        // Retract phase: zip smoothly back along the vine trail into the player's hand
        let remaining = v.speed * 1.95 * dt;
        while (remaining > 0 && v.points.length > 1) {
          const prevPt = v.points[v.points.length - 1];
          const d = dist(v.tipX, v.tipY, prevPt.x, prevPt.y);
          if (d <= remaining) {
            v.tipX = prevPt.x;
            v.tipY = prevPt.y;
            v.points.pop();
            remaining -= d;
          } else {
            const ang = Math.atan2(prevPt.y - v.tipY, prevPt.x - v.tipX);
            v.tipX += Math.cos(ang) * remaining;
            v.tipY += Math.sin(ang) * remaining;
            remaining = 0;
          }
        }
        if (v.points.length <= 1) {
          const dx = v.tipX - p.x, dy = v.tipY - p.y;
          if (dx * dx + dy * dy <= 144) {
            game.vines.splice(i, 1);
          } else {
            const ang = Math.atan2(p.y - v.tipY, p.x - v.tipX);
            v.tipX += Math.cos(ang) * v.speed * 2.0 * dt;
            v.tipY += Math.sin(ang) * v.speed * 2.0 * dt;
          }
        }
      }
    }
  }

  function performAttack() {
    const p = attacker || game.player;
    if (game.mode !== 'play' || game.paused || attackBlocked(game, p)) return;
    const w = activeWeapon(p);
    game.arrival = null;

    let speed = p.buff?.id === 'fast' ? 0.58 : 1;
    if (p.headgear === 'hat') {
      const hl = itemLevel(p, 'hat');
      if (hl >= 6) speed *= 0.85;
      else if (hl >= 5) speed *= 0.90;
    }
    const multiplier = p.buff?.id === 'berserk' ? 2 : 1;
    const jackpot = (p.gambleCritTimer || 0) > 0;
    if (jackpot) { p.gambleCritTimer = 0; floatText(p.x, p.y - 24, 'JACKPOT CRIT!', '#ffe375'); }
    let chance = (w.crit || 0.08) + cloverCritBonus(p) + vaultCritBonus(p);
    if (p.headgear === 'hat') {
      const hl = itemLevel(p, 'hat');
      chance += hl >= 6 ? 0.22 : hl >= 5 ? 0.15 : 0.08;
    }
    if (p.headgear === 'hood') {
      const hl = itemLevel(p, 'hood');
      if (hl >= 6) chance += 0.15;
      else if (hl >= 4) chance += 0.10;
    }
    const j = jordanStats(p);
    if (j?.crit) chance += j.crit;
    if (p.buff?.id === 'luck') chance += 0.12;
    p.weaponUses ??= {};
    p.weaponUses[w.id] = (p.weaponUses[w.id] || 0) + 1;
    if(game.trainingRelics?.length) for(const relic of game.trainingRelics) speed*=relic.attack??1;
    p.atkCd = w.cooldown * speed * (game.party?.attack==='rapid' ? .60 : 1);
    p.swingAnim = 0.16;

    const aimRange = w.type === 'melee' ? Math.max(76, w.range + 28) : 220;
    const angle = aimAngle(aimRange, w.type === 'melee', !!w.phasing);
    if (game.party?.wild==='cats' || (game.party?.wild==='boing' && w.type==='melee')) partySpark(p,angle,0);
    if (game.party?.wild==='mirror') {
      const other=p===game.player ? game.player2 : game.player;
      if(alive(other)) partySpark(other,angle,1);
    }
    if (game.party?.attack==='fan') {
      partySpark(p,angle-.28,0);
      partySpark(p,angle+.28,1);
    }
    p.fx = Math.cos(angle);
    p.fy = Math.sin(angle);
    if (w.mod==='violent' && !p.grabbedBy) {moveWithCollision(game.curFloor,p,-Math.cos(angle)*w.recoil*.06,-Math.sin(angle)*w.recoil*.06,6.2,true);game.shake=Math.max(game.shake||0,3);}
    if (w.vine) {
      launchGrassVine(w, chance, multiplier, jackpot);
      return;
    }
    if (w.type === 'melee') {
      meleeAttack(w, angle, chance, multiplier, jackpot);
      return;
    }

    const critical = jackpot || Math.random() < chance;
    const damage = w.dmg * multiplier * (jackpot ? 2 : critical ? 1.6 : 1);
    if (w.type === 'ranged') {
      SFX[w.sound]();
      const shots = w.shots || 1;
      for (let shot = 0; shot < shots; shot++) {
        const spread = (shot - (shots - 1) / 2) * (w.spread || 0);
        firePlayerShot(angle + spread, w.speed, {
          kind: w.projectile, dmg: damage, critical, pierce: w.pierce,
          bounces: w.bounces, slow: w.slow, color: w.color, life: 1.4 * (w.mod==='rabid'?.85:1)
        });
      }
    } else if (w.id === 'colt') {
      p.coltAmmo--;
      SFX.colt();
      game.shake = Math.max(game.shake, 3.2);
      firePlayerShot(angle + rand(-0.06, 0.06), w.speed, { kind: 'bullet', dmg: damage, critical, pierce: w.pierce || 1, bounces: 0, color: '#ffe073', life: 0.9 * (w.mod==='rabid'?.85:1) });
      if (w.mod!=='violent' && !p.grabbedBy) moveWithCollision(game.curFloor, p, -p.fx * w.recoil, -p.fy * w.recoil, 6.2, true);
      particles(p.x + p.fx * 12, p.y + p.fy * 12, w.color, 7, 90);
      if (Math.random() < (w.sparkChance || 0.25)) {
        firePlayerShot(angle + rand(-1.3, 1.3), 280, { kind: 'spark', dmg: 2.5 * multiplier * (jackpot ? 2 : 1), critical: jackpot, pierce: 1, bounces: 2, color: '#ff9640', life: 0.65 });
      }
      if (p.coltAmmo === 0) {
        p.reloadTimer = w.reloadTime;
        p.reloadDuration = p.reloadTimer;
        SFX.reload();
        floatText(p.x, p.y - 16, 'RELOAD!', w.color);
      }
    } else if (w.id === 'laser') {
      shootLaser(w, critical, multiplier, jackpot);
    }
  }

  function enemyShot(enemy, angle, speed, kind, color, life = 2.6, hp = 1) {
    game.projectiles?.push({
      from: 'enemy', kind, ownerName: enemy.name,
      x: enemy.x, y: enemy.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      dmg: enemy.dmg, color, life, rot: 0, hp, maxHp: hp, hitFlash: 0
    });
  }

  function dropMine(enemy) {
    if (!game.mines) return;
    if (game.mines.length >= 14) game.mines.shift();
    game.mines.push({ x: enemy.x, y: enemy.y, r: 12, blastR: 44, armT: 0.75, life: 28, kind: 'mine', ownerName: enemy.name });
    SFX.mineDrop();
    particles(enemy.x, enemy.y, '#ffd84d', 4, 45);
  }

  function detonateMine(index) {
    if (!game.mines || index < 0 || index >= game.mines.length) return;
    const f = game.curFloor;
    const [mine] = game.mines.splice(index, 1);
    game.explosions?.push({ x: mine.x, y: mine.y, r: mine.blastR * 1.15, life: 0.4, maxLife: 0.4 });
    game.shake = Math.max(game.shake, 6.5);
    particles(mine.x, mine.y, '#ff6b2b', 18, 150);
    particles(mine.x, mine.y, '#ffe169', 10, 110);
    SFX.hexBlast();
    blastCarpentry(mine.x,mine.y,mine.blastR,4);
    for (const p of getLivingPlayers(game)) if (p.buff?.id !== 'phase' && dist(p.x, p.y, mine.x, mine.y) < mine.blastR &&
        hasLineOfSight(f, mine.x, mine.y, p.x, p.y)) {
      damagePlayer(3, mine, false, 'mine',p);
      if (game.mode !== 'play') return;
    }
    for (const e of [...f.enemies]) {
      if (e.hp <= 0) continue;
      const ed = dist(e.x, e.y, mine.x, mine.y);
      if (ed < mine.blastR + e.size * 0.4 && hasLineOfSight(f, mine.x, mine.y, e.x, e.y)) {
        const ang = Math.atan2(e.y - mine.y, e.x - mine.x);
        damageEnemy(e, 10, Math.cos(ang) * 190, Math.sin(ang) * 190, true, 0, false, false, 'mine');
      }
    }
    // Chain-detonate nearby armed mines.
    for (let j = game.mines.length - 1; j >= 0; j--) {
      const other = game.mines[j];
      if (other && other.armT <= 0 && dist(other.x, other.y, mine.x, mine.y) < mine.blastR + 6) {
        detonateMine(j);
        if (game.mode !== 'play') return;
        j = Math.min(j, game.mines.length);
      }
    }
  }

  function updateMines(dt) {
    if (!game.mines?.length) return;
    const f = game.curFloor;
    for (let i = game.mines.length - 1; i >= 0; i--) {
      const mine = game.mines[i];
      if (!mine) continue;
      mine.life -= dt;
      if (mine.life <= 0) {
        game.mines.splice(i, 1);
        continue;
      }
      if (mine.armT > 0) {
        mine.armT = Math.max(0, mine.armT - dt);
        continue;
      }
      let triggered = false;
      for (let j=0;j<(game.coop?2:1);j++) {
        const p=j?game.player2:game.player;
        if (!p.downed && p.buff?.id !== 'phase' && dist(p.x,p.y,mine.x,mine.y)<mine.r+3) triggered=true;
      }
      if (!triggered) {
        for (const e of f.enemies) {
          if (e.hp <= 0 || FLYING_ENEMIES.has(e.type)) continue;
          if (dist(e.x, e.y, mine.x, mine.y) < mine.r + e.size * 0.42) {
            triggered = true;
            break;
          }
        }
      }
      if(!triggered && game.tungs)for(let j=0;j<game.tungs.length;j++){const t=game.tungs[j];if(t.hp>0&&t.life>0&&dist(t.x,t.y,mine.x,mine.y)<mine.r+3){triggered=true;break;}}
      if (triggered) {
        detonateMine(i);
        if (game.mode !== 'play') return;
        i = Math.min(i, game.mines.length);
      }
    }
  }

  const GRAVELORD_MINIONS = new Set(['glArbalist', 'glSludge', 'glTickDrone']);

  function findGravelordSpawn(origin, radius, minRadius = 56, maxRadius = 104) {
    const f = game.curFloor;
    const valid = pt => {
      const d2 = (pt.x - origin.x) ** 2 + (pt.y - origin.y) ** 2;
      return d2 >= minRadius ** 2 && d2 <= maxRadius ** 2 && !overlapsSpawnBox(pt, game.player, radius) &&
        isWalkableTile(f, Math.floor(pt.x / TILE), Math.floor(pt.y / TILE)) &&
        !collidesWorld(f, pt.x, pt.y, radius) && hasLineOfSight(f, origin.x, origin.y, pt.x, pt.y) &&
        !(f.props || []).some(pr => pr.hp > 0 && (pr.x - pt.x) ** 2 + (pr.y - pt.y) ** 2 < 20 ** 2) &&
        !(f.enemies || []).some(e => e.hp > 0 && e !== origin && (e.x - pt.x) ** 2 + (e.y - pt.y) ** 2 < 20 ** 2);
    };
    for (let i = 0; i < 16; i++) {
      const angle = rand(0, Math.PI * 2), r = rand(minRadius, maxRadius);
      const pt = { x: origin.x + Math.cos(angle) * r, y: origin.y + Math.sin(angle) * r };
      if (valid(pt)) return pt;
    }
    for (let y = Math.max(0, Math.floor((origin.y - maxRadius) / TILE)); y < Math.min(f.h, Math.ceil((origin.y + maxRadius) / TILE)); y++) {
      for (let x = Math.max(0, Math.floor((origin.x - maxRadius) / TILE)); x < Math.min(f.w, Math.ceil((origin.x + maxRadius) / TILE)); x++) {
        const pt = { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
        if (valid(pt)) return pt;
      }
    }
    return null;
  }

  function summonGravelordMinion(boss, type) {
    const f = game.curFloor;
    if ((f.enemies || []).filter(e => e.hp > 0 && GRAVELORD_MINIONS.has(e.type)).length >= 8) return;
    const minion = makeEnemy(type, boss, f.depth);
    const pt = findGravelordSpawn(boss, Math.max(9, enemyRadius(minion))) ??
      findEnemyPlacement(f, minion, game.player, boss, 5);
    if (!pt) return;
    f.enemies.push(Object.assign(minion, pt));
    particles(pt.x, pt.y, '#b8ffd0', 9, 75);
    floatText(pt.x, pt.y - 16, 'BONE-CURSED!', '#b8ffd0');
  }

  function gravelordSlain(enemy) {
    const f = game.curFloor;
    game.gravelordDefeated = true;
    enemy.laser = null;
    for (const minion of (f.enemies || [])) {
      if (minion.hp > 0 && GRAVELORD_MINIONS.has(minion.type)) {
        minion.hp = 0;
        particles(minion.x, minion.y, '#b8ffd0', 8, 90);
        particles(minion.x, minion.y, '#e6ebd8', 6, 70);
      }
    }
    for (const tile of (f.blightTiles || [])) {
      if (!tile.permanent) tile.life = Math.min(tile.life, 0.5);
    }
    game.shake = Math.max(game.shake || 0, 15);
    game.explosions?.push({ x: enemy.x, y: enemy.y, r: 110, life: 0.7, maxLife: 0.7, color: '#b8ffd0' });
    particles(enemy.x, enemy.y, '#b8ffd0', 32, 180);
    particles(enemy.x, enemy.y, '#5fd4f5', 24, 150);
    SFX.victory();
    floatText(enemy.x, enemy.y - 40, 'GRAVELORD VANQUISHED!', '#b8ffd0');
    toast('GRAVELORD VANQUISHED!', 'The ossuary spills its stolen fortune.');
    const diamonds = randInt(12, 13), rewards = [];
    for (let i = 0; i < diamonds; i++) rewards.push({ kind: 'diamond', sprite: 'item_diamond', val: 500 });
    for (let i = 0; i < 14; i++) rewards.push({ kind: 'coin', val: diamonds === 13 ? randInt(50,57) : randInt(58,71) });
    // Alternate diamonds and coins through the whole fountain, rather than dumping a single pile.
    const ordered = [];
    while (rewards.length) { ordered.push(rewards.shift()); if (rewards.length) ordered.push(rewards.pop()); }
    (f.treasureFountains ||= []).push({ x: enemy.x, y: enemy.y, timer: 0, duration: 1.4, emitted: 0, rewards: ordered });
  }

  function updateGravelord(dt) {
    if (game.paused || game.mode !== 'play') return;
    const f = game.curFloor;
    if (!f) return;
    const shrine = f.gravelordShrine;
    if (shrine?.state === 'awakening') {
      const previous = shrine.animT;
      shrine.animT += dt;
      // Fixed-rate tiny sparks keep the awakening light on the particle budget.
      if (Math.floor(previous * 12) !== Math.floor(shrine.animT * 12)) {
        const angle = shrine.animT * 9, radius = shrine.animT < 0.8 ? 24 * (1 - shrine.animT / 0.8) : 14;
        const before = game.particles?.length || 0;
        particles(shrine.x + Math.cos(angle) * radius, shrine.y + Math.sin(angle) * radius, '#b8ffd0', 2, 22);
        for (let i = before; i < (game.particles?.length || 0); i++) {
          const spark = game.particles[i];
          if (shrine.animT < 0.8) {
            spark.vx = (shrine.x - spark.x) * 2.5;
            spark.vy = (shrine.y - spark.y) * 2.5;
          } else spark.vy = -Math.abs(spark.vy) - 16;
        }
      }
      if (shrine.animT >= 0.8) game.shake = Math.max(game.shake || 0, Math.min(7, (shrine.animT - 0.8) * 7));
      if (shrine.animT >= 1.8) {
        const boss = makeEnemy('gravelord', shrine, f.depth);
        const position = findEnemyPlacement(f, boss, game.player);
        if (!position) return;
        Object.assign(boss, position);
        shrine.state = 'done';
        recordAchievementEvent(game, 'gravelordAwaken');
        boss.state = 'chase';
        f.enemies.push(boss);
        stampBlightCluster(f, Math.floor(boss.x / TILE), Math.floor(boss.y / TILE), randInt(4, 6));
        summonGravelordMinion(boss, 'glArbalist');
        summonGravelordMinion(boss, 'glSludge');
        summonGravelordMinion(boss, 'glTickDrone');
        game.shake = Math.max(game.shake || 0, 15);
        game.explosions?.push({ x: boss.x, y: boss.y, r: 95, life: 0.4, maxLife: 0.4, color: '#b8ffd0' });
        particles(boss.x, boss.y, '#b8ffd0', 26, 160);
        SFX.gravelordRoar();
        floatText(boss.x, boss.y - 40, 'THE GRAVELORD AWAKENS!', '#b8ffd0');
        toast('THE GRAVELORD AWAKENS!', 'An ancient hunger stirs beneath the bones.');
      }
    }
    const fountains = f.treasureFountains || [];
    for (let i = fountains.length - 1; i >= 0; i--) {
      const fountain = fountains[i];
      fountain.timer += dt;
      const due = Math.min(fountain.rewards.length, Math.floor(fountain.timer / fountain.duration * fountain.rewards.length + 1e-8));
      while (fountain.emitted < due) {
        const reward = fountain.rewards[fountain.emitted++];
        const angle = rand(0, Math.PI * 2), radius = rand(8, 45);
        const proposed = { x: fountain.x + Math.cos(angle) * radius, y: fountain.y + Math.sin(angle) * radius };
        const pt = collidesWorld(f, proposed.x, proposed.y, 4) ? nearestWalkablePoint(f, proposed, 4) : proposed;
        if (!pt || collidesWorld(f, pt.x, pt.y, 4)) continue;
        f.pickups.push({ ...reward, x: pt.x, y: pt.y, vx: Math.cos(angle) * 65, vy: Math.sin(angle) * 65,
          bob: rand(0,6), arcT: 0, arcDuration: 0.5, arcHeight: rand(18,34) });
      }
      if (fountain.emitted === fountain.rewards.length) fountains.splice(i, 1);
    }
  }

  function updateBlightTiles(dt) {
    const f = game.curFloor, p = game.player;
    if (game.paused || game.mode !== 'play' || !f || !p) return;
    const tiles = f.blightTiles || [];
    for (let i = tiles.length - 1; i >= 0; i--) {
      const tile = tiles[i];
      if (!tile.permanent) tile.life -= dt;
      if (tile.life <= 0 || !isWalkableTile(f, tile.tx, tile.ty)) {
        f.blightLookup?.delete(tile.ty * f.w + tile.tx);
        tiles.splice(i, 1);
      }
    }
    if (tiles.length || p.poisonGroundT || game.player2?.poisonGroundT) {
      if (!p.downed) applyBlight(f,p,dt);
      if (alive(game.player2)) applyBlight(f,game.player2,dt);
    }
  }

  function applyBlight(f,p,dt) {
    const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
    const tile = isWalkableTile(f, tx, ty) && f.blightLookup?.get(ty * f.w + tx);
    if (!tile || p.buff?.id === 'phase' || p.shoes === 'hazmat') { p.poisonGroundT = 0; return; }
    p.poisonGroundT = (p.poisonGroundT || 0) - dt;
    if (p.poisonGroundT <= 0) {
      p.poisonGroundT = 0.85;
      if (damagePlayer(1, tile.permanent ? 'blight' : 'cursedGround', false, 'blight',p)) {
        floatText(p.x, p.y - 22, 'BLIGHT!', '#6be08e');
        particles(p.x, p.y, '#6be08e', 4, 45);
      }
    }
  }

  function updateGravelordLaser(e, dt, distance) {
    const f = game.curFloor, p = findAggroTarget(e);
    const cooldown = e.hp < e.maxHp * 0.5 ? 3.6 : 4.8;
    if (!e.laser) {
      e.laserCd = (e.laserCd ?? 3.2) - dt;
      if (e.laserCd > 0 || distance > 380) return;
      e.laser = { phase: 'telegraph', t: 0.75, maxT: 0.75,
        angle: Math.atan2(p.y - e.y, p.x - e.x), endX: e.x, endY: e.y, hitCd: 0 };
      SFX.gravelordCharge();
    } else {
      const laser = e.laser;
      if (laser.phase === 'telegraph' && laser.t > 0.40) {
        const trackingDt = Math.min(dt, laser.t - 0.40);
        const aim = Math.atan2(p.y - (e.y - 6), p.x - e.x);
        laser.angle += angleDiff(aim, laser.angle) * Math.min(1, trackingDt * 3);
      }
      laser.t -= dt;
    }
    const laser = e.laser;
    // Use the visible mouth/nozzle for ray, damage and rendering alike.
    const originY = e.y - 6;
    const end = raycastBeam(f, e.x, originY, laser.angle, 360);
    laser.endX = end.endX; laser.endY = end.endY;
    if (laser.phase === 'telegraph') {
      if (laser.t <= 0) {
        laser.phase = 'fire'; laser.t = laser.maxT = 0.50; laser.hitCd = 0;
        SFX.gravelordBeam();
        game.shake = Math.max(game.shake || 0, 3.5);
      }
      return;
    }
    laser.hitCd -= dt;
    if(laser.hitCd<=0){
      const bodies=game.coop?2:1, tungs=game.tungs,count=bodies+(tungs?.length||0);
      let hit=false;
      for(let i=0;i<count;i++){
        const victim=i===0?game.player:i<bodies?game.player2:tungs[i-bodies];
        if(victim.hp<=0||(i>0&&victim.life<=0)||victim.buff?.id==='phase')continue;
        if(pointToSegmentSq(victim.x,victim.y,e.x,originY,laser.endX,laser.endY) <= (9+6.2)**2 &&
           hasLineOfSight(f,e.x,originY,victim.x,victim.y)){
          hit=true;if(damageTarget(victim,i>=bodies,2,'gravelordBeam'))floatText(victim.x,victim.y-22,'VENOM BEAM!','#b8ffd0');
        }
      }
      if(hit)laser.hitCd=.35;
    }
    if (!laser.blightStamped && laser.t <= 0.25) {
      laser.blightStamped = true;
      stampBlightCluster(f, Math.floor(laser.endX / TILE), Math.floor(laser.endY / TILE), randInt(1, 2));
    }
    if (laser.t <= 0) {
      e.laser = null;
      e.laserCd = cooldown;
    }
  }

  function damageTung(t, amount) {
    if (t.hp<=0) return;
    t.hp=Math.max(0,t.hp-amount);t.hurtFlash=0.14;SFX.hit();
    particles(t.x,t.y,'#c47239',4,60);floatText(t.x,t.y-14,'-'+Math.ceil(amount),'#f0d4a8');
  }

  // Return the entity itself to avoid creating an aggro result object per enemy.
  // No navigation is requested for a visible Tung, including fleeing species.
  function findAggroTarget(e) {
    const tungs=game.tungs;
    let best=getNearestLivingPlayer(game,e.x,e.y), bestSq=190*190;
    if (e.grabbing) {
      if (game.player.grabbedBy===e) return game.player;
      if (game.player2?.grabbedBy===e) return game.player2;
    }
    if (!tungs) return best;
    for (let i=0;i<tungs.length;i++) {
      const t=tungs[i], sq=(t.x-e.x)**2+(t.y-e.y)**2;
      if(t.hp>0 && t.life>0 && sq<=bestSq && hasLineOfSight(game.curFloor,e.x,e.y,t.x,t.y)) {best=t;bestSq=sq;}
    }
    return best;
  }

  function damageTarget(target, isTung, amount, source) {
    if(isTung){if(target.hp<=0||target.hurtFlash>0)return false;damageTung(target,amount);return true;}
    return damagePlayer(amount,source,target);
  }

  function spawnTung() {
    const f=game.curFloor,p=attacker || game.player,st=sahurStats(p),tungs=game.tungs ||= [];
    const inTavern=f.depth===0,cap=inTavern?1:st.maxTungs;
    for(let i=tungs.length-1;i>=0;i--)if(tungs[i].hp<=0||tungs[i].life<=0)tungs.splice(i,1);
    // Cull the oldest summon belonging to THIS wielder only.
    const ownerId=p.id||1;
    let owned=0;
    for (const t of tungs) if ((t.ownerId||1)===ownerId) owned++;
    while (owned-->=cap) {
      const index=tungs.findIndex(t=>(t.ownerId||1)===ownerId);
      const old=tungs.splice(index,1)[0];
      particles(old.x,old.y,'#c47239',7,70);
    }
    let x=p.x+p.fx*20,y=p.y+p.fy*20;
    if(collidesWorld(f,x,y,6)||collidesProps(f,x,y,6)||!hasLineOfSight(f,p.x,p.y,x,y)){x=p.x;y=p.y;}
    tungs.push({ownerId,x,y,vx:0,vy:0,hp:st.hp,maxHp:st.hp,spd:st.spd,life:inTavern?2.5:st.life,maxLife:inTavern?2.5:st.life,
      crateCd:inTavern?Infinity:rand(.9,st.crateCd),crateBaseCd:st.crateCd,canPlaceCrates:!inTavern,swingsBat:!inTavern&&st.swingsBat,
      batCd:.5,bonkAnim:0,hurtFlash:0,roamAngle:rand(0,Math.PI*2),roamT:rand(.35,.9),walkAnim:0,facing:p.fx<0?-1:1});
    SFX.tungSummon();particles(x,y,'#c47239',9,70);floatText(x,y-18,'TUNG!','#f0d4a8');
    if(tungs.length>=3)recordAchievementEvent(game,'tungSwarm');
  }

  function plantSahurCrate(t) {
    const f=game.curFloor,props=f.props ||= [];
    const x=t.x-Math.cos(t.roamAngle)*16,y=t.y-Math.sin(t.roamAngle)*16;
    const p=getNearestLivingPlayer(game,x,y);
    if(!isWalkableTile(f,Math.floor(x/TILE),Math.floor(y/TILE))||collidesWorld(f,x,y,7)||
       (x-p.x)**2+(y-p.y)**2<18*18)return;
    for(let i=0;i<props.length;i++)if(props[i].hp>0&&(props[i].x-x)**2+(props[i].y-y)**2<16*16)return;
    const shrine=f.gravelordShrine,stairs=f.crownStairs;
    if((shrine&&(shrine.x-x)**2+(shrine.y-y)**2<24*24)||(stairs&&(stairs.x-x)**2+(stairs.y-y)**2<24*24))return;
    let count=0,old=null,reuse=null;
    for(let i=0;i<props.length;i++){
      const pr=props[i];if(!pr.summoned)continue;
      if(pr.hp>0){count++;if(!old || (pr.sahurOrder||0)<(old.sahurOrder||0))old=pr;}else if(!reuse)reuse=pr;
    }
    if(count>=10){old.hp=0;particles(old.x,old.y,'#b88252',3,35);reuse=old;}
    // Recycle dead entries too: a long brawl cannot grow floor.props indefinitely.
    const order=f.sahurCrateSerial=(f.sahurCrateSerial||0)+1;
    if(reuse){reuse.sahurOrder=order;reuse.x=x;reuse.y=y;reuse.hp=1;reuse.life=10;reuse.type='sahurCrate';}
    else props.push({type:'sahurCrate',x,y,hp:1,summoned:true,life:10,sahurOrder:order});
    particles(x,y,'#b88252',3,30);
  }

  function updateTungs(dt) {
    if(game.paused||game.mode!=='play')return;
    const f=game.curFloor,tungs=game.tungs,props=f?.props;
    if(!f)return;
    if(props)for(let i=0;i<props.length;i++){
      const pr=props[i];if(pr.summoned&&pr.hp>0&&(pr.life-=dt)<=0){pr.hp=0;particles(pr.x,pr.y,'#b88252',3,35);}
    }
    if(!tungs)return;
    for(let i=tungs.length-1;i>=0;i--){
      const t=tungs[i];t.life-=dt;t.hurtFlash=Math.max(0,t.hurtFlash-dt);t.bonkAnim=Math.max(0,t.bonkAnim-dt);t.batCd-=dt;t.roamT-=dt;
      if(t.hp<=0||t.life<=0){particles(t.x,t.y,'#c47239',10,65);tungs.splice(i,1);continue;}
      if(t.roamT<=0){t.roamAngle=rand(0,Math.PI*2);t.roamT=rand(.45,1.15);}
      const dx=Math.cos(t.roamAngle)*t.spd*dt,dy=Math.sin(t.roamAngle)*t.spd*dt;
      if(moveWithCollision(f,t,dx,dy,6.2,true))t.roamAngle+=Math.PI*.75+rand(-.4,.4);
      t.walkAnim+=dt*t.spd/12;if(Math.abs(dx)>.01)t.facing=dx<0?-1:1;
      if(t.canPlaceCrates&&(t.crateCd-=dt)<=0){t.crateCd=rand(t.crateBaseCd*.85,t.crateBaseCd*1.15);plantSahurCrate(t);}
      if(t.swingsBat&&t.batCd<=0){
        let best=null,bestSq=34*34;
        for(let j=0;j<f.enemies.length;j++){const e=f.enemies[j],sq=(e.x-t.x)**2+(e.y-t.y)**2;
          if(e.hp>0&&sq<=bestSq&&hasLineOfSight(f,t.x,t.y,e.x,e.y)){best=e;bestSq=sq;}}
        if(best){const a=Math.atan2(best.y-t.y,best.x-t.x);t.batCd=.95;t.bonkAnim=.22;t.facing=best.x>=t.x?1:-1;SFX.tungBonk();
          game.slashes?.push({x:t.x,y:t.y,angle:a,arc:1.6,range:28,color:'#d9a870',life:.12,maxLife:.12});
          damageEnemy(best,4,Math.cos(a)*155,Math.sin(a)*155,false,0,false,false,'tung','mudmud');floatText(t.x,t.y-18,'TUNG!','#ffe6a8');}
      }
    }
  }

  function blastCarpentry(x,y,r,damage) {
    const f=game.curFloor,tungs=game.tungs,props=f.props;
    if(tungs)for(let i=0;i<tungs.length;i++){const t=tungs[i];if(t.hp>0&&(t.x-x)**2+(t.y-y)**2<r*r&&hasLineOfSight(f,x,y,t.x,t.y))damageTung(t,damage);}
    if(props)for(let i=0;i<props.length;i++){const pr=props[i];if(pr.summoned&&pr.hp>0&&(pr.x-x)**2+(pr.y-y)**2<r*r&&hasLineOfSight(f,x,y,pr.x,pr.y))breakProp(pr,'enemy');}
  }

  function hitCarpentryShot(shot,origin,dx,dy,wallTime) {
    const f=game.curFloor,tungs=game.tungs,props=f.props;
    const len=dx*dx+dy*dy;let best=null,isCrate=false,bestTime=Math.min(1,wallTime);
    if(tungs)for(let i=0;i<tungs.length;i++){
      const t=tungs[i];if(t.hp<=0||t.life<=0)continue;
      const time=len?clamp(((t.x-origin.x)*dx+(t.y-origin.y)*dy)/len,0,1):0;
      if(time<=bestTime&&pointToSegment(t.x,t.y,origin.x,origin.y,origin.x+dx,origin.y+dy)<10&&hasLineOfSight(f,origin.x,origin.y,t.x,t.y)) {best=t;isCrate=false;bestTime=time;}
    }
    if(props)for(let i=0;i<props.length;i++){
      const pr=props[i];if(!pr.summoned||pr.hp<=0)continue;
      const time=len?clamp(((pr.x-origin.x)*dx+(pr.y-origin.y)*dy)/len,0,1):0;
      if(time<=bestTime&&pointToSegment(pr.x,pr.y,origin.x,origin.y,origin.x+dx,origin.y+dy)<10&&hasLineOfSight(f,origin.x,origin.y,pr.x,pr.y)){best=pr;isCrate=true;bestTime=time;}
    }
    if(!best)return false;
    if(isCrate)breakProp(best,'enemy');else damageTung(best,shot.dmg);
    particles(best.x,best.y,shot.color,4,55);return true;
  }

  function updateInvasion(dt) {
    if (game.paused || game.mode !== 'play' || game.invasionTriggered) return;
    const f = game.curFloor, trig = f?.invasionTrigger, p = game.player;
    if (!trig || trig.triggered || !p || f.depth < 1 || f.depth > FINAL_DEPTH || protectedOnArrival()) return;
    const room = trig.room, tx = p.x / TILE, ty = p.y / TILE;
    if (!(tx >= room.x && tx < room.x + room.w && ty >= room.y && ty < room.y + room.h) &&
        dist(p.x, p.y, trig.x, trig.y) > 68) return;
    const mode = p.ultra ? 'ultra' : 'normal';
    const profile = pickInvaderProfile(mode, game.playerName || '', game.invaderProfileOverride ? [game.invaderProfileOverride] : null);
    const inv = makeEnemy('invader', trig, f.depth);
    const d = f.depth;
    inv.hp = inv.maxHp = Math.round(18 + d * 6.5);
    inv.dmg = d >= 7 ? 3 : d >= 3 ? 2 : 1;
    inv.spd = 78 + Math.min(28, d * 2.5) + (profile.shoes === 'rollers' ? 18 : profile.shoes === 'jordans' ? 10 : 0) + (profile.hat === 'hood' ? 8 : 0);
    Object.assign(inv, { isInvader: true, invaderName: profile.name, invaderRank: profile.rank || null,
      name: 'Dark Spirit ' + profile.name, weaponId: p.godforsaken?'katana':profile.weapon, headgear: profile.hat, shoes: profile.shoes,
      archetype: invaderArchetype(p.godforsaken?'katana':profile.weapon), walkAnim: 0, swingAnim: 0, dashCd: 2.2, dashT: 0, state: 'chase' });
    const spot = findEnemyPlacement(f, inv, p, trig) || nearestWalkablePoint(f, trig, enemyRadius(inv));
    if (!spot || overlapsSpawnBox(spot, p, enemyRadius(inv)) || collidesProps(f, spot.x, spot.y, enemyRadius(inv))) return;
    inv.x = spot.x; inv.y = spot.y;
    trig.triggered = true; game.invasionTriggered = true;
    f.enemies.push(inv);
    SFX.invaderArrival(); SFX.horror();
    game.horrorFlicker = 0.7; game.shake = Math.max(game.shake || 0, 7);
    particles(inv.x, inv.y, '#d92644', 20, 120);
    const rankTag = inv.invaderRank ? 'Rank #' + inv.invaderRank + ' · ' : '';
    toast('DARK SPIRIT ' + inv.invaderName.toUpperCase() + ' INVADED!', rankTag + 'Wielding ' + WEAPONS[inv.weaponId].name + '.');
    floatText(inv.x, inv.y - 20, 'INVADER!', '#ff4757');
  }

  function chaseEnemy(e, dt) {
    const f = game.curFloor;
    if((e.stunT||0)>0){e.stunT=Math.max(0,e.stunT-dt);return;}
    const p = e.isGoldRat ? getNearestLivingPlayer(game,e.x,e.y) : findAggroTarget(e);
    const isTung = p !== game.player && p !== game.player2;
    const d = dist(e.x, e.y, p.x, p.y);
    if (d > TILE * 13 && e.state === 'idle' && !(e.isGoldRat&&e.hp<e.maxHp)) return;
    const angle = angleTo(e, p);
    const radius = enemyRadius(e);
    const rollerImmune = isRollerProtected(p);
    const route = !isTung && !hasLineOfSight(f, e.x, e.y, p.x, p.y, radius);
    // Enemy diameters are smaller than one tile. A clear movement path also clears its center.
    const visible = !route || hasLineOfSight(f, e.x, e.y, p.x, p.y);
    if (Math.abs(p.x - e.x) > 3) e.facing = p.x >= e.x ? 1 : -1;
    let speed = e.spd;
    let heading = angle;
    let followRoute = route;

    switch (e.ai) {
      case 'goldrat':
        if(!e.alert){speed=0;if(visible&&d<120||e.hp<e.maxHp){e.alert=true;e.state='flee';SFX.ratSqueak();floatText(e.x,e.y-14,'SQUEAK!','#ffe073');}}
        if(e.alert){speed=e.spd;heading=angle+Math.PI;followRoute=false;
          if((e.stuckT||0)>.2)heading+=Math.sin(e.animT*3)>0?1.1:-1.1;
          e.trailCd=(e.trailCd??.55)-dt;if(e.trailCd<=0){e.trailCd=.6;f.pickups.push({kind:'coin',val:5,x:e.x,y:e.y,bob:0});}
          e.escapeT=(e.escapeT??5.5)-dt;if(e.escapeT<=0){particles(e.x,e.y,'#ffd452',8,60);floatText(e.x,e.y-14,'ESCAPED!','#c9b88a');e.escaped=true;return;}}
        break;
      case 'invader': {
        e.swingAnim = Math.max(0, (e.swingAnim || 0) - dt);
        e.dashCd = Math.max(0, (e.dashCd || 0) - dt);
        e.dashT = Math.max(0, (e.dashT || 0) - dt);
        const loot = f.pickups;
        let coin = null, coinSq = 48 * 48;
        if (loot) for (let i = loot.length - 1; i >= 0; i--) {
          const item = loot[i];
          if (item.kind !== 'coin' && item.kind !== 'gem') continue;
          const sq = (e.x - item.x) ** 2 + (e.y - item.y) ** 2;
          if (sq > 48 * 48 || !hasLineOfSight(f, e.x, e.y, item.x, item.y)) continue;
          if (sq < 16 * 16) {
            e.stolenCoins = (e.stolenCoins || 0) + (item.val || 5);
            loot.splice(i, 1); SFX.coin(); floatText(e.x, e.y - 16, 'MINE!', '#ff708a');
          } else if (sq < coinSq) { coin = item; coinSq = sq; }
        }
        if (e.archetype === 'melee') {
          if ((e.shoes === 'jordans' || e.headgear === 'hood') && visible && d > 48 && d < 120 && e.dashCd <= 0) {
            e.dashT = 0.22; e.dashCd = 3.2; e.chargeAngle = angle;
            particles(e.x, e.y, '#ff3b4f', 6, 65);
          }
          if (e.dashT > 0) { heading = e.chargeAngle; speed = 215; followRoute = false; }
          if (visible && d < 32 && e.atkCd <= 0) {
            e.atkCd = e.weaponId === 'katana' ? 0.85 : 1.15; e.swingAnim = 0.18;
            game.slashes?.push({ x: e.x, y: e.y, angle, arc: 1.6, range: 26, color: '#ff4757', life: 0.14, maxLife: 0.14 });
            if (d < 28 && (isTung || p.buff?.id !== 'phase')) {
              const hit = damageTarget(p, isTung, e.dmg, { kind: 'invaderSlash', ownerName: e.name });
              if (hit && !isTung && e.weaponId === 'mudmud' && !hasSlowImmunity(p)) p.slowTimer = Math.max(p.slowTimer || 0, 1.2);
              if (hit && e.weaponId === 'vampire') e.hp = Math.min(e.maxHp, e.hp + 2);
            }
          }
        } else if (e.archetype === 'poker') {
          if (e.state === 'aiming') {
            speed = 0;
            if ((e.stateT -= dt) <= 0) {
              game.beams?.push({ x1: e.x, y1: e.y, x2: e.telegraphX, y2: e.telegraphY, color: '#c4ffac', life: 0.14, maxLife: 0.14 });
              e.swingAnim = 0.18;
              if (pointToSegment(p.x, p.y, e.x, e.y, e.telegraphX, e.telegraphY) <= 10 && visible && (isTung || p.buff?.id !== 'phase'))
                damageTarget(p, isTung, e.dmg, { kind: 'invaderSlash', ownerName: e.name });
              e.state = 'chase'; e.atkCd = 1.85;
            }
          } else if (visible && d < 88 && e.atkCd <= 0) {
            e.state = 'aiming'; e.stateT = 0.48; speed = 0;
            e.telegraphX = e.x + Math.cos(angle) * 78; e.telegraphY = e.y + Math.sin(angle) * 78;
          }
        } else {
          if (visible && d < 78) { heading += Math.PI; followRoute = false; }
          else if (visible && d <= 145) speed = 0;
          if (e.state === 'aiming') {
            speed = 0;
            if ((e.stateT -= dt) <= 0) {
              const a = Math.atan2(e.telegraphY - e.y, e.telegraphX - e.x);
              if (e.weaponId === 'crossbow') {
                enemyShot(e, a - 0.10, 245, 'invaderShot', '#ff4d66');
                enemyShot(e, a + 0.10, 245, 'invaderShot', '#ff4d66');
              } else enemyShot(e, a, 245, 'invaderShot', '#ff4d66');
              e.state = 'chase'; e.atkCd = 2.0; e.swingAnim = 0.18;
            }
          } else if (visible && d < 185 && e.atkCd <= 0) {
            e.state = 'aiming'; e.stateT = 0.50; speed = 0;
            e.telegraphX = p.x; e.telegraphY = p.y;
          }
        }
        if (coin && d > 42 && e.state !== 'aiming' && e.dashT <= 0) {
          heading = angleTo(e, coin); speed = e.spd; followRoute = false;
        }
        e.walkAnim = (e.walkAnim || 0) + dt * (speed > 10 ? 7 : 0);
        break;
      }
      case 'gravelord': {
        const enraged = e.hp < e.maxHp * 0.5;
        const summonCooldown = enraged ? 2.8 : 4.0;
        e.poisonCd = (e.poisonCd ?? 2.0) - dt;
        e.summonCd = Math.min(e.summonCd ?? summonCooldown, summonCooldown) - dt;
        if (e.poisonCd <= 0) {
          e.poisonCd = 2.0;
          stampBlightCluster(f, Math.floor(e.x / TILE), Math.floor(e.y / TILE), randInt(4, 6));
        }
        if (e.summonCd <= 0) {
          e.summonCd = summonCooldown;
          const types = ['glArbalist', 'glSludge', 'glTickDrone'];
          for (let i = 0; i < (e.hp < e.maxHp * 0.35 ? 3 : 2); i++) {
            summonGravelordMinion(e, types[randInt(0, types.length - 1)]);
          }
        }
        updateGravelordLaser(e, dt, d);
        if (e.laser) speed = 0;
        if (game.mode !== 'play') return;
        break;
      }
      case 'zombie':
        if (visible && d < 36 && e.atkCd <= 0) {
          e.atkCd = 0.95;
          moveWithCollision(f, e, Math.cos(angle) * 8, Math.sin(angle) * 8, radius, !FLYING_ENEMIES.has(e.type));
          const clawReach = 20;
          game.slashes?.push({ x: e.x, y: e.y, angle, arc: 1.4, range: clawReach, color: '#8fd175', life: 0.12, maxLife: 0.12 });
          if (p.buff?.id !== 'phase' && dist(e.x, e.y, p.x, p.y) <= clawReach + 2.5 + 4 && hasLineOfSight(f, e.x, e.y, p.x, p.y)) {
            damageTarget(p, isTung, e.dmg, e);
          }
        }
        break;
      case 'thief':
        if (e.state === 'flee') {
          if (d < TILE * 12) {
            heading = isTung ? angle + Math.PI : pickFleeHeading(f, e, p);
            speed *= 1.18;
            followRoute = false;
          } else speed = 0;
        }
        break;
      case 'glTickDrone':
      case 'dynamiter':
        e.mineCd -= dt;
        if (d < 135) {
          heading = isTung ? angle + Math.PI : pickFleeHeading(f, e, p);
          speed *= 1.18;
          followRoute = false;
          if (e.mineCd <= 0) {
            e.mineCd = rand(1.6, 2.3);
            dropMine(e);
          }
        } else {
          e.roamT -= dt;
          if (e.roamT <= 0) {
            e.roamT = rand(1.0, 2.2);
            e.roamAngle = rand(0, Math.PI * 2);
          }
          heading = e.roamAngle;
          speed *= 0.65;
          followRoute = false;
          if (e.mineCd <= 0 && d < TILE * 11) {
            e.mineCd = rand(2.5, 3.6);
            dropMine(e);
          }
        }
        break;
      case 'dreadSkeleton':
        if (!route) heading += Math.sin(e.animT * 14 + e.x * 0.05) * 0.35;
        break;
      case 'bat':
        if (!route) heading += Math.sin(e.animT * 7 + e.x * 0.01) * 0.9;
        break;
      case 'glArbalist':
      case 'arbalist':
        if (e.state === 'aiming') {
          speed = 0;
          if ((e.stateT -= dt) <= 0) {
            enemyShot(e, Math.atan2(e.telegraphY - e.y, e.telegraphX - e.x), 371, 'bolt', e.type === 'glArbalist' ? '#b8ffd0' : '#c5b489');
            e.state = 'chase';
            e.atkCd = 2.2;
          }
        } else if (visible && d < 200 && e.atkCd <= 0) {
          e.state = 'aiming';
          e.stateT = 0.75;
          e.telegraphX = p.x;
          e.telegraphY = p.y;
          speed = 0;
        } else if (visible && d < 85) {
          heading += Math.PI;
          followRoute = false;
        }
        break;
      case 'spitter':
        if (visible && d < 145) speed *= 0.35;
        if (visible && d < 180 && e.atkCd <= 0) {
          e.atkCd = 2.6;
          for (const spread of [-0.22, 0, 0.22]) enemyShot(e, angle + spread, 125, 'venom', '#9baf66');
        }
        break;
      case 'wraith':
        if (e.state === 'materializing') {
          speed = 0;
          if ((e.stateT -= dt) <= 0) e.state = 'chase';
        } else if (visible && d > 55 && d < 165 && e.atkCd <= 0) {
          e.atkCd = 2.2;
          const side = Math.sin(e.animT) >= 0 ? 1 : -1;
          const x = p.x + Math.cos(angle + side * Math.PI / 2) * 43;
          const y = p.y + Math.sin(angle + side * Math.PI / 2) * 43;
          if (!collidesWorld(f, x, y, radius) && hasLineOfSight(f, p.x, p.y, x, y)) {
            particles(e.x, e.y, '#929f9e', 10, 60);
            e.x = x;
            e.y = y;
            e.state = 'materializing';
            e.stateT = 0.3;
            speed = 0;
            particles(x, y, '#c8d1c9', 12, 65);
          }
        }
        break;
      case 'cultist':
        if (visible && d < 145) speed = 0;
        if (visible && d < 195 && e.atkCd <= 0) {
          e.atkCd = 3.2;
          game.hexes?.push({ x: p.x, y: p.y, r: 38, life: 0.95, maxLife: 0.95, dmg: e.dmg, ownerName: e.name, kind: 'hex' });
          e.state = 'invoking';
          e.stateT = 0.95;
        }
        if (e.state === 'invoking' && (e.stateT -= dt) <= 0) e.state = 'chase';
        break;
      case 'voidWarlock':
        if (visible) {
          if (d < 82) {
            heading += Math.PI;
            speed *= 0.78;
            followRoute = false;
          } else if (d <= 145) {
            speed = 0;
          }
        }
        if (visible && e.atkCd <= 0 && d < 220) {
          e.atkCd = 2.6;
          enemyShot(e, angle, 68, 'voidOrb', '#a83dff', 6.0, 3);
        }
        break;
      case 'ranged':
      case 'warlock':
      case 'lich': {
        const skeleton = e.ai === 'ranged';
        const lich = e.ai === 'lich';
        if (visible) {
          if (d < (skeleton ? 62 : lich ? 70 : 78)) {
            heading += Math.PI;
            speed *= skeleton || lich ? 0.7 : 0.8;
            followRoute = false;
          } else if (d <= (skeleton ? 110 : lich ? 125 : 130)) {
            speed = 0;
          }
        }
        if (lich) {
          e.iceCd = (e.iceCd ?? 3.0) - dt;
          if (visible && d < 175 && e.iceCd <= 0) {
            e.iceCd = rand(4.2, 5.8);
            freezeFloorArea(f, e.x, e.y, 72, 14);
            game.iceBursts?.push({ x: e.x, y: e.y, r: 72, life: 0.32, maxLife: 0.32 });
            SFX.frost();
            particles(e.x, e.y, '#7ef2ff', 14, 115);
            floatText(e.x, e.y - 20, 'PERMAFROST!', '#7ef2ff');
          }
        }
        if (visible && e.atkCd <= 0 && d < (skeleton ? 165 : lich ? 200 : 180)) {
          e.atkCd = skeleton ? 1.85 : lich ? 2.5 : 2.1;
          if (skeleton) enemyShot(e, angle, 165, 'bone', '#f0ebd8');
          else if (lich) {
            game.horrorFlicker = Math.max(game.horrorFlicker, 0.7);
            for (let k = 0; k < 5; k++) enemyShot(e, e.animT + k * 2 * Math.PI / 5, 110, 'skull', '#52f7ff');
            if (f.enemies.length < 11 && Math.random() < 0.5) {
              const count = f.enemies.length < 9 ? 2 : 1;
              for (let s = 0; s < count; s++) spawnNearEnemy('dreadSkeleton', e, 24);
              floatText(e.x, e.y - 18, 'RISE, DREAD!', '#52f7ff');
            }
          } else enemyShot(e, angle, 118, 'homing', '#cf5cff');
        }
        break;
      }
      case 'glSludge':
      case 'sludge':
        if ((e.stateT -= dt) <= 0) {
          e.stateT = e.isMini ? 1.6 : 1.35;
          if (game.puddles?.length >= 18) game.puddles.shift();
          game.puddles?.push({ ownerName: e.name, x: e.x, y: e.y + 4, r: e.isMini ? 7.5 : 11, life: e.isMini ? 4.5 : 5.5 });
        }
        if (visible && d < 145 && e.atkCd <= 0) {
          e.atkCd = e.isMini ? 2.1 : 1.55;
          enemyShot(e, angle, 128, 'acid', '#6eff54');
        }
        break;
      case 'knight':
        if (e.grabbing) {
          if (p.grabbedBy !== e || p.buff?.id === 'phase') {
            e.grabbing = false;
            if (p.grabbedBy === e) p.grabbedBy = null;
          } else {
            e.shieldUp = false;
            speed = 0;
            e.vx = 0;
            e.vy = 0;
            // Hold tightly right next to the player without clipping into walls
            const holdDist = dist(e.x, e.y, p.x, p.y);
            if (holdDist > 18) {
              moveWithCollision(f, e, Math.cos(angle) * (holdDist - 15), Math.sin(angle) * (holdDist - 15), radius, !FLYING_ENEMIES.has(e.type));
            }
            if (e.atkCd <= 0) {
              e.atkCd = 1.25;
              damageTarget(p, isTung, e.dmg, {kind: 'grapple', ownerName: e.name});
              if (game.mode !== 'play') return;
            }
          }
          break;
        }
        if (!e.isEnt && !isTung && !p.grabbedBy && !rollerImmune && p.buff?.id !== 'phase' && p.dashTime <= 0 &&
            visible && touchesPlayer(e, p)) {
          e.grabbing = true;
          e.shieldUp = false;
          e.vx = 0;
          e.vy = 0;
          e.atkCd = 0.85;
          p.grabbedBy = e;
          p.vx = 0;
          p.vy = 0;
          p.dashTime = 0;
          SFX.grab();
          game.shake = Math.max(game.shake, 4.5);
          floatText(p.x, p.y - 22, 'SEIZED! SLAY HIM!', '#ff6b6b');
          toast('SEIZED BY ' + e.name.toUpperCase(), 'You cannot move—slay him to break free!');
          speed = 0;
          break;
        }
        if ((e.stateT -= dt) <= 0) {
          e.shieldUp = !e.shieldUp;
          e.stateT = e.shieldUp ? 1.5 : 2.3;
        }
        if (e.shieldUp) speed *= 0.52;
        break;
      case 'vampire':
        if (e.atkCd <= 0 && d < 150 && d > 48) {
          e.atkCd = 3.2;
          const a = rand(0, 2 * Math.PI);
          const x = p.x + Math.cos(a) * 42, y = p.y + Math.sin(a) * 42;
          if (!collidesWorld(f, x, y, 8) && hasLineOfSight(f, p.x, p.y, x, y)) {
            particles(e.x, e.y, '#9c2240', 12, 90);
            e.x = x;
            e.y = y;
            particles(e.x, e.y, '#ff3d5c', 12, 90);
            heading = angleTo(e, p);
            followRoute = false;
          }
        }
        break;
      case 'bear':
        if (e.state === 'charge') {
          heading = e.chargeAngle;
          speed = 165;
          followRoute = false;
          if ((e.stateT -= dt) <= 0) {
            e.state = 'chase';
            e.atkCd = 2;
          }
        } else if (visible && d < 85 && e.atkCd <= 0) {
          e.state = 'charge';
          e.stateT = 0.45;
          e.chargeAngle = angle;
        }
        break;
      case 'ogre':
        if (e.state === 'smashWindup') {
          speed = 0;
          if ((e.stateT -= dt) <= 0) {
            e.state = 'chase';
            e.atkCd = 2.2;
            game.shake = Math.max(game.shake, 7);
            SFX.smash();
            particles(e.x, e.y, '#d4b483', 16, 120);
            if (visible && d < 42) damageTarget(p, isTung, e.dmg, {kind: 'smash', ownerName: e.name});
          }
        } else if (visible && d < 34 && e.atkCd <= 0) {
          e.state = 'smashWindup';
          e.stateT = 0.65;
        }
        break;
      case 'wolf':
      case 'minotaur': {
        const bull = e.ai === 'minotaur';
        if (e.state === 'stunned') {
          speed = 0;
          if ((e.stateT -= dt) <= 0) e.state = 'chase';
        } else if (e.state === 'telegraph') {
          speed = 0;
          if ((e.stateT -= dt) <= 0) {
            e.state = 'lunge';
            e.stateT = bull ? 1.1 : 0.34;
            e.chargeAngle = Math.atan2(e.telegraphY - e.y, e.telegraphX - e.x);
            if (bull) game.shake = Math.max(game.shake, 4);
          }
        } else if (e.state === 'lunge') {
          heading = e.chargeAngle;
          speed = bull ? 220 : 215;
          followRoute = false;
          if ((e.stateT -= dt) <= 0) {
            e.state = 'chase';
            e.atkCd = bull ? 1.7 : 1.4;
          }
        } else if (visible && d < (bull ? 140 : 95) && e.atkCd <= 0) {
          e.state = 'telegraph';
          e.stateT = bull ? 0.6 : 0.45;
          e.telegraphX = p.x;
          e.telegraphY = p.y;
        }
        break;
      }
    }

    if (game.party?.wild==='panic' && game.party.count%4<2 && visible && d<105 &&
        !e.specialOnly && !e.isFloorBoss && !e.grabbing && e.state!=='lunge') {
      heading=angle+Math.PI;
      speed=105;
      followRoute=false;
    }
    const iceImmune = e.type === 'lich' || e.type === 'skeleton' || e.type === 'dreadSkeleton';
    const onIce = !iceImmune && isPointOnIce(f, e.x, e.y);
    if (speed > 0) {
      if (followRoute && !isTung) {
        const nav = getNavigation(f, p);
        const next = nav.prev[tileIndex(f, e)];
        if (next >= 0) {
          const currentTile = tileIndex(f, e);
          const current = tilePoint(f, currentTile);
          const target = tilePoint(f, next);
          if (current.y !== target.y && Math.abs(current.x - e.x) > 2) target.y = current.y;
          if (current.x !== target.x && Math.abs(current.y - e.y) > 2) target.x = current.x;
          heading = angleTo(e, target);
        }
      }
      if (e.mudSlowT > 0) speed *= (e.mudSlowFactor || 0.5);
      else if (e.slowT > 0) speed *= 0.45;
    }

    if (!onIce && speed<=0) e.cratePushT=0;
    if (onIce || speed > 0) {
      let hit = false;
      if (onIce) {
        const targetVx = speed > 0 ? Math.cos(heading) * speed : 0;
        const targetVy = speed > 0 ? Math.sin(heading) * speed : 0;
        const grip = Math.min(1, dt * 2.2);
        e.vx += (targetVx - e.vx) * grip;
        e.vy += (targetVy - e.vy) * grip;
        const prevX = e.x, prevY = e.y;
        const wantDx = e.vx * dt, wantDy = e.vy * dt;
        hit = moveWithCollision(f, e, wantDx, wantDy, radius, !FLYING_ENEMIES.has(e.type));
        if (Math.abs(wantDx) > 0.01 && Math.abs((e.x - prevX) - wantDx) > 0.05) e.vx = 0;
        if (Math.abs(wantDy) > 0.01 && Math.abs((e.y - prevY) - wantDy) > 0.05) e.vy = 0;
      } else {
        e.vx = Math.cos(heading) * speed;
        e.vy = Math.sin(heading) * speed;
        hit = moveWithCollision(f, e, e.vx * dt, e.vy * dt, radius, !FLYING_ENEMIES.has(e.type));
      }
      if(e.isGoldRat)e.stuckT=hit?(e.stuckT||0)+dt:0;
      if (hit && !FLYING_ENEMIES.has(e.type)) {
        let crate=null;
        const props=f.props;
        if(props)for(let i=0;i<props.length;i++){const pr=props[i];if(pr.summoned&&pr.hp>0&&dist(pr.x,pr.y,e.x,e.y)<radius+10){crate=pr;break;}}
        if(crate){e.cratePushT=(e.cratePushT||0)+dt;
          if((e.type==='minotaur'&&e.state==='lunge')||e.cratePushT>=.45){breakProp(crate,'enemy');e.cratePushT=0;}}
        else e.cratePushT=0;
      } else e.cratePushT=0;
      if (hit && e.type === 'minotaur' && e.state === 'lunge') {
        e.state = 'stunned';
        e.stateT = 1.5;
        e.atkCd = 1.6;
        game.shake = Math.max(game.shake, 8);
        SFX.smash();
        floatText(e.x, e.y - 18, 'STUNNED!', '#ffe159');
        particles(e.x, e.y, '#ffe159', 14, 100);
      }
    }

    if(e.isGoldRat)return;
    if(isTung){
      if(e.state!=='stunned'&&e.state!=='materializing'&&p.hp>0&&p.hurtFlash<=0&&e.atkCd<=0&&
         dist(e.x,e.y,p.x,p.y)<e.size*.45+7&&hasLineOfSight(f,e.x,e.y,p.x,p.y)){
        damageTung(p,e.dmg);e.atkCd=Math.max(e.atkCd,.75);
      }
      return;
    }
    if (e.grabbing || e.state === 'stunned' || e.state === 'materializing') return;
    if (e.ai === 'thief' && e.state === 'flee') return;
    contact(e,p,angle,rollerImmune);
    if (game.coop && game.mode==='play' && e.state!=='flee') {
      const other = p===game.player ? game.player2 : game.player;
      if (alive(other)) contact(e,other,angleTo(e,other),isRollerProtected(other));
    }
  }

  function contact(e,p,angle,rollerImmune) {
    const f=game.curFloor;
    if (p.downed || rollerImmune) return;
    if (p.buff?.id === 'phase' || !touchesPlayer(e, p) ||
        !hasLineOfSight(f, e.x, e.y, p.x, p.y)) return;
    if (!damagePlayer(e.dmg,e,p) || game.mode !== 'play') return;

    if (e.ai === 'thief' && e.state !== 'flee') {
      const stealable = [];
      if (p.weapons[0] && p.weapons[1]) {
        const wid = p.weapons[p.activeSlot];
        stealable.push({ kind: 'weapon', id: wid, name: WEAPONS[wid].name });
      }
      if (p.headgear) stealable.push({ kind: 'gear', id: p.headgear, name: HEADGEAR[p.headgear].name });
      if (p.shoes) stealable.push({ kind: 'shoes', id: p.shoes, name: SHOES[p.shoes].name });
      if (f.depth<11 && stealable.length && Math.random() < 0.45) {
        const chosen = stealable[0].kind === 'weapon' && Math.random() < 0.5
          ? stealable[0] : stealable[randInt(0, stealable.length - 1)];
        e.stolenItem = chosen;
        if (chosen.kind === 'weapon') {
          const otherSlot = 1 - p.activeSlot;
          p.weapons[0] = p.weapons[otherSlot];
          p.weapons[1] = null;
          p.activeSlot = 0;
          if (game.coop) {
            const partner = p===game.player ? game.player2 : game.player;
            partner.activeSlot=0;
            if (chosen.id==='ghostraffe') partner.ghostCud=0;
            if (chosen.id==='flame') partner.heat=0;
            if (chosen.id==='laser') partner.instability=0;
            if (chosen.id==='colt') partner.reloadTimer=0;
          }
          if (chosen.id === 'flame') p.heat = 0;
          if (chosen.id === 'laser') p.instability = 0;
          if (chosen.id === 'ghostraffe') p.ghostCud = 0;
          if (chosen.id === 'colt') p.reloadTimer = 0;
          if (p.weapons[0] === 'colt') p.coltAmmo = getWeaponStats(p, 'colt').maxAmmo;
        } else if (chosen.kind === 'gear') {
          if (p.headgear === 'clover') for (const body of getLivingPlayers(game)) Object.assign(body,{gambleSafe:false,gambleStreak:0,gambleCritTimer:0});
          p.headgear = null;
          syncMaxHp(p);
        } else if (chosen.kind === 'shoes') {
          p.shoes = null;
          syncMaxHp(p);
        }
        SFX.steal();
        floatText(p.x, p.y - 22, 'SNATCHED ' + chosen.name + '!', '#ff9c52');
        toast('THIEF STOLE YOUR ' + chosen.name + '!', 'Hunt down the fleeing thief to get it back!');
      } else {
        const stolen = Math.min(game.coins, randInt(10, 25));
        game.coins -= stolen;
        e.stolenCoins += stolen;
        if (stolen > 0) floatText(p.x, p.y - 18, 'STOLEN -' + stolen + 'g!', '#ffba42');
      }
      e.state = 'flee';
      refreshHud();
    } else if (e.ai === 'mummy' && !hasSlowImmunity(p)) {
      p.slowTimer = 3;
      floatText(p.x, p.y - 24, 'CURSED SLOW!', '#c9e874');
    } else if (e.ai === 'vampire') {
      e.hp = Math.min(e.maxHp, e.hp + 3);
      floatText(e.x, e.y - 14, '+3 DRAIN', '#ff4778');
    } else if (e.ai === 'bear') {
      const {x,y}=p;
      moveWithCollision(f, p, Math.cos(angle) * 18, Math.sin(angle) * 18, 6.2, true);
      if (game.coop) tether(game,p,x,y);
    }
  }

  function updateEnemies(dt) {
    const f = game.curFloor;
    const p = game.player;
    const round=game.party;
    if (round?.beat && (round.wild==='lawn' || (round.wild==='halo' && round.count%4===0))) {
      for (const body of getLivingPlayers(game)) {
        if (round.wild==='halo') partyPulse(body,'halo');
        else for(let j=0;j<3;j++) partySpark(body,round.count*.42+j*2*Math.PI/3,j);
      }
    }
    const landingProtected = protectedOnArrival() && (!game.coop || protectedOnArrival(game.player2));
    if (game.player2?.grabbedBy && game.player2.grabbedBy.hp<=0) game.player2.grabbedBy=null;
    if (p?.grabbedBy && (p.grabbedBy.hp <= 0 || !f.enemies.includes(p.grabbedBy))) {
      p.grabbedBy = null;
    }
    for (let i = f.enemies.length - 1; i >= 0; i--) {
      const e = f.enemies[i];
      scaleEnemy(e,game.coop);
      if (e.hp <= 0) {
        f.enemies.splice(i, 1);
        continue;
      }

      e.slowT = Math.max(0, (e.slowT || 0) - dt);
      if(round?.wild==='freeze' && round.beat && round.count%4===0 && !e.grabbing)
        e.freezeT=Math.max(e.freezeT||0,.86);
      e.freezeT = Math.max(0, (e.freezeT || 0) - dt);
      e.mudSlowT = Math.max(0, (e.mudSlowT || 0) - dt);
      if (e.freezeT <= 0) e.animT += dt;
      if (collidesWorld(f, e.x, e.y, enemyRadius(e))) {
        const position = nearestWalkablePoint(f, e, enemyRadius(e));
        Object.assign(e, overlapsSpawnBox(position, p, enemyRadius(e)) ? findEnemyPlacement(f, e, p, p) : position);
      }
      e.hurtFlash -= dt;
      e.atkCd -= dt;
      if (e.burnT > 0) {
        e.burnT -= dt;
        e.burnTick -= dt;
        if (Math.random() < 0.08) particles(e.x, e.y - 4, '#ff8b2b', 1, 30);
        if (e.burnTick <= 0) {
          e.burnTick = 0.36;
          damageEnemy(e, 1.2, 0, 0, false, 0, true, true, 'weapon', e.burnWeaponId || 'flame');
          if (e.hp <= 0) continue;
        }
      }
      if (e.freezeT > 0 || landingProtected) continue;
      if(e.duelist) {
        if(e.rival) updateRival(game,e,dt,damagePlayer);
        else if(e.meridian) updateMeridian(game,e,dt,damagePlayer);
        else updateVesper(game,e,dt,damagePlayer);
        if(game.mode!=='play') return;
        continue;
      }
      chaseEnemy(e, dt);
      if (game.mode !== 'play') return;
      if(e.escaped){f.enemies.splice(i,1);continue;}
      if ((e.stunT || 0) > 0) continue;
      if (e.grabbing) continue;
      for (let j = 0; j < i; j++) {
        const other = f.enemies[j];
        if (other.hp <= 0) continue;
        const dx = e.x - other.x, dy = e.y - other.y;
        const distanceSq = dx * dx + dy * dy;
        if (distanceSq > 0.1 ** 2 && distanceSq < 14 ** 2) {
          const d = Math.sqrt(distanceSq);
          const push = (14 - d) * 0.25 / d;
          moveWithCollision(f, e, dx * push, dy * push, enemyRadius(e), !FLYING_ENEMIES.has(e.type));
        }
      }
    }
    checkClearance();
  }

  function hitEnemiesAlongShot(shot, origin, dx, dy, wallTime) {
    const f = game.curFloor;
    let hits;
    for (const e of f.enemies) {
      if (e.hp <= 0 || shot.hit.has(e)) continue;
      const t = bodyHitTime(e, origin.x, origin.y, dx, dy, 2);
      if (t < wallTime) (hits ??= []).push({e, t});
    }
    if (!hits) return false;
    hits.sort((a, b) => a.t - b.t);
    for (const {e, t} of hits) {
      const ix = origin.x + dx * t, iy = origin.y + dy * t;
      if (!shot.phasing && !hasLineOfSight(f, ix, iy, e.x, e.y)) continue;
      shot.hit.add(e);
      if(e.duelist) {
        particles(ix,iy,'#fff1c4',2,45);
        return true;
      }
      if (shot.slow) {
        e.slowT = Math.max(e.slowT || 0, shot.slow);
        e.burnT = 0;
      }
      if (shot.breaksShield && e.shieldUp) {
        e.shieldUp=false;
        e.stateT=2.3;
        floatText(e.x,e.y-18,'鎧砕き',shot.color);
      }
      damageEnemy(e, shot.dmg, shot.vx * 0.28, shot.vy * 0.28, shot.critical, 0, false, true, shot.kind==='spectralCud'?'spectralCud':'weapon', shot.weaponId, {owner:owner(shot)});
      if(shot.kind==='spectralCud'){particles(ix,iy,'#54ff9f',8,85);floatText(ix,iy-12,'SPLAT!','#9cf5b2');}
      if (--shot.pierce <= 0) return true;
    }
    return false;
  }

  function fireVaultDart(slit) {
    game.projectiles.push({kind:'vaultDart',isVaultDart:true,hitsPlayer:true,hitsEnemies:true,
      x:slit.tx*TILE+12+slit.dx*12.5,y:slit.ty*TILE+12+slit.dy*12.5,
      vx:slit.dx*285,vy:slit.dy*285,dmg:12,life:1.5,color:'#ffd452'});SFX.dartFire();
  }
  function onPlate(plate) {
    const x=plate.tx*TILE+12,y=plate.ty*TILE+12;
    const p=getNearestLivingPlayer(game,x,y);
    return Math.hypot(p.x-x,p.y-y)<13;
  }

  function updateVaultTraps(dt) {
    const f=game.curFloor,p=game.player;
    if(game.paused||game.mode!=='play'||f?.realmId!=='vault')return;
    for(const plate of f.plates){
      plate.cooldown=Math.max(0,plate.cooldown-dt);
      if(plate.windup>0){plate.windup-=dt;if(plate.windup<=0)fireVaultDart(f.slits[plate.slitIdx]);}
      else if(plate.cooldown<=0&&onPlate(plate)){plate.windup=.35;plate.cooldown=1.6;SFX.plateClick();}
    }
    const keyHolder=getNearestLivingPlayer(game,f.vaultKey.x,f.vaultKey.y);
    if(!f.vaultKey.taken&&Math.hypot(keyHolder.x-f.vaultKey.x,keyHolder.y-f.vaultKey.y)<15){
      // Do not trap a partner inside the closing grate or strand them outside.
      if (game.coop) {
        const partner=keyHolder===game.player ? game.player2 : game.player;
        if (partner.x<8*TILE+7) {
          partner.x=8*TILE+12;
          partner.y=5*TILE+12;
          partner.vx=partner.vy=partner.dashTime=0;
        }
      }
      f.vaultKey.taken=true;f.hasVaultKey=true;f.ambushActive=true;setPocketGate(f,f.gates[0],true);
      SFX.grateSlam();game.shake=Math.max(game.shake||0,6);toast('TRAP SPRUNG!','The iron grates slam shut — survive the crypt ambush!');floatText(keyHolder.x,keyHolder.y-18,'BRASS KEY!','#ffd452');
      for(const pos of f.ambushAlcoves){const e=makeEnemy('skeleton',pos,f.sourceDepth);Object.assign(e,{hp:Math.max(4,3+f.sourceDepth),maxHp:Math.max(4,3+f.sourceDepth),spd:105,isAmbushMob:true,isInitial:false,isFloorBoss:false});f.enemies.push(e);}refreshHud();
    }
    if(f.ambushActive&&!f.ambushCleared)for(const rs of f.rhythmicSlits){
      if(rs.windup>0){rs.windup-=dt;if(rs.windup<=0){fireVaultDart(rs);rs.timer=2.4;}}
      else if((rs.timer-=dt)<=0){rs.windup=.45;SFX.plateClick();}
    }
    const before=f.spikeTime||0;f.spikeTime=before+dt;
    for(let i=0;i<f.spikes.length;i++){
      const spike=f.spikes[i],state=vaultSpikeState(f.spikeTime,spike.phaseOffset);
      if(i%3===0&&p.x>11*TILE&&state==='up'&&vaultSpikeState(before,spike.phaseOffset)!=='up')SFX.spikeSnap();
      if(state==='up') for(let j=0;j<(game.coop?2:1);j++) {
        const p=j?game.player2:game.player;
        if(Math.abs(p.x-(spike.tx*TILE+12))<10&&Math.abs(p.y-(spike.ty*TILE+12))<10)damagePlayer(1,{kind:'vaultSpikes'},p);
      }
    }
  }

  function updateMeadowTraps(dt) {
    const f = game.curFloor, p = game.player;
    if (game.paused || game.mode !== 'play' || f?.realmId !== 'meadow') return;
    for (let i = 0; i < f.plates.length; i++) {
      const plate = f.plates[i];
      plate.cooldown = Math.max(0, plate.cooldown - dt);
      if (plate.windup > 0) {
        plate.windup -= dt;
        if (plate.windup <= 0) {
          const t = f.totems[plate.totemIdx];
          // Start just beyond the solid totem face, including west/north shots.
          game.projectiles?.push({ isSunDart: true, fromEnemy: false, hitsPlayer: true, hitsEnemies: true,
            kind: 'sunDart', x: t.tx * TILE + 12 + t.dx * 12.5, y: t.ty * TILE + 12 + t.dy * 12.5,
            vx: t.dx * 290, vy: t.dy * 290, dmg: 12, life: 1.6, color: '#ffd452' });
          SFX.dartFire();
        }
      } else if (plate.cooldown <= 0 && onPlate(plate)) {
        plate.windup = 0.38;
        plate.cooldown = 1.6;
        SFX.plateClick();
      }
    }
  }

  function updateSunDart(shot, dt) {
    const f = game.curFloor, dx = shot.vx * dt, dy = shot.vy * dt;
    const wall = firstShotWall(f, shot.x, shot.y, dx, dy);
    let best = wall?.time ?? Infinity, target = null;
    // Reuse cached sprite spans and the normal swept wall collision; no extra grid.
    for (let j = 0; j < f.enemies.length; j++) {
      const e = f.enemies[j];
      if (e.hp <= 0) continue;
      const time = bodyHitTime(e, shot.x, shot.y, dx, dy, 2);
      if (time < best) { best = time; target = e; }
    }
    const lengthSq = dx * dx + dy * dy;
    let victim;
    for (let j=0;j<(game.coop?2:1);j++) {
      const p=j?game.player2:game.player;
      if (p.downed) continue;
      const time = lengthSq ? clamp(((p.x - shot.x) * dx + (p.y - shot.y) * dy) / lengthSq, 0, 1) : 0;
      if (time < best && pointToSegment(p.x,p.y,shot.x,shot.y,shot.x+dx,shot.y+dy)<8) {
        victim=p; best=time;
      }
    }
    if (victim) {
      damagePlayer(1, { kind: shot.isVaultDart ? 'vaultDart' : 'sunDart' },victim);
      return true;
    }
    if (target) {
      damageEnemy(target, shot.isVaultDart ? 12 : target.isEnt ? 4 : target.isUnicorn ? 14 : 12, shot.isVaultDart ? {fromTrap:true} : {fromSunDart:true});
      if (target.isUnicorn) {
        floatText(target.x, target.y - 18, 'SKEWERED!', '#ffd452');
        recordAchievementEvent(game, 'unicornSkewer');
      }
      return true;
    }
    if (wall) {
      particles(shot.x + dx * wall.time, shot.y + dy * wall.time, '#ffd452', 3, 35);
      return true;
    }
    shot.x += dx;
    shot.y += dy;
    return false;
  }

  function updateProjectiles(dt) {
    const f = game.curFloor;
    const shots = game.projectiles || [];
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i];
      shot.life -= dt;
      if (shot.hitFlash > 0) shot.hitFlash -= dt;
      shot.rot = (shot.rot || 0) + dt * 14;
      if (shot.life <= 0) {
        shots.splice(i, 1);
        continue;
      }

      if(shot.isSunDart||shot.isVaultDart){if(updateSunDart(shot,dt))shots.splice(i,1);continue;}
      if (shot.kind === 'homing' || shot.kind === 'voidOrb') {
        const turnRate = shot.kind === 'voidOrb' ? 1.55 : 2.2;
        const heading = Math.atan2(shot.vy, shot.vx);
        const next = heading + clamp(angleDiff(angleTo(shot, findAggroTarget(shot)), heading), -turnRate * dt, turnRate * dt);
        const speed = Math.hypot(shot.vx, shot.vy);
        shot.vx = Math.cos(next) * speed;
        shot.vy = Math.sin(next) * speed;
      }
      const step=game.party?.wild==='matrix' && shot.from==='enemy' ? dt*.5 : dt;
      const x = shot.x + shot.vx * step, y = shot.y + shot.vy * step;
      const p=getNearestLivingPlayer(game,x,y);
      const origin = shot.launchOrigin || shot;
      const dx = x - origin.x, dy = y - origin.y;
      if(shot.phasing&&(x<0||y<0||x>=f.w*TILE||y>=f.h*TILE)){shots.splice(i,1);continue;}
      const wall = shot.phasing ? null : firstShotWall(f, origin.x, origin.y, dx, dy);
      if (shot.launchOrigin) shot.launchOrigin = null;
      if(shot.from==='enemy' && hitCarpentryShot(shot,origin,dx,dy,wall?.time ?? Infinity)){shots.splice(i,1);continue;}
      if (shot.from === 'player' && hitEnemiesAlongShot(shot, origin, dx, dy, wall?.time ?? Infinity)) {
        shots.splice(i, 1);
        continue;
      }
      if (wall) {
        particles(shot.x, shot.y, shot.color, 5, 65);
        if (shot.bounces > 0) {
          shot.bounces--;
          if (wall.hitX) shot.vx *= -1;
          if (wall.hitY) shot.vy *= -1;
          SFX.hit();
        } else shots.splice(i, 1);
        continue;
      }
      shot.x = x;
      shot.y = y;

      if (shot.from === 'player' && shot.kind !== 'splinter') {
        for (const prop of (f.props || [])) {
          if (prop.hp > 0 && dist(x, y, prop.x, prop.y) < 12 && (shot.phasing || hasLineOfSight(f, x, y, prop.x, prop.y))) breakProp(prop);
        }
      } else if (shot.from==='enemy' && dist(x, y, p.x, p.y) < (shot.kind === 'voidOrb' ? 11 : 9) && hasLineOfSight(f, x, y, p.x, p.y)) {
        if (p.shoes === 'hazmat' && (shot.kind === 'acid' || shot.kind === 'venom')) {
          floatText(p.x, p.y - 16, 'HAZMAT BLOCK!', '#f5cc2e');
        } else {
          const damaged = damagePlayer(shot.dmg, shot,p);
          if (damaged && shot.kind === 'venom' && !hasSlowImmunity(p)) p.slowTimer = Math.max(p.slowTimer, 1.8);
          if (damaged && shot.kind === 'acid' && p.poisonTimer <= 0) {
            p.poisonTimer = 4;
            p.poisonOwner = shot.ownerName;
            floatText(p.x, p.y - 24, 'POISONED!', '#6eff54');
          }
          if (damaged && shot.kind === 'skull') {
            if (p.shoes === 'hazmat') {
              floatText(p.x, p.y - 20, 'HAZMAT RESIST!', '#f5cc2e');
            } else {
              p.freezeTimer = Math.max(p.freezeTimer || 0, 0.5);
              p.vx = 0;
              p.vy = 0;
              p.dashTime = 0;
              SFX.frost();
              particles(p.x, p.y, '#9edff5', 10, 80);
              floatText(p.x, p.y - 22, 'FROZEN!', '#7ef2ff');
            }
          }
          if (damaged && shot.kind === 'bolt') {
            p.glitchTimer = Math.max(p.glitchTimer || 0, 2.2);
            SFX.glitch();
            floatText(p.x, p.y - 22, 'VISION GLITCH!', '#ff5ce1');
          }
        }
        particles(x, y, shot.color, 7, 80);
        shots.splice(i, 1);
        if (game.mode !== 'play') return;
      }
    }
  }

  function updateEmberVents(dt) {
    const f=game.curFloor;
    if(game.paused||game.mode!=='play'||!f?.emberVents?.length)return;
    for(const vent of f.emberVents) {
      const old=vent.phase;
      vent.timer=(vent.timer+dt)%vent.period;
      vent.phase=vent.timer<2.5?'idle':vent.timer<3.5?'warn':'burst';
      if(vent.phase==='warn'&&old!=='warn')SFX.ventHiss();
      for (let j=0;j<(game.coop?2:1);j++) {
        const p=j?game.player2:game.player;
        const clock=j?(vent.partner ||= {}):vent;
        const inside=(p.x-vent.x)**2+(p.y-vent.y)**2<vent.r**2;
        if(vent.phase==='burst'&&inside&&p.buff?.id!=='phase') {
          if(!clock.playerInside)clock.playerTick=0;
          clock.playerTick=(clock.playerTick||0)-dt;
          if(clock.playerTick<=0){clock.playerTick=.6;damagePlayer(2,'emberVent',p);if(game.mode!=='play')return;}
          clock.playerInside=true;
        } else clock.playerInside=false;
      }
      vent.enemyTicks ||= new WeakMap();
      for(const e of [...f.enemies]) {
        if(e.hp<=0||FLYING_ENEMIES.has(e.type))continue;
        if(vent.phase==='burst'&&(e.x-vent.x)**2+(e.y-vent.y)**2<(vent.r+e.size*.35)**2) {
          let tick=(vent.enemyTicks.get(e)||0)-dt;
          if(tick<=0){damageEnemy(e,3,0,0,false,0,true,false,'vent');tick=.6;}
          vent.enemyTicks.set(e,tick);
        } else vent.enemyTicks.delete(e);
      }
    }
  }

  function updateHexes(dt) {
    const f = game.curFloor;
    for (let i = (game.hexes || []).length - 1; i >= 0; i--) {
      const hex = game.hexes[i];
      hex.life -= dt;
      if (hex.life > 0) continue;
      game.hexes.splice(i, 1);
      game.explosions?.push({ x: hex.x, y: hex.y, r: hex.r * 1.5, life: 0.45, maxLife: 0.45 });
      game.shake = Math.max(game.shake, 7);
      particles(hex.x, hex.y, '#ff6b2b', 22, 165);
      particles(hex.x, hex.y, '#ffe169', 12, 120);
      SFX.hexBlast();
      blastCarpentry(hex.x,hex.y,hex.r,hex.dmg);
      for (const p of getLivingPlayers(game)) if (p.buff?.id !== 'phase' && dist(p.x, p.y, hex.x, hex.y) < hex.r + 4 &&
          hasLineOfSight(f, hex.x, hex.y, p.x, p.y)) damagePlayer(hex.dmg, hex,p);
      if (game.mode !== 'play') return;
    }
  }

  return { updateVaultTraps, updateMeadowTraps, updateInvasion, updateTungs, attack, dash, dashStrike, smashPropsAlong, damageEnemy, damagePlayer, updateEnemies, updateProjectiles, updateHexes, updateMines, updateVines, updateGravelord, updateBlightTiles, updateEmberVents };
}
