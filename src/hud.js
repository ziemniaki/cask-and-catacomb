import { formatKeyCode } from './controls.js?v=2';
import { SPRITES } from './sprites.js?v=36';
import { spriteIcon, setSpriteImage } from './item-icons.js?v=93';
import { attackBlocked, dashRestricted } from './combat.js?v=110';
import {
  WEAPON_MODS, weaponDisplayName, WEAPONS, HEADGEAR, SHOES, hasCollectedSnail, MAX_ITEM_LEVEL, MAX_CROWN_JEWELS, activeWeapon, sahurStats, itemLevel, tierName
} from './content.js?v=39';
import { clamp, compactGold } from './util.js?v=27';

const lampItem = {name: 'Lamp', sprite: 'item_lamp'};
const crownItem = {name: 'Crown', sprite: 'gear_crown'};

const reliquary = {name: 'Clockwork Astral Reliquary', sprite: 'reliquary'};
const snail = {name: 'Snail', sprite: 'snail'};

function updateGearSlot(element, slot, item, level) {
  const name = level && item ? tierName(item.name, level) + ' · Level ' + level : item?.name ?? 'None';
  if (element.getAttribute('data-item') === name) return;
  const sprite = item?.sprite ?? (slot === 'Hat' ? 'gear_helmet' : 'shoe_hazmat');
  const icon = sprite === 'gear_clover' ? spriteIcon(sprite, name) : document.createElement('img');
  if (sprite !== 'gear_clover') { setSpriteImage(icon, sprite); icon.alt = ''; }
  element.title = slot + ' · ' + name;
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', element.title);
  element.replaceChildren(icon);
  if (item && level) {
    const number = document.createElement('span');
    number.className = 'hud-item-level';
    number.textContent = String(level);
    number.setAttribute('aria-hidden', 'true');
    element.append(number);
  }
  if(item?.mod&&WEAPON_MODS[item.mod]){const pip=document.createElement('span');pip.style.cssText='position:absolute;width:3px;height:3px;right:2px;top:2px;background:'+WEAPON_MODS[item.mod].color;element.append(pip);}
  element.setAttribute('data-item', name);
}

function showCarriedItem(element, slot, item, level) {
  element.hidden = !item;
  if (item) updateGearSlot(element, slot, item, level);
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
  let weapon, partnerMeter;

  function refreshHud() {
    const player = game.player;
    const pill=ui.partnerStatus, b=game.player2;
    if (ui.swapHint) {
      ui.swapHint.hidden=!game.controls || !player.weapons[1];
      if (!ui.swapHint.hidden) {
        const keys=game.controls;
        ui.swapHint.textContent='Swap weapon · '+(game.coop?'P1 ':'')+'['+formatKeyCode(keys.p1.swap)+']'
          +(game.coop?' · P2 ['+formatKeyCode(keys.p2.swap)+']':'');
      }
    }
    if (ui.partyBanner && !game.party) ui.partyBanner.hidden=true;
    if (pill) {
      pill.hidden=!game.coop || !b;
      if (!pill.hidden && pill.querySelector) {
        pill.querySelector('canvas').getContext('2d').drawImage(SPRITES.player2_0,0,0);
        const held=pill.querySelector('.held');
        const def=WEAPONS[b.weapons[b.activeSlot]];
        const ctx=held.getContext('2d');
        ctx.clearRect(0,0,16,16);
        ctx.imageSmoothingEnabled=false;
        ctx.drawImage(SPRITES[def.sprite],0,0,16,16);
        held.title='P2 · '+def.name;
        partnerMeter=pill.querySelector('progress');
        partnerMeter.hidden=!def.summonsTung || b.downed;
        const badges=(b.hangoverShield?' HIC':'')+(b.sunlitDewCharges?' DEW':'')+(b.vaultAegisCharges?' AEG':'');
        pill.querySelector('span').textContent='P2 '+(b.downed?'DOWN':Math.ceil(b.hp)+'/'+b.maxHp+badges);
        pill.classList.toggle('down',b.downed);
      }
    }
    ui.hpText.setAttribute('aria-hidden', String(player.ultra && !game.coop));
    if (game.coop) ui.hpText.textContent=player.downed?"P1 DOWN":"P1 "+Math.ceil(player.hp)+"/"+player.maxHp;
    else if (!player.ultra) ui.hpText.textContent = `${Math.ceil(player.hp)} (${player.maxHp})`;
    ui.healthIcon.alt = player.ultra ? 'Ultra-nightmare health · 1 HP' : 'Health';
    ui.coinText.textContent = compactGold(game.coins);
    ui.coinText.title = String(game.coins);
    ui.currentFloor.textContent = game.curFloor.towerLevel ? '+'+game.curFloor.towerLevel : String(-game.curFloor.depth);
    ui.currentFloor.classList.toggle('spur',!!game.trainingRelics?.length);
    ui.currentFloor.classList.toggle('lens',game.trainingRelics?.length===2);
    ui.currentFloor.title=game.trainingRelics?.length===2?'Vesper’s Spur + Meridian’s Lens · −15% dash cooldown · −12% attack cooldown · +12.32% movement':game.trainingRelics?.length?'Vesper’s Spur · +8% movement · −15% dash cooldown':'';

    weapon = activeWeapon(player);
    ui.btnAttack.classList.toggle('ranged', weapon.type !== 'melee');
    ui.weaponMeter.hidden = !(weapon.maxAmmo || weapon.heatPerSwing || weapon.instabilityPerShot || weapon.summonsTung || weapon.snackPhase);
    ui.weaponMeter.style.color = weapon.color;
    updateGearSlot(ui.weaponSlot, 'Weapon', weapon, weapon.level);
    ui.btnAttack.classList.toggle('max-overdrive', weapon.level >= MAX_ITEM_LEVEL);

    updateGearSlot(ui.lampPill, 'Light', lampItem, player.lampLevel);
    updateGearSlot(ui.headPill, 'Hat', HEADGEAR[player.headgear], itemLevel(player, player.headgear));
    updateGearSlot(ui.shoePill, 'Shoes', SHOES[player.shoes], itemLevel(player, player.shoes));
    ui.crownPill.hidden = player.crownLevel === 0;
    if (player.crownLevel > 0) updateGearSlot(ui.crownPill, 'Crown', crownItem, player.crownLevel);
    const jewels = player.crownJewels;
    ui.jewelPill.hidden = jewels === 0;
    if (jewels > 0) {
      const bonuses = player.ultra ? [] : ['+' + jewels + ' Max HP'];
      bonuses.push('+' + jewels + ' Attack');
      const label = 'Crown Jewels: ' + bonuses.join(', ');
      ui.jewelPill.textContent = jewels + '/' + MAX_CROWN_JEWELS;
      ui.jewelPill.title = label;
      ui.jewelPill.setAttribute('aria-label', label);
    }
    const reserveId=player.weapons[1-player.activeSlot],baseReserve=WEAPONS[reserveId];
    const reserve=baseReserve?{...baseReserve,name:weaponDisplayName(reserveId,player.weaponMods?.[reserveId]),mod:player.weaponMods?.[reserveId]}:null;
    showCarriedItem(ui.reserveWeapon, 'Reserve weapon', reserve, reserve && itemLevel(player, reserve.id));
    showCarriedItem(ui.reliquarySlot, 'Relic', game.escapeMode && reliquary);
    const quest = game.scrollQuest;
    showCarriedItem(ui.questSlot, 'Archivist', quest?.found && !quest.delivered && {
      name: quest.itemName, sprite: quest.itemName.startsWith('Book ') ? 'book_quest' : 'scroll_quest'
    });
    showCarriedItem(ui.snailSlot, 'Offering', hasCollectedSnail(game) && snail);
    showCarriedItem(ui.effectSlot, 'Active effect', player.buff && {
      name: player.buff.name, sprite: 'effect_' + player.buff.id
    });
    if (ui.soulSlot) {
      const soul = game.invaderSoul;
      ui.soulSlot.hidden = !soul;
      const name = soul ? soul.name + "'s Soul · +1.5 Attack, +12% Move Speed" : '';
      if (ui.soulSlot.getAttribute('data-soul') !== name && typeof document !== 'undefined') {
        ui.soulSlot.replaceChildren(...(soul ? [spriteIcon('item_soul', name)] : []));
        ui.soulSlot.setAttribute('data-soul', name);
      }
    }
    if(ui.dewSlot){
      const slot=ui.dewSlot,active=(player.sunlitDewCharges||0)>0;
      slot.hidden=!player.hasSunlitDew;
      const state=player.hasSunlitDew?(active?'active':'spent'):'';
      if(slot.getAttribute('data-dew')!==state&&typeof document!=='undefined'){
        slot.replaceChildren();slot.setAttribute('data-dew',state);
        if(state){
          slot.title=active?'SUNLIT DEW — 1-Hit Barrier Active + Permanent: +20% Light, +8% Spd, +1 Atk':'SUNLIT DEW (Relic Bonus Active) — Permanent: +20% Light, +8% Spd, +1 Atk';
          slot.append(spriteIcon('item_dew',slot.title));slot.style.opacity=active?'1':'0.72';
          slot.style.border=active?'1px solid #9ee8ff':'1px solid transparent';
          if(active){const badge=document.createElement('span');badge.className='hud-item-level';badge.textContent='1';slot.append(badge);}
        }
      }
    }
    if(ui.vaultRelicSlot){
      const slot=ui.vaultRelicSlot,active=(player.vaultAegisCharges||0)>0,state=player.hasVaultRelic?(active?'active':'spent'):'';
      slot.hidden=!player.hasVaultRelic;
      if(slot.getAttribute('data-aegis')!==state&&typeof document!=='undefined'){
        slot.setAttribute('data-aegis',state);slot.replaceChildren();
        if(state){slot.title=(active?'GILDED AEGIS — 1-Hit Barrier Active':'GILDED AEGIS (Relic Bonus Active)')+' — Permanent: +15% Gold, +10% Crit, +1 Atk';
          slot.append(spriteIcon('item_vaultrelic',slot.title));slot.style.opacity=active?'1':'0.72';slot.style.border=active?'1px solid #ffd452':'1px solid transparent';
          if(active){const badge=document.createElement('span');badge.className='hud-item-level';badge.textContent='1';slot.append(badge);}}
      }
    }
    if(ui.vaultKeySlot){const held=game.curFloor.realmId==='vault'&&game.curFloor.hasVaultKey&&game.curFloor.gates[1].closed;
      showCarriedItem(ui.vaultKeySlot,'Brass Key',held&&{name:'Brass Key',sprite:'item_vaultkey'});}
    ui.buffBanner.style.display = player.buff ? 'flex' : 'none';
    if (player.buff) ui.buffName.textContent = player.buff.name;
    updateMeters();
  }

  function updateMeters() {
    const player = game.player;
    if (game.coop && partnerMeter && !partnerMeter.hidden) {
      partnerMeter.value=cooldownProgress(game.player2.sahurCd,game.player2.sahurCdDuration);
    }
    const round=game.party;
    if (round && ui.partyBanner && round.displayed!==Math.ceil(round.remaining)) {
      round.displayed=Math.ceil(round.remaining);
      ui.partyBanner.hidden=false;
      const title='♫ '+round.name+' · '+round.displayed+'s';
      const wildcard='★ '+round.show.title+' · '+round.wildName;
      ui.partyBanner.textContent=round.displayed>14
        ? title+'\n'+round.hint+'\n'+wildcard+'\n'+round.wildHint
        : title+'\n'+wildcard;
    }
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
    if (weapon.snackPhase) {
      const maxCud=weapon.maxCud||1,charges=Math.min(maxCud,player.ghostCud||0);
      fraction=charges/maxCud;label=charges>0?'Spectral Cud '+charges+'/'+maxCud:'Eat shots to charge Cud';
      meter.style.color=charges>0?'#54ff9f':'#8a998a';
    } else if (weapon.summonsTung) {
      const ready=(player.sahurCd||0)<=0;
      fraction=ready?1:cooldownProgress(player.sahurCd,player.sahurCdDuration||sahurStats(player).cd);
      label=ready?'Tung ready':'Tung recharging';meter.style.color=ready?'#ffe38a':'#c47239';
    } else if (weapon.maxAmmo) {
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
