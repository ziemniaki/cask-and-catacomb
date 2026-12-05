import { attackBlocked, dashRestricted } from './combat.js?v=90';
import {
  HEADGEAR, SHOES, MAX_ITEM_LEVEL, MAX_CROWN_JEWELS, activeWeapon, itemLevel, tierName
} from './content.js?v=26';
import { gearIcon } from './item-icons.js?v=82';
import { clamp } from './util.js?v=26';

const lampItem = {name: 'Lamp', sprite: 'item_lamp'};
const crownItem = {name: 'Crown', sprite: 'gear_crown'};

function updateGearSlot(element, slot, item, level = 1) {
  const name = item ? tierName(item.name, level) + ' · Level ' + level : 'None';
  if (element.getAttribute('data-item') === name) return;
  element.replaceChildren(gearIcon(item, slot, name));
  if (item) {
    const number = document.createElement('span');
    number.className = 'hud-item-level';
    number.textContent = String(level);
    number.setAttribute('aria-hidden', 'true');
    element.append(number);
  }
  element.setAttribute('data-item', name);
}

function cooldownProgress(remaining, duration) {
  return remaining > 0 ? 1 - remaining / duration : 1;
}

function updateActionRing(button, ring, fill, unavailable) {
  button.classList.toggle('unavailable', unavailable);
  const offset = String(1 - clamp(fill, 0, 1));
  if (ring.getAttribute('stroke-dashoffset') !== offset) ring.setAttribute('stroke-dashoffset', offset);
}

export function bindHud(game, ui) {
  let weapon;

  function refreshHud() {
    const player = game.player;
    ui.hpText.setAttribute('aria-hidden', String(player.ultra));
    if (!player.ultra) ui.hpText.textContent = `${Math.ceil(player.hp)} (${player.maxHp})`;
    ui.healthIcon.alt = player.ultra ? 'Ultra-nightmare health · 1 HP' : 'Health';
    ui.coinText.textContent = game.coins;
    ui.currentFloor.textContent = String(-game.curFloor.depth);

    weapon = activeWeapon(player);
    ui.btnAttack.classList.toggle('ranged', weapon.type !== 'melee');
    ui.weaponMeter.hidden = !(weapon.maxAmmo || weapon.heatPerSwing || weapon.instabilityPerShot);
    ui.weaponMeter.style.color = weapon.color;
    updateGearSlot(ui.weaponSlot, 'Weapon', weapon, weapon.level);
    const isMaxWeapon = weapon.level >= MAX_ITEM_LEVEL;
    ui.weaponSlot.parentElement?.classList.toggle('max-overdrive', isMaxWeapon);
    ui.btnAttack.classList.toggle('max-overdrive', isMaxWeapon);

    updateGearSlot(ui.lampPill, 'Light', lampItem, player.lampLevel);
    updateGearSlot(ui.headPill, 'Hat', HEADGEAR[player.headgear], itemLevel(player, player.headgear));
    updateGearSlot(ui.shoePill, 'Shoes', SHOES[player.shoes], itemLevel(player, player.shoes));
    ui.crownPill.style.display = player.crownLevel > 0 ? '' : 'none';
    if (player.crownLevel > 0) updateGearSlot(ui.crownPill, 'Crown', crownItem, player.crownLevel);
    const jewels = player.crownJewels;
    ui.jewelPill.style.display = jewels > 0 ? '' : 'none';
    if (jewels > 0) {
      const bonuses = player.ultra ? [] : ['+' + jewels + ' Max HP'];
      bonuses.push('+' + jewels + ' Attack');
      const label = 'Crown Jewels: ' + bonuses.join(', ');
      ui.jewelPill.textContent = '♦ ' + jewels + '/' + MAX_CROWN_JEWELS;
      ui.jewelPill.title = label;
      ui.jewelPill.setAttribute('aria-label', label);
    }
    ui.buffBanner.style.display = player.buff ? 'flex' : 'none';
    if (player.buff) ui.buffName.textContent = player.buff.name;
    updateMeters();
  }

  function updateMeters() {
    const player = game.player;
    const dashBlocked = dashRestricted(player);
    const dashFill = dashBlocked ? 0 : cooldownProgress(player.dashCd, player.dashCooldownDuration);
    updateActionRing(ui.btnDash, ui.dashCooldownRing, dashFill, dashBlocked || player.dashCd > 0);

    let ammoFill = 1;
    if (weapon.maxAmmo) {
      ammoFill = player.reloadTimer > 0
        ? cooldownProgress(player.reloadTimer, player.reloadDuration)
        : player.coltAmmo / weapon.maxAmmo;
    }
    const gunUnavailable = weapon.type !== 'melee' && attackBlocked(game);
    updateActionRing(ui.btnAttack, ui.attackCooldownRing, ammoFill, gunUnavailable);
    if (!ui.weaponMeter.hidden) updateWeaponMeter(player, ammoFill);
    if (player.buff) ui.buffFill.style.width = clamp(player.buff.timer / player.buff.dur * 100, 0, 100) + '%';
  }

  function updateWeaponMeter(player, ammoFill) {
    const meter = ui.weaponMeter;
    let fraction, label;
    if (weapon.maxAmmo) {
      const reloading = player.reloadTimer > 0;
      fraction = ammoFill;
      label = reloading ? 'Reloading' : player.coltAmmo + ' of ' + weapon.maxAmmo + ' rounds';
    } else {
      const heat = Boolean(weapon.heatPerSwing);
      const amount = heat ? player.heat : player.instability;
      fraction = amount / 100;
      label = (heat ? 'Heat ' : 'Instability ') + Math.round(amount) + '%';
      meter.style.color = amount > 72 ? (heat ? '#ff293b' : '#ff3bff') : weapon.color;
    }
    const value = clamp(fraction, 0, 1);
    if (meter.value !== value) meter.value = value;
    if (meter.title !== label) {
      meter.title = label;
      meter.setAttribute('aria-valuetext', label);
    }
  }

  return { refreshHud, updateMeters };
}
