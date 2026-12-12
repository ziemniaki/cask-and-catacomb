import { CROWN_VAULT_FLOORS, MAX_BONUS_DEPTH, BARKEEP_RUMORS, HOUSE_POUR_SPRITES, MAGIC_BONUSES, ENEMY_TYPES, HEADGEAR, MAX_ITEM_LEVEL, SHOES, WEAPONS, itemLevel, playerLuck, resonanceChance, pickWeightedWeapon, rollWeaponMod } from './content.js?v=39';
import { TILE, FINAL_DEPTH, dist, pick, rand, randInt } from './util.js?v=26';

export const T = { WALL: 0, FLOOR: 1, PILLAR: 2, BAR: 3, FIRE: 4, DOWN: 5, UP: 6, BOARD: 7 };
const CARDINAL_STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const VAULT_POTION_IDS = [...MAGIC_BONUSES.map(b=>b.id), 'heal2', 'healFull', 'fast', 'armor', 'nightvision'];
const center = (tx, ty) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });

function catAt(x, y, sprite, name) {
  return { achievementId: x + ',' + y, x, y, vx: 0, vy: 0, sprite, moveT: rand(1, 1.5), petCd: 0, name };
}

export function rollVampireMerchantOffer() {
  const roll = Math.random();
  if (roll < 0.50) {
    const pickItem = pick([
      { kind: 'weapon', id: 'bow', name: 'MAGIC ARROW' },
      { kind: 'weapon', id: 'crossbow', name: 'REPEATER' },
      { kind: 'elixir', id: 'elixir', name: 'MYSTERY ELIXIR' }
    ]);
    return { ...pickItem, cost: 4 };
  }
  if (roll < 0.80) {
    const pool = [
      ...Object.values(HEADGEAR).filter(g => !g.bossOnly).map(g => ({ kind: 'gear', id: g.id, name: g.name })),
      ...Object.values(SHOES).map(s => ({ kind: 'shoes', id: s.id, name: s.name }))
    ];
    return { ...pick(pool), cost: 5 };
  }
  if (roll < 0.90) {
    const pickItem = pick([
      { kind: 'weapon', id: 'colt', name: 'STEAM COLT' },
      { kind: 'weapon', id: 'laser', name: 'STRAY LASER' },
      { kind: 'weapon', id: 'ghostraffe', name: 'GHOSTRAFFE' }
    ]);
    return { ...pickItem, cost: 8 };
  }
  const pickItem = pick([
    { kind: 'weapon', id: 'katana', name: 'KATANA' },
    { kind: 'weapon', id: 'flame', name: 'FLAME SWORD' },
    { kind: 'weapon', id: 'vampire', name: 'VAMPIRE BLADE' },
    { kind: 'weapon', id: 'icehammer', name: 'ICE HAMMER' },
    { kind: 'weapon', id: 'mudmud', name: 'MUD MUD SAHUR' },
    { kind: 'weapon', id: 'grass', name: 'GRASS SWORD' },
    { kind: 'lamp', id: 'lamp', name: 'BRASS LAMP' }
  ]);
  return { ...pickItem, cost: 6 };
}

export function createTavernFloor() {
  const w = 17, h = 13;
  const grid = Array.from({ length: h }, () => Array(w).fill(T.WALL));
  for (let y = 2; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) grid[y][x] = T.FLOOR;
  }
  for (let x = 2; x <= 7; x++) grid[4][x] = T.BAR;
  grid[2][12] = grid[2][13] = T.FIRE;
  const boardX = 9, boardY = 2;
  grid[boardY][boardX] = T.BOARD;
  grid[8][4] = grid[8][12] = T.PILLAR;
  grid[10][8] = T.DOWN;
  grid[7][15] = T.UP;

  const floor = {
    depth: 0, w, h, grid, blightTiles: [], blightLookup: new Map(), treasureFountains: [],
    iceTimers: new Float32Array(w * h), iceStyle: new Uint8Array(w * h), hasIce: false,
    torches: [
      { x: 3.5 * TILE, y: 2.2 * TILE },
      { x: 12.5 * TILE, y: 2.3 * TILE, brassLamp: true },
      { x: 8.5 * TILE, y: 10.2 * TILE }
    ],
    pipes: [],
    cats: [
      catAt(5.5 * TILE, 7.5 * TILE, 'cat_orange', 'Marmalade'),
      catAt(11.5 * TILE, 6.5 * TILE, 'cat_tux', 'Cinder')
    ],
    props: [
      { type: 'barrel', ...center(2, 9), hp: 1 },
      { type: 'barrel', ...center(14, 9), hp: 1 }
    ],
    // Both mug bases rest at y = 4*TILE + 8 on the counter's top.
    housePour: { x: 6.8*TILE, y: 4*TILE+3, interactY: 5*TILE+1, drunk: false },
    pickups: [],
    enemies: [],
    barkeep: { x: 4.5 * TILE, y: 3.0 * TILE, counterY: 5*TILE+1, rumor: pick(BARKEEP_RUMORS) },
    merchant: { x: 13.5 * TILE, y: 4.5 * TILE, offer: rollVampireMerchantOffer(), sold: false },
    // Aim at the walkable edge so the solid board does not block interaction.
    whiteboard: { x: (boardX + 0.5) * TILE, y: (boardY + 1) * TILE + 1 },
    master: center(1, 2),
    shady: center(11, 2),
    scholar: { x: 2.5 * TILE, y: 6.5 * TILE },
    spawnUp: { x: 8.5 * TILE, y: 7.2 * TILE },
    spawnDown: { x: 8.5 * TILE, y: 9.6 * TILE },
    stairsDownPos: center(8, 10),
    stairsUpPos: center(15,7), fromBelfry: center(13,7),
    stairsOpen: true,
    initialFoes: 0
  };
  // Keep people separate from breakable props and sight checks for dialogue.
  floor.residents=[floor.barkeep,floor.master,floor.merchant,floor.scholar,floor.shady,...floor.cats];
  floor.housePour.sprite = pick(HOUSE_POUR_SPRITES);
  return floor;
}

export function generateDungeonFloor(depth, player = null, scrollTargetFloor = null, snailTargetFloor = null, gravelordTargetFloor = null, invasionTargetFloor = null, options = null) {
  const cfg = CROWN_VAULT_FLOORS[depth];
  const w = 34 + Math.min(8, depth);
  const h = 26 + Math.min(6, depth);
  const grid = Array.from({ length: h }, () => Array(w).fill(T.WALL));
  const rooms = [];
  const targetRooms = 6 + Math.min(4, Math.floor(depth / 2));

  function addRoom(x, y, width, height) {
    rooms.push({ x, y, w: width, h: height, cx: x + Math.floor(width / 2), cy: y + Math.floor(height / 2) });
  }
  for (let attempts = 0; rooms.length < targetRooms && attempts < 140; attempts++) {
    const arena = depth === 14 || depth === 15;
    const rw = arena ? randInt(8, 12) : randInt(5, 9), rh = arena ? randInt(7, 9) : randInt(5, 7);
    const rx = randInt(2, w - rw - 3), ry = randInt(3, h - rh - 3);
    const overlap = rooms.some(room =>
      rx < room.x + room.w + 2 && rx + rw + 2 > room.x &&
      ry < room.y + room.h + 2 && ry + rh + 2 > room.y
    );
    if (!overlap) addRoom(rx, ry, rw, rh);
  }
  if (rooms.length < 2) {
    rooms.length = 0;
    addRoom(3, 4, 7, 6);
    addRoom(w - 11, h - 10, 7, 6);
  }

  if ((depth===14||depth===15)&&rooms.length<3) {
    rooms.length=0;addRoom(3,3,11,8);addRoom(26,4,11,8);addRoom(15,21,11,8);
  }
  rooms.forEach((room, index) => {
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) grid[y][x] = T.FLOOR;
    }
    if (index > 0 && room.w >= 7 && room.h >= 6 && Math.random() < 0.65) {
      for (const x of [room.x + 1, room.x + room.w - 2]) {
        for (const y of [room.y + 1, room.y + room.h - 2]) grid[y][x] = T.PILLAR;
      }
    }
  });

  // Carve after placing pillars so the room entrances stay open.
  function connectRooms(a, b, width) {
    let x = a.cx, y = a.cy;
    while (x !== b.cx) {
      grid[y][x] = T.FLOOR;
      for (let k=1;k<width;k++) grid[y+k][x] = T.FLOOR;
      x += Math.sign(b.cx - x);
    }
    while (y !== b.cy) {
      grid[y][x] = T.FLOOR;
      for (let k=1;k<width;k++) grid[y][x+k] = T.FLOOR;
      y += Math.sign(b.cy - y);
    }
  }
  for (let i = 1; i < rooms.length; i++) connectRooms(rooms[i - 1], rooms[i], depth === 14 ? 3 : 2);
  if (rooms.length > 3) connectRooms(rooms[0], rooms.at(-1), 1);

  const start = rooms[0];
  const end = rooms.reduce((farthest, room) =>
    dist(start.cx, start.cy, room.cx, room.cy) > dist(start.cx, start.cy, farthest.cx, farthest.cy) ? room : farthest
  );
  const isVault = depth === FINAL_DEPTH;
  grid[start.cy][start.cx] = T.UP;
  if (!isVault && depth < MAX_BONUS_DEPTH) grid[end.cy][end.cx] = T.DOWN;
  const stairsUpPos = center(start.cx, start.cy);
  const stairsDownPos = isVault || depth === MAX_BONUS_DEPTH ? null : center(end.cx, end.cy);
  const spawnUp = center(start.cx, start.cy + 1);
  const spawnDown = center(end.cx, end.cy + 1);
  const pickups = isVault ? [{ kind: 'reliquary', ...center(end.cx, end.cy), bob: 0 }] : [];
  const torches = [], pipes = [], props = [], cats = [], enemies = [];
  const spawnTiles = [];
  const enemyTiles = [];

  rooms.forEach((room, index) => {
    const { x, y, w: width, h: height, cx, cy } = room;
    const sites = [];
    for (let ty = y + 1; ty < y + height - 1; ty++) {
      for (let tx = x + 1; tx < x + width - 1; tx++) {
        if (grid[ty][tx] !== T.FLOOR || (tx === cx && ty === cy)) continue;
        if ((room === start || room === end) && tx === cx && ty === cy + 1) continue;
        const point = center(tx, ty);
        sites.push(point);
        spawnTiles.push(point);
        if (index > 0) enemyTiles.push(point);
      }
    }

    torches.push({ x: (x + 1.5) * TILE, y: (y - 0.1) * TILE });
    if (width >= 7) torches.push({ x: (x + width - 1.5) * TILE, y: (y - 0.1) * TILE });
    if (Math.random() < 0.75) {
      pipes.push({ x: (x + 1) * TILE, y: (y - 0.65) * TILE, len: (width - 2) * TILE });
    }

    const barrelSites = [...sites];
    const chestSite = center(cx, y + 1);
    if (index === 1 || (index === rooms.length - 2 && Math.random() < 0.7)) {
      const chestIndex = barrelSites.findIndex(site => site.x === chestSite.x && site.y === chestSite.y);
      if (chestIndex !== -1) {
        barrelSites.splice(chestIndex, 1);
        props.push({ type: 'chest', ...chestSite, hp: 1 });
      }
    }
    const barrelCount = Math.min(barrelSites.length, randInt(1, 3));
    for (let b = 0; b < barrelCount; b++) {
      const [site] = barrelSites.splice(randInt(0, barrelSites.length - 1), 1);
      props.push({ type: 'barrel', ...site, hp: 1 });
    }

    if (index > 0 && Math.random() < 0.55) pickups.push({ kind: 'vial', bonusId: cfg ? pick(VAULT_POTION_IDS) : pick(MAGIC_BONUSES).id, ...pick(sites), bob: rand(0, 6) });
    const coinCount = randInt(1, 3);
    for (let c = 0; c < coinCount; c++) {
      const gem = Math.random() < 0.16;
      pickups.push({ kind: cfg ? 'coin' : gem ? 'gem' : 'coin', val: cfg ? randInt(75,180) : gem ? 25 : 5, ...pick(sites), bob: rand(0, 6) });
    }
  });

  if (Math.random() < 0.42 && rooms.length > 2) {
    const room = rooms[randInt(1, rooms.length - 1)];
    const { x, y } = center(room.cx, room.cy);
    cats.push(catAt(x, y, pick(['cat_orange', 'cat_tux']), pick(['Whiskers', 'Sprocket', 'Biscuit', 'Nutmeg', 'Pip'])));
  }

  if (scrollTargetFloor && depth === scrollTargetFloor) {
    let chests = props.filter(pr => pr.type === 'chest');
    if (!chests.length && rooms.length > 1) {
      const room = rooms[randInt(1, rooms.length - 1)];
      const fallbackChest = { type: 'chest', ...center(room.cx, room.y + 1), hp: 1 };
      props.push(fallbackChest);
      chests = [fallbackChest];
    }
    if (chests.length) pick(chests).containsScroll = true;
  }

  const freeLootTiles = [];
  rooms.forEach((room, index) => {
    if (index === 0) return;
    for (let ty = room.y + 1; ty < room.y + room.h - 1; ty++) {
      for (let tx = room.x + 1; tx < room.x + room.w - 1; tx++) {
        if (grid[ty][tx] !== T.FLOOR || (tx === room.cx && ty === room.cy)) continue;
        if (room === end && tx === room.cx && ty === room.cy + 1) continue;
        const pt = center(tx, ty);
        if (!pickups.some(i => i.x === pt.x && i.y === pt.y) && !props.some(p => p.x === pt.x && p.y === pt.y)) {
          freeLootTiles.push(pt);
        }
      }
    }
  });
  const floorLootCount = Math.random() < 0.55 ? 2 : 1;
  for (let l = 0; l < floorLootCount && freeLootTiles.length; l++) {
    const [pt] = freeLootTiles.splice(randInt(0, freeLootTiles.length - 1), 1);
    spawnLootAt(pickups, pt.x, pt.y, depth, player, true);
  }

  if (snailTargetFloor && depth === snailTargetFloor) {
    const edgeCandidates = [];
    rooms.forEach((room, index) => {
      if (index === 0) return;
      for (let ty = room.y + 1; ty < room.y + room.h - 1; ty++) {
        for (let tx = room.x + 1; tx < room.x + room.w - 1; tx++) {
          const onEdge = tx === room.x + 1 || tx === room.x + room.w - 2 || ty === room.y + 1 || ty === room.y + room.h - 2;
          if (!onEdge || grid[ty][tx] !== T.FLOOR || (tx === room.cx && ty === room.cy)) continue;
          if (room === end && tx === room.cx && ty === room.cy + 1) continue;
          const pt = center(tx, ty);
          if (!collidesWorld({ w, h, grid }, pt.x, pt.y, 9) &&
              !pickups.some(i => i.x === pt.x && i.y === pt.y) &&
              !props.some(pr => pr.x === pt.x && pr.y === pt.y)) {
            edgeCandidates.push(pt);
          }
        }
      }
    });
    const snailSpot = edgeCandidates.length ? pick(edgeCandidates) : (freeLootTiles.length ? pick(freeLootTiles) : null);
    if (snailSpot) {
      pickups.push({ kind: 'snail', x: snailSpot.x, y: snailSpot.y, bob: 0 });
    }
  }

  if (cfg) {
    rooms.forEach((room,index) => {
      if (index === 0 || (depth === 15 && room === end)) return;
      const sites=enemyTiles.filter(pt=>pt.x/ TILE>room.x&&pt.x/TILE<room.x+room.w&&pt.y/TILE>room.y&&pt.y/TILE<room.y+room.h);
      const count=Math.min(randInt(3,5),sites.length,Math.max(0,28-enemies.length));
      for(let n=0;n<count;n++) {
        const [pt]=sites.splice(randInt(0,sites.length-1),1);
        const e=makeEnemy(pickEnemyTypeForDepth(depth),pt,depth,Math.random()<cfg.wardenChance);
        e.isVaultDefender=true;e.roomIndex=index;enemies.push(e);
      }
    });
    if(depth<15) {
      const major=[...rooms].filter(r=>r!==start).sort((a,b)=>b.w*b.h-a.w*a.h);
      let promoted=0;
      for(const room of major) {
        const idx=enemies.findIndex(e=>e.roomIndex===rooms.indexOf(room));if(idx<0)continue;
        const old=enemies[idx],boss=makeEnemy(old.type,old,depth,true,false,true);
        boss.isVaultDefender=true;boss.roomIndex=old.roomIndex;enemies[idx]=boss;
        if(++promoted >= (depth===14?2:1))break;
      }
    } else {
      const guardTypes=['lich','lich','knight','voidWarlock'];
      const sites=enemyTiles.filter(pt=>pt.x/TILE>end.x&&pt.x/TILE<end.x+end.w&&pt.y/TILE>end.y&&pt.y/TILE<end.y+end.h);
      for(let n=0;n<guardTypes.length;n++) {
        const pt=sites.splice(randInt(0,sites.length-1),1)[0] || center(end.cx+n%2,end.cy+1);
        const e=makeEnemy(guardTypes[n],pt,depth,n>=2,false,n===2);
        e.sovereignGuard=true;e.isVaultDefender=true;e.roomIndex=rooms.indexOf(end);enemies.push(e);
      }
      props.push({type:'chest',...center(end.cx,end.cy),hp:1,sovereignChest:true,locked:true});
    }
  } else {
    if (isVault) {
      enemies.push(makeEnemy('lich', center(end.cx - 1, end.cy), depth, true));
      enemies.push(makeEnemy('minotaur', center(end.cx + 1, end.cy), depth, true));
    }
    const introducedEnemy = { 2: 'crossbowman', 3: 'spitter', 4: 'wraith', 6: 'cultist', 7: 'dynamiter', 8: 'voidWarlock', 9: 'lich' }[depth];
    if (introducedEnemy) enemies.push(makeEnemy(introducedEnemy, enemyTiles[0], depth, true));
    const targetInitial = Math.min(13, 4 + depth);
    const eligible = enemyTiles.filter(site => !enemies.some(enemy => site.x === enemy.x && site.y === enemy.y));
    const distant = eligible.filter(site => dist(site.x, site.y, stairsUpPos.x, stairsUpPos.y) >= TILE * 4.5);
    const spawnPool = distant.length >= targetInitial - enemies.length ? distant : eligible;
    while (enemies.length < targetInitial && spawnPool.length) {
      const [point] = spawnPool.splice(randInt(0, spawnPool.length - 1), 1);
      enemies.push(makeEnemy(pickEnemyTypeForDepth(depth), point, depth, true));
    }

    if (enemies.length > 0) {
      let bossIdx = 0;
      for (let i = 1; i < enemies.length; i++) {
        if (enemies[i].maxHp > enemies[bossIdx].maxHp) bossIdx = i;
      }
      const chosen = enemies[bossIdx];
      enemies[bossIdx] = makeEnemy(chosen.type, { x: chosen.x, y: chosen.y }, depth, true, false, true);
    }
  }

  const floor = {
    depth, w, h, grid, rooms, blightTiles: [], blightLookup: new Map(), treasureFountains: [], spawnTiles, torches, pipes, cats, props, pickups, enemies,
    iceTimers: new Float32Array(w * h), iceStyle: new Uint8Array(w * h), hasIce: false,
    spawnUp, spawnDown, stairsUpPos, stairsDownPos, stairsOpen: isVault,
    initialFoes: enemies.length, vaultConfig: cfg || null, sovereignRoom: depth===15 ? end : null,
    respawnTimer: Math.max(5.5, 11.5 - depth * 0.45)
  };
  if (depth === 10) placeCrownStairs(floor);
  if (cfg) seedCrownVault(floor,player);
  if (depth === gravelordTargetFloor && depth >= 2 && depth <= 9) placeGravelordShrine(floor);
  if (invasionTargetFloor && depth === invasionTargetFloor && depth >= 1 && depth <= FINAL_DEPTH && rooms.length > 1) {
    const room = pick(rooms.slice(1));
    floor.invasionTrigger = { roomIndex: rooms.indexOf(room), x: (room.cx + 0.5) * TILE, y: (room.cy + 0.5) * TILE, room, triggered: false };
  }
  if (rooms.length > 1) {
    const sites = spawnTiles.filter(pt => rooms.slice(1).some(r => pt.x/TILE>r.x && pt.x/TILE<r.x+r.w-1 && pt.y/TILE>r.y && pt.y/TILE<r.y+r.h-1) &&
      grid[Math.floor(pt.y/TILE)][Math.floor(pt.x/TILE)]===T.FLOOR && !props.some(pr=>pr.hp>0&&dist(pr.x,pr.y,pt.x,pt.y)<18) &&
      !enemies.some(e=>e.hp>0&&dist(e.x,e.y,pt.x,pt.y)<20) && !pickups.some(pr=>dist(pr.x,pr.y,pt.x,pt.y)<18));
    const site=()=>sites.length?sites.splice(randInt(0,sites.length-1),1)[0]:null;
    if(depth===1 && player?.pourId==='blood_debt') {
      for(let n=0;n<2;n++){const pos=site();if(pos){enemies.push(makeEnemy('zombie',pos,depth,true));floor.initialFoes++;}}
      const pos=site();if(pos)props.push({type:'chest',...pos,hp:1});
    }
    if(depth>=1&&depth<=4&&Math.random()<.45){
      const cask=Math.random()<.5;
      if(cask){
        const barrels=props.filter(pr=>pr.type==='barrel'&&rooms.slice(1).some(r=>pr.x/TILE>r.x&&pr.x/TILE<r.x+r.w&&pr.y/TILE>r.y&&pr.y/TILE<r.y+r.h));
        const barrel=barrels.length?pick(barrels):null,pos=barrel?null:site();
        if(barrel){barrel.twitching=true;barrel.sprite='prop_twitch';}else if(pos)props.push({type:'barrel',...pos,hp:1,twitching:true,sprite:'prop_twitch'});
      }else{const pos=site();if(pos){const rat=makeEnemy('goldrat',pos,depth);Object.assign(rat,{hp:6+depth*2,maxHp:6+depth*2,escapeT:5.5,alert:false,trailCd:.55});enemies.push(rat);}}
    }
    const tab=options?.unpaidTab;
    if(tab&&tab.depth===depth){const pos=site();if(pos)pickups.push({kind:'unpaidTab',...pos,coins:tab.coins,weaponId:tab.weaponId,weaponMod:tab.weaponMod||null,killer:tab.killer||'',bob:0});}
  }
  floor.portals = [];
  function placePocketPortal(realmId, sprite, icon, label) {
    const sites = spawnTiles.filter(pt => rooms.slice(1).some(r => pt.x/TILE>r.x && pt.x/TILE<r.x+r.w-1 && pt.y/TILE>r.y && pt.y/TILE<r.y+r.h-1) &&
      !collidesWorld(floor,pt.x,pt.y,9) && !props.some(pr=>pr.hp>0&&dist(pr.x,pr.y,pt.x,pt.y)<24) &&
      !pickups.some(pr=>dist(pr.x,pr.y,pt.x,pt.y)<24) && floor.portals.every(pr=>dist(pr.x,pr.y,pt.x,pt.y)>=48) &&
      dist(pt.x,pt.y,stairsUpPos.x,stairsUpPos.y)>48 && (!stairsDownPos||dist(pt.x,pt.y,stairsDownPos.x,stairsDownPos.y)>48));
    if(sites.length) floor.portals.push({realmId,...pick(sites),sprite,icon,label,cleared:false,pocketFloor:null});
  }
  if(rooms.length>1){
    if(options?.forceMeadowPortal || options?.meadowTargetFloor!=null&&depth===options.meadowTargetFloor) placePocketPortal('meadow','prop_portal_meadow','ui_portal','Enter Verdant Rift');
    if(options?.forceVaultPortal || options?.vaultTargetFloor!=null&&depth===options.vaultTargetFloor) placePocketPortal('vault','prop_portal_vault','ui_vault_portal','Enter Gilded Breach');
  }
  floor.portal = floor.portals.find(p=>p.realmId==='meadow') || floor.portals[0] || null;
  floor.vaultPortal = floor.portals.find(p=>p.realmId==='vault') || null;
  return floor;
}

export function pickEnemyTypeForDepth(depth) {
  const cfg=CROWN_VAULT_FLOORS[depth];
  if(cfg) { const id=pick(cfg.pool);return id==='arbalist'?'crossbowman':id; }
  const weighted = [];
  for (const [id, def] of Object.entries(ENEMY_TYPES)) {
    if (def.specialOnly || def.minFloor > depth) continue;
    weighted.push(id);
    if (def.minFloor >= depth - 2) weighted.push(id, id);
  }
  return pick(weighted);
}

export function makeEnemy(type, { x, y }, depth, isInitial = false, isMini = false, isFloorBoss = false) {
  const def = ENEMY_TYPES[type];
  if (def.specialOnly) { isInitial = false; isMini = false; isFloorBoss = false; }
  const cfg = !def.specialOnly && CROWN_VAULT_FLOORS[depth];
  const scale = def.specialOnly ? 1 : cfg ? cfg.hpMult : 1 + (depth - 1) * 0.09;
  let hp = Math.max(2, Math.round(def.hp * scale * (isMini ? 0.45 : 1)));
  let spd = def.spd * (isMini ? 1.15 : 1) * (def.specialOnly ? 1 : 1 + (depth - 1) * 0.015);
  if(cfg) spd=Math.round(def.spd*cfg.spdMult);
  let dmg = def.dmg + (cfg?.dmgBonus || 0);
  let coins = isMini ? 4 : Math.round(def.coins * (1 + depth * 0.1));
  let size = isMini ? 11 : def.size;
  let wardenBuffs = null;
  let name = isMini ? 'Mini Sludge' : def.name;
  if (isInitial && !isMini) {
    const pool = ['hp', 'dmg', 'spd'];
    pool.splice(randInt(0, 2), 1);
    wardenBuffs = pool;
    const mult = isFloorBoss ? 1.5 : 1.2;
    if (wardenBuffs.includes('hp')) hp = Math.round(hp * mult);
    if (wardenBuffs.includes('dmg')) dmg = Math.max(1, Math.round(dmg * mult * 10) / 10);
    if (wardenBuffs.includes('spd')) spd *= mult;
    size = Math.round(size * (isFloorBoss ? 1.28 : 1.16));
    coins = Math.round(coins * (isFloorBoss ? 1.8 : 1.25));
    name = (isFloorBoss ? 'Crowned ' : 'Warden ') + def.name;
  }
  return {
    type, name, sprite: def.sprite, ai: def.ai,
    x, y, vx: 0, vy: 0, hp, maxHp: hp, spd, dmg, coins, size,
    specialOnly: Boolean(def.specialOnly), isInvader: Boolean(def.isInvader), isGoldRat: Boolean(def.isGoldRat), isEnt: Boolean(def.isEnt), isUnicorn: Boolean(def.isUnicorn), isGravelord: Boolean(def.isGravelord), knockResist: def.knockResist || 0,
    poisonCd: 2.0, summonCd: 4.0, laserCd: 3.2, laser: null,
    isMini, isInitial, isFloorBoss: Boolean(isFloorBoss && isInitial && !isMini), wardenBuffs,
    facing: 1, state: 'idle', stateT: rand(0.4, 1.4), atkCd: rand(0.5, 1.3),
    hurtFlash: 0, burnT: 0, burnTick: 0, slowT: 0, freezeT: 0, mudSlowT: 0,
    shieldUp: false, stolenCoins: 0, stolenItem: null,
    mineCd: rand(1.4, 2.4), iceCd: rand(2.2, 3.8), roamAngle: rand(0, Math.PI * 2), roamT: rand(0.8, 2.0),
    telegraphX: 0, telegraphY: 0, animT: rand(0, 10)
  };
}

export function spawnLootAt(pickups, x, y, depth, player = null, forceEquipment = false, opts = null) {
  if (!player || typeof player !== 'object') player = null;
  if (CROWN_VAULT_FLOORS[depth]) return spawnVaultLootAt(pickups, x, y, depth, player);
  const luck = player ? playerLuck(player) : 0;
  if (!forceEquipment) {
    const roll = Math.random();
    if (roll >= 0.56 + luck * 0.12) {
      if (roll < 0.78) {
        const dropped = { kind: 'vial', bonusId: pick(MAGIC_BONUSES).id, x, y, bob: rand(0, 6) };
        pickups.push(dropped);
        return dropped;
      }
      let first;
      const count = randInt(3, 6);
      for (let i = 0; i < count; i++) {
        const gem = Math.random() < 0.25;
        const dropped = { kind: gem ? 'gem' : 'coin', val: gem ? 25 : 8, x, y,
          vx: rand(-55, 55), vy: rand(-55, 55), bob: rand(0, 6) };
        pickups.push(dropped);
        first ||= dropped;
      }
      return first;
    }
  }
  if (player) {
    const owned = [];
    for (const wid of (player.weapons || [])) {
      if (WEAPONS[wid] && itemLevel(player, wid) < MAX_ITEM_LEVEL) owned.push({ kind: 'weapon', weaponId: wid });
    }
    if (HEADGEAR[player.headgear] && !HEADGEAR[player.headgear].bossOnly && itemLevel(player, player.headgear) < MAX_ITEM_LEVEL)
      owned.push({ kind: 'gear', gearId: player.headgear });
    if (SHOES[player.shoes] && itemLevel(player, player.shoes) < MAX_ITEM_LEVEL)
      owned.push({ kind: 'shoes', shoeId: player.shoes });
    if ((player.lampLevel || 1) < MAX_ITEM_LEVEL) owned.push({ kind: 'lamp' });
    if (owned.length && Math.random() < resonanceChance(player)) {
      const dropped = { ...pick(owned), x, y, bob: 0, lucky: true };
      pickups.push(dropped);
      return dropped;
    }
  }
  // Category odds stay independent of depth, luck and the weapon rarity table.
  const catRoll = Math.random();
  const position = { x, y, bob: 0 };
  let dropped;
  if (catRoll < 0.56) dropped = { kind: 'weapon', weaponId: player?.godforsaken ? 'katana' : pickWeightedWeapon(depth, luck), ...position };
  else if (catRoll < 0.73) dropped = { kind: 'gear', gearId: pick(Object.keys(HEADGEAR).filter(id => !HEADGEAR[id].bossOnly)), ...position };
  else if (catRoll < 0.90) dropped = { kind: 'shoes', shoeId: pick(Object.keys(SHOES)), ...position };
  else if (!player || (player.lampLevel || 1) < MAX_ITEM_LEVEL) dropped = { kind: 'lamp', ...position };
  else dropped = { kind: 'shoes', shoeId: pick(Object.keys(SHOES)), ...position };
  if(!player?.godforsaken && dropped.kind==='weapon')dropped.mod=rollWeaponMod(dropped.weaponId,luck,opts?.prefixMult||1);
  pickups.push(dropped);
  return dropped;
}

export function isTileSolid(floor, tx, ty) {
  if(floor.gates) for(let i=0;i<floor.gates.length;i++) {
    const g=floor.gates[i];if(g.closed&&g.tx===tx&&g.ty===ty)return true;
  }
  const tile = floor.grid[ty]?.[tx];
  if(floor.realmId==='meadow')return tile!==1&&tile!==2;
  return tile !== T.FLOOR && tile !== T.UP && tile !== T.DOWN;
}

export function isPointSolid(floor, x, y) {
  return isTileSolid(floor, Math.floor(x / TILE), Math.floor(y / TILE));
}

export function collidesWorld(floor, x, y, radius) {
  if (radius === 0) return isPointSolid(floor, x, y);
  const x1 = Math.floor((x - radius) / TILE), x2 = Math.floor((x + radius) / TILE);
  const y1 = Math.floor((y - radius) / TILE), y2 = Math.floor((y + radius) / TILE);
  if (isTileSolid(floor, x1, y1)) return true;
  if (x2 !== x1 && isTileSolid(floor, x2, y1)) return true;
  if (y2 === y1) return false;
  return isTileSolid(floor, x1, y2) || (x2 !== x1 && isTileSolid(floor, x2, y2));
}

// Boss artwork can be wider than a corridor. Use the movement hitbox for placement too.
export const enemyRadius = enemy => Math.min(enemy.size * 0.38, TILE / 2 - 1);

export function overlapsSpawnBox(point, player, radius = 0) {
  const edge = 2 * TILE + radius;
  return Math.abs(point.x - player.x) < edge && Math.abs(point.y - player.y) < edge;
}

export function findEnemyPlacement(floor, enemy, player, origin = enemy, maxSteps = Infinity) {
  const radius = enemyRadius(enemy);
  const clear = point => !overlapsSpawnBox(point, player, radius) &&
    !floor.props.some(p => p.hp > 0 && dist(p.x, p.y, point.x, point.y) < radius + 9) &&
    !floor.enemies.some(e => e !== enemy && e.hp > 0 && dist(e.x, e.y, point.x, point.y) < radius + enemyRadius(e));
  if (!collidesWorld(floor, enemy.x, enemy.y, radius) && clear(enemy) &&
      hasLineOfSight(floor, origin.x, origin.y, enemy.x, enemy.y)) return {x: enemy.x, y: enemy.y};

  // Search outwards through connected tiles. A split or summon stays near its source.
  const start = tileIndex(floor, origin);
  const visited = new Set([start]);
  let frontier = [start];
  for (let steps = 0; frontier.length && steps <= maxSteps; steps++) {
    const next = [];
    for (const index of frontier) {
      const x = index % floor.w, y = Math.floor(index / floor.w);
      const point = center(x, y);
      if (!collidesWorld(floor, point.x, point.y, radius) && clear(point)) return point;
      for (const [dx, dy] of CARDINAL_STEPS) {
        const neighbor = index + dx + dy * floor.w;
        if (visited.has(neighbor) || isTileSolid(floor, x + dx, y + dy)) continue;
        visited.add(neighbor);
        next.push(neighbor);
      }
    }
    frontier = next;
  }
  return null;
}

export function nearestWalkablePoint(floor, point, radius = 9) {
  let nearest = floor.spawnUp;
  let best = Infinity;
  for (let y = 0; y < floor.h; y++) {
    for (let x = 0; x < floor.w; x++) {
      if (isTileSolid(floor, x, y)) continue;
      const candidate = center(x, y);
      const distance = dist(point.x, point.y, candidate.x, candidate.y);
      if (distance < best && !collidesWorld(floor, candidate.x, candidate.y, radius)) {
        nearest = candidate;
        best = distance;
      }
    }
  }
  return nearest;
}

export function resolveWallStuck(floor, entity, radius) {
  if (!collidesWorld(floor, entity.x, entity.y, radius)) return false;
  for (let r = 2; r <= 16; r += 2) {
    for (let a = 0; a < 8; a++) {
      const ang = a * Math.PI / 4;
      const nx = entity.x + Math.cos(ang) * r;
      const ny = entity.y + Math.sin(ang) * r;
      if (!collidesWorld(floor, nx, ny, radius)) {
        entity.x = nx;
        entity.y = ny;
        return true;
      }
    }
  }
  const safe = nearestWalkablePoint(floor, entity, radius);
  entity.x = safe.x;
  entity.y = safe.y;
  return true;
}

export function updateFloorClearance(floor) {
  if (floor.isPocket) {
    let alive = 0;
    for (let i = 0; i < floor.enemies.length; i++) if (floor.enemies[i].hp > 0) alive++;
    floor.initialFoes = alive;
    return false;
  }
  floor.initialFoes = floor.enemies.filter(enemy => (floor.depth>=11 ? enemy.isVaultDefender : enemy.isInitial) && enemy.hp > 0).length;
  const opened = floor.depth > 0 && floor.depth !== FINAL_DEPTH && floor.depth < MAX_BONUS_DEPTH && !floor.stairsOpen && floor.initialFoes === 0;
  if (opened) floor.stairsOpen = true;
  if (floor.depth === 15 && !floor.royalPortal && !floor.enemies.some(e=>e.sovereignGuard&&e.hp>0)) {
    const room=floor.sovereignRoom;
    if(room) {
      floor.royalPortal={...center(room.cx,room.cy+1),active:true};
      for(const prop of (floor.props||[]))if(prop.sovereignChest)prop.locked=false;
    }
  }
  return opened;
}

export const PROP_HALF = 7;
export function collidesProps(floor, x, y, radius, prevX = null, prevY = null, mover = null) {
  if(floor?.residents) {
    for(const npc of floor.residents) {
      if(npc===mover) continue;
      const r=radius+(npc.petCd===undefined?8:5);
      if(Math.abs(x-npc.x)>=r || Math.abs(y-npc.y)>=r) continue;
      // Let an already overlapping body move out, e.g. after a stair arrival.
      if(prevX!==null && Math.abs(prevX-npc.x)<r && Math.abs(prevY-npc.y)<r &&
          (x-npc.x)**2+(y-npc.y)**2 >= (prevX-npc.x)**2+(prevY-npc.y)**2) continue;
      return true;
    }
  }
  const props = floor?.props;
  if (!props) return false;
  const reach = PROP_HALF + radius;
  for (let i = 0; i < props.length; i++) {
    const pr = props[i];
    if (pr.hp <= 0 || (pr.type !== 'barrel' && pr.type !== 'chest' && pr.type !== 'sahurCrate')) continue;
    if (Math.abs(x - pr.x) >= reach || Math.abs(y - pr.y) >= reach) continue;
    if (prevX !== null && prevY !== null && Math.abs(prevX-pr.x) < reach && Math.abs(prevY-pr.y) < reach &&
        (x-pr.x)**2 + (y-pr.y)**2 >= (prevX-pr.x)**2 + (prevY-pr.y)**2) continue;
    return true;
  }
  return false;
}

export function moveWithCollision(floor, entity, dx, dy, radius, blockProps = false) {
  let hitWall = false;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
  for (let i = 0; i < steps; i++) {
    const x = entity.x + dx / steps;
    if (dx && (collidesWorld(floor, x, entity.y, radius) || (blockProps && collidesProps(floor, x, entity.y, radius, entity.x, entity.y, entity)))) hitWall = true;
    else entity.x = x;
    const y = entity.y + dy / steps;
    if (dy && (collidesWorld(floor, entity.x, y, radius) || (blockProps && collidesProps(floor, entity.x, y, radius, entity.x, entity.y, entity)))) hitWall = true;
    else entity.y = y;
  }
  return hitWall;
}

export function hasLineOfSight(floor, x1, y1, x2, y2, radius = 0) {
  const steps = Math.max(1, Math.ceil(dist(x1, y1, x2, y2) / 6));
  for (let i = 0; i <= steps; i++) {
    const x = x1 + (x2 - x1) * i / steps;
    const y = y1 + (y2 - y1) * i / steps;
    if (collidesWorld(floor, x, y, radius)) return false;
  }
  return true;
}

// One breadth-first search serves both enemy movement and objective guidance.
export function getNavigation(floor, player) {
  const { w, h } = floor;
  const start = tileIndex(floor, player);
  // Switching aggro between bodies must not rebuild paths for every enemy.
  const slot = player.id === 2 ? 'partnerNavigation' : 'navigation';
  if (floor[slot]?.start === start) return floor[slot];

  const prev = new Int16Array(w * h).fill(-1);
  const cost = new Int16Array(w * h).fill(-1);
  const queue = [start];
  cost[start] = 0;
  for (let i = 0; i < queue.length; i++) {
    const index = queue[i];
    const x = index % w, y = Math.floor(index / w);
    for (const [dx, dy] of CARDINAL_STEPS) {
      if (isTileSolid(floor, x + dx, y + dy)) continue;
      const next = index + dx + dy * w;
      if (cost[next] !== -1) continue;
      prev[next] = index;
      cost[next] = cost[index] + 1;
      queue.push(next);
    }
  }
  return floor[slot] = { start, prev, cost };
}

export function tileIndex(floor, point) {
  return Math.floor(point.x / TILE) + Math.floor(point.y / TILE) * floor.w;
}

export function tilePoint(floor, index) {
  return center(index % floor.w, Math.floor(index / floor.w));
}

export function pickFleeHeading(floor, entity, player) {
  const nav = getNavigation(floor, player);
  const curIdx = tileIndex(floor, entity);
  const cx = curIdx % floor.w;
  const cy = Math.floor(curIdx / floor.w);
  const curCost = nav.cost[curIdx];
  let bestIdx = -1;
  let bestScore = -Infinity;
  for (const [dx, dy] of CARDINAL_STEPS) {
    const nx = cx + dx, ny = cy + dy;
    if (isTileSolid(floor, nx, ny)) continue;
    const nIdx = nx + ny * floor.w;
    const cost = nav.cost[nIdx];
    if (cost < 0) continue;
    const pt = tilePoint(floor, nIdx);
    const score = cost * 30 + dist(pt.x, pt.y, player.x, player.y);
    if (cost > curCost && score > bestScore) {
      bestScore = score;
      bestIdx = nIdx;
    }
  }
  if (bestIdx >= 0) {
    const target = tilePoint(floor, bestIdx);
    const current = tilePoint(floor, curIdx);
    if (current.y !== target.y && Math.abs(current.x - entity.x) > 2) target.y = current.y;
    if (current.x !== target.x && Math.abs(current.y - entity.y) > 2) target.x = current.x;
    return Math.atan2(target.y - entity.y, target.x - entity.x);
  }
  return Math.atan2(entity.y - player.y, entity.x - player.x);
}

export function freezeFloorArea(floor, cx, cy, radius, duration, fallback = null) {
  if (!floor?.grid) return;
  if (!floor.iceTimers) {
    floor.iceTimers = new Float32Array(floor.w * floor.h);
    floor.iceStyle = new Uint8Array(floor.w * floor.h);
  }

  if (radius <= 14) {
    let tx = Math.floor(cx / TILE);
    let ty = Math.floor(cy / TILE);
    if (isTileSolid(floor, tx, ty) && fallback) {
      tx = Math.floor(fallback.x / TILE);
      ty = Math.floor(fallback.y / TILE);
    }
    if (tx >= 0 && ty >= 0 && tx < floor.w && ty < floor.h && !isTileSolid(floor, tx, ty)) {
      const idx = ty * floor.w + tx;
      if (duration > floor.iceTimers[idx]) floor.iceTimers[idx] = duration;
      floor.iceStyle[idx] = 2;
      floor.hasIce = true;
    }
    return;
  }

  const minTx = Math.max(0, Math.floor((cx - radius) / TILE));
  const maxTx = Math.min(floor.w - 1, Math.ceil((cx + radius) / TILE));
  const minTy = Math.max(0, Math.floor((cy - radius) / TILE));
  const maxTy = Math.min(floor.h - 1, Math.ceil((cy + radius) / TILE));
  let frozeAny = false;

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (isTileSolid(floor, tx, ty)) continue;
      const pt = center(tx, ty);
      const d = dist(cx, cy, pt.x, pt.y);
      // Organic jagged pixel perimeter so frozen patches aren't rigid squares or smooth circles
      const jitter = Math.sin(tx * 12.7 + ty * 31.3) * 6.5;
      if (d > radius + jitter) continue;
      const idx = ty * floor.w + tx;
      const isDeep = d <= radius * 0.68 + jitter * 0.5;
      const tileDur = isDeep ? duration : duration * 0.85;
      if (tileDur > floor.iceTimers[idx]) floor.iceTimers[idx] = tileDur;
      floor.iceStyle[idx] = isDeep ? 2 : Math.max(floor.iceStyle[idx], 1);
      frozeAny = true;
    }
  }
  if (frozeAny) floor.hasIce = true;
}

export function isPointOnIce(floor, x, y) {
  if (!floor?.hasIce || !floor.iceTimers) return false;
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= floor.w || ty >= floor.h) return false;
  return floor.iceTimers[ty * floor.w + tx] > 0;
}

export function updateFloorIce(floor, dt) {
  if (!floor?.hasIce || !floor.iceTimers) return;
  const timers = floor.iceTimers;
  let any = false;
  for (let i = 0; i < timers.length; i++) {
    if (timers[i] > 0) {
      timers[i] -= dt;
      if (timers[i] > 0) any = true;
      else {
        timers[i] = 0;
        if (floor.iceStyle) floor.iceStyle[i] = 0;
      }
    }
  }
  floor.hasIce = any;
}

export function findVinePath(floor, fromPt, toPt, maxTiles = 10) {
  // Give the sampled sight ray enough clearance to avoid clipping stone corners.
  if (hasLineOfSight(floor, fromPt.x, fromPt.y, toPt.x, toPt.y, 2)) {
    return [{ x: toPt.x, y: toPt.y }];
  }
  const { w, h } = floor;
  const start = tileIndex(floor, fromPt);
  const goal = tileIndex(floor, toPt);
  if (start === goal) return [{ x: toPt.x, y: toPt.y }];

  const prev = new Map([[start, -1]]);
  const depth = new Map([[start, 0]]);
  const queue = [start];
  let found = false;

  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const d = depth.get(cur);
    if (d >= maxTiles) continue;
    const x = cur % w, y = Math.floor(cur / w);
    for (const [dx, dy] of CARDINAL_STEPS) {
      const nx = x + dx, ny = y + dy;
      if (isTileSolid(floor, nx, ny)) continue;
      const next = nx + ny * w;
      if (prev.has(next)) continue;
      prev.set(next, cur);
      depth.set(next, d + 1);
      if (next === goal) { found = true; break; }
      queue.push(next);
    }
    if (found) break;
  }

  if (!found) return null;
  const path = [];
  let cur = goal;
  while (cur !== start && cur !== -1) {
    path.push(tilePoint(floor, cur));
    cur = prev.get(cur);
  }
  path.reverse();
  if (path.length) path[path.length - 1] = { x: toPt.x, y: toPt.y };
  else path.push({ x: toPt.x, y: toPt.y });
  return path;
}


export function placeGravelordShrine(floor) {
  if (!floor?.rooms?.length || floor.depth < 2 || floor.depth > 9) return null;
  const distanceSq = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const candidates = [...floor.rooms].sort((a,b) =>
    Number(b.w >= 7 && b.h >= 7) - Number(a.w >= 7 && a.h >= 7) || b.w * b.h - a.w * a.h);
  for (const room of candidates) {
    const points = [];
    for (let ty = room.y + 1; ty < room.y + room.h - 1; ty++) {
      for (let tx = room.x + 1; tx < room.x + room.w - 1; tx++) {
        if (floor.grid[ty][tx] !== T.FLOOR) continue;
        const pt = center(tx,ty);
        if (collidesWorld(floor, pt.x, pt.y, 26)) continue;
        if ([...(floor.props || []), ...(floor.pickups || [])].some(o => distanceSq(pt, o) < 24 ** 2)) continue;
        if ([floor.stairsUpPos, floor.stairsDownPos, floor.spawnUp, floor.spawnDown].filter(Boolean).some(o => distanceSq(pt, o) < 48 ** 2)) continue;
        points.push(pt);
      }
    }
    points.sort((a,b) => distanceSq(a,center(room.cx,room.cy)) - distanceSq(b,center(room.cx,room.cy)));
    if (points.length) {
      floor.gravelordShrine = { ...points[0], state: 'idle', animT: 0, promptShown: false };
      return floor.gravelordShrine;
    }
  }
  // Dense fallback layouts still get a clear central altar, without moving stairs or quest chests.
  for (const room of [...floor.rooms].sort((a,b)=>b.w*b.h-a.w*a.h)) {
    const pt = center(room.cx,room.cy);
    if (floor.grid[room.cy][room.cx] !== T.FLOOR || collidesWorld(floor,pt.x,pt.y,9)) continue;
    if ((floor.props || []).some(o=>distanceSq(pt,o)<24**2)) continue;
    if ((floor.pickups || []).some(o=>distanceSq(pt,o)<24**2)) continue;
    floor.gravelordShrine = { ...pt, state: 'idle', animT: 0, promptShown: false };
    return floor.gravelordShrine;
  }
  return null;
}


export function spawnVaultLootAt(pickups, x, y, depth, player = null, source = 'floor') {
  const roll = Math.random(), position = { x, y, bob: rand(0, 6) };
  const baseDiamond = 0.12;
  const diamondChance = baseDiamond + (player ? playerLuck(player) : 0) * 0.16;
  let dropped;
  if (source === 'chest' && roll < diamondChance)
    dropped = { kind: 'diamond', sprite: 'item_diamond', val: 500, lucky: roll >= baseDiamond, ...position };
  else if (roll < 0.42) dropped = { kind: 'vial', bonusId: pick(VAULT_POTION_IDS), ...position };
  else if (roll < 0.58) {
    if (!player?.ultra) dropped = { kind: 'heart', ...position };
  } else dropped = { kind: 'coin', val: randInt(75, 180), ...position };
  if (dropped) pickups.push(dropped);
  return dropped;
}

function placeCrownStairs(floor) {
  const relic=floor.pickups.find(p=>p.kind==='reliquary');
  const sites=floor.spawnTiles.filter(p=>dist(p.x,p.y,floor.spawnUp.x,floor.spawnUp.y)>=72&&
    (!relic||dist(p.x,p.y,relic.x,relic.y)>=48)&&!floor.props.some(o=>dist(o.x,o.y,p.x,p.y)<24)&&!floor.pickups.some(o=>dist(o.x,o.y,p.x,p.y)<24));
  let pt=sites[0];
  if(!pt) for(const room of floor.rooms){const p=center(room.cx,room.cy);if(floor.grid[room.cy][room.cx]===T.FLOOR&&(!relic||dist(p.x,p.y,relic.x,relic.y)>=48)){pt=p;break;}}
  if(!pt) return;
  floor.crownStairs={...pt,tx:Math.floor(pt.x/TILE),ty:Math.floor(pt.y/TILE)};
  const offsets=[[0,1],[1,0],[0,-1],[-1,0]];
  floor.crownReturnPos=offsets.map(([x,y])=>({x:pt.x+x*TILE,y:pt.y+y*TILE})).find(p=>!collidesWorld(floor,p.x,p.y,9))||floor.spawnUp;
}

function seedCrownVault(floor,player) {
  const depth=floor.depth;
  const sites=floor.spawnTiles.filter(p=>dist(p.x,p.y,floor.spawnUp.x,floor.spawnUp.y)>=5*TILE&&
    !floor.props.some(o=>dist(o.x,o.y,p.x,p.y)<18));
  if(depth<=14) {
    const chests=floor.props.filter(p=>p.type==='chest');
    if(chests.length)pick(chests).crownJewelChance=[.45,.55,.65,.75][depth-11];
  }
  if(depth===11) {
    const corridors=[];
    for(let ty=1;ty<floor.h-1;ty++)for(let tx=1;tx<floor.w-1;tx++){
      const p=center(tx,ty);if(floor.grid[ty][tx]!==T.FLOOR||dist(p.x,p.y,floor.spawnUp.x,floor.spawnUp.y)<120)continue;
      const walls=CARDINAL_STEPS.filter(([dx,dy])=>isTileSolid(floor,tx+dx,ty+dy)).length;
      if(walls>=1&&!floor.props.some(o=>dist(o.x,o.y,p.x,p.y)<18))corridors.push(p);
    }
    floor.vaultMines=[];
    for(let n=randInt(4,6);n>0&&corridors.length;n--){const [p]=corridors.splice(randInt(0,corridors.length-1),1);floor.vaultMines.push({...p,r:12,blastR:44,armT:0,life:Infinity,kind:'royalMine'});}
  }
  if(depth===12) {
    const centers=floor.rooms.map(r=>center(r.cx,r.cy)).filter(p=>floor.grid[Math.floor(p.y/TILE)][Math.floor(p.x/TILE)]===T.FLOOR&&dist(p.x,p.y,floor.spawnUp.x,floor.spawnUp.y)>=120);
    floor.emberVents=[];const pool=[...centers,...sites];
    const count=randInt(6,9);
    for(let n=0;n<count&&pool.length;n++){
      const idx=n<centers.length?0:randInt(0,pool.length-1),[p]=pool.splice(idx,1),timer=(n/count*4.2+rand(0,.15))%4.2;
      floor.emberVents.push({...p,r:30,timer,period:4.2,phase:timer<2.5?'idle':timer<3.5?'warn':'burst'});
    }
  }
  if(depth===13) {
    const pool=[...sites];
    for (let n = randInt(4, 6); n > 0 && pool.length; n--) {
      const [p] = pool.splice(randInt(0, pool.length - 1), 1);
      stampBlightCluster(floor, Math.floor(p.x / TILE), Math.floor(p.y / TILE), randInt(3, 5), 8.5, true);
    }
  }
  if(depth===14)for(let n=0;n<3&&sites.length;n++)floor.pickups.push({kind:'vial',bonusId:pick(VAULT_POTION_IDS),...pick(sites),bob:rand(0,6)});
}


// Unlike movement/ice, blight excludes stairs as well as solid scenery.
export function isWalkableTile(floor, tx, ty) {
  return Boolean(floor?.grid && Number.isInteger(tx) && Number.isInteger(ty) &&
    tx >= 0 && ty >= 0 && tx < floor.w && ty < floor.h && floor.grid[ty]?.[tx] === T.FLOOR);
}

export function addBlightTile(floor, tx, ty, life = 8.5, permanent = false) {
  if (!isWalkableTile(floor, tx, ty)) return;
  const tiles = floor.blightTiles ||= [];
  const lookup = floor.blightLookup ||= new Map(tiles.map(tile => [tile.ty * floor.w + tile.tx, tile]));
  const key = ty * floor.w + tx;
  const existing = lookup.get(key);
  if (existing) {
    existing.life = Math.max(existing.life, life);
    existing.permanent ||= permanent;
    return existing;
  }
  if (!permanent && tiles.reduce((count, tile) => count + !tile.permanent, 0) >= 36) {
    const oldest = tiles.findIndex(tile => !tile.permanent);
    const [removed] = tiles.splice(oldest, 1);
    lookup.delete(removed.ty * floor.w + removed.tx);
  }
  const tile = { tx, ty, life, permanent };
  tiles.push(tile);
  lookup.set(key, tile);
  return tile;
}

// Grow a small connected, jagged cluster, bounded to two tiles from its center.
// This runs only on casts/floor generation; frame updates use the tile lookup.
export function stampBlightCluster(floor, tx, ty, count = 5, life = 8.5, permanent = false) {
  const candidates = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy <= 5 && isWalkableTile(floor, tx + dx, ty + dy)) {
        candidates.push({ tx: tx + dx, ty: ty + dy });
      }
    }
  }
  const seed = candidates.findIndex(tile => tile.tx === tx && tile.ty === ty);
  if (!candidates.length) return 0;
  const chosen = [candidates.splice(seed >= 0 ? seed : 0, 1)[0]];
  while (chosen.length < count) {
    const frontier = candidates.filter(tile => chosen.some(other =>
      Math.abs(other.tx - tile.tx) + Math.abs(other.ty - tile.ty) === 1));
    if (!frontier.length) break;
    const next = pick(frontier);
    chosen.push(next);
    candidates.splice(candidates.indexOf(next), 1);
  }
  for (const tile of chosen) addBlightTile(floor, tile.tx, tile.ty, life, permanent);
  return chosen.length;
}

// At most 45 samples; only the returned endpoint object is allocated.
export function raycastBeam(floor, x0, y0, angle, maxDist = 360) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  let endX = x0, endY = y0;
  if (isPointSolid(floor, x0, y0)) return { endX, endY, hitWall: true };
  for (let d = 8; d < maxDist + 8; d += 8) {
    const step = Math.min(d, maxDist);
    const x = x0 + dx * step, y = y0 + dy * step;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    const prevTx = Math.floor(endX / TILE), prevTy = Math.floor(endY / TILE);
    if (tx !== prevTx && ty !== prevTy) {
      // An 8px diagonal can cross a thin corner between samples. Check the
      // intermediate cell too, without adding ray steps or allocating points.
      const crossX = ((dx > 0 ? tx : prevTx) * TILE - endX) / (x - endX);
      const crossY = ((dy > 0 ? ty : prevTy) * TILE - endY) / (y - endY);
      if ((crossX <= crossY && isTileSolid(floor, tx, prevTy)) ||
          (crossY <= crossX && isTileSolid(floor, prevTx, ty))) return { endX, endY, hitWall: true };
    }
    if (isTileSolid(floor, tx, ty)) return { endX, endY, hitWall: true };
    endX = x; endY = y;
    if (step === maxDist) break;
  }
  return { endX, endY, hitWall: false };
}

export function generateMeadowPocketFloor(sourceDepth=2,player=null){
  const w=13,h=11,grid=Array.from({length:h},()=>Array(w).fill(0));
  for(let y=2;y<=8;y++)for(let x=2;x<=10;x++)if(!((x===2||x===10)&&(y===2||y===8)))grid[y][x]=1;
  for(let x=3;x<=9;x++)grid[5][x]=2;for(let y=3;y<=7;y++)grid[y][6]=2;
  const totems=[{tx:2,ty:5,dx:1,dy:0},{tx:10,ty:5,dx:-1,dy:0},{tx:6,ty:2,dx:0,dy:1},{tx:6,ty:8,dx:0,dy:-1}];
  for(const t of totems)grid[t.ty][t.tx]=3;
  const ent=makeEnemy('ent',center(6,5),sourceDepth);Object.assign(ent,{ironbark:2,maxIronbark:2,stunT:0,hp:18+sourceDepth*3,maxHp:18+sourceDepth*3,isInitial:true,isFloorBoss:false});
  const enemies=[ent];for(const [x,y] of [[4,3],[8,7]]){const e=makeEnemy('unicorn',center(x,y),sourceDepth);Object.assign(e,{hp:10+sourceDepth*2,maxHp:10+sourceDepth*2,isInitial:true,isFloorBoss:false});enemies.push(e);}
  const start=center(3,6);
  return {depth:sourceDepth,sourceDepth,w,h,grid,isPocket:true,realmId:'meadow',daylight:true,cleared:false,
    start,spawnUp:start,spawnDown:start,stairsUpPos:null,stairsDownPos:null,stairsOpen:true,initialFoes:3,respawnTimer:Infinity,
    props:[],pickups:[],enemies,rooms:[{x:2,y:2,w:9,h:7}],explored:Array.from({length:h},()=>Array(w).fill(true)),
    totems,plates:[{tx:4,ty:5,totemIdx:0,windup:0,cooldown:0},{tx:8,ty:5,totemIdx:1,windup:0,cooldown:0},{tx:6,ty:3,totemIdx:2,windup:0,cooldown:0},{tx:6,ty:7,totemIdx:3,windup:0,cooldown:0}],
    returnPortal:{...center(3,7),sprite:'prop_portal_meadow'},shrine:{...center(9,3),sprite:'prop_shrine_meadow',locked:true,opened:false},
    torches:[],pipes:[],cats:[],blightTiles:[],blightLookup:new Map(),iceTimers:new Float32Array(w*h),iceStyle:new Uint8Array(w*h),hasIce:false};
}

export const VAULT_RAW_MAP = [
  '#####################','#########a#Sa########','########......#######',
  '###S#S##......###...#','#..p.p.#......#xx...#','#......G......Kxx...#',
  '#...p..#......#xx...#','####S###......###...#','########......#######',
  '#########aS#a########','#####################'
];
export function setPocketGate(floor, gate, closed) {
  gate.closed=closed;
  // Invalidate only the existing navigation cache when topology actually changes.
  floor.navigation=floor.partnerNavigation=null;
}
export function generateVaultPocketFloor(sourceDepth=2,player=null) {
  const w=21,h=11,grid=VAULT_RAW_MAP.map(row=>Array.from(row,c=>c==='#'||c==='S'?0:1));
  const start=center(2,5),skeleton=makeEnemy('skeleton',center(3,6),sourceDepth);
  skeleton.hp=skeleton.maxHp=5+sourceDepth*2;
  const pickups=[];
  for(const [x,y] of [[8,3],[13,3],[8,7],[13,7]])pickups.push({kind:'coin',...center(x,y),val:35,bob:0});
  for(const [x,y] of [[17,3],[18,3],[19,3],[17,7],[18,7]])pickups.push({kind:'coin',...center(x,y),val:45,bob:0});
  const spikes=[];for(let tx=15;tx<=16;tx++)for(let ty=4;ty<=6;ty++)spikes.push({tx,ty,phaseOffset:tx===15?0:1.2});
  return {w,h,grid,depth:sourceDepth,sourceDepth,isPocket:true,realmId:'vault',daylight:true,rawMap:VAULT_RAW_MAP,cleared:false,
    ambushActive:false,ambushCleared:false,hasVaultKey:false,bgCache:null,spikeTime:0,
    start,spawnUp:start,spawnDown:start,stairsUpPos:null,stairsDownPos:null,stairsOpen:true,respawnTimer:Infinity,
    enemies:[skeleton],initialFoes:0,props:[],pickups,rooms:[{x:1,y:1,w:19,h:9}],explored:Array.from({length:h},()=>Array(w).fill(true)),
    gates:[{tx:7,ty:5,...center(7,5),kind:'iron',closed:false},{tx:14,ty:5,...center(14,5),kind:'brass',closed:true}],
    slits:[{tx:3,ty:3,dx:0,dy:1},{tx:5,ty:3,dx:0,dy:1},{tx:4,ty:7,dx:0,dy:-1}],
    plates:[{tx:3,ty:4,slitIdx:0,windup:0,cooldown:0},{tx:5,ty:4,slitIdx:1,windup:0,cooldown:0},{tx:4,ty:6,slitIdx:2,windup:0,cooldown:0}],
    rhythmicSlits:[{tx:11,ty:1,dx:0,dy:1,timer:1,windup:0},{tx:10,ty:9,dx:0,dy:-1,timer:2.2,windup:0}],
    ambushAlcoves:[center(9,1),center(12,1),center(9,9),center(12,9)],
    vaultKey:{x:10*TILE+24,y:5*TILE+12,taken:false},spikes,
    vaultChest:{...center(18,5),sprite:'prop_vault_chest',opened:false},
    returnPortal:{...center(1,5),sprite:'prop_portal_vault'},exitPortal:{...center(19,7),sprite:'prop_portal_vault'},
    torches:[],pipes:[],cats:[],blightTiles:[],blightLookup:new Map(),iceTimers:new Float32Array(w*h),iceStyle:new Uint8Array(w*h),hasIce:false};
}
