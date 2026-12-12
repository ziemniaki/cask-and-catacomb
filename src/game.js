import { belfry, challenge, restoreWeapons, towerNames } from './belfry.js?v=3';
import { FORMS, KATANA_CAP, bindBlade, japanesePrompt } from './godforsaken.js?v=3';
import { partyFloor, loadParty, setPartyEnabled, tickParty } from './party.js?v=7';
import { alive, createPlayer2, placePartner, setCoopEnabled, getDoorOccupancy, getNearestLivingPlayer, getLivingPlayers, computeCoopCameraTarget, tether, updateRevives } from './coop.js?v=8';
export * from './coop.js?v=8';
import { loadControls, keyboardMap, bindDesktopOptions } from './controls.js?v=2';
import {spriteIconUrl,setSpriteImage} from './item-icons.js?v=93';
import {saveUnpaidTab,loadUnpaidTab,clearUnpaidTab} from './spice.js?v=1';
import { prefetchInvaders, loadCachedInvaders } from './invaders.js?v=9';
import { createAchievementState, recordAchievementEvent, tickAchievementTimers, getHighScore } from './achievements.js?v=40';
import { createAchievementUI } from './ui.js?v=44';
import { bindHud } from './hud.js?v=118';
import { bindSettings } from './settings.js?v=88';
import { applyGraphicsFilter, keyLabel, menuKey, loadPreferences, storePreferences } from './preferences.js?v=89';
import { runFate } from './fate.js?v=87';
import { bindLedger, favourite, formatTime, recordRun, runFields, saveName, suggestedName } from './ledger.js?v=115';
import { SFX } from './audio.js?v=34';
import { createCombat } from './combat.js?v=111';
import {
  VAULT_AEGIS_CHARGES, VAULT_RELIC_PASSIVE, rollVaultTargetFloor, SUNLIT_DEW_CHARGES, SUNLIT_DEW_PASSIVE, rollMeadowTargetFloor, isMovementInverted, HOUSE_POURS, WEAPON_MODS, rollWeaponMod, weaponDisplayName, WEAPONS, HEADGEAR, SHOES, MAGIC_BONUSES, MAX_ITEM_LEVEL, MAX_CROWN_JEWELS, MAX_BONUS_DEPTH, CROWN_VAULT_FLOORS, isWearingLegendaryCrown, CROWN_MESSAGES, TAVERN_NPC_LINES, hasCollectedSnail, consumeSnailForShrine,
  rollGambleSafe, rollPotionColors, rollScrollQuest, rollDungeonTheme, canGhostYoink, jordanStats, rollerStats, activeWeapon, getWeaponStats, goldMultiplier, itemLevel, tierColor, tierName
} from './content.js?v=39';
import { bindInputs } from './input.js?v=90';
import { createRenderer } from './render.js?v=112';
import { buildAllSprites } from './sprites.js?v=36';
import { TILE, FINAL_DEPTH, clamp, dist, pick, rand, randInt } from './util.js?v=26';
import {
  generateVaultPocketFloor, setPocketGate, generateMeadowPocketFloor, createTavernFloor, enemyRadius, findEnemyPlacement, overlapsSpawnBox, generateDungeonFloor, hasLineOfSight, makeEnemy, moveWithCollision, pickEnemyTypeForDepth, resolveWallStuck, isPointOnIce, updateFloorIce
} from './world.js?v=100';

const hasDOM = typeof document !== 'undefined';
const ui = Object.fromEntries([
  'ledger', 'playerName', 'pocketRetreat', 'pauseSettings', 'pauseHighScore', 'pause-trophies', 'nextName', 'endSettingsToggle', 'shady-confirm', 'shadyYes', 'shadyNo',
  'gameCanvas', 'hud', 'touchControls', 'titleOverlay', 'endOverlay', 'endAttackHint',
  'swapHint', 'partyBanner', 'partnerStatus', 'healthIcon', 'hpText', 'fpsCounter',
  'coinText', 'currentFloor', 'dungeonTime', 'titleBestScore', 'weaponSlot', 'weaponMeter',
  'soulSlot', 'dewSlot', 'vaultRelicSlot', 'vaultKeySlot', 'reserveWeapon', 'reliquarySlot', 'questSlot', 'snailSlot', 'effectSlot',
  'lampPill', 'headPill', 'shoePill', 'crownPill', 'jewelPill', 'sovereignBadge', 'buffBanner', 'buffName',
  'buffFill', 'toastBanner', 'toastTitle', 'toastDesc', 'interactLabel', 'interactKey', 'promptGlyph', 'interactGlyph', 'interactionPrompt', 'btnInteract', 'btnAttack',
  'btnMute', 'game-root', 'btnDash', 'dashCooldownRing', 'attackCooldownRing', 'endTitle', 'endSubtitle', 'endMode', 'endRank', 'endLoadout',
  'endDepth', 'endTime', 'endGold', 'endNote', 'btnStartGame', 'btnPlayAgain', 'btn-pause', 'pause-overlay', 'btn-resume', 'resumeIcon', 'pause-title', 'pause-hint', 'shrine-confirm', 'btn-shrine-accept', 'btn-shrine-cancel'
].map(id => [id, hasDOM ? document.getElementById(id) : null]));

const preferences = loadPreferences();
let playerName = suggestedName();
const openLedger = hasDOM ? bindLedger(() => preferences.keys) : null;
let lastEntry;
let activeSince = null;
let elapsedMs = 0;
let displayedSeconds = -1;
const game = {
  coop:false, coopRun:false, player2:null, cam:{x:0,y:0,zoom:1},
  returnFloor: null, meadowTargetFloor: rollMeadowTargetFloor(), vaultTargetFloor: rollVaultTargetFloor(),
  achievements: createAchievementState(),
  playerName, invasionRun: Math.random() < 0.10, invasionFloor: randInt(1, FINAL_DEPTH),
  invasionTriggered: false, invasionDefeated: false, invaderSoul: null,
  mode: 'title', paused: false, setPaused, togglePause, tavernSpeechIdx: 0, time: 0, hitStop: 0, shake: 0,
  maxDepth: 0, escapeMode: false, coins: 0, kills: 0, highScore: getHighScore(),
  toastTimer: 0, horrorFlicker: 0, nextInteraction: 0,
  arrival: null, trainingRelics: [], tower: [], floors: [], curFloor: null, player: null,
  camX: 0, camY: 0,
  potionColors: rollPotionColors(), scrollQuest: rollScrollQuest(), dungeonTheme: rollDungeonTheme(), snailFloor: randInt(1, FINAL_DEPTH), snailFound: false,
  gravelordRun: Math.random() < 0.25, gravelordFloor: randInt(2, 9),
  gravelordDefeated: false, gravelordAwakened: false, snailConsumed: false, pendingShrine: null,
  crownVaultUnlocked: false, sovereignConquered: false, crownGateToastAt: 0,
  crownTributeLevel: 0,
  tungs: [], floatingTexts: [], particles: [], slashes: [], beams: [], projectiles: [],
  puddles: [], hexes: [], iceBursts: [], vines: [], explosions: [], mines: [], spawners: [], horrorEyes: []
};

// Interpolate the view between physics ticks. Teleports and pause changes reset both endpoints.
const previousView = {};
function rememberView() {
  previousView.camX = game.camX;
  previousView.camY = game.camY;
  previousView.playerX = game.player.x;
  previousView.playerY = game.player.y;
}

const { refreshHud: renderHud, updateMeters } = bindHud(game, ui);
function refreshHud() {
  if (game.achievements.lastCoins !== game.coins) {
    game.achievements.lastCoins = game.coins;
    recordAchievementEvent(game, 'coinsChange');
  }
  renderHud();
}
const achievementUI = createAchievementUI(game, () => preferences.keys);
game.onAchievementUnlock = () => achievementUI.notify();

const combat = createCombat(game, {
  particles: spawnParticles, floatText, toast, refreshHud, syncMaxHp, gameOver: killer => finishRun(false, killer)
});
const input = bindInputs({
  bindings: () => game.keyboard || preferences.keys,
  partner: () => game.coop ? (game.controls ??= loadControls()).p2 : null,
  partnerAction(action) {
    const p = game.player2;
    if (!alive(p)) return;
    if (action === 'attack') combat.attack(p);
    if (action === 'swap') swapWeapon(p);
    if (action === 'dash') combat.dash(input.movement(2),p);
    if (action === 'interact') interact(p);
  },
  playing: () => game.mode === 'play' && !game.paused,
  paused: () => game.mode === 'play' && game.paused, togglePause, resume: () => setPaused(false),
  confirming: () => Boolean(game.pendingShrine || game.shadyOffer), cancelConfirmation: () => game.shadyOffer ? answerShady(false) : setPaused(false),
  attack() {
    combat.attack();
    updateMeters();
  },
  dash() {
    combat.dash(input.movement());
    updateMeters();
  },
  interact, swap: swapWeapon,
  enableSound: () => SFX.init()
});
const renderer = hasDOM ? createRenderer(ui.gameCanvas, preferences) : null;

function placeAudioButton() {
  const host = game.paused && !game.shadyOffer ? ui['pause-overlay'] : ui['game-root'];
  if (ui.btnMute.parentElement !== host) host.append(ui.btnMute);
}

let fpsSampleStart = null;
let fpsFrameCount = 0;

function resetFpsCounter() {
  fpsSampleStart = null;
  fpsFrameCount = 0;
  ui.fpsCounter.hidden = true;
}

function updateFpsCounter(timestamp) {
  if (fpsSampleStart === null) {
    fpsSampleStart = timestamp;
    return;
  }
  fpsFrameCount++;
  const elapsed = timestamp - fpsSampleStart;
  if (elapsed < 500) return;
  ui.fpsCounter.textContent = Math.round(fpsFrameCount * 1000 / elapsed) + ' FPS';
  ui.fpsCounter.hidden = false;
  fpsSampleStart = timestamp;
  fpsFrameCount = 0;
}

function syncPauseUi() {
  resetFpsCounter();
  const active = game.mode === 'play';
  const shrine = active && game.paused && Boolean(game.pendingShrine);
  const shady = active && game.paused && game.shadyOffer;
  if (ui['pause-title']) ui['pause-title'].textContent = shrine ? 'GRAVELORD ASYLUM' : game.player?.godforsaken ? '一時停止 · PAUSED' : 'PAUSED';
  ui.pocketRetreat?.classList.toggle('hidden', !active || !game.paused || shrine || shady || !game.returnFloor);
  ui.pauseSettings?.classList.toggle('hidden', shrine);
  ui.pauseHighScore?.classList.toggle('hidden', shrine);
  ui['pause-trophies']?.classList.toggle('hidden', shrine);
  ui['pause-hint']?.classList.toggle('hidden', shrine);
  ui['btn-resume']?.classList.toggle('hidden', shrine);
  ui.resumeIcon?.classList.toggle('hidden', shrine);
  ui['shrine-confirm']?.classList.toggle('hidden', !shrine);
  ui['shady-confirm']?.classList.toggle('hidden', !shady);
  ui['btn-pause']?.classList.toggle('hidden', !active);
  ui['btn-pause']?.setAttribute('aria-pressed', String(game.paused));
  ui['pause-overlay']?.classList.toggle('hidden', !active || !game.paused || shady || ui.ledger.open);
  placeAudioButton();
  if (ui.touchControls) ui.touchControls.inert = game.paused;
  if (ui.hud) ui.hud.inert = game.paused;
  ui.gameCanvas?.parentElement?.classList.toggle('game-paused', game.paused);
}

function refreshDungeonTime() {
  const runningMs = activeSince === null ? 0 : performance.now() - activeSince;
  const seconds = Math.floor((elapsedMs + runningMs) / 1000);
  if (seconds === displayedSeconds) return;
  displayedSeconds = seconds;
  ui.dungeonTime.textContent = formatTime(seconds * 1000);
}

function updateDungeonClock() {
  const running = game.mode === 'play' && !game.paused && game.curFloor?.depth > 0;
  if (running && activeSince === null) activeSince = performance.now();
  if (!running && activeSince !== null) {
    elapsedMs += performance.now() - activeSince;
    activeSince = null;
  }
  refreshDungeonTime();
}

function setPaused(next) {
  if (game.mode !== 'play') return;
  const paused = Boolean(next);
  if (!paused && hasDOM && document.hidden) return;
  if (paused === game.paused) return;
  if (paused && !game.pendingShrine && !game.shadyOffer && !ui.ledger?.open) recordAchievementEvent(game, 'pause');
  game.paused = paused;
  rememberView();
  updateDungeonClock();
  if (!paused) {
    game.pendingShrine = null;
    game.shadyOffer = false;
  }
  input.reset();
  accumulator = 0;
  previousTime = typeof performance !== 'undefined' ? performance.now() : 0;
  syncPauseUi();
  updatePrompt();
  if (ui.ledger?.open) return;
  if (paused) (game.shadyOffer ? ui.shadyNo : game.pendingShrine ? ui['btn-shrine-accept'] : ui['btn-resume'])?.focus({ preventScroll: true });
  else if (hasDOM) document.activeElement?.blur();
}

function showRunHighScore() {
  const fromPause = game.paused;
  openLedger(game.player.ultra ? 'ultra' : 'normal');
  if (fromPause) syncPauseUi();
  else setPaused(true);

  ui.ledger.addEventListener('close', () => {
    if (game.mode !== 'play') return;
    if (fromPause || document.hidden || !document.hasFocus()) {
      syncPauseUi();
      if (fromPause) ui.pauseHighScore.focus({preventScroll:true});
    } else {
      setPaused(false);
    }
  }, {once:true});
}

function togglePause() {
  setPaused(!game.paused);
}

function cancelShrineConfirmation() {
  game.pendingShrine = null;
  setPaused(false);
}

function acceptShrineConfirmation() {
  const shrine = game.pendingShrine;
  if (!shrine || shrine !== game.curFloor?.gravelordShrine || shrine.state !== 'idle' || !consumeSnailForShrine(game)) {
    cancelShrineConfirmation();
    return;
  }
  shrine.state = 'awakening';
  shrine.animT = 0;
  game.gravelordAwakened = true;
  game.pendingShrine = null;
  setPaused(false);
  SFX.gravelordChime();
  refreshHud();
  updatePrompt();
}

const BASE_HP = 12;
const BASE_SPEED = 108;
const PLAYER_RADIUS = 6.2;
const TREASURE_BOUNTY = 5000;

function createPlayer() {
  return {
    godforsaken:false, id:1, downed:false, reviveT:0, hasVaultRelic: false, vaultAegisCharges: 0, hasSunlitDew: false, sunlitDewCharges: 0, weaponMods: {}, pourId: null, hangoverShield: false, barrelRotCharges: 0, grudgeTimer: 0, grudgeEmberT: 0, gambleSafe: false, gambleStreak: 0, gambleCritTimer: 0, ghostCud: 0, ghostGulps: 0, sahurCd: 0, sahurCdDuration: 0, rollerGrace: 0, rollerBoostT: 0, rollerBounceCdX: 0, rollerBounceCdY: 0, dashHits: new Set(), dashKills: 0,
    x: 0, y: 0, vx: 0, vy: 0, fx: 1, fy: 0,
    hp: preferences.ultra ? 1 : BASE_HP, maxHp: preferences.ultra ? 1 : BASE_HP, ultra: preferences.ultra,
    weaponUses: {}, hatWear: {}, shoeWear: {},
    weapons: ['sword', null], activeSlot: 0,
    itemLevels: { sword: 1 },
    atkCd: 0, dashCd: 0, dashCooldownDuration: 0, dashTime: 0, dashVx: 0, dashVy: 0,
    poisonGroundT: 0, invuln: 0, stun: 0, freezeTimer: 0, glitchTimer: 0, grabbedBy: null, slowTimer: 0,
    lampLevel: 1, crownLevel: 0, crownJewels: 0, crownShowTimer: 0, headgear: null, shoes: null, poisonTimer: 0, heat: 0, instability: 0,
    coltAmmo: WEAPONS.colt.maxAmmo, reloadTimer: 0, reloadDuration: 0,
    buff: null, catOrbAngle: 0, walkAnim: 0, swingAnim: 0
  };
}

function syncMaxHp(p, mirror=true) {
  if (mirror && game.coop && game.player2) syncMaxHp(p===game.player ? game.player2 : game.player,false);
  const prevMax = p.maxHp;
  let bonus = 0;
  if (p.headgear === 'helmet') {
    const hl = itemLevel(p, 'helmet');
    bonus += hl >= 6 ? 4 : hl >= 4 ? 3 : hl >= 2 ? 2 : 1;
  }
  if (p.shoes === 'hazmat') {
    const sl = itemLevel(p, 'hazmat');
    bonus += sl >= 6 ? 2 : sl >= 3 ? 1 : 0;
  }
  if (p.shoes === 'nokia3310') {
    const sl = itemLevel(p, 'nokia3310');
    bonus += sl >= 5 ? 3 : sl >= 3 ? 2 : 1;
  }
  if(p.hasVaultRelic)bonus+=VAULT_RELIC_PASSIVE.normalMaxHp;
  bonus += Math.min(MAX_CROWN_JEWELS,p.crownJewels||0);
  p.maxHp = p.ultra ? 1 : BASE_HP + bonus;
  if (!p.downed && p.maxHp > prevMax) p.hp += (p.maxHp - prevMax);
  p.hp = Math.min(p.maxHp, p.hp);
}

function spawnParticles(x, y, color, count, speed) {
  const cap = 140;
  if (game.particles.length >= cap) return;
  const actual = Math.min(count, cap - game.particles.length);
  for (let i = 0; i < actual; i++) {
    const angle = rand(0, 2 * Math.PI), velocity = rand(speed * 0.3, speed);
    const life = rand(0.22, 0.55);
    game.particles.push({
      x, y, color, size: randInt(2, 3), life, maxLife: life,
      vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity
    });
  }
}

function floatText(x, y, text, color, impact = false) {
  if (game.floatingTexts.length >= 28) game.floatingTexts.shift();
  game.floatingTexts.push({ x, y, text, color, impact, life: 0.85, maxLife: 0.85 });
}

let locationEntrance;

function toast(title, desc, kind = 'message') {
  locationEntrance?.cancel();
  locationEntrance = undefined;
  ui.toastBanner.classList.toggle('location', kind === 'location');
  ui.toastTitle.textContent = title;
  ui.toastDesc.textContent = desc;
  ui.toastBanner.classList.add('show');
  game.toastTimer = kind === 'location' ? 5 : 3.2;
}

function announceLocation(title, desc) {
  if (game.player?.godforsaken) {
    const depth=game.curFloor.depth;
    title=depth ? '地下'+depth+'階 · '+title : '酒場 · '+title;
    if (depth && !game.curFloor.stairsOpen && !game.escapeMode && depth<FINAL_DEPTH)
      desc='番人を倒せ。残り'+game.curFloor.initialFoes+'体。';
  }
  toast(title, desc, 'location');
  // Replay the entrance even when a player takes two stairways in quick succession.
  const heading = ui.toastTitle;
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    locationEntrance = heading.animate?.([{opacity: 0}, {opacity: 1}], {duration: 900, easing: 'ease-out'});
  }
}

function positionPlayer(position) {
  game.player.x = game.camX = position.x;
  game.player.y = game.camY = position.y;
  rememberView();
  game.player.dashTime = 0;
  game.player.vx = 0;
  game.player.vy = 0;
  placePartner(game);
  Object.assign(game.cam,{x:game.camX,y:game.camY,zoom:1});
  game.waitingDoor = null;
}

function returnViaRoyalPortal() {
  game.sovereignConquered = true;
  SFX.royalChord();
  enterFloor(0, false, { viaRoyalPortal: true });
}

// Each realm supplies a generator; traversal and suspended effects are shared.
const POCKET_REALMS = {
  vault: { generate: generateVaultPocketFloor, title: "THE SMUGGLER'S VAULT", hint: "Watch the flagstones. Steal the Brass Key and outrun the tomb." },
  meadow: {
    generate: generateMeadowPocketFloor,
    title: 'THE SUNLIT CLEARING',
    hint: "Crack the Ent's Ironbark with the stone dart traps."
  }
};
const POCKET_EFFECTS = ['projectiles', 'puddles', 'hexes', 'iceBursts', 'vines', 'explosions',
  'slashes', 'beams', 'spawners', 'particles', 'floatingTexts', 'horrorEyes', 'mines', 'tungs'];

function enterPocketRealm(portal) {
  if (game.coop && portal && !getDoorOccupancy(game,portal.x,portal.y).ready) return false;
  const realm = POCKET_REALMS[portal?.realmId];
  if (!realm || portal.cleared || game.returnFloor) return false;
  const p = game.player;
  const origin=p.downed ? game.player2 : p;
  const saved = game.returnFloor = { floor: game.curFloor, x: origin.x, y: origin.y, portal, effects: {} };
  // Suspend dungeon hazards and summons; they must never leak across the portal.
  for (const key of POCKET_EFFECTS) { saved.effects[key] = game[key]; game[key] = []; }
  if (p.grabbedBy) p.grabbedBy.grabbing = false;
  p.grabbedBy = null;
  game.arrival = null;
  game.hitStop = 0;
  game.horrorFlicker = 0;
  game.curFloor = portal.pocketFloor || (portal.pocketFloor = realm.generate(saved.floor.depth, p));
  positionPlayer(game.curFloor.start);
  p.invuln = Math.max(p.invuln || 0, 0.8);
  SFX.portalWarp();
  toast(realm.title, realm.hint);
  game.nextInteraction = game.time + 0.18;
  refreshHud();
  updatePrompt();
  return true;
}

function exitPocketRealm(retreat=false) {
  if (game.coop && !retreat) {
    const f=game.curFloor;
    const at = point => point && getDoorOccupancy(game,point.x,point.y).ready;
    if (!at(f.returnPortal) && !at(f.exitPortal)) return false;
  }
  const saved = game.returnFloor;
  if (!saved) return false;
  const pocket = game.curFloor;
  const reward = pocket.shrine || pocket.vaultChest;
  if (pocket.cleared && (!reward || reward.opened)) saved.portal.cleared = true;
  // Re-entry starts at the entry arch, on the far side of the ambush grate.
  if (pocket.realmId === 'vault' && pocket.ambushActive) setPocketGate(pocket, pocket.gates[0], false);
  if (game.player.grabbedBy) {
    game.player.grabbedBy.grabbing = false;
    game.player.grabbedBy = null;
  }
  game.curFloor = saved.floor;
  for (const key of POCKET_EFFECTS) game[key] = saved.effects?.[key] || [];
  game.projectiles = [];
  game.returnFloor = null;
  game.arrival = null;
  game.hitStop = 0;
  positionPlayer(saved);
  game.player.invuln = Math.max(game.player.invuln || 0, 0.8);
  SFX.portalWarp();
  game.nextInteraction = game.time + 0.18;
  refreshHud();
  updatePrompt();
  return true;
}

function enterFloor(depth, ascending, { openingVault = false, viaRoyalPortal = false } = {}) {
  if(depth < -towerNames.length || depth>MAX_BONUS_DEPTH)return;
  const here=game.curFloor;
  if(here?.stage==='duel') return;
  if(depth<0 && (!here || game.escapeMode || Math.abs(here.depth-depth)!==1)) return;
  if(depth<0 && depth<here.depth && here.towerLevel && here.stage!=='won') return;
  if(game.curFloor?.vaultMines)game.curFloor.vaultMines=game.mines;
  const from = game.curFloor?.depth;
  const p = game.player;
  if (p.grabbedBy) p.grabbedBy.grabbing = false;
  p.grabbedBy = null;
  p.glitchTimer = 0;
  p.poisonGroundT = 0;
  const firstDescent=depth>game.maxDepth;
  game.maxDepth = Math.max(game.maxDepth, depth);
  if(depth<0) game.tower[-depth] ??= belfry(-depth);
  else game.floors[depth] ??= depth === 0 ? createTavernFloor() : generateDungeonFloor(depth, p, game.scrollQuest?.targetFloor, game.snailFound ? null : game.snailFloor, game.gravelordRun ? game.gravelordFloor : null, game.invasionRun ? game.invasionFloor : null, {unpaidTab:game.unpaidTab, meadowTargetFloor:game.meadowTargetFloor, vaultTargetFloor:game.vaultTargetFloor});
  const f = game.curFloor = depth<0 ? game.tower[-depth] : game.floors[depth];
  if (game.party) partyFloor(game);

  updateDungeonClock();
  (game.tungs ||= []).length = 0;
  for (const group of ['projectiles', 'puddles', 'hexes', 'iceBursts', 'vines', 'explosions', 'slashes', 'beams', 'spawners', 'particles', 'floatingTexts', 'horrorEyes']) {
    game[group].length = 0;
  }
  game.mines=f.vaultMines || [];
  game.hitStop = 0;
  game.horrorFlicker = 0;
  game.nextInteraction = game.time + 0.18;
  const carried = p.downed, partnerCarried=game.player2?.downed;
  const landing = depth<0 && from<depth ? f.fromAbove :
    from===-1 && depth===0 ? f.fromBelfry :
    ascending && depth===10 && f.crownReturnPos ? f.crownReturnPos : ascending ? f.spawnDown : f.spawnUp;
  positionPlayer(landing);

  game.arrival = depth > 0 ? {x: p.x, y: p.y, until: game.time + 1.5} : null;
  for (const enemy of f.enemies) {
    if (enemy.hp > 0 && overlapsSpawnBox(enemy, p, enemyRadius(enemy))) {
      Object.assign(enemy, findEnemyPlacement(f, enemy, p, p));
    }
  }

  recordAchievementEvent(game, 'floorChange', {from, to: depth});

  if (depth === 0 && game.escapeMode) {
    finishRun(true, null, viaRoyalPortal);
    return;
  }
  if (f.gallery) {
    toast(p.godforsaken?'紅の回廊 · +2':'+2 · THE RED GALLERY',f.stage==='won'
      ? 'Ash has left the oval. The north door opens to the stars.'
      : '“They taught me every step. Then I broke the rhythm.” Touch the red sash to duel Ash. Defeat ends your run.','location');
  } else if (f.orrery) {
    toast(p.godforsaken?'星見台 · +3':'+3 · THE STARLESS ORRERY', f.stage==='won'
      ? 'One small star has found its way home.'
      : '“My sister kept the hours. I kept the sky.” Turn the dial to duel Meridian. Defeat ends your run.', 'location');
  } else if (f.belfry) {
    toast(p.godforsaken?'鐘楼 · +1':'+1 · THE LAST BELFRY', f.stage==='won'
      ? 'The bell is still. The north stairs lead to the Red Gallery.'
      : '“The third bell is quiet at its heart.” Ring to duel Dame Vesper. Defeat ends your run.', 'location');
  } else if (depth === 0 && from===-1) {
    announceLocation('THE TAVERN',game.trainingRelics.some(r=>r.id==='spur')?'The barkeep nods at your spur. “She taught me, too.”':'The bell can wait.');
  } else if (depth === 0) {
    game.tavernSpeechIdx = randInt(0, TAVERN_NPC_LINES.length - 1);
    if (game.maxDepth > 0) {
      if (p.crownLevel > game.crownTributeLevel) {
        const tribute = (p.crownLevel - game.crownTributeLevel) * 150;
        game.crownTributeLevel = p.crownLevel;
        game.coins += tribute;
        SFX.coin();
        floatText(p.x, p.y - 26, 'ROYAL TRIBUTE +' + tribute + 'g!', '#ffd84d');
      }
      if (game.coop && !partnerCarried) {
        const partner=game.player2;
        partner.hp=Math.min(partner.maxHp,partner.hp+4);
      }
      const healed = carried ? 0 : Math.min(4, p.maxHp - p.hp);
      p.hp += healed;
      if (healed > 0) floatText(p.x, p.y - 14, '+' + healed + ' HP', '#59ff88');
      announceLocation('THE TAVERN', 'The barkeep pours a tonic. The Reliquary awaits in the depths.');
    } else announceLocation('THE TAVERN', 'The barkeep offers healing. The trapdoor leads below.');
  } else if (CROWN_VAULT_FLOORS[depth]) {
    const floorName = 'FLOOR -' + depth + ': ' + CROWN_VAULT_FLOORS[depth].name;
    if (openingVault) {
      game.crownVaultUnlocked = true;
      announceLocation('THE CROWN VAULTS OPEN!', floorName);
    } else {
      const objective = depth === MAX_BONUS_DEPTH
        ? 'Defeat the Sovereign Court. Claim the royal fortune.'
        : 'Clear the vault to open the royal descent.';
      announceLocation(floorName, objective);
    }
  } else if (game.escapeMode) {
    f.respawnTimer = 2.6;
    announceLocation('THE ASCENT · FLOOR -' + depth, 'Return to the Tavern. The dead follow.');
    SFX.horror();
  } else if (depth === FINAL_DEPTH) {
    announceLocation('THE ASTRAL VAULT', 'Claim the Reliquary, then climb back to the living.');
    SFX.horror();
  } else if (f.stairsOpen) {
    announceLocation('FLOOR -' + depth, 'The stairs down are open.');
  } else {
    announceLocation('FLOOR -' + depth, 'Clear ' + f.initialFoes + ' defenders to unlock the stairs down.');
  }
  if (p.godforsaken && firstDescent && itemLevel(p,'katana')<KATANA_CAP) {
    const technique=advanceKatana(p);
    ui.toastDesc.textContent+='\n'+technique;
    game.toastTimer+=1.5;
  }
  refreshHud();
  if(f.pickups.some(i=>i.kind==='unpaidTab'))floatText(p.x,p.y-22,'You died here last time.','#c9b0ba');
  updatePrompt();
}

const END_SCREEN_INPUT_GUARD_MS = 100;
const ATTACK_TAP_GAP_MS = 350;
const ATTACK_CONFIRM_HOLD_MS = 180;
let lastResultAttack = 0;
let resultPress = null;

function tabMode(p) {
  return (p.godforsaken?'godforsaken_':'')+(p.ultra?'ultra':'normal');
}

function finishRun(victory, killer, viaRoyalPortal = false) {
  if (game.mode !== 'play') return;
  if(!victory&&game.curFloor.depth>=1&&game.curFloor.depth<=FINAL_DEPTH){const p=game.player,wid=p.weapons[p.activeSlot]||p.weapons[0]||'sword';saveUnpaidTab(tabMode(p),{depth:game.curFloor.depth,coins:game.coins,weaponId:wid,weaponMod:p.weaponMods?.[wid]||null,killer:runFate(false,killer)});}
  restoreWeapons(game);
  game.mode = victory ? 'victory' : 'gameover';
  updateDungeonClock();
  game.paused = false;
  game.pendingShrine = null;
  syncPauseUi();
  const vitality = game.player.hp * 50;
  const crownLv = game.player.crownLevel || 0;
  const crownBonus = crownLv ? (crownLv >= MAX_ITEM_LEVEL ? 2500 : crownLv * 350) : 0;
  let scrollBonus = 0;
  if (victory && game.scrollQuest?.found && !game.scrollQuest.delivered) {
    game.scrollQuest.delivered = true;
    scrollBonus = game.scrollQuest.reward;
  }
  if (victory) game.coins += TREASURE_BOUNTY + vitality + crownBonus + scrollBonus;
  if (victory) recordAchievementEvent(game, 'victory');
  recordAchievementEvent(game, 'coinsChange');
  const p = game.player;
  lastEntry = {
    godforsaken: !!p.godforsaken, coop: !!game.coopRun, party: !!game.partyRun,
    id: globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random(),
    name: playerName, mode: p.ultra ? 'ultra' : 'normal',
    depth: game.maxDepth,
    elapsedMs: Math.floor(elapsedMs),
    coins: game.coins, weapon: favourite(p.weaponUses, p.weapons[p.activeSlot]),
    hat: favourite(p.hatWear, p.headgear), shoes: favourite(p.shoeWear, p.shoes),
    victory,
    fate: runFate(victory, killer, viaRoyalPortal)
  };
  const entry = lastEntry;
  const stillViewing = () => lastEntry === entry && (game.mode === 'gameover' || game.mode === 'victory');
  ui.endRank.textContent = '—';
  recordRun(entry, stillViewing).then(rank => {
    if (stillViewing() && rank !== null) ui.endRank.textContent = '#' + rank;
  });
  if (victory) SFX.victory();
  else SFX.horror();

  input.reset();
  ui.hud.classList.add('hidden');
  ui.touchControls.classList.add('hidden');
  ui.toastBanner.classList.remove('show');
  updatePrompt();
  ui.endTitle.textContent = p.godforsaken ? (victory?'生還 · VICTORY':'落命 · DEFEAT') : victory ? 'THE DEBT IS PAID' : 'YOU PERISHED';
  ui.endTitle.style.color = victory ? '#c6ad74' : '#b85d55';
  const location = game.curFloor.towerLevel ? towerNames[-game.curFloor.depth-1]+' · +'+game.curFloor.towerLevel : game.curFloor.depth ? 'Floor −' + game.curFloor.depth : 'Tavern';
  const fields = runFields(entry, victory ? entry.fate : entry.fate + ' · ' + location);
  ui.endMode.textContent = (p.godforsaken?'Godforsaken · ':'')+(entry.mode === 'ultra' ? 'Ultra-nightmare' : 'Classic');
  ui.endSubtitle.replaceChildren(fields.fate);
  ui.endLoadout.replaceChildren(fields.gear);
  ui.endDepth.replaceChildren(fields.depth);
  ui.endTime.replaceChildren(fields.duration);
  ui.endGold.replaceChildren(fields.gold);
  ui.endNote.hidden = !victory;
  achievementUI.showEnd();
  ui.endNote.textContent = victory
    ? 'Reliquary bounty +' + TREASURE_BOUNTY.toLocaleString('en') + ' coins • Vitality +' + vitality + ' coins' +
      (crownBonus ? ' • Crown bonus +' + crownBonus.toLocaleString('en') + ' coins' : '') +
      (scrollBonus ? ' • ' + game.scrollQuest.itemName + ' +' + scrollBonus.toLocaleString('en') + ' coins' : '')
    : '';
  ui.sovereignBadge?.classList.toggle('hidden',!victory||!game.sovereignConquered);
  ui.endSettingsToggle.disabled = true;
  ui.btnPlayAgain.disabled = true;
  ui.endOverlay.classList.remove('hidden');
  ui.endTitle.focus({ preventScroll: true });
  lastResultAttack = performance.now();
  resultPress = null;
  ui.endAttackHint.textContent = '';
  setTimeout(() => {
    if (!stillViewing()) return;
    ui.btnPlayAgain.disabled = false;
    ui.endSettingsToggle.disabled = false;
    ui.btnPlayAgain.focus({ preventScroll: true });
  }, END_SCREEN_INPUT_GUARD_MS);
}

function startNewRun() {
  if (game.mode === 'play') return;
  const mode = preferences.ultra ? 'ultra' : 'normal';
  if (hasDOM && !loadCachedInvaders(mode).length) prefetchInvaders(mode).catch(() => {});
  SFX.init();
  input.reset();
  (game.tungs ||= []).length = 0;
  achievementUI.reset();
  ui['game-root']?.classList.remove('vow');
  Object.assign(game, {
    achievements: createAchievementState(),
    crownVaultUnlocked: false, sovereignConquered: false, crownGateToastAt: 0,
    gravelordRun: Math.random() < 0.25, gravelordFloor: randInt(2, 9), gravelordDefeated: false, gravelordAwakened: false, snailConsumed: false, pendingShrine: null,
    invasionRun: Math.random() < 0.10, invasionFloor: randInt(1, FINAL_DEPTH),
    invasionTriggered: false, invasionDefeated: false, invaderSoul: null,
    returnFloor: null, meadowTargetFloor: rollMeadowTargetFloor(), vaultTargetFloor: rollVaultTargetFloor(),
    mode: 'play', paused: false, tavernSpeechIdx: randInt(0, TAVERN_NPC_LINES.length - 1), time: 0, hitStop: 0, shake: 0, maxDepth: 0, escapeMode: false,
    coins: 0, kills: 0, crownTributeLevel: 0, potionColors: rollPotionColors(), scrollQuest: rollScrollQuest(), dungeonTheme: rollDungeonTheme(), snailFloor: randInt(1, FINAL_DEPTH), snailFound: false, trainingRelics: [], tower: [], floors: [], curFloor:null, player: createPlayer()
  });
  game.party=null;
  game.partyRun=false;
  game.coopRun = game.coop;
  game.player2 = game.coop ? createPlayer2(game.player) : null;
  game.unpaidTab=loadUnpaidTab(game.player.ultra?'ultra':'normal');
  elapsedMs = 0;
  activeSince = null;
  game.shadyOffer = false;
  ui.titleOverlay.classList.add('hidden');
  ui.endOverlay.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  ui.touchControls.classList.remove('hidden');
  if (hasDOM) document.activeElement?.blur();
  syncPauseUi();
  enterFloor(0, false);
}

const SALVAGE_GOLD = 35;
const CROWN_SALVAGE_GOLD = 150;
const wearableSlots = {
  gear: { items: HEADGEAR, pickupKey: 'gearId', playerKey: 'headgear' },
  shoes: { items: SHOES, pickupKey: 'shoeId', playerKey: 'shoes' }
};

const INTERACTIVE_PICKUPS = new Set(['weapon', ...Object.keys(wearableSlots), 'lamp', 'crown', 'scroll', 'reliquary']);

function pickupPrompt(pickup, player) {
  function nextTier(name, level, verb = 'Upgrade to', gold = SALVAGE_GOLD) {
    if (level < MAX_ITEM_LEVEL) return verb + ' ' + tierName(name, level + 1);
    return 'Salvage ' + tierName(name, level) + ' +' + gold + 'g';
  }

  if (pickup.kind === 'reliquary') return 'Take the Clockwork Astral Reliquary';
  if (pickup.kind === 'scroll') return 'Take ' + (pickup.name || game.scrollQuest?.itemName || 'Ancient Scroll');
  if (pickup.kind === 'lamp') return nextTier('BRASS LAMP', player.lampLevel);
  if (pickup.kind === 'crown') return nextTier('CROWN', player.crownLevel, 'Claim', CROWN_SALVAGE_GOLD);
  if (pickup.kind === 'weapon') {
    if (player.godforsaken) {
      const level=itemLevel(player,'katana');
      return level<KATANA_CAP ? '鍛錬 · '+FORMS[level-6][0]+' Lv.'+(level+1) : '換金 +'+SALVAGE_GOLD+'g';
    }
    const { id } = WEAPONS[pickup.weaponId];
    const name=weaponDisplayName(id,player.weaponMods?.[id]||pickup.mod);
    const level = itemLevel(player, id);
    return player.weapons.includes(id) ? nextTier(name, level) : 'Equip ' + tierName(name, level);
  }
  const { items, pickupKey, playerKey } = wearableSlots[pickup.kind];
  const { id, name } = items[pickup[pickupKey]];
  const level = itemLevel(player, id);
  return player[playerKey] === id ? nextTier(name, level) : 'Wear ' + tierName(name, level);
}

const transitions = new Set(['bell','down','up','crownStairs','royalPortal','pocketEnter','pocketExit']);
function findInteraction(p = game.player) {
  if (p.downed) return null;
  const f = game.curFloor;
  let best = null;
  let bestDistance = Infinity;
  function consider(type, point, range, label, icon, available = true) {
    if (!point || (best?.available && !available)) return;
    const targetY = point.counterY !== undefined && p.y >= 4*TILE ? point.counterY : point.y;
    const distance = dist(p.x, p.y, point.x, targetY);
    // Prefer a usable action. Within the same priority, keep the closest target.
    if ((game.coop && transitions.has(type) ? distance > 34 : distance >= range) || (available === best?.available && distance >= bestDistance)) return;
    if(type!=='vaultGate' && !hasLineOfSight(f, p.x, p.y, point.x, point.interactY ?? targetY)) return;
    best = { type, ref: point, label, icon, available };
    if (game.coop) best.actorId=p.id;
    bestDistance = distance;
  }
  if(f.portals){for(const pt of f.portals)if(!pt.cleared)consider('pocketEnter',pt,30,pt.label,pt.icon);}
  else if(f.portal&&!f.portal.cleared)consider('pocketEnter',f.portal,30,f.portal.label||'Enter Verdant Rift',f.portal.icon||'ui_portal');
  consider('pocketExit', f.returnPortal, 30, 'Return to Dungeon', f.realmId==='vault'?'ui_vault_portal':'ui_portal');
  consider('pocketExit',f.exitPortal,30,'Return to Dungeon','ui_vault_portal');
  if(f.realmId==='vault'&&f.gates[1].closed){const gate=f.gates[1];consider('vaultGate',gate,32,f.hasVaultKey?'Unlock Brass Gate':'Locked Brass Gate','item_vaultkey');}
  if(f.vaultChest&&!f.vaultChest.opened)consider('vaultChest',f.vaultChest,32,'Claim Gilded Aegis','item_vaultrelic');
  if (f.shrine && !f.shrine.opened) consider('sunlitShrine', f.shrine, 32, f.shrine.locked ? 'Vine-Sealed Shrine' : 'Claim Sunlit Shrine', 'item_dew');
  if(f.gallery && f.stage==='quiet') consider('bell',f.bell,30,p.godforsaken?'決闘 · Challenge Ash':'Duel Ash · Defeat ends run','sword');
  if(f.orrery && f.stage==='quiet') consider('bell',f.bell,30,p.godforsaken?'決闘 · Turn dial':'Turn dial · Defeat ends run','sword');
  if(f.belfry && f.stage==='quiet') consider('bell',f.bell,30,p.godforsaken?'決闘 · Ring bell to fight':'Ring bell · Defeat ends run','sword');
  const downLabel = f.towerLevel ? (!f.stairsOpen?'Duel in progress':f.orrery?'Return to +2 · Gallery':f.gallery?'Return to +1 · Belfry':'Return to Tavern') : f.stairsOpen
    ? 'Descend to −' + (f.depth + 1)
    : 'Locked. Defeat ' + f.initialFoes + ' defenders';
  consider('down', f.stairsDownPos, 26, downLabel, f.stairsOpen ? 'down' : 'lock', f.stairsOpen);
  if (f.crownStairs) {
    const available = isWearingLegendaryCrown(p);
    const label = available
      ? 'Enter Crown Vaults'
      : 'Sealed by royal oath. Wear the Legendary Crown to descend.';
    consider('crownStairs', f.crownStairs, 32, label, available ? 'down' : 'lock', available);
  }
  if (f.royalPortal?.active) consider('royalPortal', f.royalPortal, 30, 'Return to Tavern', 'portal');
  consider('up', f.stairsUpPos, 26, f.gallery ? 'Ascend to +3 · Orrery' : f.belfry ? 'Ascend to +2 · Gallery' : f.depth === 0 ? 'Ascend to +1 · Last Belfry' : f.depth === 1 ? 'Return to Tavern' : 'Ascend to −' + (f.depth - 1), 'up');
  for (const pickup of f.pickups) {
    if (!INTERACTIVE_PICKUPS.has(pickup.kind)) continue;
    const icon = pickup.kind === 'reliquary' ? 'relic' : pickup.kind === 'scroll' ? 'scroll' : 'box';
    consider('pickup', pickup, 30, null, icon);
  }
  if (!game.maxDepth && !p.godforsaken) consider('master',f.master,36,'禅師に話す · Speak to the Zen master','talk');
  consider('whiteboard', f.whiteboard, 29, 'High scores', 'scores');
  if (game.maxDepth === 0 && !p.ultra) consider('shady', f.shady, 32, 'Speak with Shady Fella in a Trench Coat', 'talk');
  if(f.housePour&&!f.housePour.drunk)consider('housePour',f.housePour,44,'Drink the House Pour','ui_pour');
  consider('barkeep', f.barkeep, 38, 'Talk to the barkeep', 'talk');
  if (f.merchant) {
    const { sold, offer } = f.merchant;
    if (sold) {
      consider('merchant', f.merchant, 38, 'Speak with Vampire Merchant', 'talk');
    } else {
      const label = `Blood Bargain: Pay ${offer.cost} HP for ${offer.name}`;
      consider('merchant', f.merchant, 38, label, 'trade', p.hp > offer.cost);
    }
  }
  if (f.scholar && game.scrollQuest) {
    const { found, delivered, itemName, reward } = game.scrollQuest;
    if (found && !delivered) {
      consider('scholar', f.scholar, 38, `Deliver ${itemName} (+${reward}g)`, 'scroll');
    } else {
      const label = delivered ? 'Speak with the Archivist' : 'Talk to the Archivist';
      consider('scholar', f.scholar, 38, label, 'talk');
    }
  }
  if (f.gravelordShrine?.state === 'idle' && hasCollectedSnail(game)) {
    consider('gravelordShrine', f.gravelordShrine, 56, 'Visit Gravelord Asylum', 'shrine');
  }
  for (const cat of f.cats) {
    if (cat.petCd <= 0) consider('cat', cat, 26, 'Pet ' + cat.name, 'cat');
  }
  if (game.coop && best?.available && transitions.has(best.type)) {
    const occ = getDoorOccupancy(game,best.ref.x,best.ref.y);
    if (occ.livingCount === 2) {
      best.waiting = !occ.ready;
      const verb = best.type === 'bell' ? 'Duel' : best.type === 'down' ? 'Descend' : best.type === 'up' ? 'Ascend' :
        best.type === 'pocketExit' || best.type === 'royalPortal' ? 'Return' : 'Enter';
      best.label = best.waiting ? 'Waiting for P'+occ.waitingForIds[0]+' (1/2)' : verb+' Together (2/2)';
    }
  }
  if (best?.type === 'pickup') best.label = pickupPrompt(best.ref, p);
  if (best && p.godforsaken) best.label=japanesePrompt(best);
  return best;
}

function updatePrompt() {
  const playing = game.mode === 'play' && !game.paused;
  let interaction = playing ? findInteraction() : null;
  if (playing && game.coop && game.player2) {
    const second = findInteraction(game.player2);
    if (!interaction || second?.waiting) interaction = second;
    game.waitingDoor = interaction?.waiting ? interaction.ref : null;
  }
  const label = interaction?.label || '';
  if (playing && game.coop) {
    const actor = interaction && interaction.actorId===2 ? 'p2':'p1';
    if (game.controls) ui.interactKey.textContent = keyLabel(game.controls[actor].interact);
  }
  const icon = interaction?.icon || 'box';
  const src = ['ui_pour','ui_portal','item_dew','ui_vault_portal','item_vaultkey','item_vaultrelic'].includes(icon) ? spriteIconUrl(icon) : './assets/hud/controls/' + icon + '.png?v=2';
  if (ui.interactGlyph.getAttribute('src') !== src) {
    if(['ui_pour','ui_portal','item_dew','ui_vault_portal','item_vaultkey','item_vaultrelic'].includes(icon)){setSpriteImage(ui.interactGlyph,icon);setSpriteImage(ui.promptGlyph,icon);}
    else{ui.interactGlyph.onerror=null;ui.promptGlyph.onerror=null;ui.interactGlyph.setAttribute('src',src);ui.promptGlyph.setAttribute('src',src);}
  }
  const disabled = !interaction?.available || game.time < game.nextInteraction;
  if (ui.interactLabel.textContent !== label) ui.interactLabel.textContent = label;
  if (ui.interactionPrompt.hidden !== !label) ui.interactionPrompt.hidden = !label;
  if (ui.btnInteract.disabled !== disabled) ui.btnInteract.disabled = disabled;
}

function petCat(cat, p = game.player) {
  if (cat.petCd > 0) return;

  recordAchievementEvent(game, 'catPet', {cat});
  cat.petCd = 4;
  SFX.catPurr();
  spawnParticles(cat.x, cat.y - 6, '#ff94b8', 8, 50);
  if (p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + 1);
    floatText(cat.x, cat.y - 14, cat.name + ' purrs! +1 HP', '#ff9ec2');
  } else if (!cat.gaveGold) {
    cat.gaveGold = true;
    const luck = randInt(5, 15);
    game.coins += luck;
    floatText(cat.x, cat.y - 14, cat.name + ' purrs! +' + luck + 'g', '#ffd859');
  } else floatText(cat.x, cat.y - 14, cat.name + ' purrs!', '#ff9ec2');
  refreshHud();
}

function swapWeapon(p=game.player) {
  if (!alive(p)) return;
  if (!p.weapons[1]) {
    floatText(p.x, p.y - 16, '1 WEAPON ONLY', '#b8a8c9');
    return;
  }
  p.activeSlot = 1 - p.activeSlot;
  SFX.pickup();
  const w = activeWeapon(p);
  floatText(p.x, p.y - 18, tierName(w.name, w.level), tierColor(w.level) || '#ffe38f');
  refreshHud();
}

function salvagePickup(name, description, gold = SALVAGE_GOLD) {
  const { x, y } = game.player;
  game.coins += gold;
  SFX.coin();
  floatText(x, y - 16, 'LEGENDARY +' + gold + 'g', '#ffd452');
  toast(name, 'Already Legendary! Salvaged ' + description + ' for +' + gold + ' gold.');
}

function advanceKatana(p) {
  const level=++p.itemLevels.katana;
  game.bladePanelAt=game.time;
  const [name,effect]=FORMS[level-7];
  recordAchievementEvent(game,'upgrade',{id:'katana'});
  SFX.unlock();
  spawnParticles(p.x,p.y,'#ffb2cd',18,105);
  floatText(p.x,p.y-18,name+' · '+level,'#ffe584');
  return name+' · '+effect;
}

function upgradeOwnedItem(p, id, def, f, index) {
  const cur = itemLevel(p, id);
  f.pickups.splice(index, 1);
  if (cur >= MAX_ITEM_LEVEL) {
    salvagePickup(tierName(def.name, cur), 'duplicate');
    return;
  }
  const next = cur + 1;
  p.itemLevels[id] = next;
  if (id === 'clover' && p.headgear === 'clover') for (const body of getLivingPlayers(game)) if (!body.gambleSafe) rollGambleSafe(body);
  recordAchievementEvent(game, 'upgrade', {id});
  syncMaxHp(p);
  if (id === 'colt') p.coltAmmo = getWeaponStats(p, 'colt').maxAmmo;
  const upgradedName = tierName(WEAPONS[id]?weaponDisplayName(id,p.weaponMods?.[id]):def.name, next);
  const color = tierColor(next) || '#ffd859';
  SFX.unlock();
  spawnParticles(p.x, p.y, color, 16, 100);
  floatText(p.x, p.y - 18, upgradedName + '!', color);
  toast(upgradedName, def.upgrades[next - 2]);
}

function usePickup(pickup, p = game.player) {
  const f = game.curFloor;
  const index = f.pickups.indexOf(pickup);
  if (index < 0) return;
  if (pickup.kind === 'weapon') {
    if (p.godforsaken) {
      f.pickups.splice(index,1);
      if (itemLevel(p,'katana')>=KATANA_CAP) salvagePickup('神無月','duplicate');
      else {
        const form=advanceKatana(p);
        toast('開眼 · 神無月 Lv.'+p.itemLevels.katana,form);
      }
      refreshHud();
      updatePrompt();
      return;
    }
    const w = {...WEAPONS[pickup.weaponId], name:weaponDisplayName(pickup.weaponId,pickup.mod)};
    p.weaponMods ||= {};
    if(WEAPON_MODS[pickup.mod]&&(!p.weapons.includes(w.id)||!p.weaponMods[w.id]))p.weaponMods[w.id]=pickup.mod;
    if (p.weapons.includes(pickup.weaponId)) {
      upgradeOwnedItem(p, pickup.weaponId, w, f, index);
    } else {
      if (!p.weapons[1]) {
        p.weapons[1] = pickup.weaponId;
        p.activeSlot = 1;
        f.pickups.splice(index, 1);
      } else {
        const previous = p.weapons[p.activeSlot];
        p.weapons[p.activeSlot] = pickup.weaponId;
        pickup.weaponId = previous;
        pickup.mod=p.weaponMods[previous]||null;
        if (previous === 'flame') p.heat = 0;
        if (previous === 'laser') p.instability = 0;
        if (previous === 'ghostraffe') p.ghostCud = 0;
        if (previous === 'colt') {
          p.coltAmmo = getWeaponStats(p, 'colt').maxAmmo;
          p.reloadTimer = 0;
        }
      }
      if (game.coop) {
        const partner = p===game.player ? game.player2 : game.player;
        if (w.id==='colt') partner.coltAmmo=getWeaponStats(p,'colt').maxAmmo;
        if (!p.weapons.includes('ghostraffe')) partner.ghostCud=0;
        if (!p.weapons.includes('laser')) partner.instability=0;
        if (!p.weapons.includes('flame')) partner.heat=0;
        if (!p.weapons.includes('colt')) partner.reloadTimer=0;
      }
      if (w.id === 'colt') p.coltAmmo = getWeaponStats(p, 'colt').maxAmmo;
      SFX.pickup();
      recordAchievementEvent(game, 'equip', {kind:'weapon'});
      const lvl = itemLevel(p, w.id);
      toast('EQUIPPED: ' + tierName(weaponDisplayName(w.id,p.weaponMods[w.id]), lvl), w.desc);
    }
  } else if (wearableSlots[pickup.kind]) {
    const { items, pickupKey, playerKey } = wearableSlots[pickup.kind];
    const item = items[pickup[pickupKey]];
    const previous = p[playerKey];
    if (previous === item.id) {
      upgradeOwnedItem(p, item.id, item, f, index);
    } else {
      p[playerKey] = item.id;
      if (pickup.kind === 'gear') {
        for (const body of game.coop ? [game.player,game.player2] : [p]) {
          if (previous === 'clover') Object.assign(body,{gambleSafe:false,gambleStreak:0,gambleCritTimer:0});
          if (item.id === 'clover') { rollGambleSafe(body); body.gambleStreak=0; }
        }
      }
      recordAchievementEvent(game, 'equip', {kind: pickup.kind});
      syncMaxHp(p);
      if (item.id === 'hazmat') {
        p.poisonTimer = 0;
        p.freezeTimer = 0;
      }
      if (previous) pickup[pickupKey] = previous;
      else f.pickups.splice(index, 1);
      SFX.pickup();
      toast('WORE: ' + tierName(item.name, itemLevel(p, item.id)), item.desc);
    }
  } else if (pickup.kind === 'lamp') {
    f.pickups.splice(index, 1);
    if (p.lampLevel >= MAX_ITEM_LEVEL) {
      salvagePickup('LEGENDARY BRASS LAMP', 'spare lamp');
    } else {
      p.lampLevel++;
      recordAchievementEvent(game, 'upgrade', {id:'lamp'});
      const lampTitle = tierName('BRASS LAMP', p.lampLevel);
      const color = tierColor(p.lampLevel) || '#ffd859';
      SFX.unlock();
      spawnParticles(p.x, p.y, color, 14, 95);
      floatText(p.x, p.y - 18, lampTitle + '!', color);
      toast(lampTitle, 'A wider glow against the abyss.');
    }
  } else if (pickup.kind === 'crown') {
    f.pickups.splice(index, 1);
    if (p.crownLevel >= MAX_ITEM_LEVEL) {
      salvagePickup('LEGENDARY CROWN', 'spare boss crown', CROWN_SALVAGE_GOLD);
    } else {
      p.crownLevel++;
      recordAchievementEvent(game, 'upgrade', {id:'crown'});
      const title = tierName('CROWN', p.crownLevel);
      const color = tierColor(p.crownLevel) || '#ffd84d';
      if (p.crownLevel < MAX_ITEM_LEVEL) p.crownShowTimer = 4.5;
      else p.crownShowTimer = 0;
      SFX.unlock();
      spawnParticles(p.x, p.y, color, 18, 110);
      floatText(p.x, p.y - 18, title + '!', color);
      toast(title, CROWN_MESSAGES[p.crownLevel - 1]);
    }
  } else if (pickup.kind === 'scroll') {
    f.pickups.splice(index, 1);
    if (game.scrollQuest) game.scrollQuest.found = true;
    SFX.unlock();
    spawnParticles(p.x, p.y, '#6be8ff', 18, 110);
    floatText(p.x, p.y - 18, 'FOUND RELIC!', '#6be8ff');
    const q = game.scrollQuest;
    toast((q?.itemName || pickup.name || 'Ancient Scroll').toUpperCase(),
      q ? 'Bring this back to the Archivist in the Tavern for ' + q.reward + ' coins!' : 'An ancient relic from the catacomb.');
    game.toastTimer = 4.5;
  } else if (pickup.kind === 'reliquary') {
    f.pickups.splice(index, 1);
    game.escapeMode = true;
    game.shake = 10;
    f.respawnTimer = 2.6;
    SFX.unlock();
    SFX.horror();
    spawnParticles(p.x, p.y, '#ffd452', 32, 160);
    spawnParticles(p.x, p.y, '#48f5ff', 24, 140);
    toast('THE RELIQUARY IS YOURS', 'Climb back to the Tavern. Every floor lies between you and daylight.');
  }
  refreshHud();
  updatePrompt();
}

function spawnRelicUpgrade(f,p,point) {
  const upgrades=[];
  for(const id of p.weapons)if(id&&itemLevel(p,id)<(p.godforsaken?KATANA_CAP:MAX_ITEM_LEVEL))upgrades.push({kind:'weapon',weaponId:id});
  if(p.headgear&&itemLevel(p,p.headgear)<MAX_ITEM_LEVEL)upgrades.push({kind:'gear',gearId:p.headgear});
  if(p.shoes&&itemLevel(p,p.shoes)<MAX_ITEM_LEVEL)upgrades.push({kind:'shoes',shoeId:p.shoes});
  if(p.lampLevel<MAX_ITEM_LEVEL)upgrades.push({kind:'lamp'});
  const reward=upgrades.length?pick(upgrades):{kind:'weapon',weaponId:pick(Object.keys(WEAPONS).filter(id=>WEAPONS[id].lootTier==='rare'))};
  if(p.godforsaken && reward.kind==='weapon') reward.weaponId='katana';
  else if(!upgrades.length)reward.mod=rollWeaponMod(reward.weaponId,0,100,0);
  f.pickups.push({...reward,lucky:true,x:point.x-18,y:point.y+12,bob:0});
}

function interact(p = game.player) {
  if (game.time < game.nextInteraction || p.downed) return;
  const interaction = findInteraction(p);
  if (!interaction) return;
  if (interaction.waiting) { toast(interaction.label,'Stand together at the same entrance.'); return; }
  const f = game.curFloor;
  if (['barkeep','merchant','scholar'].includes(interaction.type)) recordAchievementEvent(game, 'npcTalk');
  if(interaction.type==='bell'){
    challenge(game);
    refreshHud();
    if(f.gallery) toast(p.godforsaken?'決闘 · 灰':'ASH THE UNBOUND','Read the scarf. Sidestep the dash. Counter the cut.');
    else if(f.orrery) toast(p.godforsaken?'決闘 · 星の姉妹':'SISTER MERIDIAN','Leave the marks. Dodge the cross. Stay in the blue orbit.');
    else toast(p.godforsaken?'決闘 · 鐘の騎士':'DAME VESPER','Dodge red. Strike on gold. Stand inside the third toll.');
    ui.toastDesc.textContent+=f.storedWeapons?'\nMelee only. Borrowed swords replace ranged gear until the duel ends.':'\nMelee only. Duelists deflect shots.';
    game.toastTimer=f.storedWeapons?2.2:1.7;
    updatePrompt();
    return;
  }
  if(interaction.type==='pocketEnter'){enterPocketRealm(interaction.ref);return;}
  if(interaction.type==='pocketExit'){exitPocketRealm();return;}
  if(interaction.type==='vaultGate'){
    if(!f.hasVaultKey){toast('LOCKED BRASS GATE','Needs the Brass Key from the center plinth.');return;}
    setPocketGate(f,f.gates[1],false);SFX.grateSlam();spawnParticles(348,132,'#ffd452',14,100);
    toast('VAULT BREACHED',"Time the floor spikes and claim the Smuggler's hoard.");refreshHud();return;
  }
  if(interaction.type==='vaultChest'){
    const chest=f.vaultChest;if(chest.opened)return;chest.opened=true;f.cleared=true;
    const gold=280+(f.sourceDepth||2)*45;game.coins+=gold;
    if(!p.hasVaultRelic){p.hasVaultRelic=true;syncMaxHp(p);}
    for (const body of getLivingPlayers(game)) body.vaultAegisCharges=VAULT_AEGIS_CHARGES;
    spawnRelicUpgrade(f,p,chest);
    SFX.victory();spawnParticles(chest.x,chest.y,'#ffd452',18,120);
    toast('GILDED AEGIS CLAIMED','+'+gold+'g, glowing 1-hit Aegis barrier & permanent +15% Gold / +10% Crit / +1 Atk!');
    recordAchievementEvent(game,'vaultCleared',{hasBothRelics:Boolean(p.hasSunlitDew&&p.hasVaultRelic)});refreshHud();updatePrompt();return;
  }
  if(interaction.type==='sunlitShrine'){
    const shrine=interaction.ref;
    if(shrine.locked){toast('VINE-SEALED SHRINE','Defeat the Meadow Wardens first.');return;}
    if(shrine.opened)return;
    shrine.opened=true;const gold=250+(f.sourceDepth||2)*40;game.coins+=gold;
    p.hasSunlitDew=true;for (const body of getLivingPlayers(game)) body.sunlitDewCharges=SUNLIT_DEW_CHARGES;
    spawnRelicUpgrade(f,p,shrine);
    SFX.victory();spawnParticles(shrine.x,shrine.y,'#4ad4ff',18,120);
    toast('SUNLIT DEW CLAIMED','+'+gold+'g, 1-hit glowing Dew barrier & permanent +20% Light / +8% Spd / +1 Atk!');
    recordAchievementEvent(game,'meadowCleared');refreshHud();updatePrompt();return;
  }
  if(interaction.type==='housePour'){
    const pour=pick(HOUSE_POURS);f.housePour.drunk=true;p.pourId=pour.id;p.weaponMods ||= {};
    SFX.pourSip();spawnParticles(p.x,p.y,'#e8a838',9,95);spawnParticles(p.x,p.y,'#d94848',5,70);
    const forge=p.godforsaken && (pour.id==='rotgut'||pour.id==='dead_measure');
    if(forge){
      if(itemLevel(p,'katana')<KATANA_CAP) toast('御神酒',advanceKatana(p));
      else salvagePickup('神無月','offering');
    } else if(pour.id==='rotgut'){const wid=pick(Object.keys(WEAPONS).filter(id=>id!=='sword'&&(WEAPONS[id].minFloor||1)<=1));p.weapons[0]=wid;p.activeSlot=0;
      if(Math.random()<.35)p.weaponMods[wid]=rollWeaponMod(wid,0,100,0);floatText(p.x,p.y-20,weaponDisplayName(wid,p.weaponMods[wid]),'#c86bff');}
    if(pour.id==='hair_dog')p.hangoverShield=true;
    if(pour.id==='worm'){const hat=Math.random()<.5;f.pickups.push(hat?{kind:'gear',gearId:pick(Object.keys(HEADGEAR)),x:p.x+14,y:p.y,bob:0}:{kind:'shoes',shoeId:pick(Object.keys(SHOES)),x:p.x+14,y:p.y,bob:0});}
    if(pour.id==='blood_debt')game.coins+=250;
    if(pour.id==='barrel_rot')p.barrelRotCharges=4;
    if(!forge && pour.id==='dead_measure')p.weaponMods[p.weapons[0]]=pick(Object.keys(WEAPON_MODS));
    if(!forge) toast('HOUSE POUR: '+pour.name,pour.line);
    recordAchievementEvent(game,'housePour');refreshHud();updatePrompt();
  } else if (interaction.type === 'down') {
    if (!interaction.available) {
      SFX.hit();
      if(f.towerLevel) return;
      toast('GRATE LOCKED!', 'Defeat ' + f.initialFoes + ' remaining defenders to descend.');
      return;
    }
    SFX.stairs();
    enterFloor(f.depth + 1, false);
  } else if (interaction.type === 'crownStairs') {
    if (!interaction.available) {
      if(game.time>=game.crownGateToastAt){game.crownGateToastAt=game.time+1.6;toast('SEALED BY ROYAL OATH','Sealed by royal oath. Wear the Legendary Crown to descend.');floatText(p.x,p.y-20,'LEGENDARY CROWN REQUIRED','#ffe38a');}
      return;
    }
    SFX.royalChord();
    enterFloor(11, false, { openingVault: !game.crownVaultUnlocked });
  } else if (interaction.type === 'royalPortal') {
    returnViaRoyalPortal();
  } else if (interaction.type === 'up') {
    SFX.stairs();
    enterFloor(f.depth - 1, f.depth>0);
  } else if (interaction.type === 'gravelordShrine') {
    if (!hasCollectedSnail(game) || interaction.ref.state !== 'idle') return;
    game.pendingShrine = interaction.ref;
    setPaused(true);
  } else if (interaction.type === 'whiteboard') {
    showRunHighScore();
  } else if (interaction.type==='master') {
    SFX.portalWarp();
    toast('禅師 · GODFORSAKEN MODE','刀一本で、修羅の道を歩む覚悟はあるか？\nTrade all weapons for one Legendary katana? Dash and slash. Land three cuts for a storm from Lv.18. This vow lasts the whole run.');
    ui.shadyYes.textContent='はい · Yes';
    ui.shadyNo.textContent='いいえ · No';
    game.shadyOffer='master';
    setPaused(true);
  } else if (interaction.type === 'shady') {
    ui.shadyYes.textContent='Yes';
    ui.shadyNo.textContent='No';
    SFX.pickup();
    toast('SHADY FELLA IN A TRENCH COAT', 'Do you want to have a really bad time out there?');
    game.shadyOffer = true;
    setPaused(true);
  } else if (interaction.type === 'barkeep') {
    SFX.pickup();
    const rumor = f.barkeep.rumor || 'The Reliquary waits where the dead keep their finest secrets.';
    if (p.hp < p.maxHp) {
      p.hp = p.maxHp;
      floatText(p.x, p.y - 16, 'FULL HP!', '#52ff88');
      toast('BARKEEP', '"Drink up. ' + rumor + '"');
    } else {
      toast('BARKEEP', '"' + rumor + '"');
    }
    game.toastTimer = 4.8;
    if (game.invasionRun) {
      ui.toastDesc.textContent += "\nOh, did you just feel a cold breeze, too?";
      game.toastTimer += 1.8;
    }
    refreshHud();
  } else if (interaction.type === 'merchant') {
    const m = f.merchant;
    if (m.sold) {
      SFX.pickup();
      toast('VAMPIRE MERCHANT', '"Our pact is sealed, mortal. Spend that blood well."');
      return;
    }
    const offer = m.offer;
    if (!interaction.available) {
      SFX.hit();
      toast('NOT ENOUGH BLOOD', 'You need more than ' + offer.cost + ' HP to survive this pact.');
      return;
    }
    p.hp -= offer.cost;
    m.sold = true;
    SFX.hurt();
    floatText(p.x, p.y - 16, '-' + offer.cost + ' HP', '#ff3d5c');
    spawnParticles(p.x, p.y, '#b81d38', 14, 95);
    if (offer.kind === 'elixir') {
      applyMagicBonus(null,p);
    } else {
      const traded = { kind: offer.kind, x: p.x, y: p.y + 10, bob: 0 };
      if (offer.kind === 'weapon') traded.weaponId = offer.id;
      if (offer.kind === 'gear') traded.gearId = offer.id;
      if (offer.kind === 'shoes') traded.shoeId = offer.id;
      f.pickups.push(traded);
      usePickup(traded,p);
    }
    refreshHud();
    updatePrompt();
  } else if (interaction.type === 'scholar') {
    const q = game.scrollQuest;
    if (!q || q.delivered) {
      SFX.pickup();
      toast('ARCHIVIST', '"Ah, the ' + (q?.itemName || 'tome') + '! Fascinating margins. Safe travels below."');
      game.toastTimer = 4.2;
    } else if (q.found) {
      q.delivered = true;
      game.coins += q.reward;
      SFX.victory();
      spawnParticles(p.x, p.y, '#ffd84d', 24, 130);
      floatText(p.x, p.y - 20, '+' + q.reward + 'g!', '#ffd84d');
      toast('ARCHIVIST REWARD: +' + q.reward + ' COINS', '"You actually found the ' + q.itemName + '! Take every coin I promised!"');
      game.toastTimer = 4.8;
      refreshHud();
      updatePrompt();
    } else {
      SFX.pickup();
      const need = q.itemName || 'the ancient tome';
      const pay = (q.reward ?? 0) + ' coins';
      const line = TAVERN_NPC_LINES[game.tavernSpeechIdx] || TAVERN_NPC_LINES[0];
      const speech = line(need, pay);
      toast('ARCHIVIST', '"' + speech + '"');
      game.toastTimer = Math.max(5.2, speech.length / 22);
    }
    if (game.gravelordRun) {
      ui.toastDesc.textContent += "\nHmm, I'm feelin' snaily today...";
      game.toastTimer += 1.8;
    }
  } else if (interaction.type === 'cat') {
    petCat(interaction.ref,p);
    updatePrompt();
  } else if (interaction.type === 'pickup') usePickup(interaction.ref,p);
}

function applyMagicBonus(bonusId = null, p = game.player) {
  const bonus = (bonusId && MAGIC_BONUSES.find(b => b.id === bonusId)) || pick(MAGIC_BONUSES);

  recordAchievementEvent(game, 'elixirDrink', {hadActiveBuff: Boolean(p.buff?.timer > 0)});
  const color = game.potionColors?.[bonus.id]?.body || bonus.color;

  if (bonus.instant) {
    const before = p.hp;
    if (bonus.healFull) p.hp = p.maxHp;
    else p.hp = Math.min(p.maxHp, p.hp + (bonus.heal || 2));
    const healed = Math.ceil(p.hp - before);
    SFX.pickup();
    spawnParticles(p.x, p.y, color, 16, 110);
    floatText(p.x, p.y - 16, healed > 0 ? '+' + healed + ' HP' : 'FULL HP!', '#59ff88');
    toast(bonus.name, bonus.desc);
    const icon = document.createElement('img');
    icon.src = './assets/hud/effect_' + bonus.id + '.png';
    icon.alt = '';
    ui.toastTitle.prepend(icon);
    refreshHud();
    return;
  }

  const durMult = p.headgear === 'hat' && itemLevel(p, 'hat') >= 4 ? 1.35 : 1;
  const dur = bonus.dur * durMult;
  p.buff = { ...bonus, dur, timer: dur };
  if (bonus.id === 'phase' && p.grabbedBy) {
    recordAchievementEvent(game, 'bearhugEscape');
    p.grabbedBy.grabbing = false;
    p.grabbedBy = null;
  }
  if (bonus.horror) {
    SFX.horror();
    game.horrorFlicker = 0.8;
  } else SFX.pickup();
  toast(bonus.name, bonus.desc);
  spawnParticles(p.x, p.y, color, 18, 120);
  refreshHud();
}

function updatePlayer(dt, p = game.player) {
  const f = game.curFloor;
  if (resolveWallStuck(f, p, PLAYER_RADIUS)) {
    p.vx = 0;
    p.vy = 0;
    p.dashTime = 0;
  }
  p.rollerBounceCdX = Math.max(0, (p.rollerBounceCdX || 0) - dt);
  p.rollerBounceCdY = Math.max(0, (p.rollerBounceCdY || 0) - dt);
  p.rollerBoostT = Math.max(0, (p.rollerBoostT || 0) - dt);
  if (p.shoes !== 'rollers') { p.rollerGrace = 0; p.rollerBoostT = 0; }
  p.sahurCd = Math.max(0,(p.sahurCd||0)-dt);
  p.atkCd = Math.max(0, p.atkCd - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.stun = Math.max(0, p.stun - dt);
  p.freezeTimer = Math.max(0, p.freezeTimer - dt);
  p.glitchTimer = Math.max(0, (p.glitchTimer || 0) - dt);
  p.slowTimer = Math.max(0, p.slowTimer - dt);
  if (p.poisonTimer > 0) {
    p.poisonTimer = Math.max(0, p.poisonTimer - dt);
    if (Math.random() < 0.1) spawnParticles(p.x, p.y - 2, '#6eff54', 1, 22);
    if (p.poisonTimer === 0 && p.shoes !== 'hazmat') {
      floatText(p.x, p.y - 22, 'POISON -1', '#6eff54');
      combat.damagePlayer(1, {kind: 'poison', ownerName: p.poisonOwner}, true, 'other', p);
      if (game.mode !== 'play') return;
    }
  }
  if(p.grudgeTimer>0){p.grudgeTimer=Math.max(0,p.grudgeTimer-dt);p.grudgeEmberT=(p.grudgeEmberT||0)-dt;if(p.grudgeEmberT<=0){p.grudgeEmberT=.18;spawnParticles(p.x,p.y,'#d9223a',1,12);}}
  p.swingAnim = Math.max(0, p.swingAnim - dt);
  if (p.gambleCritTimer > 0) p.gambleCritTimer = Math.max(0, p.gambleCritTimer - dt);
  p.crownShowTimer = Math.max(0, p.crownShowTimer - dt);
  p.heat = Math.max(0, p.heat - dt * 24);
  p.instability = Math.max(0, p.instability - dt * 28);

  if (p.reloadTimer > 0) {
    p.reloadTimer = Math.max(0, p.reloadTimer - dt);
    if (p.reloadTimer === 0) {
      const maxAmmo = getWeaponStats(p, 'colt').maxAmmo;
      p.coltAmmo = maxAmmo;
      SFX.reload();
      floatText(p.x, p.y - 16, 'LOADED ' + p.coltAmmo + '/' + maxAmmo, WEAPONS.colt.color);
    }
  }
  if (p.buff) {
    p.buff.timer -= dt;
    if (p.buff.id === 'catward') {
      p.catOrbAngle += dt * 4.4;
      const x = p.x + Math.cos(p.catOrbAngle) * 28, y = p.y + Math.sin(p.catOrbAngle) * 28;
      for (const e of [...f.enemies]) {
        if (e.hp > 0 && e.hurtFlash <= 0 && dist(x, y, e.x, e.y) < 16 &&
            hasLineOfSight(f, p.x, p.y, e.x, e.y)) combat.damageEnemy(e, 2.5, (e.x - p.x) * 2, (e.y - p.y) * 2, false, 0, false, true, 'other', null);
      }
    }
    if (p.buff.timer <= 0) {
      p.buff = null;
      refreshHud();
    }
  }

  const rawMove = input.movement(p.id);
  const drunk = isMovementInverted(p);
  const x = drunk ? -rawMove.x : rawMove.x;
  const y = drunk ? -rawMove.y : rawMove.y;
  const moving = Math.hypot(x, y) > 0.08;
  if (moving && p.dashTime <= 0 && p.stun <= 0 && p.freezeTimer <= 0) {
    p.fx = x;
    p.fy = y;
  }
  if (p.freezeTimer <= 0 && input.attacking(p.id) && activeWeapon(p).level >= MAX_ITEM_LEVEL) combat.attack(p);
  if (game.mode !== 'play') return;

  const rStats = rollerStats(p);
  const onIce = p.shoes !== 'hazmat' && !rStats?.iceGrip && isPointOnIce(f, p.x, p.y);
  const hasRollers = p.shoes === 'rollers';
  if (p.freezeTimer > 0 || p.grabbedBy) {
    p.vx = 0;
    p.vy = 0;
    p.dashTime = 0;
  } else if (p.dashTime > 0) {
    const dashDt = Math.min(dt, p.dashTime);
    const prevX = p.x, prevY = p.y;
    const dx = p.dashVx * dashDt, dy = p.dashVy * dashDt;
    p.vx = p.dashVx;
    p.vy = p.dashVy;
    if (p.shoes === 'jordans') combat.smashPropsAlong(prevX, prevY, prevX+dx, prevY+dy);
    moveWithCollision(f, p, dx, dy, PLAYER_RADIUS, true);
    if (p.shoes === 'jordans') combat.dashStrike(prevX, prevY,p);
    p.dashTime = Math.max(0, p.dashTime - dt);
    if (Math.random() < 0.55) {
      const trailColor = p.shoes === 'jordans' ? (Math.random() < 0.5 ? '#ff3b4f' : '#ffffff') : '#6be8ff';
      spawnParticles(p.x, p.y, trailColor, 1, 24);
    }
  } else if (p.stun <= 0) {
    let speed = BASE_SPEED;
    for(let i=0;i<game.trainingRelics.length;i++) speed*=game.trainingRelics[i].speed??1;
    if (p.headgear === 'hood') {
      const hl = itemLevel(p, 'hood');
      speed *= hl >= 6 ? 1.26 : hl >= 3 ? 1.18 : 1.14;
    }
    if (p.crownLevel >= MAX_ITEM_LEVEL) speed *= 2.0;
    if (p.shoes === 'hazmat') {
      const sl = itemLevel(p, 'hazmat');
      if (sl >= 4) speed *= 1.12;
      else if (sl >= 2) speed *= 1.06;
    }
    const jStats = jordanStats(p);
    if (jStats) speed *= jStats.moveMult;
    if (rStats) speed *= rStats.moveMult * (p.rollerBoostT > 0 ? 1 + rStats.bounceBoost : 1);
    if (game.party?.trick==='rush') speed *= 1.30;
    if (game.invaderSoul) speed *= 1.12;
    if (p.hasSunlitDew) speed *= SUNLIT_DEW_PASSIVE.speedMult;
    if(p.grudgeTimer>0)speed*=1.16;
    const activeWpn = activeWeapon(p);
    if (activeWpn.moveBonus) speed *= activeWpn.moveBonus;
    if (p.buff?.id === 'fast') speed *= 1.55;
    if (p.buff?.id === 'slow') speed *= 0.52;
    if (p.buff?.id === 'phase') speed *= 1.3;
    if (p.slowTimer > 0) speed *= 0.58;
    if (p.poisonTimer > 0) speed *= 0.6;

    const targetVx = moving ? x * speed : 0;
    const targetVy = moving ? y * speed : 0;
    if (onIce || hasRollers) {
      const gripRate = onIce ? 2.4 : rStats.grip;
      const decayBase = onIce ? 0.955 : rStats.decay;
      if (moving) {
        const grip = Math.min(1, dt * gripRate);
        p.vx += (targetVx - p.vx) * grip;
        p.vy += (targetVy - p.vy) * grip;
      } else {
        const slideDecay = Math.pow(decayBase, dt * 60);
        p.vx *= slideDecay;
        p.vy *= slideDecay;
        if (Math.hypot(p.vx, p.vy) < 4) p.vx = p.vy = 0;
      }
      const curSpeed = Math.hypot(p.vx, p.vy);
      if (curSpeed > 4) {
        p.walkAnim += dt * curSpeed / 12;
        const prevX = p.x, prevY = p.y;
        const wantDx = p.vx * dt, wantDy = p.vy * dt;
        moveWithCollision(f, p, wantDx, wantDy, PLAYER_RADIUS, true);
        const blockedX = Math.abs(wantDx) > 0.01 && Math.abs((p.x-prevX)-wantDx) > 0.05;
        const blockedY = Math.abs(wantDy) > 0.01 && Math.abs((p.y-prevY)-wantDy) > 0.05;
        if (blockedX) {
          if (hasRollers && Math.abs(p.vx)>=75 && p.rollerBounceCdX<=0) {
            p.vx=-p.vx*rStats.bounceKeep;p.rollerBounceCdX=0.08;
            SFX.rollerBounce?.();spawnParticles(p.x,p.y,'#48f5ff',3,45);
            if(rStats.bounceBoost>0)p.rollerBoostT=0.25;
          } else p.vx=0;
        }
        if (blockedY) {
          if (hasRollers && Math.abs(p.vy)>=75 && p.rollerBounceCdY<=0) {
            p.vy=-p.vy*rStats.bounceKeep;p.rollerBounceCdY=0.08;
            SFX.rollerBounce?.();spawnParticles(p.x,p.y,'#48f5ff',3,45);
            if(rStats.bounceBoost>0)p.rollerBoostT=0.25;
          } else p.vy=0;
        }
      }
    } else if (moving) {
      p.vx = targetVx;
      p.vy = targetVy;
      p.walkAnim += dt * speed / 12;
      moveWithCollision(f, p, p.vx * dt, p.vy * dt, PLAYER_RADIUS, true);
    } else {
      p.vx = 0;
      p.vy = 0;
    }
  }

  if (rStats) {
    if (p.vx*p.vx+p.vy*p.vy >= rStats.shieldSpeed*rStats.shieldSpeed) p.rollerGrace=rStats.grace;
    else p.rollerGrace=Math.max(0,(p.rollerGrace||0)-dt);
  }

  if (resolveWallStuck(f, p, PLAYER_RADIUS)) {
    p.vx = 0;
    p.vy = 0;
    p.dashTime = 0;
  }

  if (game.coop) return;
  game.camX += (p.x - game.camX) * Math.min(1, dt * 10);
  game.camY += (p.y - game.camY) * Math.min(1, dt * 10);
  if(f.royalPortal?.active&&dist(p.x,p.y,f.royalPortal.x,f.royalPortal.y)<16) {
    returnViaRoyalPortal();
  }
}

function insideRoom(point, room) {
  const x = point.x / TILE, y = point.y / TILE;
  return x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h;
}

function fullVaultRooms(rooms, enemies, spawners) {
  const occupants = [...enemies, ...spawners];
  return rooms.filter(room => {
    let count = 0;
    for (const occupant of occupants) {
      if (occupant.hp === 0 || !insideRoom(occupant, room)) continue;
      count++;
      if (count === 8) return true;
    }
    return false;
  });
}

function updateAmbience(dt) {
  const f = game.curFloor, p = game.player;
  if (f.depth > 0 && !f.isPocket) {
    f.respawnTimer -= dt * (game.escapeMode ? 1.85 : 1);
    const cap = f.depth>=11 ? 32 : game.escapeMode ? 16 : 12;
    if (f.respawnTimer <= 0 && f.enemies.length + game.spawners.length < cap) {
      f.respawnTimer = game.escapeMode ? rand(3.5, 5.5) : Math.max(5.5, 11 - f.depth * 0.45);
      const fullRooms = f.depth >= 11 ? fullVaultRooms(f.rooms, f.enemies, game.spawners) : [];
      const candidates = f.spawnTiles.filter(point => {
        const d = dist(p.x, p.y, point.x, point.y);
        return d > TILE * 4.5 && d < TILE * 15 && !fullRooms.some(room => insideRoom(point, room));
      });
      if (candidates.length) {
        game.spawners.push({ ...pick(candidates), t: 1.5, type: pickEnemyTypeForDepth(f.depth) });
      }
    }
  }
  for (let i = game.spawners.length - 1; i >= 0; i--) {
    const spawner = game.spawners[i];
    if (Math.random() < 0.35) spawnParticles(spawner.x, spawner.y, '#9c42ff', 1, 30);
    spawner.t -= dt;
    if (spawner.t <= 0) {
      const enemy = makeEnemy(spawner.type, spawner, f.depth, f.depth>=11 && Math.random()<CROWN_VAULT_FLOORS[f.depth].wardenChance);
      if (!overlapsSpawnBox(enemy, p, enemyRadius(enemy))) {
        f.enemies.push(enemy);
        spawnParticles(spawner.x, spawner.y, '#c56bff', 12, 85);
      }
      game.spawners.splice(i, 1);
    }
  }

  if (!f.daylight && (f.depth >= 3 || p.buff?.id === 'eclipse' || game.escapeMode)) {
    if (game.horrorEyes.length < 4 && Math.random() < dt * (game.escapeMode ? 0.35 : 0.14)) {
      const angle = rand(0, Math.PI * 2), distance = rand(95, 145);
      game.horrorEyes.push({
        x: p.x + Math.cos(angle) * distance, y: p.y + Math.sin(angle) * distance,
        life: rand(2.2, 4.5), color: Math.random() < 0.5 ? '#ff3b4f' : '#ffe866'
      });
    }
    if (f.depth >= 4 && Math.random() < dt * 0.055) game.horrorFlicker = rand(0.25, 0.55);
  }

  for (const cat of f.cats) {
    cat.petCd -= dt;
    cat.moveT -= dt;
    if (cat.moveT <= 0) {
      cat.moveT = rand(1.2, 3);
      const speed = Math.random() < 0.45 ? 0 : 24;
      const angle = rand(0, 2 * Math.PI);
      cat.vx = Math.cos(angle) * speed;
      cat.vy = Math.sin(angle) * speed;
    }
    const oldX=cat.x, oldY=cat.y;
    moveWithCollision(f, cat, cat.vx * dt, cat.vy * dt, 6, true);
    // Keep stair landings clear even while the player is elsewhere.
    if(f.fromBelfry && (dist(cat.x,cat.y,f.fromBelfry.x,f.fromBelfry.y)<16 ||
        dist(cat.x,cat.y,f.spawnDown.x,f.spawnDown.y)<16 ||
        dist(cat.x,cat.y,f.stairsUpPos.x,f.stairsUpPos.y)<22 ||
        dist(cat.x,cat.y,f.stairsDownPos.x,f.stairsDownPos.y)<22)){
      cat.x=oldX;cat.y=oldY;cat.moveT=0;
    }
    for(let i=0;i<(game.coop?2:1);i++){
      const body=i?game.player2:game.player;
      if(Math.abs(body.x-cat.x)<PLAYER_RADIUS+5 && Math.abs(body.y-cat.y)<PLAYER_RADIUS+5){
        cat.x=oldX;cat.y=oldY;cat.moveT=0;
        break;
      }
    }
    const visitor=getNearestLivingPlayer(game,cat.x,cat.y);
    if (cat.petCd <= 0 && dist(visitor.x, visitor.y, cat.x, cat.y) < 16 &&
        hasLineOfSight(f, visitor.x, visitor.y, cat.x, cat.y)) petCat(cat,visitor);
  }
}

function updatePickups(dt) {
  const f = game.curFloor;
  if(f.relic){
    const {x,y,item}=f.relic;
    const body=getNearestLivingPlayer(game,x,y);
    if(alive(body) && dist(body.x,body.y,x,y)<=16){
      f.relic=null;
      game.trainingRelics.push(item);
      SFX.unlock();
      spawnParticles(x,y,item.color,16,85);
      toast(item.name.toUpperCase(),item.bonus+' for this run.');
      refreshHud();
    }
  }
  for (let i = f.pickups.length - 1; i >= 0; i--) {
    const item = f.pickups[i];
    let p = getNearestLivingPlayer(game,item.x,item.y);
    if (game.coop && item.kind==='heart' && p.hp>=p.maxHp) {
      const other=p===game.player ? game.player2 : game.player;
      if (alive(other)) p=other;
    }
    const hatMagnet = p.headgear === 'hat' ? (itemLevel(p, 'hat') >= 4 ? 115 : 72) : 48;
    const magnet = (hatMagnet + (p.buff?.id === 'catward' ? 40 : 0)) * (game.party?.trick==='magnet' ? 3 : 1);
    item.bob = (item.bob || 0) + dt * 4;
    if (item.arcT !== undefined) item.arcT = Math.min(item.arcDuration, item.arcT + dt);
    const yoink = item.yoinked === true && canGhostYoink(p,item);
    if(item.yoinked && !yoink)item.yoinked=false;
    if(yoink){
      const dx=p.x-item.x,dy=p.y-item.y,distance=Math.hypot(dx,dy);
      if(distance>0){const step=Math.min(480*dt,distance)/distance;item.x+=dx*step;item.y+=dy*step;}
      item.vx=item.vy=0;
    } else if (item.vx || item.vy) {
      const decay = Math.pow(0.88, dt * 60);
      moveWithCollision(f, item, item.vx * dt, item.vy * dt, 4);
      item.vx *= decay;
      item.vy *= decay;
      if (Math.abs(item.vx) < 0.1) item.vx = 0;
      if (Math.abs(item.vy) < 0.1) item.vy = 0;
    }

    const d = dist(p.x, p.y, item.x, item.y);
    if(item.kind==='crownJewel') {
      if(d<15&&hasLineOfSight(f,p.x,p.y,item.x,item.y)) {
        f.pickups.splice(i,1);
        if((p.crownJewels||0)>=MAX_CROWN_JEWELS) {game.coins+=500;SFX.diamond();floatText(p.x,p.y-20,'MAX JEWELS! +500g','#b8f4ff');}
        else {
          p.crownJewels=(p.crownJewels||0)+1;recordAchievementEvent(game,'crownJewel');syncMaxHp(p);SFX.royalChord();
          spawnParticles(p.x,p.y,'#ff85a2',10,95);spawnParticles(p.x,p.y,'#ffe38a',8,80);
          floatText(p.x,p.y-20,(p.ultra ? 'CROWN JEWEL! +1 ATK (' : 'CROWN JEWEL! +1 MAX HP, +1 ATK (')+p.crownJewels+'/10)','#ff85a2');
        }
        refreshHud();
      }
      continue;
    }
    if(item.kind==='unpaidTab'){
      if(d<18&&hasLineOfSight(f,p.x,p.y,item.x,item.y)){
        f.pickups.splice(i,1);game.unpaidTab=null;clearUnpaidTab(tabMode(p));
        const reclaimed=Math.max(30,Math.min(400,Math.round((item.coins||0)*.25)));game.coins+=reclaimed;p.grudgeTimer=14;
        SFX.grudgeClaim();spawnParticles(p.x,p.y,'#d9223a',18,120);spawnParticles(p.x,p.y,'#ffd452',10,90);floatText(p.x,p.y-20,'TAB SETTLED! +'+reclaimed+'g','#ff5964');
        const steel=Math.random()<.30;if(steel)f.pickups.push({kind:'weapon',weaponId:p.godforsaken?'katana':WEAPONS[item.weaponId]?item.weaponId:'sword',mod:p.godforsaken?null:item.weaponMod||null,x:p.x+10,y:p.y,bob:0});
        toast('UNPAID TAB SETTLED','+'+reclaimed+'g & 14s BLOOD GRUDGE (+2 Atk, +16% Spd).'+(steel?' Took back your steel.':''));recordAchievementEvent(game,'tabSettled');refreshHud();
      }continue;
    }
    if (item.kind === 'soul') {
      if (d < 16 && hasLineOfSight(f, p.x, p.y, item.x, item.y)) {
        game.invaderSoul = { name: item.soulName, rank: item.soulRank };
        f.pickups.splice(i, 1);
        SFX.soulAbsorb();
        spawnParticles(p.x, p.y, '#ff4768', 18, 120);
        spawnParticles(p.x, p.y, '#ffd86b', 12, 95);
        floatText(p.x, p.y - 20, item.soulName.toUpperCase() + "'S SOUL!", '#ffd86b');
        toast(item.soulName.toUpperCase() + "'S SOUL ABSORBED", '+1.5 Attack & +12% Move Speed for this run.');
        recordAchievementEvent(game, 'soulAbsorb');
        refreshHud();
      }
      continue;
    }
    if (item.kind === 'snail') {
      if (d < 13 && hasLineOfSight(f, p.x, p.y, item.x, item.y)) {
        game.snailFound = true;
        recordAchievementEvent(game, 'snailCollect');
        game.coins += 100;
        SFX.unlock();
        spawnParticles(item.x, item.y, '#9cff6b', 14, 85);
        floatText(item.x, item.y - 12, 'YOU FOUND THE SNAIL! +100g', '#9cff6b');
        toast('YOU FOUND THE SNAIL!', '+100 coins!');
        f.pickups.splice(i, 1);
        refreshHud();
      }
      continue;
    }
    if (yoink ? d >= 16 : d >= magnet || !hasLineOfSight(f, p.x, p.y, item.x, item.y)) continue;
    if (item.kind === 'coin' || item.kind === 'gem' || item.kind === 'diamond') {
      if (d < (yoink ? 16 : 13)) {
        const gained = item.kind === 'diamond' ? item.val : Math.max(1, Math.round(item.val * goldMultiplier(p,f.depth)));
        game.coins += gained;
        if (item.kind === 'diamond') {
          if (item.sprite === 'item_diamond') {
            SFX.diamond();
            spawnParticles(item.x, item.y, '#b8f4ff', 10, 95);
            spawnParticles(item.x, item.y, '#ffffff', 4, 65);
            floatText(item.x, item.y - 12, '+' + gained + 'g', '#b8f4ff');
          } else {
            SFX.unlock();
            spawnParticles(item.x, item.y, '#7ef2ff', 14, 95);
            floatText(item.x, item.y - 12, 'DIAMOND +' + gained + '!', '#7ef2ff');
          }
        } else {
          SFX.coin();
          floatText(item.x, item.y - 8, '+' + gained, '#ffd452');
        }
        f.pickups.splice(i, 1);
        refreshHud();
      } else {
        const pull = Math.min(190 * dt, d) / d;
        moveWithCollision(f, item, (p.x - item.x) * pull, (p.y - item.y) * pull, 4);
      }
    } else if (item.kind === 'heart' && d < 16 && !p.ultra && p.hp < p.maxHp) {
      const healing = Math.min(3, p.maxHp - p.hp);
      p.hp += healing;
      SFX.pickup();
      floatText(p.x, p.y - 14, '+' + healing + ' HP', '#59ff88');
      f.pickups.splice(i, 1);
      refreshHud();
    } else if (item.kind === 'vial' && d < (yoink ? 16 : 15)) {
      f.pickups.splice(i, 1);
      applyMagicBonus(item.bonusId,p);
    }
  }
}

function updateEffects(dt) {
  for (const particle of game.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.92;
    particle.vy *= 0.92;
  }
  for (const item of game.floatingTexts) item.y -= 24 * dt;
  for (const name of ['particles', 'floatingTexts', 'slashes', 'beams', 'explosions', 'iceBursts', 'horrorEyes']) {
    if (game[name].length) game[name] = game[name].filter(item => (item.life -= dt) > 0);
  }
  const p = game.player;
  if (game.horrorEyes.length) game.horrorEyes = game.horrorEyes.filter(eye => dist(p.x, p.y, eye.x, eye.y) >= 58);
}

function revived(p) {
  SFX.victory();
  spawnParticles(p.x,p.y,'#ffe678',14,100);
  floatText(p.x,p.y-18,'REVIVED!','#ffe678');
  refreshHud();
}

function update(dt) {
  if (game.paused) return;
  game.time += dt;
  if (game.mode !== 'play') return;
  const { headgear, shoes, hatWear, shoeWear } = game.player;
  if (headgear) hatWear[headgear] = (hatWear[headgear] || 0) + dt;
  if (shoes) shoeWear[shoes] = (shoeWear[shoes] || 0) + dt;
  if (game.hitStop > 0) {
    tickAchievementTimers(game, dt);
    game.hitStop -= dt;
    updateMeters();
    return;
  }
  if (game.toastTimer > 0 && (game.toastTimer -= dt) <= 0) ui.toastBanner.classList.remove('show');
  game.shake = Math.max(0, game.shake - dt * 24);
  game.horrorFlicker = Math.max(0, game.horrorFlicker - dt);

  if (!game.coop) {
    updatePlayer(dt);
    game.cam.x=game.camX; game.cam.y=game.camY; game.cam.zoom=1;
  } else {
    if (game.partyEnabled && tickParty(game,dt)) {
      for (const body of getLivingPlayers(game)) {
        spawnParticles(body.x,body.y,'#ff73cf',9,98);
        spawnParticles(body.x,body.y,'#59f2ff',9,84);
      }
      SFX.jackpotSave();
    }
    input.pollPad?.();
    if (game.mode!=='play' || game.paused) return;
    for (let index=0;index<2;index++) {
      const body=index ? game.player2 : game.player;
      if (!alive(body)) continue;
      const {x,y}=body;
      updatePlayer(dt,body);
      tether(game,body,x,y);
      if (game.mode!=='play') return;
    }
    updateRevives(game,dt,revived);
    const portal=game.curFloor.royalPortal;
    if (portal?.active && getDoorOccupancy(game,portal.x,portal.y).ready) return returnViaRoyalPortal();
    const target=computeCoopCameraTarget(game,game.viewW||400,game.viewH||240);
    const cam=game.cam;
    cam.x=game.camX+=(target.x-game.camX)*Math.min(1,dt*10);
    cam.y=game.camY+=(target.y-game.camY)*Math.min(1,dt*10);
    cam.zoom+=(target.targetZoom-cam.zoom)*Math.min(1,dt*6);
  }
  tickAchievementTimers(game, dt);
  if (game.mode !== 'play') return;
  updateAmbience(dt);
  combat.updateInvasion(dt);
  combat.updateGravelord(dt);
  combat.updateEnemies(dt);
  if (game.mode !== 'play') return;
  combat.updateMeadowTraps(dt);
  combat.updateVaultTraps(dt);
  combat.updateProjectiles(dt);
  if (game.mode !== 'play') return;
  combat.updateHexes(dt);
  if (game.mode !== 'play') return;
  combat.updateMines(dt);
  if (game.mode !== 'play') return;
  combat.updateVines(dt);
  combat.updateTungs(dt);
  combat.updateBlightTiles(dt);
  combat.updateEmberVents(dt);
  if (game.mode !== 'play') return;

  if (game.puddles.length) game.puddles = game.puddles.filter(puddle => (puddle.life -= dt) > 0);
  updateFloorIce(game.curFloor, dt);
  if (game.puddles.length) for (const p of getLivingPlayers(game)) for (const puddle of game.puddles) {
    if (p.buff?.id !== 'phase' && p.shoes !== 'hazmat' && p.dashTime <= 0 &&
        dist(p.x, p.y, puddle.x, puddle.y) < puddle.r + 4 &&
        hasLineOfSight(game.curFloor, p.x, p.y, puddle.x, puddle.y)) {
      if (p.poisonTimer <= 0) {
        p.poisonTimer = 4;
        p.poisonOwner = puddle.ownerName;
        floatText(p.x, p.y - 24, 'POISONED!', '#6eff54');
        combat.damagePlayer(1, {kind: 'poison', ownerName: p.poisonOwner}, true, 'other', p);
        if (game.mode !== 'play') return;
      }
    }
  }
  updatePickups(dt);
  updatePrompt();
  updateEffects(dt);
  updateMeters();
}

function useName(field) {
  playerName = field.value.trim().slice(0, 24) || playerName;
  game.playerName = playerName;
  ui.playerName.value = playerName;
  saveName(playerName);
}

function answerShady(accept) {
  if (!game.shadyOffer || !game.paused) return;
  const vow=game.shadyOffer==='master';
  setPaused(false);
  if (accept && vow) {
    bindBlade(game);
    ui['game-root']?.classList.add('vow');
    game.bladePanelAt=game.time;
    game.unpaidTab=loadUnpaidTab(tabMode(game.player));
    game.nextInteraction=game.time+.3;
    SFX.katana();
    spawnParticles(game.player.x,game.player.y,'#ffb2cd',24,105);
    toast('神に見放されし者 · GODFORSAKEN','一刀入魂。妖刀「神無月」 Lv.6\nEvery third cut fires a wave. Descend or collect blades to reach Lv.30.');
    refreshHud();
    updatePrompt();
    return;
  }
  if (accept) {
    game.player.ultra = true;
    game.unpaidTab=loadUnpaidTab(tabMode(game.player));
    syncMaxHp(game.player);
    game.curFloor.pickups = game.curFloor.pickups.filter(item => item.kind !== 'heart');
    refreshHud();
  }
  game.toastTimer = 0;
  ui.toastBanner.classList.remove('show');
  game.nextInteraction = game.time + 0.25;
  updatePrompt();
}

if (hasDOM) {
  prefetchInvaders(preferences.ultra ? 'ultra' : 'normal').catch(() => {});
  ui.playerName.value ||= playerName;
  ui.playerName.addEventListener('change', () => useName(ui.playerName));
  ui.btnStartGame.addEventListener('click', () => { useName(ui.playerName); startNewRun(); });
  const openSettings = bindSettings(preferences, () => playerName, changes => {
    Object.assign(preferences, changes);
    useName(ui.nextName);
    storePreferences(preferences);
    applyPreferences();
    input.reset();
  }, graphics => {
    renderer.setDisplayOptions?.(graphics);
    renderer.draw(game, graphics);
  });
  for (const [button, overlay] of [[ui.pauseSettings, ui['pause-overlay']], [ui.endSettingsToggle, ui.endOverlay]]) {
    button.addEventListener('click', () => openSettings(button, overlay));
  }
  ui.pauseHighScore.addEventListener('click', showRunHighScore);
  for (const button of [ui['btn-resume'], ui.pocketRetreat, ui.pauseSettings, ui.pauseHighScore, ui['pause-trophies'], ui.btnPlayAgain, ui.endSettingsToggle,
      ui['btn-shrine-accept'], ui['btn-shrine-cancel'], ui.shadyYes, ui.shadyNo]) {
    button.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse' && !button.disabled && document.activeElement !== button) {
        button.focus({preventScroll:true});
      }
    });
  }
  const titleStart = ui.btnStartGame;
  for (const [overlay, ...menuButtons] of [
    [ui.titleOverlay, titleStart],
    [ui['pause-overlay'], ui['btn-resume'], ui.pocketRetreat, ui.pauseSettings, ui.pauseHighScore, ui['pause-trophies']],
    [ui['shrine-confirm'], ui['btn-shrine-accept'], ui['btn-shrine-cancel']],
    [ui['shady-confirm'], ui.shadyYes, ui.shadyNo],
    [ui.endOverlay, ui.btnPlayAgain, ui.endSettingsToggle]
  ]) {
    const welcome = overlay === ui.titleOverlay;
    const results = overlay === ui.endOverlay;
    const shady = overlay === ui['shady-confirm'];
    (welcome ? document : overlay).addEventListener('keydown', event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      const buttons = menuButtons.filter(button => !button.classList.contains('hidden'));
      const index = buttons.indexOf(event.target);
      const onTitlePage = welcome && game.mode === 'title' && event.target === document.body;
      if (index < 0 && !onTitlePage && event.target !== ui.endTitle && event.target !== ui.resumeIcon) return;
      const key = menuKey(preferences.keys, event.code);
      if (key === 'Escape') return; // Game input owns pause and cancellation.
      const toggle = shady && ['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key);
      if (!toggle && !['Enter', 'ArrowDown', 'ArrowUp'].includes(key)) {
        if (event.key === ' ' || event.key === 'Enter') event.preventDefault();
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (results && preferences.keys.attack.includes(event.code)) {
        const now = performance.now();
        // An isolated tap confirms on release. During a burst, a deliberate
        // short hold can confirm without waiting for the tapping to subside.
        resultPress = buttons[0].disabled || index < 0 ? null : {
          code:event.code, button:event.target, start:now, inBurst:now - lastResultAttack < ATTACK_TAP_GAP_MS
        };
        lastResultAttack = now;
        return;
      }
      if (buttons[0].disabled) return;
      if (toggle) buttons[index === 0 ? 1 : 0].focus();
      else if (key === 'ArrowDown') buttons[Math.min(Math.max(0, index) + 1, buttons.length - 1)].focus();
      else if (key === 'ArrowUp') buttons[Math.max(index - 1, 0)].focus();
      else if (onTitlePage) titleStart.click();
      else if (event.target !== ui.endTitle) event.target.click();
    });
  }
  ui.endOverlay.addEventListener('focusout', () => { resultPress = null; });
  window.addEventListener('blur', () => { resultPress = null; });
  ui.endOverlay.addEventListener('keyup', event => {
    if (event.key === ' ') event.preventDefault();
    if (!preferences.keys.attack.includes(event.code)) return;
    event.preventDefault();
    const now = performance.now();
    lastResultAttack = now;
    if (resultPress?.code !== event.code) return;
    const press = resultPress;
    resultPress = null;
    if (press.button !== event.target || press.button.disabled) return;
    if (press.inBurst && now - press.start < ATTACK_CONFIRM_HOLD_MS) {
      ui.endAttackHint.textContent = 'Hold ' + keyLabel(event.code) + ' to confirm';
      return;
    }
    ui.endAttackHint.textContent = '';
    press.button.click();
  });
  ui.btnPlayAgain.addEventListener('click', startNewRun);
  ui.shadyYes.addEventListener('click', () => answerShady(true));
  ui.shadyNo.addEventListener('click', () => answerShady(false));
}
function applyAudioPreference() {
  SFX.muted = !preferences.sound;
  ui.btnMute.title = preferences.sound ? 'Mute audio' : 'Unmute audio';
  ui.btnMute.setAttribute('aria-pressed', String(preferences.sound));
}

function applyPreferences() {
  const keys = preferences.keys;
  ui.interactKey.textContent = keyLabel(game.controls?.p1.interact || keys.interact[0]);
  applyAudioPreference();
  applyGraphicsFilter(ui.gameCanvas, preferences);
  const pause = keyLabel(keys.pause[0]) + ' / Esc';
  ui['btn-pause'].title = 'Pause (' + pause + ')';
  ui['pause-hint'].textContent = 'Press ' + keyLabel(keys.pause[0]) + ' or Esc to resume';
}
ui.btnMute?.addEventListener('pointerdown', event => event.preventDefault());
ui.btnMute?.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
});
ui.btnMute?.addEventListener('click', () => {
  SFX.init();
  preferences.sound = !preferences.sound;
  storePreferences(preferences);
  applyAudioPreference();
});

if (hasDOM) {
  applyPreferences();
  buildAllSprites();
  ui.titleBestScore.textContent = game.highScore + ' POINTS';
  game.player = createPlayer();
  game.curFloor = game.floors[0] = createTavernFloor();
  positionPlayer(game.curFloor.spawnUp);
  if (window.matchMedia?.('(pointer: fine)').matches && document.getElementById('duoKeys')?.querySelectorAll) {
    game.controls=loadControls(undefined, preferences.keys);
    try { game.coop=globalThis.localStorage?.getItem('cc_coop_v1')==='true'; } catch {}
    game.partyEnabled=game.coop && loadParty();
    bindDesktopOptions(game, (enabled,party) => {
      setCoopEnabled(game,enabled);
      setPartyEnabled(game,party);
      game.keyboard=keyboardMap(game.controls,enabled,preferences.keys);
      ui.interactKey.textContent=keyLabel(game.controls.p1.interact);
      if (game.mode==='play') refreshHud();
    },input.reset);
  }
}

const STEP = 1 / 60;
let previousTime = 0;
let accumulator = 0;
function frame(timestamp) {
  const hidden = hasDOM && document.hidden;
  const active = previousTime && game.mode === 'play' && !game.paused && !hidden;
  renderer?.observeFrame?.(active ? timestamp - previousTime : 0);
  if (!game.paused && !hidden) {
    if (previousTime) accumulator += clamp((timestamp - previousTime) / 1000, 0, 0.05);
    previousTime = timestamp;
    while (accumulator >= STEP) {
      if (game.player) rememberView();
      update(STEP);
      accumulator -= STEP;
    }
    if (activeSince !== null) refreshDungeonTime();
    renderer?.draw(game, preferences, previousView, accumulator / STEP);
    if (preferences.showFps && game.mode === 'play') updateFpsCounter(timestamp);
  } else {
    previousTime = timestamp;
    accumulator = 0;
  }
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(frame);
}
if (hasDOM) {
  const stop = event => event.stopPropagation();
  for (const button of [ui['btn-pause'], ui.resumeIcon]) {
    const pause = button === ui['btn-pause'];
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      setPaused(pause);
    });
    // Touch can deliver the subsequent click to the icon that just appeared.
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (event.detail === 0) setPaused(pause);
    });
  }
  ui['btn-shrine-accept']?.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation(); acceptShrineConfirmation();
  });
  ui['btn-shrine-cancel']?.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation(); cancelShrineConfirmation();
  });
  ui.pocketRetreat?.addEventListener('click', event => {
    event.stopPropagation();
    if (game.mode === 'play' && game.paused && game.returnFloor && exitPocketRealm(true)) setPaused(false);
  });
  ui['btn-resume']?.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    setPaused(false);
  });
  ui['pause-overlay']?.addEventListener('pointerdown', stop);
  ui['pause-overlay']?.addEventListener('click', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.mode === 'play') setPaused(true);
    previousTime = 0;
    accumulator = 0;
  });
}
if (typeof window !== 'undefined') window.addEventListener('blur', () => {
  if (game.mode === 'play') setPaused(true);
});
if (typeof requestAnimationFrame === 'function') requestAnimationFrame(frame);
