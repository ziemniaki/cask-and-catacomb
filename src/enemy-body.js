import { paintWardenDetails, wardenSpriteSize } from './warden-art.js';
import { defineSprites } from './sprite-art.js?v=10';

export function getEnemySprite(enemy) {
  let sprite = enemy.sprite;
  if (enemy.type === 'bat') {
    sprite = Math.floor(enemy.animT * 8) % 2 ? 'en_bat1' : 'en_bat0';
  } else if (enemy.type === 'ent') {
    sprite=Math.floor((enemy.animT||0)*5)%2?'en_ent1':'en_ent0';
  } else if(enemy.type==='unicorn'){
    sprite=Math.floor((enemy.animT||0)*10)%2?'en_unicorn1':'en_unicorn0';
  } else if (enemy.type === 'goldrat') {
    sprite=Math.floor((enemy.animT||0)*12)%2?'en_goldrat1':'en_goldrat0';
  } else if (enemy.type === 'invader') {
    sprite = Math.floor(enemy.walkAnim || enemy.animT * 6) % 2 ? 'en_invader1' : 'en_invader0';
  } else if (enemy.type === 'vampire') {
    sprite = Math.floor(enemy.animT * 3.5) % 2 ? 'en_vampire1' : 'en_vampire';
  } else if (enemy.type === 'gravelord') {
    sprite = Math.floor(enemy.animT * 3) % 2 ? 'en_gravelord1' : 'en_gravelord0';
  } else if (enemy.type === 'glTickDrone') {
    sprite = Math.floor(enemy.animT * 12) % 2 ? 'en_gl_tickdrone1' : 'en_gl_tickdrone0';
  } else if (enemy.type === 'glArbalist') {
    sprite = 'en_gl_arbalist';
  } else if (enemy.type === 'glSludge') {
    sprite = 'en_gl_sludge';
  } else if (enemy.type === 'knight') {
    sprite = enemy.grabbing ? 'en_knight1' : 'en_knight0';
  } else if (enemy.type === 'thief') {
    // Walks faster when running away or moving actively
    const rate = enemy.state === 'flee' ? 10 : 5;
    sprite = Math.floor(enemy.animT * rate) % 2 ? 'en_thief1' : 'en_thief0';
  } else if (enemy.type === 'dynamiter') {
    sprite = Math.floor(enemy.animT * 11) % 2 ? 'en_dynamiter1' : 'en_dynamiter0';
  }
  return sprite;
}

export function getEnemyBob(enemy) {
  return Math.sin(enemy.animT * 8) * (enemy.ai === 'bat' || enemy.ai === 'lich' ? 2.2 : 1);
}

// Each opaque horizontal run is a rectangle in the original sprite grid.
// Build these once, without reading a canvas during combat.
const masks = new Map();
defineSprites((id, palette, rows, height = rows.length, width = rows[0].length) => {
  if (!id.startsWith('en_')) return;
  const spans = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < width;) {
      const start = x;
      while (x < width && palette[row[x]]) x++;
      if (x > start) spans.push([start, x, y]);
      else x++;
    }
  });
  masks.set(id, {width, height, spans, sizes: new Map()});
});

const fixedSkins = new Set(['ent','unicorn','goldrat', 'invader', 'vampire', 'knight', 'gravelord', 'glArbalist', 'glSludge', 'glTickDrone']);

export function usesWardenSkin(enemy) {
  return enemy.isInitial && enemy.wardenBuffs?.length && !fixedSkins.has(enemy.type);
}

export function wardenBodySprite(enemy, sprite) {
  const hp = enemy.wardenBuffs.includes('hp');
  const buffs = hp ? (enemy.wardenBuffs.includes('dmg') ? 'hp_dmg' : 'hp_spd') : 'dmg_spd';
  const frame = sprite.slice(-1);
  if (frame === '0' || frame === '1') {
    const framed = sprite.slice(0, -1) + '_' + buffs + frame;
    if (masks.has(framed)) return framed;
  }
  const direct = sprite + '_' + buffs;
  return masks.has(direct) ? direct : null;
}

function scaledSpans(mask, size) {
  let spans = mask.sizes.get(size);
  if (spans) return spans;
  const offset = Math.floor(-size / 2);
  // Snap the source rows to world pixels once, just as nearest-neighbor drawing does.
  const edge = (pixel, sourceSize) => offset + Math.ceil(pixel * size / sourceSize - 0.5);
  spans = [];
  for (const [start, end, row] of mask.spans) {
    const left = edge(start, mask.width), right = edge(end, mask.width);
    const top = edge(row, mask.height), bottom = edge(row + 1, mask.height);
    if (left < right && top < bottom) spans.push([left, top, right, bottom]);
  }
  mask.sizes.set(size, spans);
  return spans;
}

function paddedWardenMask(type, base) {
  if (base.warden) return base.warden;
  // The recolored sprite has a one-pixel border for protruding details.
  const spans = base.spans.map(([start, end, row]) => [start + 1, end + 1, row + 1]);
  paintWardenDetails(type, null, (_color, x, y, w = 1, h = 1) => {
    for (let row = y; row < y + h; row++) spans.push([x, x + w, row]);
  });
  return base.warden = {width: 18, height: 18, spans, sizes: new Map()};
}

function someBodySpan(enemy, visit) {
  const sprite = getEnemySprite(enemy);
  let mask = masks.get(sprite), size = enemy.size;
  if (!mask) return false;
  if (!(enemy.hurtFlash > 0) && usesWardenSkin(enemy)) {
    const skin = wardenBodySprite(enemy, sprite);
    if (skin) mask = masks.get(skin);
    else {
      mask = paddedWardenMask(enemy.type, mask);
      size = wardenSpriteSize(size);
    }
  }
  const x = Math.floor(enemy.x), y = Math.floor(enemy.y + getEnemyBob(enemy));
  const flipped = enemy.facing < 0;
  for (const [left, top, right, bottom] of scaledSpans(mask, size)) {
    if (visit(x + (flipped ? -right : left), y + top, x + (flipped ? -left : right), y + bottom)) return true;
  }
  return false;
}

export function touchesPlayer(enemy, player) {
  const reach = enemy.size / 2 + 9;
  if (Math.abs(enemy.x - player.x) > reach || Math.abs(enemy.y - player.y) > reach) return false;
  // Central torso: hats, weapons and trailing feet are safe to graze.
  return someBodySpan(enemy, (left, top, right, bottom) =>
    player.x + 4 > left && player.x - 4 < right && player.y + 4 > top && player.y - 5 < bottom);
}

// First fraction of a segment inside an axis-aligned rectangle, including a stationary shot.
function entryTime(x, y, dx, dy, left, top, right, bottom) {
  let first = 0, last = 1;
  if (dx) {
    const a = (left - x) / dx, b = (right - x) / dx;
    first = Math.max(first, Math.min(a, b));
    last = Math.min(last, Math.max(a, b));
  } else if (x < left || x > right) return Infinity;
  if (dy) {
    const a = (top - y) / dy, b = (bottom - y) / dy;
    first = Math.max(first, Math.min(a, b));
    last = Math.min(last, Math.max(a, b));
  } else if (y < top || y > bottom) return Infinity;
  return first <= last ? first : Infinity;
}

export function bodyHitTime(enemy, x, y, dx, dy, padding) {
  const reach = enemy.size / 2 + padding + 4;
  if (entryTime(x, y, dx, dy, enemy.x - reach, enemy.y - reach, enemy.x + reach, enemy.y + reach) === Infinity) return Infinity;
  let first = Infinity;
  someBodySpan(enemy, (left, top, right, bottom) => {
    first = Math.min(first, entryTime(x, y, dx, dy, left - padding, top - padding, right + padding, bottom + padding));
    return first === 0;
  });
  return first;
}

export function swingHitsBody(enemy, player, angle, arc, range) {
  const reach = range + enemy.size + 4;
  if ((enemy.x - player.x) ** 2 + (enemy.y - player.y) ** 2 > reach ** 2) return false;
  const {x, y} = player;
  const ax = Math.cos(angle - arc / 2) * range, ay = Math.sin(angle - arc / 2) * range;
  const bx = Math.cos(angle + arc / 2) * range, by = Math.sin(angle + arc / 2) * range;
  return someBodySpan(enemy, (left, top, right, bottom) => {
    const nx = Math.max(left, Math.min(x, right)) - x;
    const ny = Math.max(top, Math.min(y, bottom)) - y;
    if (nx * nx + ny * ny > range * range) return false;
    // The nearest point is inside the sector, or a radial edge cuts this span.
    return (ax * ny - ay * nx >= 0 && nx * by - ny * bx >= 0)
      || entryTime(x, y, ax, ay, left, top, right, bottom) !== Infinity
      || entryTime(x, y, bx, by, left, top, right, bottom) !== Infinity;
  });
}
