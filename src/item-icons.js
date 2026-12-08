import { SPRITES } from './sprites.js?v=29';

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
