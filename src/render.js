import { drawIntent, rivalCues } from './rival.js?v=1';
import { paintGallery, sash, showRelic } from './gallery-art.js?v=1';
import { paintOrrery, star, halo, chart } from './orrery-art.js?v=2';
import { readings } from './orrery.js?v=2';
import { paintBelfry, bell, plume, cue, cues } from './belfry-art.js?v=1';
import { createMangaOverlay, paintScreen, paintMat, paintTorii } from './manga.js?v=1';
import { NEON } from './party.js?v=7';
import { paintWardenDetails, wardenSpriteSize } from './warden-art.js';
import { getEnemyBob, getEnemySprite, usesWardenSkin, wardenBodySprite } from './enemy-body.js?v=12';
import { vaultSpikeState, SUNLIT_DEW_PASSIVE, WEAPON_MODS, CROWN_VAULT_FLOORS, isWearingLegendaryCrown, isRollerProtected, activeWeapon, HEADGEAR, SHOES, WEAPONS, MAX_ITEM_LEVEL, DUNGEON_PALETTES } from './content.js?v=39';
import { SPRITES } from './sprites.js?v=36';
import { TILE, FINAL_DEPTH, clamp, dist, rand } from './util.js?v=26';
import { T, isWalkableTile, getNavigation, hasLineOfSight, tileIndex, tilePoint } from './world.js?v=100';

const GHOST_SEGMENTS = [0,0.18,0.42,0.70,1];
const GHOST_HEIGHTS = [2,3,4,6];
const GHOST_COLORS = ['#9cf5b2','#d9d48c','#e3c76b','#e3c76b'];

export function createRenderer(canvas, {highDpi = true, performanceMode = false} = {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined' || !canvas?.getContext) {
    return { draw() {} };
  }
  const viewport = canvas.parentElement;
  const ctx = canvas.getContext('2d', {alpha: false});
  if (!ctx || !viewport) return { draw() {} };
  let manga;
  const lightCanvas = document.createElement('canvas');
  const light = lightCanvas.getContext('2d');
  const glitchCanvas = document.createElement('canvas');
  const glitchCtx = glitchCanvas.getContext('2d');
  if (!light || !glitchCtx) return { draw() {} };
  const LIGHT_SCALE = 0.5;
  const FULL_HD_PIXELS = 1920 * 1080;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)') || { matches: false };
  const flashCache = new Map();
  function getFlashSprite(name) {
    let cached = flashCache.get(name);
    if (cached) return cached;
    const src = SPRITES[name];
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    flashCache.set(name, c);
    return c;
  }

  const thermalSpriteCache = new Map();
  function getThermalSprite(name) {
    let cached = thermalSpriteCache.get(name);
    if (cached) return cached;
    const src = SPRITES[name];
    if (!src) return null;
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = '#ff2a3c';
    g.fillRect(0, 0, c.width, c.height);
    thermalSpriteCache.set(name, c);
    return c;
  }

  const vialSpriteCache = new Map();
  function getVialSprite(pal) {
    if (!pal) return SPRITES.vial;
    const key = pal.body;
    let cached = vialSpriteCache.get(key);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 11;
    const g = c.getContext('2d');
    const map = { o: '#140e21', b: '#a86e3b', w: '#e6f5ff', p: pal.body, c: pal.hi, d: pal.dark };
    const rows = [
      '......oooo......', '.....obbbbo.....', '......owwo......', '.....owppwo.....',
      '....owppcpwo....', '...owppccppwo...', '...owppppdpwo...', '....owppddwo....',
      '.....oooooo.....'
    ];
    rows.forEach((row, y) => {
      for (let x = 0; x < 16; x++) {
        const col = map[row[x]];
        if (!col) continue;
        g.fillStyle = col;
        g.fillRect(x, y, 1, 1);
      }
    });
    vialSpriteCache.set(key, c);
    return c;
  }

  const wardenSpriteCache = new Map();
  function getWardenSprite(enemyType, spriteName, buffs, isBoss) {
    const key = enemyType + '|' + spriteName + '|' + (isBoss ? 'B:' : 'W:') + [...buffs].sort().join('+');
    let cached = wardenSpriteCache.get(key);
    if (cached) return cached;

    const src = SPRITES[spriteName];
    const c = document.createElement('canvas');
    c.width = 18;
    c.height = 18;
    const g = c.getContext('2d');
    g.drawImage(src, 1, 1);
    const img = g.getImageData(0, 0, 18, 18);
    const d = img.data;

    const hasHp = buffs.includes('hp');
    const hasDmg = buffs.includes('dmg');
    const hasSpd = buffs.includes('spd');
    const buffTrim = hasHp && hasDmg ? '#cf2b42' : hasHp && hasSpd ? '#9b5de5' : '#cfd8e8';
    const lerp = (a, b, t) => Math.round(a + (b - a) * t);

    // Keep skeletons and ash wraiths on the exact existing gothic luminance-ramp recolor
    const useClassicRamp = enemyType === 'skeleton' || enemyType === 'dreadSkeleton' || enemyType === 'wraith';

    let low, mid, high;
    if (useClassicRamp) {
      if (hasHp && hasDmg) {
        low  = [24, 10, 16];
        mid  = isBoss ? [150, 26, 44] : [118, 28, 44];
        high = isBoss ? [232, 134, 146] : [206, 126, 138];
      } else if (hasHp && hasSpd) {
        low  = [16, 10, 30];
        mid  = isBoss ? [102, 42, 168] : [84, 42, 142];
        high = isBoss ? [204, 152, 248] : [182, 142, 224];
      } else {
        low  = [14, 16, 26];
        mid  = isBoss ? [72, 86, 118] : [64, 76, 104];
        high = isBoss ? [216, 226, 242] : [188, 198, 218];
      }
    } else if (enemyType === 'zombie') {
      // Zombies stay rotten green or corpse grey
      if (hasHp && hasDmg) { low = [16, 28, 14]; mid = [64, 106, 46]; high = [142, 186, 112]; }
      else if (hasHp && hasSpd) { low = [20, 24, 22]; mid = [82, 92, 88]; high = [164, 174, 168]; }
      else { low = [18, 26, 18]; mid = [72, 98, 68]; high = [156, 176, 144]; }
    } else if (enemyType === 'sludge' || enemyType === 'spitter') {
      // Slimes & crawlers stay toxic green / bilge / dark chitin
      if (hasHp && hasDmg) { low = [10, 26, 12]; mid = [36, 116, 44]; high = [138, 232, 92]; }
      else if (hasHp && hasSpd) { low = [8, 22, 20]; mid = [26, 98, 76]; high = [112, 224, 168]; }
      else { low = [18, 24, 10]; mid = [84, 108, 34]; high = [186, 212, 96]; }
    } else if (enemyType === 'wolf' || enemyType === 'bear' || enemyType === 'bat') {
      // Beasts keep dark charcoal / ashen / deep russet pelts
      if (hasHp && hasDmg) { low = [18, 12, 12]; mid = [72, 42, 36]; high = [148, 104, 92]; }
      else if (hasHp && hasSpd) { low = [14, 14, 18]; mid = [56, 58, 68]; high = [142, 148, 164]; }
      else { low = [16, 14, 12]; mid = [66, 56, 46]; high = [156, 142, 122]; }
    } else if (enemyType === 'ogre') {
      // Ogres keep bruised slate-moss troll skin
      low = [16, 22, 18];
      mid = hasHp && hasDmg ? [64, 82, 54] : [60, 74, 72];
      high = [148, 166, 134];
    } else if (enemyType === 'mummy') {
      // Mummies keep ancient charred / ash burial bandages
      low = [22, 18, 15];
      mid = hasHp && hasDmg ? [102, 86, 68] : [96, 92, 84];
      high = [196, 184, 156];
    } else if (enemyType === 'minotaur') {
      // Minotaurs keep obsidian-black / dark iron-bull hide
      low = [14, 10, 10];
      mid = hasHp && hasDmg ? [82, 32, 26] : [52, 44, 46];
      high = [174, 142, 118];
    } else if (enemyType === 'knight' || enemyType === 'crossbowman' || enemyType === 'thief' || enemyType === 'dynamiter') {
      // Martial enemies get blackened forged iron / gunmetal armor
      low = [12, 13, 18];
      mid = hasHp && hasDmg ? [68, 56, 62] : [58, 64, 76];
      high = [166, 174, 188];
    } else if (enemyType === 'lich') {
      // Lich keeps ancient frost-blackened bone & deep glacial navy
      low = [8, 14, 24];
      mid = [40, 76, 110];
      high = [194, 232, 248];
    } else {
      // Vampires, Warlocks, Void Warlocks, Cultists: pitch obsidian robes with subtle tint
      low = [10, 8, 14];
      mid = hasHp && hasDmg ? [78, 22, 34] : hasHp && hasSpd ? [54, 28, 86] : [48, 44, 62];
      high = [198, 182, 196];
    }

    for (let y = 1; y < 17; y++) {
      for (let x = 1; x < 17; x++) {
        const i = (y * 18 + x) * 4;
        if (d[i + 3] < 20) continue;
        const r = d[i], gr = d[i + 1], b = d[i + 2];
        const maxC = Math.max(r, gr, b);
        const minC = Math.min(r, gr, b);
        const lum = (0.299 * r + 0.587 * gr + 0.114 * b) / 255;
        const sat = (maxC - minC) / 255;

        const inFace = y >= 3 && y <= 8 && x >= 4 && x <= 13;
        const isEye = inFace && ((sat > 0.34 && lum > 0.20) || (lum > 0.80 && (x === 6 || x === 7 || x === 10 || x === 11)));
        if (isEye) {
          d[i] = isBoss ? 255 : 240;
          d[i + 1] = isBoss ? 24 : 22;
          d[i + 2] = isBoss ? 48 : 42;
          continue;
        }
        if (lum < 0.16) {
          d[i] = 8; d[i + 1] = 5; d[i + 2] = 11;
          continue;
        }

        const t = clamp((lum - 0.16) / 0.84, 0, 1);
        const seg = t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45;
        const from = t < 0.55 ? low : mid;
        const to = t < 0.55 ? mid : high;
        d[i] = lerp(from[0], to[0], seg);
        d[i + 1] = lerp(from[1], to[1], seg);
        d[i + 2] = lerp(from[2], to[2], seg);
      }
    }
    g.putImageData(img, 0, 0);

    paintWardenDetails(enemyType, buffTrim, (color, x, y, w = 1, h = 1) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    });


    wardenSpriteCache.set(key, c);
    return c;
  }

  const glowStamp = document.createElement('canvas');
  glowStamp.width = glowStamp.height = 128;
  const glowCtx = glowStamp.getContext('2d');
  const baseGrad = glowCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
  baseGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  baseGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.45)');
  baseGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  glowCtx.fillStyle = baseGrad;
  glowCtx.fillRect(0, 0, 128, 128);
  const floorPaletteCache = new Map();
  function getFloorPalette(theme, depth) {
    if(CROWN_VAULT_FLOORS[depth])return CROWN_VAULT_FLOORS[depth].palette;
    const th = theme || DUNGEON_PALETTES[0];
    const key = th.id + ':' + depth;
    let cached = floorPaletteCache.get(key);
    if (cached) return cached;
    const t = clamp((depth - 1) / Math.max(1, FINAL_DEPTH - 1), 0, 1);
    const mix = (a, b) => [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
    const rgb = c => 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
    const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
    const s = th.shallow, d = th.deep;
    const fog = mix(s.fog, d.fog);
    cached = {
      floorA: rgb(mix(s.floorA, d.floorA)),
      floorB: rgb(mix(s.floorB, d.floorB)),
      wallFace: rgb(mix(s.wallFace, d.wallFace)),
      wallTop: rgb(mix(s.wallTop, d.wallTop)),
      voidBg: rgb(mix(s.voidBg, d.voidBg)),
      pillarBody: rgb(mix(s.pillarBody, d.pillarBody)),
      pillarTop: rgb(mix(s.pillarTop, d.pillarTop)),
      accent: rgba(mix(s.accent, d.accent), 0.18 + t * 0.14),
      fog
    };
    floorPaletteCache.set(key, cached);
    return cached;
  }

  // Build the goggle vignette only on resize, never inside a draw call.
  const nightvisionVignette = document.createElement('canvas');
  const vignetteCtx = nightvisionVignette.getContext('2d');
  let width = 0, height = 0, zoom;

  const sceneScales = [1, 0.8, 0.65];
  let scaleIndex = 0;
  let sampleMs = 0, lateFrames = 0, lateMs = 0, smoothMs = 0;

  function setDisplayOptions(options) {
    if (highDpi === options.highDpi && performanceMode === options.performanceMode) return;
    highDpi = options.highDpi;
    performanceMode = options.performanceMode;
    scaleIndex = sampleMs = lateFrames = lateMs = smoothMs = 0;
    resize();
  }

  function observeFrame(interval) {
    if (!performanceMode) return;
    // Ignore pauses and long interruptions. Several late frames must agree before resizing.
    if (!(interval > 0) || interval > 250) {
      sampleMs = lateFrames = lateMs = smoothMs = 0;
      return;
    }
    sampleMs += interval;
    if (interval > 20) {
      lateFrames++;
      lateMs += interval;
    }
    if (sampleMs < 500) return;
    const previousIndex = scaleIndex;
    smoothMs = lateMs < sampleMs * 0.1 ? smoothMs + sampleMs : 0;
    if (lateFrames >= 3 && lateMs >= sampleMs * 0.3) {
      scaleIndex = Math.min(scaleIndex + 1, sceneScales.length - 1);
    } else if (smoothMs >= 12000 && scaleIndex > 0) {
      scaleIndex--;
    }
    sampleMs = lateFrames = lateMs = 0;
    if (scaleIndex !== previousIndex) {
      smoothMs = 0;
      resize();
    }
  }

  function resize() {
    const { clientWidth, clientHeight } = viewport;
    if (!clientWidth || !clientHeight) return;
    const viewportChanged = width !== clientWidth || height !== clientHeight;
    width = clientWidth;
    height = clientHeight;

    let density = highDpi ? window.devicePixelRatio || 1 : 1;
    if (performanceMode && highDpi) {
      const extraDensityLimit = Math.max(1, Math.sqrt(FULL_HD_PIXELS / (width * height)));
      density = Math.min(density, 1.5, extraDensityLimit);
    }
    const scale = sceneScales[scaleIndex];
    const sceneWidth = Math.max(1, Math.round(width * density * scale));
    const sceneHeight = Math.max(1, Math.round(height * density * scale));
    if (viewportChanged || canvas.width !== sceneWidth || canvas.height !== sceneHeight) {
      canvas.width = sceneWidth;
      canvas.height = sceneHeight;
      ctx.setTransform(sceneWidth / width, 0, 0, sceneHeight / height, 0, 0);
      ctx.imageSmoothingEnabled = false;
    }
    const lightWidth = Math.max(1, Math.round(width * LIGHT_SCALE * scale));
    const lightHeight = Math.max(1, Math.round(height * LIGHT_SCALE * scale));
    if (lightCanvas.width !== lightWidth) lightCanvas.width = lightWidth;
    if (lightCanvas.height !== lightHeight) lightCanvas.height = lightHeight;

    if (!viewportChanged) return;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    glitchCanvas.width = Math.max(1, Math.round(width * 0.5));
    glitchCanvas.height = Math.max(1, Math.round(height * 0.5));
    glitchCtx.imageSmoothingEnabled = true;
    nightvisionVignette.width = Math.max(1, Math.round(width * LIGHT_SCALE));
    nightvisionVignette.height = Math.max(1, Math.round(height * LIGHT_SCALE));
    const vw = nightvisionVignette.width, vh = nightvisionVignette.height;
    const vg = vignetteCtx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.34,
      vw / 2, vh / 2, Math.max(vw, vh) * 0.68);
    vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vg.addColorStop(1, 'rgba(2, 16, 6, 0.55)');
    vignetteCtx.fillStyle = vg;
    vignetteCtx.fillRect(0, 0, vw, vh);
  }

  function rect(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function circle(color, x, y, radius) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  }

  function shadow(x, y, rx, ry) {
    ctx.fillStyle = '#0007';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    ctx.fill();
  }

  function outline(color, x, y, w, h) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
  }

  function drawSprite(name, x, y, w = 16, h = w) {
    ctx.drawImage(SPRITES[name], Math.floor(x - w / 2), Math.floor(y - h / 2), w, h);
  }

  function drawBlightTile(tile, time) {
    const { tx, ty } = tile;
    const x = tx * TILE, y = ty * TILE;
    const fade = tile.permanent ? 1 : clamp(tile.life / 1.2, 0, 1);
    const h = ((tx * 73856093) ^ (ty * 19349663)) & 255;
    rect('rgba(10,18,14,' + (0.80 * fade) + ')', x, y, TILE, TILE);
    rect('rgba(20,48,34,' + (0.68 * fade) + ')', x + 2, y + 2, TILE - 4, TILE - 4);
    ctx.fillStyle = 'rgba(4,9,7,' + (0.72 * fade) + ')';
    ctx.fillRect(x + 1, y + 1, TILE - 2, 1);
    ctx.fillRect(x + 1, y + TILE - 2, TILE - 2, 1);
    ctx.fillStyle = 'rgba(107,224,142,' + (0.48 * fade) + ')';
    const vx = x + 5 + (h % 4) * 3, vy = y + 6 + ((h >> 2) % 4) * 3;
    ctx.fillRect(vx, y + 4, 1, vy - y - 3);
    ctx.fillRect(vx, vy, 7, 1);
    ctx.fillRect(vx + 6, vy, 1, 4);
    rect('rgba(200,255,218,' + (0.40 * fade * (0.65 + Math.sin(time * 3 + h) * 0.35)) + ')',
      x + 4 + h % 15, y + 4 + (h >> 3) % 15, 1, 1);
  }

  // The grid is fixed after generation. Keep one world-resolution bitmap for the active floor.
  const terrain = document.createElement('canvas');
  const terrainCtx = terrain.getContext('2d');
  const animatedTiles = [];
  let terrainFloor, terrainPalette, terrainShow, terrainVow;
  function paintTerrain(floor, pal) {
    terrain.width = floor.w * TILE;
    terrain.height = floor.h * TILE;
    animatedTiles.length = 0;
    const tavern = floor.depth === 0;
    const colors = tavern ? ['#6e4529', '#633c23'] : floor.daylight ? null : [pal.floorA || pal.floor, pal.floorB || pal.floorAlt];
    function fill(color, x, y, w, h) {
      terrainCtx.fillStyle = color;
      terrainCtx.fillRect(x, y, w, h);
    }
    if(floor.towerLevel) {
      if(floor.gallery) paintGallery(terrainCtx,fill,terrainVow);
      else if(floor.orrery) paintOrrery(terrainCtx,fill,terrainVow);
      else paintBelfry(terrainCtx,fill,terrainVow);
      animatedTiles.push({tile:T.DOWN,x:168,y:264});
      terrainFloor=floor;
      terrainPalette=pal;
      return;
    }
    for (let ty = 0; ty < floor.h; ty++) {
      for (let tx = 0; tx < floor.w; tx++) {
        const tile = floor.grid[ty][tx];
        const x = tx * TILE, y = ty * TILE;
        if(floor.realmId==='meadow'){
          const hash=(tx*31+ty*17)&7;
          if(tile===0){
            fill(hash<4?'#175187':'#1b5a94',x,y,TILE,TILE);
            if(floor.grid[ty-1]?.[tx]>0){fill('#8a6b42',x,y,TILE,5);fill('#5bc0eb',x,y+5,TILE,2);fill('#d9f7ff',x+3,y+7,9,1);}
            if(floor.grid[ty+1]?.[tx]>0){fill('#2577b5',x,y+TILE-5,TILE,5);fill('#d9f7ff',x+6,y+TILE-4,9,1);}
            if(floor.grid[ty]?.[tx-1]>0)fill('#5bc0eb',x,y,3,TILE);
            if(floor.grid[ty]?.[tx+1]>0)fill('#2577b5',x+TILE-3,y,3,TILE);
            if(hash<3){fill('#8ce0ff',x+5+hash*2,y+12,7,1);fill('#5bc0eb',x+8,y+15,4,1);}
          }else{
            fill(hash<4?'#3d8f44':'#469e4d',x,y,TILE,TILE);
            if(floor.grid[ty-1]?.[tx]===0)fill('#70c763',x,y,TILE,2);
            if(floor.grid[ty+1]?.[tx]===0)fill('#246b36',x,y+TILE-3,TILE,3);
            if(floor.grid[ty]?.[tx-1]===0)fill('#70c763',x,y,2,TILE);
            if(floor.grid[ty]?.[tx+1]===0)fill('#246b36',x+TILE-2,y,2,TILE);
            if(tile===1&&hash<3){fill('#276d37',x+6,y+15,1,3);fill('#f5f7df',x+4,y+12,5,2);fill('#ffe678',x+6,y+11,1,4);}
            if(tile===2){fill('#6e6c61',x+1,y+1,TILE-2,TILE-2);fill('#a8a596',x+2,y+2,9,20);fill('#cfcbb8',x+12,y+2,10,9);fill('#a8a596',x+12,y+12,10,10);fill('#69935d',x+3,y+19,3,2);}
            if(tile===3){fill('#354b3c',x+3,y+4,18,19);fill('#738474',x+4,y+2,16,19);fill('#b7c8a4',x+5,y+2,14,4);fill('#3a5443',x+6,y+7,12,10);fill('#e8b33c',x+8,y+10,8,2);fill('#82a36d',x+4,y+18,5,2);}
          }
          continue;
        }
        if (tile === T.WALL) {
          if (floor.grid[ty + 1]?.[tx] !== undefined && floor.grid[ty + 1][tx] !== T.WALL) {
            if (terrainVow) {
              paintScreen(fill,x,y);
              continue;
            }
            fill(tavern ? '#4a2e20' : (pal.wallFace || pal.wall), x, y, TILE, TILE);
            fill(tavern ? '#6b422a' : pal.wallTop, x, y, TILE, 7);
            fill('#0006', x, y + 13, TILE, 1);
            fill('#0006', x + (tx % 2 ? 10 : 16), y + 7, 1, 6);
            fill('#0006', x + (tx % 2 ? 18 : 6), y + 14, 1, 10);
          } else fill(tavern ? '#211410' : (pal.voidBg || '#08060e'), x, y, TILE, TILE);
          continue;
        }

        const hash = (tx * 31 + ty * 17) & 7;
        fill(colors[hash < 4 ? 0 : 1], x, y, TILE, TILE);
        if (tavern) {
          fill('#4f2e19', x, y + 11, TILE, 1);
          fill('#4f2e19', x, y + 23, TILE, 1);
        } else {
          fill('#0004', x, y, TILE, 1);
          fill('#0004', x, y, 1, TILE);
          if (hash === 0) fill(pal.accent, x + 4, y + 5, 5, 3);
        }

        if (terrainVow && tile===T.FLOOR) paintMat(fill,x,y,tavern);
        switch (tile) {
          case T.PILLAR:
            fill(tavern ? '#52321e' : (pal.pillarBody || pal.wall), x + 3, y + 2, TILE - 6, TILE - 4);
            fill(tavern ? '#8a5938' : (pal.pillarTop || pal.wallTop), x + 3, y + 2, TILE - 6, 6);
            fill('#b8863b', x + 3, y + 10, TILE - 6, 2);
            break;
          case T.BAR:
            fill('#522c18', x, y + 2, TILE, TILE - 2);
            fill('#995c32', x, y + 2, TILE, 7);
            if (tx === 4) {
              fill('#ffd65c', x + 9, y + 3, 5, 5);
              fill('#fff', x + 9, y + 2, 5, 2);
            }
            break;
          case T.BOARD:
            fill('#3d2517', x + 1, y + 2, TILE - 2, TILE - 5);
            fill('#1b2621', x + 3, y + 4, TILE - 6, TILE - 9);
            fill('#ffd452', x + 5, y + 7, 12, 2);
            fill('#d9e8dd', x + 5, y + 11, 9, 2);
            break;
          case T.FIRE:
          case T.DOWN:
          case T.UP:
            animatedTiles.push({tile, x, y});
            break;
        }
      }
    }
    terrainFloor = floor;
    terrainPalette = pal;
  }

  let viewLeft, viewRight, viewTop, viewBottom;
  function inView(x, y, radius) {
    return x + radius >= viewLeft && x - radius <= viewRight &&
      y + radius >= viewTop && y - radius <= viewBottom;
  }

  function drawIce(floor, time) {
    const minX = Math.max(0, Math.floor(viewLeft / TILE));
    const maxX = Math.min(floor.w - 1, Math.floor(viewRight / TILE));
    const minY = Math.max(0, Math.floor(viewTop / TILE));
    const maxY = Math.min(floor.h - 1, Math.floor(viewBottom / TILE));
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        const idx = ty * floor.w + tx;
        const iceT = floor.iceTimers[idx];
        if (iceT <= 0) continue;
        const x = tx * TILE, y = ty * TILE;
        const style = floor.iceStyle[idx];
        const melting = iceT < 2.2;
        const spriteName = (style === 2 && !melting ? 'ice_deep' : 'ice_rime') + ((tx * 7 + ty * 13) & 1);
        const fade = iceT < 1.5 ? clamp(iceT / 1.5, 0, 1) : 1;
        if (fade < 1) ctx.globalAlpha = fade;
        ctx.drawImage(SPRITES[spriteName], x, y);

        // Harsh jagged pixel-art hoarfrost edge where frozen floor meets bare stone
        const nOff = ty > 0 && floor.iceTimers[idx - floor.w] <= 0;
        const sOff = ty < floor.h - 1 && floor.iceTimers[idx + floor.w] <= 0;
        const wOff = tx > 0 && floor.iceTimers[idx - 1] <= 0;
        const eOff = tx < floor.w - 1 && floor.iceTimers[idx + 1] <= 0;
        if (nOff || sOff || wOff || eOff) {
          ctx.fillStyle = '#7bb8cc';
          if (nOff) { ctx.fillRect(x + 2, y, 6, 1); ctx.fillRect(x + 12, y, 8, 1); ctx.fillRect(x + 6, y + 1, 4, 1); }
          if (sOff) { ctx.fillRect(x + 3, y + TILE - 1, 7, 1); ctx.fillRect(x + 14, y + TILE - 1, 7, 1); }
          if (wOff) { ctx.fillRect(x, y + 3, 1, 6); ctx.fillRect(x, y + 13, 1, 7); }
          if (eOff) { ctx.fillRect(x + TILE - 1, y + 4, 1, 7); ctx.fillRect(x + TILE - 1, y + 15, 1, 6); }
        }
        // Subtle dark-ice specular pixel glint
        if (style === 2 && !melting && ((tx + ty) & 1) === 0 && Math.sin(time * 2.2 + tx * 1.9 + ty * 3.1) > 0.88) {
          ctx.fillStyle = '#dff8ff';
          ctx.fillRect(x + ((tx * 5 + 7) % 18) + 2, y + ((ty * 7 + 5) % 18) + 2, 1, 1);
        }
        if (fade < 1) ctx.globalAlpha = 1;
      }
    }
  }

  function drawVaultBackground(f) {
    if(!f.bgCache && typeof document!=='undefined'){
      const c=f.bgCache=document.createElement('canvas');c.width=f.w*TILE;c.height=f.h*TILE;const g=c.getContext('2d');
      for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++){
        const wall=f.grid[y][x]===0;g.fillStyle=wall?'#574330':(x+y)%2?'#47372a':'#403125';g.fillRect(x*TILE,y*TILE,TILE,TILE);
        if(wall){g.fillStyle='#664f38';g.fillRect(x*TILE,y*TILE,TILE,5);g.fillStyle='#453427';g.fillRect(x*TILE,y*TILE+6,TILE,18);g.fillStyle='#b5852e';g.fillRect(x*TILE,y*TILE+8,TILE,2);}
        else{g.fillStyle='#2e231c';g.fillRect(x*TILE,y*TILE,TILE,1);g.fillRect(x*TILE,y*TILE,1,TILE);}
        if(f.rawMap[y][x]==='a'){g.fillStyle='#241b17';g.fillRect(x*TILE+2,y*TILE+2,20,20);}
      }
      for(const x of [3,9,13,18]){g.fillStyle='rgba(255,157,59,0.11)';g.beginPath();g.arc(x*TILE+12,3*TILE,30,0,Math.PI*2);g.fill();g.fillStyle='#e8a43c';g.fillRect(x*TILE+10,3*TILE-3,4,6);}
      g.fillStyle='#641e26';g.fillRect(17*TILE,4*TILE,3*TILE,3*TILE);g.strokeStyle='#b5852e';g.lineWidth=2;g.strokeRect(17*TILE+3,4*TILE+3,3*TILE-6,3*TILE-6);
      g.fillStyle='#8c6b43';g.fillRect(10*TILE+10,5*TILE,28,24);g.fillStyle='#c49f66';g.fillRect(10*TILE+10,5*TILE,28,5);
    }
    if(f.bgCache)ctx.drawImage(f.bgCache,0,0);
  }
  function drawVaultTraps(f) {
    for(let i=0;i<f.slits.length+f.rhythmicSlits.length;i++){
      const slit=i<f.slits.length?f.slits[i]:f.rhythmicSlits[i-f.slits.length];
      const warn=i<f.slits.length?f.plates[i].windup>0:slit.windup>0;
      rect('#1c1510',slit.tx*TILE+7,slit.ty*TILE+6,10,12);rect(warn?'#ff2b45':'#b5852e',slit.tx*TILE+10,slit.ty*TILE+9,4,6);
      if(warn){ctx.strokeStyle='#ff384c88';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(slit.tx*TILE+12,slit.ty*TILE+12);ctx.lineTo(slit.tx*TILE+12+slit.dx*144,slit.ty*TILE+12+slit.dy*144);ctx.stroke();}
    }
    for(const plate of f.plates){const x=plate.tx*TILE,y=plate.ty*TILE;rect('#6f522f',x+5,y+5,14,14);outline(plate.windup>0?'#ffd452':'#a98448',x+5,y+5,14,14);if(plate.windup>0)rect('#ff384c',x+9,y+9,6,6);}
    for(const spike of f.spikes){const state=vaultSpikeState(f.spikeTime,spike.phaseOffset),x=spike.tx*TILE,y=spike.ty*TILE;
      rect('#211a17',x+3,y+3,18,18);for(let j=0;j<3;j++){rect('#0d0b0b',x+5+j*5,y+9,3,7);if(state!=='down'){rect(state==='warn'?'#ff4757':'#9ba9b4',x+5+j*5,y+(state==='warn'?10:3),3,state==='warn'?3:13);if(state==='up')rect('#f4e3bb',x+6+j*5,y+3,1,6);}}}
    for(const gate of f.gates)if(gate.closed){const x=gate.tx*TILE,y=gate.ty*TILE;rect('#211a16',x,y,24,3);for(let i=3;i<24;i+=5)rect(gate.kind==='iron'?'#8b9bb4':'#ffd452',x+i,y,2,24);if(gate.kind==='brass')rect('#a87428',x+8,y+9,8,7);}
    if(!f.vaultKey.taken)drawSprite('item_vaultkey',f.vaultKey.x,f.vaultKey.y,16,16);
    if(!f.vaultChest.opened){circle('#ffaa3328',f.vaultChest.x,f.vaultChest.y,14);drawSprite(f.vaultChest.sprite,f.vaultChest.x,f.vaultChest.y,16,16);}
  }

  // Bake each monster silhouette once per frame of its walk cycle and dye.
  const dyes = new Map();
  function dyeMob(sprite, color, size) {
    let palette=dyes.get(color);
    if (!palette) dyes.set(color,palette=new Map());
    let image=palette.get(sprite);
    if (!image) {
      const base=SPRITES[sprite];
      image=document.createElement('canvas');
      image.width=base.width;
      image.height=base.height;
      const ink=image.getContext('2d');
      ink.drawImage(base,0,0);
      ink.globalCompositeOperation='source-in';
      ink.fillStyle=color;
      ink.fillRect(0,0,image.width,image.height);
      palette.set(sprite,image);
    }
    ctx.globalAlpha=.48;
    ctx.drawImage(image,Math.floor(-size/2),Math.floor(-size/2),size,size);
    ctx.globalAlpha=1;
  }

  function disco(game, x, y) {
    const hue=game.party.show.hue;
    const t=reducedMotion.matches ? 0 : game.time;
    const top=viewTop-8;
    ctx.save();
    for(let i=0;i<5;i++) {
      const a=i*1.257+t*.91;
      const u=x+Math.sin(a)*112, v=y+Math.cos(a*2+t*.46)*62;
      const color=NEON[(hue+i)%NEON.length];
      ctx.globalAlpha=.10;
      ctx.fillStyle=color;
      ctx.beginPath();
      ctx.moveTo(x+(i-2)*56,top);
      ctx.lineTo(u-31,v);
      ctx.lineTo(u+31,v);
      ctx.fill();
      ctx.globalAlpha=.19;
      ctx.beginPath();
      ctx.ellipse(u,v,31,13,0,0,Math.PI*2);
      ctx.fill();
      ctx.globalAlpha=.76;
      rect(color,u-2,v,5,1);
      rect(color,u,v-2,1,5);
    }
    ctx.restore();
  }


  function drawTiles(floor, time, escape, theme, show, vow) {
    if(floor.realmId==='vault'){drawVaultBackground(floor);return;}
    const pal = floor.depth === 0 || floor.daylight ? null : getFloorPalette(theme, floor.depth);
    if (floor !== terrainFloor || pal !== terrainPalette || show!==terrainShow || vow!==terrainVow) {
      terrainVow=vow;
      paintTerrain(floor,pal);
      terrainShow=show;
      if (show && !floor.isPocket) {
        for(let y=0;y<floor.h;y++) for(let x=0;x<floor.w;x++) {
          if(floor.grid[y][x]!==T.FLOOR) continue;
          const tint=NEON[(show.hue+((x+y)%2)*2+(x*y%5===1?1:0))%NEON.length];
          terrainCtx.fillStyle=tint+'47';
          terrainCtx.fillRect(x*TILE+1,y*TILE+1,TILE-2,TILE-2);
          terrainCtx.fillStyle=tint+'88';
          terrainCtx.fillRect(x*TILE+2,y*TILE+2,5,1);
        }
      }
    }
    ctx.drawImage(terrain, 0, 0);

    if(floor.towerLevel && floor.stairsUpPos){
      rect('#141329',169,49,22,22);
      outline('#b79464',169,49,22,22);
      for(let i=0;i<4;i++) rect('#deb472',173+i,66-4*i,14-2*i,2);
      star(rect,180,43,5);
    }
    if (floor.hasIce) drawIce(floor, time);
    for (const tile of floor.blightTiles || []) {
      if (!inView(tile.tx * TILE, tile.ty * TILE, TILE)) continue;
      if (tile.life > 0 && isWalkableTile(floor, tile.tx, tile.ty)) drawBlightTile(tile, time);
    }
    for (const {tile, x, y} of animatedTiles) {
      if (!inView(x, y, TILE)) continue;
      switch (tile) {
        case T.FIRE: {
          const flicker = Math.sin(time * 14 + x / TILE);
          rect('#382a2e', x, y, TILE, TILE);
          rect('#ff5722', x + 4, y + 6 + flicker, TILE - 8, 12);
          rect('#ffcf40', x + 7, y + 9 - flicker, TILE - 14, 8);
          break;
        }
        case T.DOWN:
          rect('#0a070f', x + 2, y + 2, TILE - 4, TILE - 4);
          for (let step = 0; step < 4; step++) {
            rect(floor.stairsOpen ? '#6b5542' : '#3a3442', x + 4, y + 4 + step * 4, TILE - 8, 2);
          }
          if (floor.stairsOpen) outline('#ffd452', x + 2, y + 2, TILE - 4, TILE - 4);
          else {
            for (let bar = 4; bar < TILE - 3; bar += 5) rect('#9aa6ba', x + bar, y + 2, 2, TILE - 4);
            rect('#ff4252', x + 9, y + 9, 6, 6);
          }
          break;
        case T.UP:
          if(floor.depth===0){
            rect('#39271f',x+3,y+3,18,18);
            for(let i=0;i<4;i++) rect('#aa8056',x+5+i,y+17-4*i,14-2*i,2);
            continue;
          }
          rect('#383047', x + 2, y + 2, TILE - 4, TILE - 4);
          for (let step = 0; step < 4; step++) {
            rect(escape ? '#ffcf4d' : '#9c92b0', x + 4 + step, y + 4 + step * 4, TILE - 8 - step * 2, 2);
          }
          if (escape) outline('#48f5ff', x + 2, y + 2, TILE - 4, TILE - 4);
          break;
      }
      if(vow && (tile===T.UP || tile===T.DOWN)) paintTorii(rect,x,y);
    }
  }

  function drawScenery(game) {
    const { curFloor: floor, time } = game;
    if(floor.portals){for(const p of floor.portals)if(!p.cleared){circle(p.realmId==='vault'?'#ffaa3345':'#38a8f040',p.x,p.y,12);drawSprite(p.sprite,p.x,p.y,16,16);}}
    else if(floor.portal&&!floor.portal.cleared){const p=floor.portal;circle('#38a8f040',p.x,p.y,12);drawSprite(p.sprite,p.x,p.y,16,16);}
    if(floor.realmId==='vault')drawVaultTraps(floor);
    if(floor.exitPortal){const p=floor.exitPortal;circle('#ffaa3345',p.x,p.y,12);drawSprite(p.sprite,p.x,p.y,16,16);}
    if(floor.returnPortal){const p=floor.returnPortal;circle(floor.realmId==='vault'?'#ffaa3345':'#38a8f040',p.x,p.y,12);drawSprite(p.sprite,p.x,p.y,16,16);}
    if(floor.shrine&&!floor.shrine.opened){const p=floor.shrine;circle(p.locked?'#21633250':'#ffe67838',p.x,p.y,13);drawSprite(p.sprite,p.x,p.y,16,16);if(p.locked){rect('#216332',p.x-7,p.y-2,14,2);rect('#3ca84e',p.x-5,p.y-5,2,9);}}
    if(floor.realmId==='meadow')for(let i=0;i<floor.plates.length;i++){
      const p=floor.plates[i],x=p.tx*TILE,y=p.ty*TILE,t=floor.totems[p.totemIdx];
      rect('#56594c',x+4,y+5,16,14);outline(p.windup>0?'#ffe27a':'#d5c791',x+4,y+5,16,14);rect(p.windup>0?'#ff4757':'#9b987e',x+7,y+8,10,8);
      if(p.windup>0){rect('#ff4757',t.tx*TILE+8,t.ty*TILE+10,8,2);ctx.strokeStyle='#ff475788';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(t.tx*TILE+12,t.ty*TILE+12);ctx.lineTo((t.tx+t.dx*8)*TILE+12,(t.ty+t.dy*6)*TILE+12);ctx.stroke();}
    }
    if(floor.crownStairs) {
      if(isWearingLegendaryCrown(game.player))circle('#ffd84d20',floor.crownStairs.x,floor.crownStairs.y,21);
      drawSprite(isWearingLegendaryCrown(game.player)?'tile_crown_stairs_open':'tile_crown_stairs_locked',floor.crownStairs.x,floor.crownStairs.y,32,32);
    }
    if(floor.royalPortal?.active) {
      circle('#7d3fe025',floor.royalPortal.x,floor.royalPortal.y,24);circle('#ffd84d20',floor.royalPortal.x,floor.royalPortal.y,18);
      drawSprite(Math.floor(time*4)%2?'tile_royal_portal1':'tile_royal_portal0',floor.royalPortal.x,floor.royalPortal.y,32,32);
    }
    for(const vent of (floor.emberVents||[])) {
      rect('#211d24',vent.x-9,vent.y-7,18,14);outline('#736052',vent.x-9,vent.y-7,18,14);
      for(let x=-5;x<=5;x+=5)rect('#09080b',vent.x+x,vent.y-5,2,10);
      if(vent.phase==='warn') {
        ctx.strokeStyle='#ffba52';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(vent.x,vent.y,vent.r+Math.sin(time*14)*2,0,Math.PI*2);ctx.stroke();
      } else if(vent.phase==='burst') {
        circle('#e859225e',vent.x,vent.y,vent.r);circle('#ffad3780',vent.x,vent.y,vent.r*.65);
        for(let k=0;k<4;k++)rect('#fff0a8',vent.x+Math.sin(time*9+k*2)*18,vent.y+Math.cos(time*7+k*2)*15,2,3);
      }
    }
    const shrine = floor.gravelordShrine;
    if (shrine && shrine.state !== 'done') {
      const frame = shrine.state !== 'awakening' ? 'idle' : shrine.animT < 0.8 ? 'snail' : 'awake';
      drawSprite('obj_gl_shrine_' + frame, shrine.x, shrine.y - 6, 32, 36);
      if (shrine.state === 'awakening') {
        ctx.strokeStyle='#b8ffd0';ctx.lineWidth=1.5;ctx.beginPath();
        ctx.arc(shrine.x,shrine.y,12+shrine.animT*22+Math.sin(time*15)*2,0,Math.PI*2);ctx.stroke();
      } else if ((game.player.x-shrine.x)**2+(game.player.y-shrine.y)**2 < 56**2) {
        ctx.font='12px "VT323", monospace';ctx.textAlign='center';ctx.fillStyle='#b8ffd0';
        ctx.fillText('Gravelord Asylum',shrine.x,shrine.y-30);
      }
    }
    for (const pipe of floor.pipes) {
      if (pipe.x > viewRight || pipe.x + pipe.len + 4 < viewLeft || pipe.y + 5 < viewTop || pipe.y - 1 > viewBottom) continue;
      rect('#8f5d28', pipe.x, pipe.y, pipe.len, 4);
      rect('#d99e4c', pipe.x, pipe.y, pipe.len, 1.5);
      for (let x = pipe.x + 8; x < pipe.x + pipe.len; x += 28) rect('#b87d33', x, pipe.y - 1, 4, 6);
    }
    for (const torch of floor.torches) {
      if (!inView(torch.x, torch.y, 9)) continue;
      if (torch.brassLamp) {
        drawSprite('item_lamp', torch.x, torch.y, 16);
        continue;
      }
      rect('#4a3525', torch.x - 1.5, torch.y, 3, 7);
      rect('#ff7b24', torch.x - 2.5, torch.y - 4 + Math.sin(time * 16 + torch.x) * 0.5, 5, 5);
      rect('#fff08a', torch.x - 1, torch.y - 3, 2, 3);
    }
    for (const burst of (game.iceBursts || [])) {
      const t = 1 - burst.life / burst.maxLife;
      const alpha = clamp(burst.life / burst.maxLife, 0, 1);
      const rad = burst.r * (0.25 + t * 0.78);
      ctx.save();
      ctx.globalAlpha = alpha * 0.8;
      for (let k = 0; k < 12; k++) {
        const ang = k * (Math.PI * 2 / 12) + t * 0.4;
        const bx = Math.floor(burst.x + Math.cos(ang) * rad);
        const by = Math.floor(burst.y + Math.sin(ang) * rad);
        rect(k % 2 ? '#e6fbff' : '#6ec2db', bx - 1, by - 1, 2, 2);
      }
      ctx.restore();
    }
    for (const puddle of game.puddles) {
      ctx.fillStyle = '#48f5528c';
      ctx.beginPath();
      ctx.ellipse(puddle.x, puddle.y, puddle.r, puddle.r * 0.72, 0, 0, 2 * Math.PI);
      ctx.fill();
      rect('#caff82bf', puddle.x - 3 + Math.sin(time * 5 + puddle.x) * 2, puddle.y - 2, 2, 2);
    }
    for (const spawner of game.spawners) {
      ctx.strokeStyle = '#c45cff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(spawner.x, spawner.y, 10 + Math.sin(time * 14) * 2, 0, 2 * Math.PI);
      ctx.stroke();
      circle('#8224d273', spawner.x, spawner.y, 7);
    }
    for (const hex of game.hexes) {
      const progress = 1 - hex.life / hex.maxLife;
      circle('rgba(165,48,24,' + (0.12 + progress * 0.34) + ')', hex.x, hex.y, hex.r);
      ctx.strokeStyle = '#d97a4a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hex.x, hex.y, hex.r, 0, Math.PI * 2);
      ctx.moveTo(hex.x - 8, hex.y - 8);
      ctx.lineTo(hex.x + 8, hex.y + 8);
      ctx.moveTo(hex.x + 8, hex.y - 8);
      ctx.lineTo(hex.x - 8, hex.y + 8);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 198, 102, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(hex.x, hex.y, Math.max(2, hex.r * progress), 0, Math.PI * 2);
      ctx.stroke();
      circle('#ffbb66', hex.x, hex.y, 3 + progress * 9);
    }
    for (const mine of (game.mines || [])) {
      const armed = mine.armT <= 0;
      const blink = Math.floor(time * (armed ? 10 : 4)) % 2 === 0;
      if (armed) {
        ctx.strokeStyle = blink ? 'rgba(255, 68, 68, 0.45)' : 'rgba(255, 168, 56, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mine.x, mine.y, mine.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      circle('#1e1922', mine.x, mine.y, 5.5);
      rect('#4a4352', mine.x - 4, mine.y - 3, 8, 6);
      rect('#b8893c', mine.x - 5, mine.y - 1, 2, 2);
      rect('#b8893c', mine.x + 3, mine.y - 1, 2, 2);
      rect(armed ? (blink ? '#ff3344' : '#7a1622') : '#ffd84d', mine.x - 1.5, mine.y - 1.5, 3, 3);
    }
    if(floor.housePour&&!floor.housePour.drunk){const spot=floor.housePour;circle('rgba(255, 217, 138, 0.14)',spot.x,spot.y+1,7);drawSprite(spot.sprite||'item_pour',spot.x,spot.y,16,16);}
    for (const prop of floor.props) {
      if (prop.hp > 0 && inView(prop.x, prop.y, 11)) {
        if(prop.summoned && prop.life<1.5 && Math.floor(time*10)%2===0)ctx.globalAlpha=.55;
        if(prop.twitching){const jig=(time%1.3<.25&&Math.sin(time*42)>.7)?1:0;circle('#ffd45228',prop.x,prop.y,10);drawSprite('prop_twitch',prop.x+jig,prop.y,16,16);}
        else if(prop.type==='sahurCrate')drawSprite('prop_sahur_crate',prop.x,prop.y,16,12);
        else drawSprite(prop.type, prop.x, prop.y);
        ctx.globalAlpha=1;
        if(prop.sovereignChest){outline('#e8b838',prop.x-9,prop.y-8,18,16);rect(prop.locked?'#d9263e':'#ffe38a',prop.x-2,prop.y-2,4,4);}
      }
    }
  }

  function drawPickups(pickups, time, potionColors) {
    for (const item of pickups) {
      const { x, y } = item;
      if (!inView(x, y, 20 + (item.arcHeight || 0))) continue;
      const arc = item.arcT !== undefined ? Math.sin(Math.PI * Math.min(1, item.arcT / item.arcDuration)) * item.arcHeight : 0;
      const bobbedY = y + Math.sin(item.bob || 0) * 2 - arc;
      switch (item.kind) {
        case 'coin':
        case 'gem':
          drawSprite(item.kind, x, bobbedY, 16, 8);
          break;
        case 'heart':
          rect('#ff3b5c', x - 4, bobbedY - 3, 8, 5);
          rect('#ff3b5c', x - 2, bobbedY + 2, 4, 2);
          rect('#ff9eb0', x - 3, bobbedY - 2, 2, 2);
          break;
        case 'vial': {
          const pal = item.bonusId ? potionColors?.[item.bonusId] : null;
          const vs = getVialSprite(pal);
          ctx.drawImage(vs, Math.floor(x - 8), Math.floor(bobbedY - 5.5), 16, 11);
          break;
        }
        case 'crownJewel':
          drawSprite('item_crown_jewel',x,bobbedY,16,16);
          if(Math.sin(time*7+x)>.88){rect('#ffffff',x+3,bobbedY-5,1,3);rect('#ffffff',x+2,bobbedY-4,3,1);}
          break;
        case 'diamond':
          circle('rgba(110, 238, 255, 0.28)', x, y + 1, 9 + Math.sin(time * 7 + x) * 1.5);
          if (item.sprite === 'item_diamond') {
            drawSprite('item_diamond',x,bobbedY,16,16);
            if (Math.sin(time*8+x)>.88) rect('#ffffff',Math.floor(x+3),Math.floor(bobbedY-5),2,2);
          } else drawSprite('diamond', x, bobbedY, 16, 10);
          break;
        case 'unpaidTab':circle('#d9223a33',x,y,10);drawSprite('prop_tab',x,y,16,12);break;
        case 'soul':
          circle('#ff476840', x, y + 1, 9 + Math.sin(time * 7) * 1.5);
          drawSprite('item_soul', x, bobbedY, 14, 14);
          break;
        case 'scroll':
          circle('rgba(107, 232, 255, 0.32)', x, y + 1, 11 + Math.sin(time * 5) * 2);
          drawSprite('scroll_quest', x, bobbedY);
          break;
        case 'snail': {
          drawSprite('snail', x, y + 3, 10, 8);
          const glowPulse = 0.55 + 0.45 * Math.sin(time * 5 + x);
          ctx.save();
          ctx.globalAlpha = glowPulse;
          rect('#b8ff8a', Math.floor(x + 2), Math.floor(y - 1), 1, 1);
          rect('#b8ff8a', Math.floor(x + 4), Math.floor(y - 1), 1, 1);
          ctx.restore();
          break;
        }
        case 'lamp':
          drawSprite('item_lamp', x, bobbedY);
          break;
        case 'crown':
          circle('#ffd84d44', x, y + 1, 10 + Math.sin(time * 6) * 1.5);
          drawSprite('gear_crown', x, bobbedY);
          break;
        case 'weapon':
          if(WEAPON_MODS[item.mod]){circle(WEAPON_MODS[item.mod].color+'38',x,y+1,11);const dx=Math.cos(time*4)*10,dy=Math.sin(time*4)*5;rect(WEAPON_MODS[item.mod].color,x+dx,y+dy,2,2);rect(WEAPON_MODS[item.mod].color,x-dx,y-dy,2,2);}
          circle('#ffe07338', x, y + 2, item.weaponId === 'icehammer' ? 12 : 10);
          drawSprite(WEAPONS[item.weaponId].sprite, x, bobbedY, item.weaponId === 'icehammer' ? 20 : 16);
          break;
        case 'gear':
          circle('#82e8ff33', x, y + 2, 9);
          drawSprite(HEADGEAR[item.gearId].sprite, x, bobbedY + 3);
          break;
        case 'shoes':
          circle('#ffd85938', x, y + 2, 9);
          drawSprite(SHOES[item.shoeId].sprite, x, bobbedY + 2);
          break;
        case 'reliquary':
          circle('#ffd45242', x, y, 16 + Math.sin(time * 5) * 3);
          drawSprite('reliquary', x, bobbedY - 2);
          break;
      }
    }
  }

  function drawShoes(shoes) {
    if (shoes === 'hazmat') { rect('#f5cc2e', -5, 5, 4, 3); rect('#f5cc2e', 1, 5, 4, 3); }
    else if (shoes === 'jordans') { rect('#e62e3d', -5, 5, 4, 2); rect('#ffffff', -5, 7, 4, 1); rect('#e62e3d', 1, 5, 4, 2); rect('#ffffff', 1, 7, 4, 1); }
    else if (shoes === 'rollers') { rect('#48f5ff', -5, 5, 4, 2); rect('#ffd84d', -5, 7, 4, 1); rect('#48f5ff', 1, 5, 4, 2); rect('#ffd84d', 1, 7, 4, 1); }
    else if (shoes === 'nokia3310') { rect('#24344d', -5, 4, 4, 4); rect('#8fd175', -4, 5, 2, 1); rect('#24344d', 1, 4, 4, 4); rect('#8fd175', 2, 5, 2, 1); }
  }

  function drawActors(game, playerX, playerY) {
    const { curFloor: floor, player: p, time } = game;
    if(floor.relic) showRelic(ctx,rect,floor.relic,reducedMotion.matches?0:time);
    if(floor.gallery && floor.stage==='quiet'){
      shadow(180,91,8,2);
      drawSprite('en_invader0',180,84,18,18);
      drawSprite('wpn_sword',188,82,13,13);
      rect('#ff6d54',166,82,16,2);
      circle('#1e1327',180,168,13);
      sash(rect,180,168);
    }
    if(floor.orrery && floor.stage!=='duel'){
      // The clockwork runs only while the board is clear of attack warnings.
      const a=reducedMotion.matches?0:time*.32;
      for(let i=0;i<2;i++){
        const radius=i?113:52, angle=i?Math.PI-a:a*1.6;
        const x=Math.round(180+radius*Math.cos(angle)),y=Math.round(168+radius*Math.sin(angle));
        circle('#131631',x,y,6);
        circle(i?'#ce866e':'#8aafe4',x,y,4);
        rect('#fff3bc',x-2,y-2,2,2);
        if(i) rect('#f1c078',x-7,y,14,1);
      }
    }
    if(floor.orrery && floor.stage==='quiet'){
      shadow(180,96,12,3);
      drawSprite('en_void_warlock',180,84,30,30);
      halo(ctx,rect,180,84);
      circle('#101535',180,168,16);
      star(rect,180,168,11);
    }
    if(floor.orrery && floor.stage==='won') star(rect,180,168,6,'#ffe398');
    if (floor.belfry && floor.stage==='quiet') {
      shadow(180,96,12,3);
      drawSprite('en_knight0',180,84,30,30);
      plume(rect,180,84);
      circle('#181429',180,168,13);
      bell(rect,180,168);
    }
    if (floor.master) {
      const {x,y}=floor.master;
      const t=reducedMotion.matches?0:time;
      const lift=y-5+Math.sin(t*2.7)*1.6;
      shadow(x,y+6,8,2.4);
      circle('#ffc24527',x,lift-3,12);
      circle('#ffcc5545',x,lift-4,9);
      drawSprite('zen_master',x,lift,19,19);
      for(let i=0;i<5;i++){
        const a=t*1.6+i*Math.PI*.4;
        rect('#ffe5a0',x+Math.cos(a)*12,lift+5+Math.sin(a)*3,1.5,1.5);
      }
    }
    if (floor.shady) drawSprite('shady', floor.shady.x, floor.shady.y - 2, 18, 22);
    if (floor.barkeep) drawSprite('barkeep', floor.barkeep.x, floor.barkeep.y);
    if (floor.merchant) {
      rect('#3b101c', floor.merchant.x - 10, floor.merchant.y + 3, 20, 7);
      outline('#9c243e', floor.merchant.x - 10, floor.merchant.y + 3, 20, 7);
      drawSprite('merchant_vampire', floor.merchant.x, floor.merchant.y);
    }
    if (floor.scholar) {
      rect('#182436', floor.scholar.x - 10, floor.scholar.y + 3, 20, 7);
      outline('#5282ad', floor.scholar.x - 10, floor.scholar.y + 3, 20, 7);
      drawSprite('scholar', floor.scholar.x, floor.scholar.y);
      if (game.scrollQuest && !game.scrollQuest.delivered) {
        const qy = floor.scholar.y - 13 + Math.sin(time * 5) * 1.2;
        if (game.scrollQuest.found) drawSprite('scroll_quest', floor.scholar.x, qy, 10, 10);
        else rect('#ffd84d', floor.scholar.x - 1, qy - 2, 2, 5);
      }
    }
    for (const cat of floor.cats) {
      const bob = cat.vx || cat.vy ? Math.sin(time * 12) * 1.2 : 0;
      shadow(cat.x, cat.y + 6, 6, 2.5);
      drawSprite(cat.sprite, cat.x, cat.y + bob);
    }
    const tungs=game.tungs;
    if(tungs)for(let i=0;i<tungs.length;i++){
      const t=tungs[i];if(t.hp<=0||t.life<=0||!inView(t.x,t.y,22))continue;
      shadow(t.x,t.y+8,6.5,2.8);
      const spr=t.bonkAnim>0?'tung_bonk':(Math.floor(t.walkAnim)%2?'tung1':'tung0');
      ctx.save();ctx.translate(Math.floor(t.x),Math.floor(t.y));ctx.scale(t.facing,1);
      if(t.life<1.5&&Math.floor(time*10)%2===0)ctx.globalAlpha=.55;
      if(t.hurtFlash>0)ctx.drawImage(getFlashSprite(spr),-8,-9,16,18);else drawSprite(spr,0,0,16,18);
      ctx.restore();
      if(game.coop) rect(t.ownerId===2?'#ff5470':'#5ef2ff',t.x-2,t.y+8,4,2);
      if(t.hp<t.maxHp){rect('#1a0c12',t.x-7,t.y-13,14,2);rect('#e8b85a',t.x-7,t.y-13,14*t.hp/t.maxHp,2);}
    }
    for (const enemy of floor.enemies) {
      if (enemy.hp <= 0) continue;
      const s = enemy.size;
      // Ranged telegraphs can cross the viewport from outside it.
      if(enemy.rival && enemy.state!=='open' && enemy.state!=='salute') drawIntent(ctx,enemy);
      else if(enemy.meridian && enemy.state!=='open' && enemy.state!=='salute') chart(ctx,rect,enemy);
      else if(enemy.duelist) cue(ctx,enemy);
      if (!enemy.duelist && enemy.state !== 'telegraph' && enemy.state !== 'aiming' && !inView(enemy.x, enemy.y, Math.max(42, s + 24))) continue;
      shadow(enemy.x, enemy.y + s * 0.42, s * 0.45, s * 0.2);
      if (enemy.isInvader) circle('rgba(217, 38, 68, 0.24)', enemy.x, enemy.y + 1, 11.5 + Math.sin(time * 12) * 1.2);
      if (enemy.type === 'gravelord') circle('rgba(80,210,125,0.14)', enemy.x, enemy.y + 1, 30);
      else if (enemy.type === 'glArbalist' || enemy.type === 'glSludge' || enemy.type === 'glTickDrone') {
        circle('rgba(107,224,142,0.12)', enemy.x, enemy.y + 1, 14);
      }
      if (enemy.type === 'lich') {
        const pulse = Math.sin(time * 7) * 2.5;
        circle('rgba(56, 246, 255, 0.16)', enemy.x, enemy.y, s * 0.72 + pulse);
        circle('rgba(157, 78, 221, 0.2)', enemy.x, enemy.y, s * 0.52 - pulse * 0.6);
        for (let w = 0; w < 3; w++) {
          const wa = time * 2.8 + w * (Math.PI * 2 / 3);
          const wx = enemy.x + Math.cos(wa) * (s * 0.68);
          const wy = enemy.y + Math.sin(wa) * (s * 0.52);
          rect('#38f6ff', Math.floor(wx) - 1, Math.floor(wy) - 1, 2, 2);
        }
      } else if (enemy.type === 'dreadSkeleton') {
        circle('rgba(255, 46, 76, 0.18)', enemy.x, enemy.y, s * 0.52);
      }

      if (enemy.state === 'telegraph' || enemy.state === 'aiming') {
        ctx.strokeStyle = '#ff3a4ac7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(enemy.x, enemy.y);
        ctx.lineTo(enemy.telegraphX, enemy.telegraphY);
        ctx.stroke();
      } else if (enemy.state === 'smashWindup') {
        ctx.strokeStyle = '#ff6e2ad9';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, 40 * clamp(1 - enemy.stateT / 0.65, 0, 1), 0, 2 * Math.PI);
        ctx.stroke();
      }

      const bob = getEnemyBob(enemy);
      const sprite = getEnemySprite(enemy);
      ctx.save();
      ctx.translate(Math.floor(enemy.x), Math.floor(enemy.y + bob));
      ctx.scale(enemy.facing, 1);
      if (enemy.state === 'materializing') ctx.globalAlpha = 0.45;
      if (enemy.hurtFlash > 0) {
        ctx.drawImage(getFlashSprite(sprite), Math.floor(-s / 2), Math.floor(-s / 2), s, s);
      } else if (usesWardenSkin(enemy)) {
        const skin = wardenBodySprite(enemy, sprite);
        if (skin) {
          drawSprite(skin, 0, 0, s);
        } else {
          const ws = wardenSpriteSize(s);
          ctx.drawImage(getWardenSprite(enemy.type, sprite, enemy.wardenBuffs, !!enemy.isFloorBoss), Math.floor(-ws / 2), Math.floor(-ws / 2), ws, ws);
        }
      } else {
        drawSprite(sprite, 0, 0, s);
      }
      if (game.party?.show && enemy.hurtFlash<=0 && enemy.state!=='materializing') {
        const show=game.party.show;
        dyeMob(sprite,show.colors.get(enemy) || NEON[show.hue],s);
      }
      if(enemy.rival){
        const stretch=enemy.state==='burst'?19:12;
        rect('#ff6d54',-stretch,-3,stretch+4,3);
        rect('#cb2c3c',-stretch-4,-2,7,3);
        ctx.save();ctx.translate(6,0);
        if(enemy.state==='draw') ctx.rotate(-.8);
        if(enemy.state==='open' && enemy.stateT>.36) ctx.rotate(1.3);
        drawSprite('wpn_sword',2,-3,13,13);
        ctx.restore();
      }
      if (enemy.isInvader && !(enemy.hurtFlash > 0)) {
        drawShoes(enemy.shoes);
        if (HEADGEAR[enemy.headgear]) drawSprite(HEADGEAR[enemy.headgear].sprite, 0, -3);
        if (WEAPONS[enemy.weaponId]) {
          ctx.save(); ctx.translate(5, 1);
          if (enemy.swingAnim > 0) ctx.rotate(0.9);
          drawSprite(WEAPONS[enemy.weaponId].sprite, 2.5, -3.5, 13);
          ctx.restore();
        }
      }
      ctx.restore();

      if(enemy.meridian) halo(ctx,rect,Math.floor(enemy.x),Math.floor(enemy.y+bob));
      else if(enemy.vesper) plume(rect,Math.floor(enemy.x),Math.floor(enemy.y+bob));
      else if (enemy.isFloorBoss && !enemy.rival) {
        const crownY = enemy.y - s * 0.5 - 6 + bob + Math.sin(time * 5) * 1.2;
        drawSprite('gear_crown', enemy.x, crownY, 14, 14);
      }

      if (enemy.shieldUp) outline('#9cd2ff', enemy.x - 9, enemy.y - 9, 18, 18);
      if (enemy.slowT > 0) {
        rect('#9bbfc8', enemy.x - 7, enemy.y + s / 2 + 1, 4, 1);
        rect('#9bbfc8', enemy.x + 3, enemy.y + s / 2 + 1, 4, 1);
      }
      if (enemy.freezeT > 0) {
        const blink = enemy.freezeT < 1.5 && Math.floor(time * 12) % 2 === 0;
        ctx.save();
        ctx.globalAlpha = blink ? 0.45 : 0.92;
        drawSprite('fx_ice_prison', enemy.x, enemy.y, s + 4, s + 4);
        ctx.restore();
      }
      if (enemy.mudSlowT > 0) {
        rect('#6b4226', enemy.x - 7, enemy.y + s / 2 - 1, 14, 3);
        rect('#a8764c', enemy.x - 5, enemy.y + s / 2, 4, 2);
        rect('#a8764c', enemy.x + 2, enemy.y + s / 2, 3, 2);
      }
      if (enemy.stolenItem) {
        const st = enemy.stolenItem;
        const stSprite = st.kind === 'weapon' ? WEAPONS[st.id]?.sprite
          : st.kind === 'gear' ? HEADGEAR[st.id]?.sprite : SHOES[st.id]?.sprite;
        if (stSprite) {
          const by = enemy.y - s / 2 - 15 + Math.sin(time * 9) * 1.5;
          circle('rgba(255, 216, 77, 0.35)', enemy.x, by, 7);
          drawSprite(stSprite, enemy.x, by, 11);
        }
      }
      if (enemy.state === 'stunned') {
        const spin = Math.cos(time * 8) * 9;
        rect('#ffe152', enemy.x - spin - 1.5, enemy.y - 14, 3, 3);
        rect('#ffe152', enemy.x + spin - 1.5, enemy.y - 14, 3, 3);
      }
      if (enemy.isInvader) {
        ctx.save();
        ctx.font = '10px "VT323", monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#ff99a8';
        ctx.fillText(enemy.invaderName, enemy.x, enemy.y - s / 2 - 8);
        ctx.restore();
      }
      if(enemy.isEnt)for(let i=0;i<(enemy.ironbark||0);i++){const x=enemy.x-6+i*7,y=enemy.y-s/2-12;rect('#463719',x,y,5,4);outline('#ffd452',x,y,5,4);}
      if (!enemy.duelist && (enemy.hp < enemy.maxHp || enemy.isInvader)) {
        const w = Math.max(14, s);
        rect('#1a0c12', enemy.x - w / 2, enemy.y - s / 2 - 5, w, 3);
        rect('#ff4254', enemy.x - w / 2, enemy.y - s / 2 - 5, w * clamp(enemy.hp / enemy.maxHp, 0, 1), 3);
      }
    }

    drawBody(game,p,playerX,playerY);
    if (game.coop && game.player2) {
      drawBody(game,game.player2,game.player2.x,game.player2.y);
      const door=game.waitingDoor;
      if (door) {
        ctx.save();
        circle('#24192c',door.x,door.y-18,9+Math.sin(time*5));
        ctx.textAlign='center';
        ctx.font='9px monospace';
        ctx.fillStyle='#ffe678';
        ctx.fillText('1/2',door.x,door.y-15);
        ctx.restore();
      }
    }
  }

  function drawBody(game,p,playerX,playerY) {
    const time=game.time;
    if (game.coop) {
      if (game.party && !p.downed) {
        const angle=reducedMotion.matches ? 0 : time*3;
        const x=Math.cos(angle)*12, y=Math.sin(angle)*6;
        rect('#ff73cf',playerX+x-1,playerY+y,3,3);
        rect('#59f2ff',playerX-x-1,playerY-y,3,3);
        rect('#ffe15a',playerX-y,playerY+x-1,2,2);
      }
      circle(p.id===2?'#ff5470':'#5ef2ff',playerX,playerY+8,2.4);
      if (p.downed) {
        ctx.save();
        circle('#211725bb',playerX,playerY,10);
        ctx.strokeStyle='#ffe678';
        ctx.lineWidth=2;
        ctx.beginPath();
        ctx.arc(playerX,playerY,10,-Math.PI/2,Math.PI*(p.reviveT-.5));
        ctx.stroke();
        rect('#ffe678',playerX-4,playerY-1,8,2);
        rect('#ffe678',playerX-1,playerY-4,2,8);
        ctx.restore();
        return;
      }
    }
    if (p.godforsaken && !p.downed) {
      if (!reducedMotion.matches && time-p.stormAt<.15) {
        const d=(time-p.stormAt)/.15;
        ctx.save();
        ctx.translate(playerX,playerY);
        ctx.globalAlpha=1-d;
        for(let i=0;i<18;i++) {
          ctx.rotate(Math.PI/9);
          const start=17+44*d+i%3*3;
          rect('#190f18',start,-1,25+i%5*4,2);
          rect('#ffe5a0',start+2,-1,20+i%5*4,1);
        }
        ctx.restore();
      }
    }
    if (p.grabbedBy && p.grabbedBy.hp > 0) {
      ctx.save();
      ctx.strokeStyle = '#cad4e6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.grabbedBy.x, p.grabbedBy.y - 2);
      ctx.lineTo(playerX, playerY - 2);
      ctx.moveTo(p.grabbedBy.x, p.grabbedBy.y + 3);
      ctx.lineTo(playerX, playerY + 3);
      ctx.stroke();
      outline('#ff4d5a', playerX - 9, playerY - 9, 18, 18);
      ctx.restore();
    }
    if (p.buff?.id === 'drunk') {
      const bx = playerX + Math.sin(time * 7) * 6;
      const by = playerY - 14 - ((time * 14) % 8);
      rect('#ffba52', Math.floor(bx), Math.floor(by), 2, 2);
      rect('#ffe699', Math.floor(playerX - Math.cos(time * 6) * 5), Math.floor(playerY - 16), 2, 2);
    }
    if (p.buff?.id === 'berserk') circle('#ff5a1e47', playerX, playerY, 13 + Math.sin(time * 16) * 2);
    if (p.buff?.id === 'catward') {
      const x = playerX + Math.cos(p.catOrbAngle) * 28, y = playerY + Math.sin(p.catOrbAngle) * 28;
      ctx.save();
      ctx.globalAlpha = 0.78;
      circle('#5af5ff59', x, y, 9);
      drawSprite('cat_tux', x, y, 14);
      ctx.restore();
    }
    if(p.hangoverShield)circle('rgba(218, 165, 64, 0.22)',playerX+Math.sin(time*5),playerY+1,10);
    if((p.vaultAegisCharges||0)>0){
      if((p.sunlitDewCharges||0)>0)circle('rgba(74, 212, 255, 0.26)',playerX,playerY,13);
      ctx.save();ctx.globalAlpha=.25+.08*Math.sin(time*6);circle('#ffc440',playerX,playerY,(p.sunlitDewCharges||0)>0?9.5:12);ctx.restore();
      circle('rgba(255, 244, 176, 0.24)',playerX,playerY,8.5);
      const dx=Math.cos(time*2.6)*11,dy=Math.sin(time*2.6)*11;
      rect('#ffd452',playerX+dx-1,playerY+dy-1,2,2);rect('#ff9d3b',playerX-dx-1,playerY-dy-1,2,2);
    }
    if((p.sunlitDewCharges||0)>0){
      ctx.save();ctx.globalAlpha=.24+.08*Math.sin(time*6);circle('#4ad4ff',playerX,playerY,12+Math.sin(time*4)*1.2);ctx.restore();
      circle('rgba(255, 245, 184, 0.24)',playerX,playerY,8.5);
      const dx=Math.cos(time*2.6)*10,dy=Math.sin(time*2.6)*10;
      rect('#b8f5ff',Math.floor(playerX+dx)-1,Math.floor(playerY+dy)-1,2,2);rect('#ffe678',Math.floor(playerX-dx)-1,Math.floor(playerY-dy)-1,2,2);
    }
    if (p.poisonTimer > 0) circle('#6eff5440', playerX, playerY + 2, 10 + Math.sin(time * 10) * 1.5);
    if (isRollerProtected(p)) circle('rgba(72, 245, 255, 0.20)', playerX, playerY+1, 11.5+Math.sin(time*18)*1.2);
    if (p.shoes==='jordans' && p.dashTime>0) circle('rgba(255, 59, 79, 0.26)',playerX,playerY,12);
    shadow(playerX, playerY + 7, 6.5, 3);
    ctx.save();
    ctx.translate(playerX, playerY);
    if (p.buff?.id === 'phase') ctx.globalAlpha = 0.55;
    else if (p.invuln > 0 && (reducedMotion.matches || Math.floor(time * 24) % 2 === 0)) ctx.globalAlpha = 0.45;
    if (p.fx < -0.05) ctx.scale(-1, 1);
    const outfit=p.godforsaken ? (p.id===2?'samurai2_':'samurai') : (p.id===2?'player2_':'player');
    drawSprite(outfit + Math.floor(p.walkAnim) % 2, 0, 0);
    drawShoes(p.shoes);
    if (p.headgear) drawSprite(HEADGEAR[p.headgear].sprite, 0, -3);
    const showCrown = p.crownLevel >= MAX_ITEM_LEVEL || p.crownShowTimer > 0;
    if (showCrown) {
      const fading = p.crownLevel < MAX_ITEM_LEVEL && p.crownShowTimer < 0.8;
      if (!fading || Math.floor(time * 14) % 2 === 0) {
        drawSprite('gear_crown', 0, p.headgear ? -8 : -6, 14, 14);
      }
    }
    ctx.save();
    ctx.translate(5, 1);
    if (p.swingAnim > 0) ctx.rotate(0.9);
    const heldW = activeWeapon(p);
    let vineOut=false;
    if (heldW.id==='grass' && game.vines) for (const vine of game.vines) {
      if ((vine.ownerId||1)===(p.id||1)) { vineOut=true; break; }
    }
    let ghostOut=false;
    if(heldW.id==='ghostraffe' && game.slashes)for(let i=0;i<game.slashes.length;i++){
      if((game.slashes[i].ownerId||1)===(p.id||1) && game.slashes[i].weaponId==='ghostraffe' && game.slashes[i].life>0){ghostOut=true;break;}
    }
    if (!vineOut && !ghostOut) {
      const ws = heldW.id === 'icehammer' ? 18 : heldW.id === 'ghostraffe' ? 15 : 13;
      drawSprite(heldW.sprite, heldW.id === 'icehammer' ? 4 : 2.5, heldW.id === 'icehammer' ? -5 : -3.5, ws);
    }
    ctx.restore();
    if (game.escapeMode) drawSprite('reliquary', 0, -14 + Math.sin(time * 6) * 1.5, 10);
    ctx.restore();
    if (p.freezeTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      drawSprite('fx_ice_prison', playerX, playerY, 20, 20);
      ctx.restore();
    }
  }

  function drawGravelordLaser(enemy, time) {
    const laser = enemy.laser;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(enemy.x, enemy.y - 6);
    ctx.lineTo(laser.endX, laser.endY);
    if (laser.phase === 'telegraph') {
      const progress = clamp(1 - laser.t / laser.maxT, 0, 1);
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(24,90,52,0.65)';
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = laser.t <= 0.40 ? 'rgba(184,255,208,0.75)' : 'rgba(184,255,208,0.35)';
      ctx.stroke();
      circle('#6be08e', enemy.x, enemy.y - 6, 3 + progress * 5 + Math.sin(time * 18) * 0.3);
      circle('#c8ffda', enemy.x, enemy.y - 6, 2);
    } else {
      ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(8,22,14,0.78)'; ctx.stroke();
      ctx.lineWidth = 7.5; ctx.strokeStyle = 'rgba(68,214,114,0.88)'; ctx.stroke();
      ctx.lineWidth = 2.6 + Math.sin(time * 48) * 0.8; ctx.strokeStyle = '#dcffea'; ctx.stroke();
      circle('#123c25', laser.endX, laser.endY, 9);
      circle('#c8ffda', laser.endX, laser.endY, 4);
    }
    ctx.restore();
  }

  function drawEffects(game) {
    for (const enemy of game.curFloor.enemies) {
      if (enemy.type === 'gravelord' && enemy.hp > 0 && enemy.laser) drawGravelordLaser(enemy, game.time);
    }
    for (const slash of game.slashes) {
      const alpha = clamp(slash.life / slash.maxLife, 0, 1);
      if (slash.weaponId === 'ghostraffe') {
        const progress=1-alpha;
        const ext=progress<.72?Math.min(1,progress*3.6):Math.max(.15,(1-progress)/.28);
        const len=Math.max(24,slash.range*ext),ox=6;
        ctx.save();ctx.translate(slash.x,slash.y);ctx.rotate(slash.angle);
        for(let i=0;i<4;i++){
          const x=ox+Math.floor(len*GHOST_SEGMENTS[i]);
          const width=Math.max(1,Math.ceil(len*GHOST_SEGMENTS[i+1])-Math.floor(len*GHOST_SEGMENTS[i]));
          const ch=GHOST_HEIGHTS[i];
          ctx.globalAlpha=alpha*.22;rect('#54ff9f',x-1,-(ch+4)/2,width+2,ch+4);
          ctx.globalAlpha=alpha*.94;rect('#141712',x-1,-(ch+2)/2,width+2,ch+2);
          rect(GHOST_COLORS[i],x,-ch/2,width,ch);rect('#faf2b8',x,-ch/2,width,1);
          if(ch>=3)for(let sx=x+5;sx+3<x+width;sx+=12)rect('#875628',sx,Math.floor(-ch/2)+1,3,2);
        }
        if(slash.swallowed){
          const lx=ox+Math.max(8,(len-16)*(1-progress));
          rect('#141712',lx-4,-4,8,8);rect('#e3c76b',lx-3,-3,6,6);rect('#54ff9f',lx-2,-2,4,4);rect('#ffffff',lx,-1,1,1);
        }
        const headName=progress>.36&&progress<.74?'fx_ghostraffe_head_shut':'fx_ghostraffe_head_open';
        ctx.translate(ox+len-2,-1);if(Math.cos(slash.angle)<0)ctx.scale(1,-1);
        ctx.drawImage(SPRITES[headName],-9,-6,18,12);
        ctx.restore();continue;
      }
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = slash.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(slash.x, slash.y, slash.range, slash.angle - slash.arc / 2, slash.angle + slash.arc / 2);
      ctx.stroke();
    }
    for (const v of (game.vines || [])) {
      const pts = [];
      for (let i = 0; i < v.points.length; i++) {
        const pt = v.points[i];
        if (i === 0) {
          pts.push(pt);
        } else {
          // Subtle living vine slither on interior nodes
          const next = v.points[i + 1] || { x: v.tipX, y: v.tipY };
          const segAng = Math.atan2(next.y - pt.y, next.x - pt.x) + Math.PI / 2;
          const wiggle = Math.sin(game.time * 24 + i * 1.45) * 2.2;
          pts.push({ x: pt.x + Math.cos(segAng) * wiggle, y: pt.y + Math.sin(segAng) * wiggle });
        }
      }
      pts.push({ x: v.tipX, y: v.tipY });
      if (pts.length < 2) continue;

      ctx.save();
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'bevel';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(72, 230, 96, 0.28)';
      ctx.stroke();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = v.critical ? '#d6ff9e' : '#6dff72';
      ctx.stroke();

      // Tiny pixel grass thorns sprouting along the vine
      for (let i = 1; i < pts.length - 1; i += 2) {
        const side = i % 4 === 1 ? 1 : -1;
        rect('#49cc54', Math.floor(pts[i].x + side * 2) - 1, Math.floor(pts[i].y - side * 2) - 1, 2, 2);
      }

      // Sharp blade-of-grass spear tip at the end of the vine
      const prev = pts[pts.length - 2];
      const tipAng = Math.atan2(v.tipY - prev.y, v.tipX - prev.x);
      ctx.translate(v.tipX, v.tipY);
      ctx.rotate(tipAng);
      ctx.fillStyle = '#0e2914';
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-3, -4);
      ctx.lineTo(-1, 0);
      ctx.lineTo(-3, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = v.critical ? '#e6ffb8' : '#7bff70';
      ctx.beginPath();
      ctx.moveTo(6.5, 0);
      ctx.lineTo(-2, -2.5);
      ctx.lineTo(-0.5, 0);
      ctx.lineTo(-2, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (const beam of game.beams) {
      const alpha = beam.life / beam.maxLife;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(beam.x1, beam.y1);
      ctx.lineTo(beam.x2, beam.y2);
      ctx.strokeStyle = beam.color;
      ctx.lineWidth = 7 * alpha;
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.5 * alpha;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const exp of game.explosions) {
      const t = 1 - exp.life / exp.maxLife;
      const alpha = clamp(exp.life / exp.maxLife, 0, 1);
      const outerR = exp.r * (0.35 + t * 0.75);
      const midR = exp.r * (0.25 + t * 0.55);
      const coreR = Math.max(2, exp.r * 0.42 * (1 - t * 0.75));
      ctx.save();
      ctx.globalAlpha = alpha * 0.45;
      circle(exp.color || '#d9381e', exp.x, exp.y, outerR);
      ctx.globalAlpha = alpha * 0.65;
      circle(exp.color ? '#5fd4f5' : '#ff8829', exp.x, exp.y, midR);
      ctx.globalAlpha = alpha * 0.92;
      circle(exp.color ? '#e6ffed' : '#fff3b0', exp.x, exp.y, coreR);
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = '#ffbe4f';
      ctx.lineWidth = Math.max(1, 4.5 * alpha);
      ctx.beginPath();
      ctx.arc(exp.x, exp.y, outerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.8, 2 * alpha);
      ctx.beginPath();
      ctx.arc(exp.x, exp.y, midR * 0.9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const shot of game.projectiles) {
      ctx.save();
      ctx.translate(shot.x, shot.y);
      ctx.rotate(shot.kind === 'bone' ? shot.rot || 0 : Math.atan2(shot.vy, shot.vx));
      if(shot.isSunDart||shot.isVaultDart){rect('#473515',-5,-2,10,4);rect('#ffd452',-4,-1,8,2);rect('#fff5b8',1,-1,3,1);
      } else if (shot.precision) {
        rect('#210f20',-10,-2,14,4);
        rect('#ec3d68',-14,-1,15,2);
        rect('#fff9dc',-7,-1,12,1);
        rect('#ffced5',1,-2,2,4);
      } else if(shot.kind==='moonBlade'){
        rect(shot.color,-4,-7,2,14);
        rect('#fff4e8',-2,-5,2,10);
        rect(shot.color,-7,-9,3,2);
        rect(shot.color,-7,7,3,2);
        rect('#ff91b68a',-8,-2,5,4);
      } else if(shot.cat){
        rect('#ff72c8',-11,-2,7,2);
        rect('#58ffe2',-9,0,6,2);
        drawSprite('cat_tux',0,0,12);
      } else if(shot.kind==='confetti'){
        rect(shot.color,-5,-1,8,2);
        rect('#fff6b8',0,-3,2,6);
      } else if(shot.kind==='spectralCud'){rect('#54ff9f',-10,-1,5,2);ctx.drawImage(SPRITES.proj_cud,-6,-4.5,12,9);
      } else if(shot.kind==='splinter'){rect('#c4925a',-3.5,-1,7,2);rect('#f0d4a8',1,-1,2.5,1);
      } else if (shot.kind === 'arrow' || shot.kind === 'bolt' || shot.kind === 'invaderShot') {
        rect(shot.color, -6, -1.5, 12, 3);
        rect('#fff', 3, -2, 3, 4);
      } else if (shot.kind === 'frost') {
        rect(shot.color, -5, -1, 10, 2);
        rect('#dde5df', 0, -3, 3, 6);
      } else if (shot.kind === 'bone') {
        rect(shot.color, -4, -1.5, 8, 3);
        rect(shot.color, -5, -2.5, 2, 5);
        rect(shot.color, 3, -2.5, 2, 5);
      } else if (shot.kind === 'voidOrb') {
        const pulse = Math.sin(game.time * 16) * 1.1;
        const orbHp = shot.hp || 1;
        circle('rgba(168, 61, 255, 0.35)', 0, 0, 7.5 + pulse);
        circle(shot.hitFlash > 0 ? '#ffffff' : '#7d2ae8', 0, 0, 5.2);
        circle('#ff5cf4', 0, 0, 3);
        rect('#ffffff', -1, -1, 2, 2);
        for (let p = 0; p < orbHp; p++) {
          const pa = game.time * 6 + p * (Math.PI * 2 / 3);
          rect('#ffd6ff', Math.round(Math.cos(pa) * 7) - 1, Math.round(Math.sin(pa) * 7) - 1, 2, 2);
        }
      } else {
        circle(shot.color, 0, 0, shot.kind === 'skull' ? 4 : 3);
        rect('#fff', -1, -1, 2, 2);
      }
      ctx.restore();
    }

    for (const particle of game.particles) {
      ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
      rect(particle.color, Math.floor(particle.x), Math.floor(particle.y), particle.size, particle.size);
    }
    ctx.font = '12px "VT323", monospace';
    ctx.textAlign = 'center';
    for (const label of game.floatingTexts) {
      ctx.globalAlpha = clamp(label.life / label.maxLife, 0, 1);
      if (label.impact && label.life > .53) {
        ctx.save();
        ctx.translate(label.x, label.y);
        ctx.rotate(-.25);
        const scale=reducedMotion.matches ? 1 : 1+Math.max(0,label.life-.7)*3;
        ctx.scale(scale,scale);
        ctx.font='900 11px "Yu Mincho",serif';
        ctx.lineWidth=3;
        ctx.strokeStyle='#1b1020';
        ctx.strokeText('ズバッ',0,-11);
        ctx.fillStyle='#ffcb9c';
        ctx.fillText('ズバッ',0,-11);
        ctx.restore();
      }
      ctx.fillStyle = '#000';
      ctx.fillText(label.text, Math.floor(label.x) + 1, Math.floor(label.y) + 1);
      ctx.fillStyle = label.color;
      ctx.fillText(label.text, Math.floor(label.x), Math.floor(label.y));
    }
    ctx.globalAlpha = 1;
  }

  function drawLighting(game, screenX, screenY, playerX, playerY) {
    const { curFloor: floor, player: p, time } = game;
    const w = lightCanvas.width, h = lightCanvas.height;
    const scaleX = w / width, scaleY = h / height;
    const flicker = !reducedMotion.matches && game.horrorFlicker > 0;
    const hasFlame = activeWeapon(p).id === 'flame';
    let darkness = floor.depth === 0 ? 0.24 : Math.min(0.88, 0.56 + floor.depth * 0.036);
    if (p.buff?.id === 'eclipse' && !hasFlame) darkness = 0.95;
    if (flicker && !hasFlame) darkness = Math.min(0.95, darkness + 0.16);
    if(floor.depth===13)darkness=Math.min(.96,darkness+.08);
    const nightvision = p.buff?.id === 'nightvision';
    if (nightvision) darkness = 0.24;
    const gravelord = floor.enemies.find(e => e.type === 'gravelord' && e.hp > 0);
    if (gravelord && !nightvision) darkness = Math.min(0.88, darkness + 0.20);
    const red = 34 + (reducedMotion.matches ? 0 : Math.floor(Math.sin(time * 7) * 18));

    light.globalCompositeOperation = 'copy';
    let fog = nightvision ? [4, 24, 10] : (floor.depth > 0 ? getFloorPalette(game.dungeonTheme, floor.depth).fog : [8, 5, 16]);
    if (gravelord && !nightvision) fog = [6, 15, 11];
    light.fillStyle = game.escapeMode
      ? 'rgba(' + red + ',4,12,' + darkness + ')'
      : 'rgba(' + fog[0] + ',' + fog[1] + ',' + fog[2] + ',' + darkness + ')';
    light.fillRect(0, 0, w, h);
    light.globalCompositeOperation = 'destination-out';

    function glow(x, y, radius, opacity = 1) {
      const sx = screenX(x) * scaleX, sy = screenY(y) * scaleY;
      const r = radius * zoom * scaleX;
      if (sx + r < 0 || sx - r > w || sy + r < 0 || sy - r > h) return;
      light.globalAlpha = opacity;
      light.drawImage(glowStamp, sx - r, sy - r, r * 2, r * 2);
      light.globalAlpha = 1;
    }

    let lamp = 72 + p.lampLevel * 18;
    if (floor.depth === 0) lamp = 180;
    if (p.buff?.id === 'eclipse') lamp = 46 + p.lampLevel * 5;
    if (flicker) lamp *= 0.62;
    if (hasFlame) lamp = Math.max(lamp, 112 + p.lampLevel * 18 + (activeWeapon(p).lampBonus || 0));
    if (nightvision) lamp = Math.max(lamp, 280);
    if (p.weaponMods?.[p.weapons[p.activeSlot]]==='hollow') lamp *= .82;
    if(p.pourId==='black_bile'&&floor.depth===1)lamp*=.80;
    if(p.hasSunlitDew)lamp*=SUNLIT_DEW_PASSIVE.lampMult;
    if (!reducedMotion.matches) lamp += Math.sin(time * 13) * 2.5;
    glow(playerX, playerY, p.downed ? 24 : lamp);
    const partner=game.player2;
    if (game.coop && partner) glow(partner.x,partner.y,partner.downed ? 24 : lamp);
    if(floor.crownStairs&&isWearingLegendaryCrown(p))glow(floor.crownStairs.x,floor.crownStairs.y,60,.75);
    if(floor.royalPortal?.active)glow(floor.royalPortal.x,floor.royalPortal.y,85,.85);
    if (floor.gravelordShrine && floor.gravelordShrine.state !== 'done') glow(floor.gravelordShrine.x, floor.gravelordShrine.y, 52, 0.6);
    for (const torch of floor.torches) glow(torch.x, torch.y, (floor.depth === 0 ? 110 : 58) + Math.sin(time * 11 + torch.x) * 3, 0.85);
    for (const beam of game.beams) glow((beam.x1 + beam.x2) / 2, (beam.y1 + beam.y2) / 2, 95, 0.9);
    for (const exp of game.explosions) glow(exp.x, exp.y, exp.r * 1.8, clamp(exp.life / exp.maxLife, 0, 1));
    for (const burst of (game.iceBursts || [])) glow(burst.x, burst.y, burst.r * 1.4, clamp(burst.life / burst.maxLife, 0, 1) * 0.7);
    for (const shot of game.projectiles) glow(shot.x, shot.y, shot.kind === 'voidOrb' ? 48 : 28, shot.kind === 'voidOrb' ? 0.85 : 0.65);
    for (const item of floor.pickups) {
      if (item.kind === 'reliquary') glow(item.x, item.y, 88, 0.95);
      else if (item.kind === 'soul') glow(item.x, item.y, 26, 0.6);
      else if (item.kind === 'snail') glow(item.x, item.y, 16, 0.45);
    }

    for (const e of floor.enemies) {
      if (e.hp <= 0) continue;
      if (e.type === 'gravelord') {
        glow(e.x, e.y, 120, 0.96);
        if (e.laser?.phase === 'fire') {
          for (let i = 1; i <= 4; i++) {
            const t = i / 5;
            glow(e.x + (e.laser.endX - e.x) * t,
              e.y - 6 + (e.laser.endY - (e.y - 6)) * t, 42, 0.70);
          }
        }
      } else if (e.type === 'glArbalist' || e.type === 'glSludge' || e.type === 'glTickDrone') {
        glow(e.x, e.y, 48, 0.80);
      } else if (e.isInvader) glow(e.x, e.y, 44, 0.72);
      else if (nightvision) glow(e.x, e.y, 34, 0.72);
    }

    light.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lightCanvas, 0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    for (const eye of game.horrorEyes) {
      const x = screenX(eye.x), y = screenY(eye.y);
      rect(eye.color, x - 5, y, 3, 3);
      rect(eye.color, x + 2, y, 3, 3);
    }
  }

  function drawCompass(game) {
    const { curFloor: floor, player: p } = game;
    let target, color = '#ffd452';
    if (floor.depth>=11) {
      target=floor.royalPortal?.active?floor.royalPortal:floor.stairsOpen?floor.stairsDownPos:null;
      if(!target){const guards=floor.enemies.filter(e=>e.hp>0&&(e.isVaultDefender||e.sovereignGuard));guards.sort((a,b)=>dist(p.x,p.y,a.x,a.y)-dist(p.x,p.y,b.x,b.y));target=guards[0];color='#ff5b66';}
    } else if (game.escapeMode) {
      target = floor.stairsUpPos;
      color = '#48f5ff';
    } else if (floor.depth === FINAL_DEPTH) {
      target = floor.pickups.find(pickup => pickup.kind === 'reliquary') || (isWearingLegendaryCrown(p)?floor.crownStairs:null);
    } else if (floor.stairsOpen) {
      target = floor.stairsDownPos;
    } else {
      const nav = getNavigation(floor, p);
      let bestCost = Infinity;
      for (const e of floor.enemies) {
        if (!e.isInitial || e.hp <= 0) continue;
        const cost = nav.cost[tileIndex(floor, e)];
        if (cost >= 0 && cost < bestCost) {
          target = e;
          bestCost = cost;
        }
      }
      color = '#ff5b66';
    }
    if (!target) return;
    const visible = hasLineOfSight(floor, p.x, p.y, target.x, target.y);
    if (visible && dist(p.x, p.y, target.x, target.y) < 70) return;

    if (!visible) {
      const nav = getNavigation(floor, p);
      let index = tileIndex(floor, target);
      if (nav.cost[index] < 1) return;
      while (nav.prev[index] !== nav.start) index = nav.prev[index];
      target = tilePoint(floor, index);
    }

    const heading = Math.atan2(target.y - p.y, target.x - p.x);
    const r = Math.min(width, height) * 0.30;
    ctx.save();
    ctx.translate(width / 2 + Math.cos(heading) * r, height / 2 + Math.sin(heading) * r);
    ctx.rotate(heading);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#100a17';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  function drawGlitchEffect(game) {
    const t = game.player?.glitchTimer || 0;
    if (t <= 0) return;
    const intensity = clamp(t / 2.2, 0, 1);

    if (reducedMotion.matches) {
      rect('rgba(130, 42, 165, ' + (0.22 * intensity) + ')', 0, 0, width, height);
      return;
    }

    const gw = glitchCanvas.width, gh = glitchCanvas.height;
    glitchCtx.clearRect(0, 0, gw, gh);
    glitchCtx.drawImage(canvas, 0, 0, gw, gh);

    ctx.save();
    // Soft half-res offset blur / venom double-vision
    ctx.imageSmoothingEnabled = true;
    const dx = Math.sin(game.time * 22) * 5 * intensity;
    const dy = Math.cos(game.time * 17) * 3 * intensity;
    ctx.globalAlpha = 0.48 * intensity;
    ctx.drawImage(glitchCanvas, 0, 0, gw, gh, dx, dy, width, height);

    // Horizontal glitch tear slices
    const slices = 7;
    for (let i = 0; i < slices; i++) {
      const sy = Math.floor(((i + 0.15) / slices) * gh);
      const sh = Math.max(2, Math.floor((gh / slices) * 0.55));
      const shift = Math.sin(game.time * 36 + i * 2.9) * 18 * intensity;
      ctx.globalAlpha = 0.62 * intensity;
      ctx.drawImage(
        glitchCanvas,
        0, sy, gw, sh,
        shift, (sy / gh) * height, width, (sh / gh) * height
      );
    }

    // Venom-chromatic cyan & magenta scan-tint bands
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.14 * intensity;
    rect('#2df5ff', 0, 0, width, height);
    ctx.globalAlpha = 0.12 * intensity;
    const bandY = Math.floor(((Math.sin(game.time * 19) * 0.5 + 0.5) * height));
    rect('#ff38c7', 0, bandY - 14, width, 28);
    rect('#9eff4a', 0, height - bandY - 8, width, 16);
    ctx.restore();
  }

  function applyWorldTransform(x, y, camX, camY) {
    ctx.translate(x, y);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
  }

  function drawNightvisionEffect(game, x, y, camX, camY) {
    if (game.player?.buff?.id !== 'nightvision') return;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#9cf5ad';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = 'rgba(12, 48, 22, 0.26)';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    // Reuse the world transform, rounding, bob and facing from drawActors.
    ctx.save();
    applyWorldTransform(x, y, camX, camY);
    for (const enemy of game.curFloor.enemies) {
      if (enemy.hp <= 0) continue;
      const therm = getThermalSprite(getEnemySprite(enemy));
      if (!therm) continue;
      const s = enemy.size;
      const bob = getEnemyBob(enemy);
      ctx.save();
      ctx.translate(Math.floor(enemy.x), Math.floor(enemy.y + bob));
      ctx.scale(enemy.facing, 1);
      ctx.globalAlpha = 0.62;
      ctx.drawImage(therm, Math.floor(-s / 2), Math.floor(-s / 2), s, s);
      ctx.restore();
    }
    ctx.restore();

    // Pre-baked at resize: one image stamp instead of a per-frame gradient.
    ctx.drawImage(nightvisionVignette, 0, 0, width, height);
  }

  let bossBarTop = 118;
  if (typeof ResizeObserver === 'function') {
    const hud = document.getElementById?.('hud');
    if (hud) new ResizeObserver(entries => {
      const entry = entries[0];
      bossBarTop = Math.max(100, (entry.borderBoxSize?.[0]?.blockSize || entry.contentRect.height) + 10);
    }).observe(hud);
  }
  function drawGravelordBar(game) {
    const boss = game.curFloor.enemies.find(e => (e.duelist || e.type === 'gravelord') && e.hp > 0);
    if (!boss) return;
    const barWidth=Math.min(340,width-40),x=(width-barWidth)/2;
    const y=boss.duelist ? Math.min(bossBarTop,Math.round(height*.19)) : bossBarTop;
    rect('#0b0c10ee',x-6,y-22,barWidth+12,44);outline('#6d756e',x-6,y-22,barWidth+12,44);
    ctx.font='14px "VT323", monospace';ctx.textAlign='center';ctx.fillStyle='#e6ebd8';
    ctx.fillText(boss.duelist ? boss.name.toUpperCase() : 'THE GRAVELORD',width/2,y-7);
    rect('#1b2821',x,y,barWidth,8);rect(boss.meridian?'#80edff':boss.vesper?'#f9be66':'#6be08e',x,y,barWidth*clamp(boss.hp/boss.maxHp,0,1),8);
    ctx.font='11px "VT323", monospace';ctx.fillStyle='#e6ebd8';
    ctx.fillText(boss.duelist ? (rivalCues[boss.state] || readings[boss.state] || cues[boss.state]) : Math.max(0,Math.round(boss.hp*10)/10)+' / '+boss.maxHp,width/2,y+19);
  }

  function draw(game, {fieldOfView = 100, compassArrows = true} = {}, previous, fraction = 1) {
    if (!width || !height) return;
    zoom = clamp(Math.min(width, height) / 240, 1.35, 2.75) * 100 / fieldOfView;
    game.viewW=width/zoom;
    game.viewH=height/zoom;
    if (game.coop) zoom*=game.cam.zoom;
    ctx.imageSmoothingEnabled=false;
    const f = game.curFloor;
    rect(f?.towerLevel?'#171527':f?.realmId==='vault'?'#140e0b':f?.daylight?'#154a7d':'#07050a', 0, 0, width, height);
    if (!f || !game.player) return;
    const shake = game.mode === 'play' && !reducedMotion.matches ? game.shake : 0;
    const x = Math.floor(width / 2 + rand(-shake, shake));
    const y = Math.floor(height / 2 + rand(-shake, shake));
    let {camX, camY} = game;
    let {x: playerX, y: playerY} = game.player;
    if (previous) {
      camX = previous.camX + (camX - previous.camX) * fraction;
      camY = previous.camY + (camY - previous.camY) * fraction;
      playerX = previous.playerX + (playerX - previous.playerX) * fraction;
      playerY = previous.playerY + (playerY - previous.playerY) * fraction;
    }

    if(f.towerLevel) {
      // Keep every wind-up and both players in frame, even on narrow screens.
      const top=Math.min(bossBarTop,Math.round(height*.19))+24;
      zoom=Math.min(zoom,width/352,(height-top-16)/296);
      camX=180;
      camY=156-(top-16)/(2*zoom);
    }
    ctx.save();
    applyWorldTransform(x, y, camX, camY);
    viewLeft = camX - x / zoom;
    viewTop = camY - y / zoom;
    viewRight = viewLeft + width / zoom;
    viewBottom = viewTop + height / zoom;
    drawTiles(f, game.time, game.escapeMode, game.dungeonTheme, game.party?.show, !!game.player.godforsaken);
    if (game.party?.show) disco(game,camX,camY);
    drawScenery(game);
    drawPickups(f.pickups, game.time, game.potionColors);
    drawActors(game, playerX, playerY);
    drawEffects(game);
    ctx.restore();

    if(!f.daylight){
      drawLighting(game, wx => x + (wx - camX) * zoom, wy => y + (wy - camY) * zoom, playerX, playerY);
      drawNightvisionEffect(game, x, y, camX, camY);
    }
    if (game.mode === 'play') {
      if (compassArrows && !f.isPocket && !f.towerLevel) drawCompass(game);
      drawGlitchEffect(game);
      drawGravelordBar(game);
      if (game.player.godforsaken) {
        manga ??= createMangaOverlay(ctx);
        manga(game,width,height,reducedMotion.matches);
      }
    }
  }

  resize();
  if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(viewport);
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  window.addEventListener('pageshow', resize);
  return { draw, observeFrame, setDisplayOptions };
}
