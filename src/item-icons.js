import { SPRITES } from './sprites.js?v=36';

export function spriteIcon(spriteId, label) {
  let el;
  const sprite = SPRITES[spriteId];
  if (sprite) {
    el = document.createElement('canvas');
    el.width = sprite.width;
    el.height = sprite.height;
    el.getContext('2d').drawImage(sprite, 0, 0);
  } else {
    el = document.createElement('span');
    el.textContent = '–';
  }
  el.className = 'item-icon';
  el.title = label;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  return el;
}

const emptyGearIcons = {Hat: './assets/empty-hat.png', Shoes: './assets/empty-shoes.png'};

export function gearIcon(item, slot, name = item?.name) {
  const emptyIcon = emptyGearIcons[slot];
  if (!item && emptyIcon) {
    const icon = document.createElement('img');
    icon.src = emptyIcon;
    icon.className = 'item-icon';
    icon.alt = icon.title = slot + ' · None';
    return icon;
  }
  return spriteIcon(item?.sprite, slot + ' · ' + (name || 'None'));
}

// Static art is preferred where shipped; missing art falls back once to a cached sprite URL.
const staticSprites = new Set(["ui_vault_portal", "item_vaultkey", "item_vaultrelic", "ui_portal", "item_dew", "book_quest", "clock", "depth", "effect_armor", "effect_berserk", "effect_catward", "effect_drunk", "effect_eclipse", "effect_fast", "effect_heal2", "effect_healFull", "effect_luck", "effect_nightvision", "effect_phase", "effect_slow", "gear_clover", "gear_crown", "gear_hat", "gear_helmet", "gear_hood", "gold", "heart", "item_lamp", "item_pour", "ui_pour", "item_soul", "jewel", "reliquary", "scroll_quest", "shoe_hazmat", "shoe_jordans", "shoe_nokia3310", "shoe_rollers", "snail", "wpn_bow", "wpn_colt", "wpn_crossbow", "wpn_flame", "wpn_ghostraffe", "wpn_grass", "wpn_icehammer", "wpn_katana", "wpn_laser", "wpn_mudmud", "wpn_sword", "wpn_vampire"]);
const staticVersions = {ui_vault_portal:1,item_vaultkey:1,item_vaultrelic:1,ui_portal:1,item_dew:1,ui_pour:1,item_pour:2,gear_clover:1,item_soul:1,wpn_ghostraffe:2};
const spriteUrls = new Map(), missingStatic = new Set();
const emptyIconUrl = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="16" height="16"%3E%3Crect x="3" y="3" width="10" height="10" fill="%238a6b3e"/%3E%3C/svg%3E';
function runtimeSpriteUrl(id) {
  const sprite = SPRITES[id];
  if (!sprite) return emptyIconUrl;
  if (spriteUrls.has(id)) return spriteUrls.get(id);
  try {
    if (typeof sprite.toDataURL !== 'function') return emptyIconUrl;
    const url = sprite.toDataURL('image/png');
    if (url.startsWith('data:image/')) { spriteUrls.set(id, url); return url; }
  } catch { /* A blocked canvas still gets a valid local placeholder. */ }
  return emptyIconUrl;
}
export function spriteIconUrl(id) {
  if (staticSprites.has(id) && !missingStatic.has(id)) return './assets/hud/' + id + '.png' + (staticVersions[id] ? '?v=' + staticVersions[id] : '');
  return runtimeSpriteUrl(id);
}
export function setSpriteImage(image, id) {
  if (!image?.setAttribute) return;
  const url = spriteIconUrl(id);
  image.src = url;
  image.setAttribute('src', url);
  image.onerror = () => {
    missingStatic.add(id);
    image.onerror = null;
    const fallback = runtimeSpriteUrl(id);
    image.src = fallback;
    image.setAttribute('src', fallback);
  };
}
