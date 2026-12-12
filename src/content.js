import { KATANA_CAP, awakenBlade } from './godforsaken.js?v=2';
export const VAULT_PORTAL_MIN_FLOOR = 2;
export const VAULT_PORTAL_MAX_FLOOR = 3;
export const VAULT_PORTAL_CHANCE = 0.85;
export const VAULT_AEGIS_CHARGES = 1;
export const VAULT_RELIC_PASSIVE = { goldMult: 0.15, critBonus: 0.10, bonusAtk: 1.0, normalMaxHp: 1 };
export function rollVaultTargetFloor(chanceRoll = Math.random(), floorRoll = Math.random()) {
  if (chanceRoll >= VAULT_PORTAL_CHANCE) return null;
  return VAULT_PORTAL_MIN_FLOOR + Math.min(VAULT_PORTAL_MAX_FLOOR - VAULT_PORTAL_MIN_FLOOR, Math.floor(floorRoll * (VAULT_PORTAL_MAX_FLOOR - VAULT_PORTAL_MIN_FLOOR + 1)));
}
export function vaultSpikeState(time, offset = 0) {
  const t = (time + offset) % 2.4;
  return t < 1.2 ? 'down' : t < 1.65 ? 'warn' : 'up';
}
export function vaultCritBonus(player) { return player?.hasVaultRelic ? VAULT_RELIC_PASSIVE.critBonus : 0; }
export const MEADOW_PORTAL_MIN_FLOOR = 2;
export const MEADOW_PORTAL_MAX_FLOOR = 3;
export const MEADOW_PORTAL_CHANCE = 0.85;
export const SUNLIT_DEW_CHARGES = 1;
export const SUNLIT_DEW_PASSIVE = { lampMult: 1.20, speedMult: 1.08, bonusAtk: 1.0 };

export function rollMeadowTargetFloor(chanceRoll = Math.random(), floorRoll = Math.random()) {
  if (chanceRoll >= MEADOW_PORTAL_CHANCE) return null;
  const span = MEADOW_PORTAL_MAX_FLOOR - MEADOW_PORTAL_MIN_FLOOR + 1;
  return MEADOW_PORTAL_MIN_FLOOR + Math.min(span - 1, Math.floor(floorRoll * span));
}

export function isMovementInverted(player) {
  return Boolean(player?.buff?.id === 'drunk' || player?.hangoverShield);
}

export const MAX_ITEM_LEVEL = 6;

export const ITEM_TIERS = [
  { prefix: '', color: '' },
  { prefix: 'TEMPERED', color: '#9cd8ff' },
  { prefix: 'MYSTIC', color: '#7aefff' },
  { prefix: 'SUPER', color: '#df8aff' },
  { prefix: 'EXALTED', color: '#ff9c52' },
  { prefix: 'LEGENDARY', color: '#ffd84d' }
];

export function tierName(name, level = 1) {
  const idx = Math.max(0, Math.min(ITEM_TIERS.length - 1, level - 1));
  const prefix = ITEM_TIERS[idx].prefix;
  return prefix ? prefix + ' ' + name : name;
}

export function tierColor(level = 1) {
  const idx = Math.max(0, Math.min(ITEM_TIERS.length - 1, level - 1));
  return ITEM_TIERS[idx].color;
}

export const WEAPONS = {
  "sword": {
    "id": "sword",
    "lootTier": "common",
    "lootWeight": 10,
    "name": "IRON SWORD",
    "type": "melee",
    "dmg": 3,
    "range": 35,
    "arc": 1.8,
    "cooldown": 0.3,
    "knock": 140,
    "color": "#e6edf5",
    "sprite": "wpn_sword",
    "desc": "Reliable wide steel slash.",
    "upgrades": [
      "Tempered: 10% faster swings.",
      "Mystic: +6 reach.",
      "Super: +1 damage and wider cleave arc.",
      "Exalted: +12% crit chance and +10% move speed.",
      "Legendary: +1 damage, 10% faster swings & CONTINUOUS FIRE!"
    ]
  },
  icehammer: {
    lootTier: 'uncommon', lootWeight: 9,
    id: 'icehammer', name: 'ICE HAMMER', type: 'melee', minFloor: 2,
    dmg: 8.5, range: 40, arc: 1.9, cooldown: 0.64, knock: 200, breaksShield: true,
    freeze: 7, freezeRange: 54, iceDuration: 16, iceRadius: 12,
    color: '#7ef2ff', sprite: 'wpn_icehammer', sound: 'iceHammer',
    desc: 'Thick gothic glacier maul. Freezes foes and turns the impact tile to black ice.',
    upgrades: [
      'Tempered: +2s freeze duration and +10 freeze range.',
      'Mystic: Expands floor frost to a small ice patch (+6s duration).',
      'Super: +1.5 damage and crushing knockback.',
      'Exalted: +3s freeze duration and 14% faster slams.',
      'Legendary: +1.5 damage, wide glacier slam & CONTINUOUS FIRE!'
    ]
  },
  "mudmud": {
    "id": "mudmud",
    "lootTier": "rare",
    "lootWeight": 5,
    "name": "MUD MUD SAHUR",
    "type": "melee",
    "minFloor": 1,
    "dmg": 6.5,
    "range": 38,
    "arc": 1.85,
    "cooldown": 0.43,
    "knock": 170,
    "mudSlow": 8,
    "mudSlowFactor": 0.55,
    "color": "#a8764c",
    "sprite": "wpn_mudmud",
    "sound": "hammer",
    "summonsTung": true,
    "desc": "Heavy earthen club that slows foes and summons a frantic Tung Tung Sahur to draw aggro and build splintering crates.",
    "upgrades": ["Tempered: +1 damage, +2s mud slow, tougher Tung & faster 9.0s summon reset.", "Mystic: Deepens mud slow to 45%, 7.2s reset & up to 2 Tungs at once!", "Super: +1.5 damage, heavier knockback, 5.6s reset & faster crate carpentry.", "Exalted: 35% mud slow for 14s, +8% move speed, 4.2s reset & up to 3 Tungs!", "Legendary: 18% faster swings, 2.8s reset, 4-Tung swarm that swings bats & CONTINUOUS FIRE!"]
  },
  "vampire": {
    "id": "vampire",
    "lootTier": "uncommon",
    "lootWeight": 9,
    "name": "VAMPIRE BLADE",
    "type": "melee",
    "minFloor": 3,
    "dmg": 4,
    "range": 38,
    "arc": 1.9,
    "cooldown": 0.3,
    "knock": 120,
    "lifesteal": 1,
    "color": "#e63956",
    "sprite": "wpn_vampire",
    "sound": "sword",
    "desc": "Crimson serrated blade. Restores 1 HP on every hit.",
    "upgrades": [
      "Tempered: +6% move speed while drawn.",
      "Mystic: +1 damage and +8% crit chance.",
      "Super: Restores 2 HP per hit.",
      "Exalted: 15% faster dash recovery and +12% total move speed.",
      "Legendary: +1 damage, +15% total crit & CONTINUOUS FIRE!"
    ]
  },
  "katana": {
    "id": "katana",
    "lootTier": "uncommon",
    "lootWeight": 9,
    "name": "KATANA",
    "type": "melee",
    "dmg": 3,
    "range": 38,
    "arc": 2.1,
    "cooldown": 0.17,
    "knock": 95,
    "crit": 0.28,
    "dashStep": 10,
    "color": "#c2f0ff",
    "sprite": "wpn_katana",
    "desc": "Lightning-fast crescent cut with a dash step.",
    "upgrades": [
      "Tempered: 10% faster swings.",
      "Mystic: +8% move speed while drawn.",
      "Super: +10% crit chance and longer dash-step.",
      "Exalted: +1 damage and 10% faster swings.",
      "Legendary: +14% total move speed, +0.5 dmg & CONTINUOUS FIRE!"
    ]
  },
  "flame": {
    "id": "flame",
    "lootTier": "uncommon",
    "lootWeight": 9,
    "name": "FLAME SWORD",
    "type": "melee",
    "dmg": 5,
    "range": 37,
    "arc": 1.9,
    "cooldown": 0.29,
    "knock": 130,
    "burn": 60,
    "heatPerSwing": 28,
    "color": "#ff8829",
    "sprite": "wpn_flame",
    "desc": "Ignites foes for 60s with rapid burn and always lights the dark. Rapid swings overheat!",
    "upgrades": [
      "Tempered: Better heat control (-4 heat per swing).",
      "Mystic: +20 lamp radius and +0.5 damage.",
      "Super: -4 more heat per swing and +3 overheat nova damage.",
      "Exalted: +12% dash speed and +1 damage.",
      "Legendary: +35 total lamp radius, +5 nova dmg & CONTINUOUS FIRE!"
    ]
  },
  "ghostraffe": {
    "id": "ghostraffe",
    "lootTier": "rare",
    "lootWeight": 8,
    "name": "GHOSTRAFFE",
    "type": "melee",
    "minFloor": 2,
    "rare": true,
    "dmg": 5.5,
    "range": 118,
    "arc": 0.65,
    "cooldown": 0.44,
    "knock": 135,
    "phasing": true,
    "snackPhase": true,
    "tipRadius": 17,
    "maxCud": 1,
    "cudDmg": 6,
    "color": "#54ff9f",
    "sprite": "wpn_ghostraffe",
    "sound": "ghostraffe",
    "desc": "Wall-phasing chomper. Tip jaws deal 1.6x MUNCH crits, yoink loot through walls, and swallow enemy shots to spit wall-piercing Spectral Cud.",
    "upgrades": [
      "Tempered: +16 wall-piercing reach, +0.5 damage & stronger Spectral Cud.",
      "Mystic: 12% faster chomp and +1.0 damage.",
      "Super: Holds 2 Spectral Cud charges, wider chomp jaws, +0.5 damage & +10% crit.",
      "Exalted: +20 more reach, +0.5 damage & +12% dash speed.",
      "Legendary: +1.0 damage, 10% faster chomp, 3 Cud charges, SWALLOW WHOLE execute & CONTINUOUS FIRE!"
    ]
  },
  "crossbow": {
    "id": "crossbow",
    "lootTier": "common",
    "lootWeight": 9,
    "name": "REPEATER",
    "type": "ranged",
    "minFloor": 2,
    "dmg": 3,
    "speed": 385,
    "cooldown": 0.74,
    "pierce": 1,
    "bounces": 0,
    "shots": 3,
    "spread": 0.17,
    "projectile": "bolt",
    "sound": "crossbow",
    "color": "#d9c28e",
    "sprite": "wpn_crossbow",
    "desc": "Three iron bolts fan across a room. Each shot needs a moment to wind.",
    "upgrades": [
      "Tempered: 12% faster winding between volleys.",
      "Mystic: +0.5 damage per bolt.",
      "Super: Fires 4 bolts per volley.",
      "Exalted: Bolts pierce +1 foe.",
      "Legendary: +1 damage, 12% faster wind & CONTINUOUS FIRE!"
    ]
  },
  grass: {
    lootTier: 'uncommon', lootWeight: 9,
    id: 'grass', name: 'GRASS SWORD', type: 'melee', minFloor: 2, vine: true,
    dmg: 6, range: 76, vineSpeed: 504, cooldown: 0.22, knock: 115, crit: 0.22,
    strikeOdds: [0.55, 0.35, 0.10, 0, 0],
    color: '#5ee663', sprite: 'wpn_grass', sound: 'grassWhip',
    desc: 'Whip-fast living grass blade that snakes around walls. Can chain up to 3 strikes right away!',
    upgrades: [
      'Tempered: +26 reach, faster whip & higher 2-3 strike crit odds.',
      'Mystic: +28 reach, swifter whip & unlocks 4-strike crits.',
      'Super: +28 reach, faster whip & stronger 3-4 strike odds.',
      'Exalted: +30 reach, blistering speed, guaranteed 2+ hits & unlocks 5-strike crits!',
      'Legendary: +30 reach, max speed, +1 dmg, peak 3-5 strike crits & CONTINUOUS FIRE!'
    ]
  },
  "bow": {
    "id": "bow",
    "lootTier": "uncommon",
    "lootWeight": 12,
    "name": "MAGIC ARROW",
    "type": "ranged",
    "dmg": 3,
    "speed": 330,
    "cooldown": 0.39,
    "pierce": 2,
    "bounces": 1,
    "color": "#5cf2ff",
    "sprite": "wpn_bow",
    "sound": "arrow",
    "projectile": "arrow",
    "desc": "Piercing arcane arrows ricochet off walls.",
    "upgrades": [
      "Tempered: 10% faster draw.",
      "Mystic: Arrows ricochet twice off walls.",
      "Super: +10% move speed while drawn.",
      "Exalted: +1 pierce and +1 damage.",
      "Legendary: +1 damage, 10% faster draw & CONTINUOUS FIRE!"
    ]
  },
  "colt": {
    "id": "colt",
    "lootTier": "uncommon",
    "lootWeight": 9,
    "name": "STEAM COLT",
    "type": "gun",
    "dmg": 5.5,
    "speed": 430,
    "cooldown": 0.28,
    "maxAmmo": 6,
    "reloadTime": 1.15,
    "recoil": 6.5,
    "sparkChance": 0.2,
    "color": "#ffd65c",
    "sprite": "wpn_colt",
    "desc": "Six-shot brass revolver with heavy kick and wild sparks.",
    "upgrades": [
      "Tempered: 20% faster reload.",
      "Mystic: 7-shot cylinder and less recoil.",
      "Super: 55% wild spark chance and +1 damage.",
      "Exalted: 8-shot cylinder and piercing rounds.",
      "Legendary: +1.5 damage, half recoil & CONTINUOUS FIRE!"
    ]
  },
  "laser": {
    "id": "laser",
    "lootTier": "rare",
    "lootWeight": 6,
    "name": "STRAY LASER",
    "type": "laser",
    "rare": true,
    "dmg": 7.5,
    "range": 205,
    "cooldown": 0.25,
    "instabilityPerShot": 26,
    "color": "#3bf7ff",
    "sprite": "wpn_laser",
    "desc": "Piercing plasma beam. Keep an eye on its instability!",
    "upgrades": [
      "Tempered: Stabilized core (-4 instability per shot).",
      "Mystic: +40 beam range.",
      "Super: +1.5 damage and -3 more instability.",
      "Exalted: 15% faster fire rate and +12% crit chance.",
      "Legendary: +2 damage, +35 beam range & CONTINUOUS FIRE!"
    ]
  }
};

export const HEADGEAR = {
  clover: {
    id: 'clover', name: 'CLOVER BOW', sprite: 'gear_clover',
    desc: 'Gambler ribbon bow. Secretly pre-rolls a 10% chance to negate the next hit (including self-backfire). Scales up to 40% + Luck synergy.',
    upgrades: [
      'Tempered: Hidden hit-negation odds rise to 16%.',
      'Mystic: 22% hit-negation odds & +10% coin value.',
      'Super: 28% hit-negation odds & +8% crit chance.',
      'Exalted: 34% hit-negation odds & +15% coin value.',
      'Legendary: 40% hit-negation odds & JACKPOT COUNTER (+35 coins + guaranteed 2x CRIT on your next attack after a save!).'
    ]
  },
  "helmet": {
    "id": "helmet",
    "name": "IRON HELM",
    "desc": "+1 Max HP and 10% armor.",
    "sprite": "gear_helmet",
    "upgrades": [
      "Tempered: +1 Max HP (+2 total).",
      "Mystic: Armor improves to 18%.",
      "Super: +1 Max HP (+3 total).",
      "Exalted: Armor improves to 25% and slow-curse immunity.",
      "Legendary: +1 Max HP (+4 total) and 30% armor."
    ]
  },
  "hood": {
    "id": "hood",
    "name": "ROGUE HOOD",
    "desc": "+14% speed and 20% faster dash recovery.",
    "sprite": "gear_hood",
    "upgrades": [
      "Tempered: +10% dash speed.",
      "Mystic: +18% total move speed.",
      "Super: +10% crit chance with all weapons.",
      "Exalted: 35% faster dash recovery and +20% dash speed.",
      "Legendary: +26% total move speed, 45% faster dash & +15% crit."
    ]
  },
  "hat": {
    "id": "hat",
    "name": "WIZARD HAT",
    "desc": "Bigger coin magnet and +8% crit chance.",
    "sprite": "gear_hat",
    "upgrades": [
      "Tempered: +8% rare loot luck.",
      "Mystic: +15% gold value.",
      "Super: Magic buffs last 35% longer and wider magnet.",
      "Exalted: 10% faster attacks and +15% total crit.",
      "Legendary: +22% total crit, +15% loot luck & 15% faster attacks."
    ]
  }
};

export const CROWN_MESSAGES = [
  "You are cool.",
  "You are very cool.",
  "You are very very cool.",
  "You are very very very cool.",
  "You are very very very very cool.",
  "You are unbelievably cool! The Legendary Crown stays atop your brow: +100% speed & royal Tavern gold!"
];

export const TAVERN_NPC_LINES = [
  (need, pay) => `Fetch me ${need} from the damp below. Don't listen if it hums. I'll count out ${pay}—still warm.`,
  (need, pay) => `The cellar's teeth are itching for ${need}. Drag it up before it grows legs, and ${pay} is yours.`,
  (need, pay) => `Bring me ${need}, cold from the dark. Do not ask what I brew with it. ${pay}, no questions.`,
  (need, pay) => `Something down there swallowed ${need} and won't let go. Pry it loose and I'll slide ${pay} across the wood.`,
  (need, pay) => `I've got a jar waiting for ${need} and a purse with ${pay}. Come back with all your fingers, if you can.`
];

export const BARKEEP_RUMORS = [
  "A yellow neck from beyond the veil bites straight through stone. Don't ask what it eats.",
  "A living blade of grass bends around stone corners like a viper. Wait till it strikes twice—or thrice.",
  "The pale gent by the hearth doesn't want your coin. He wants a pint—and sometimes hands out junk for it.",
  "Only a weapon honed to Legend sings without lifting your finger. Till then, earn every swing.",
  "Six boss crowns make a fool faster than greased lightning. The first five? Pure swagger, nothing more.",
  "Cut a void warlock's dark orb once and it laughs. Cut it thrice and it shatters.",
  "Every steel blade down there can slice a flying bolt clean in half, if your timing ain't drunk.",
  "The little sapper in the deep cellars runs like a coward—and his own mines don't care whose boots step on 'em.",
  "Watch your pockets near a thief. Lose your sword, chase the rat—he never stops running.",
  "Yellow rubber boots laugh at slime puddles and frozen floors alike. Ugly as sin, though.",
  "Flame steel refuses to go dark, even when an abyssal eclipse swallows your lantern whole.",
  "Cold frost puts out a fire faster than tavern ale. Keep your elements straight.",
  "Old brick phones strapped to your shins won't make you pretty, just nigh impossible to put down.",
  "Mummies hate fire almost as much as I hate tab-skippers. Almost.",
  "Let a bull-headed brute kiss a stone wall and he'll see stars long enough to carve him up.",
  "Don't trust the giant skull king in the deepest crypts. His little bone hounds shatter in a breeze, if you catch 'em.",
  "Slime splits twice, and even the runts leave poison. Four seconds of limp, then one last bite.",
  "Smack a knight's shield with a glacial maul and his guard cracks like winter river ice.",
  "Red sneakers stretch a dash twice as far—just don't blame me when you overshoot into a trap.",
  "Roller skates turn a narrow hall into a raceway, until you try stopping in front of an ogre's club.",
  "Smearing mud on a monster slows it once, not twice. Save your breath and swing harder.",
  "A crimson blade drinks a drop of life with every cut—handy if you've already bled for my neighbor.",
  "Never let the stray plasma gun run too hot. It kills everything in the room, yourself included.",
  'Keep your eyes on the shadowed corners of the flagstones. A tiny snail with glowing green eyes is worth a hundred gold.'
];

export const SHOES = {
  "hazmat": {
    "id": "hazmat",
    "name": "HAZMAT SHOES",
    "short": "HAZMAT",
    "desc": "Blocks toxic sludge poison and ice sliding.",
    "sprite": "shoe_hazmat",
    "upgrades": [
      "Tempered: +6% movement speed.",
      "Mystic: +1 Max HP.",
      "Super: +12% total movement speed.",
      "Exalted: +15% dash speed and slow-curse immunity.",
      "Legendary: +2 total Max HP and +22% dash speed."
    ]
  },
  "jordans": {
    "id": "jordans",
    "name": "JORDANS",
    "short": "JORDANS",
    "desc": "+8% speed, 1.65x dash, -10% dash reload & 4-dmg dash-strike.",
    "sprite": "shoe_jordans",
    "upgrades": [
      "Tempered: 1.85x dash, -18% dash reload & 5 dash damage.",
      "Mystic: 2.0x dash, +10% move speed, +12% dash speed & 6 dash damage.",
      "Super: +14% move speed, -28% dash reload, 7 dash damage & breaks Knight shields.",
      "Exalted: 2.2x dash, +16% move speed, +20% dash speed, -36% reload & 8 dash damage.",
      "Legendary: 2.4x dash, +20% speed, +28% dash speed, -44% reload, 10 dash damage & +15% crit."
    ]
  },
  "rollers": {
    "id": "rollers",
    "name": "ROLLERS",
    "short": "ROLLERS",
    "desc": "1.65x skating speed, wall-bounce momentum & contact immunity while moving fast.",
    "sprite": "shoe_rollers",
    "upgrades": [
      "Tempered: Tighter bearing grip, 84% wall bounce & lower shield speed.",
      "Mystic: 1.85x speed, 86% wall bounce & easier contact shield.",
      "Super: 90% wall bounce & 0.25s shield grace on sharp turns.",
      "Exalted: 2.0x speed, 92% wall bounce & keeps roller grip on ice rinks.",
      "Legendary: 2.2x speed, 96% wall bounce, 0.40s turn grace & +15% speed burst off bounces."
    ]
  },
  "nokia3310": {
    "id": "nokia3310",
    "name": "3310s",
    "short": "3310s",
    "desc": "Indestructible classics. +1 Max HP.",
    "sprite": "shoe_nokia3310",
    "upgrades": [
      "Tempered: +0.10s invulnerability after hits.",
      "Mystic: +1 Max HP (+2 total).",
      "Super: +8% gold value.",
      "Exalted: +1 Max HP (+3 total) and +0.25s total extra invuln.",
      "Legendary: +10% loot luck and +15% total gold."
    ]
  }
};

export const MAGIC_BONUSES = [
  { id: 'fast',        name: 'QUICKSILVER',      desc: 'Your steps and strikes quicken.', dur: 11, color: '#c2ab71' },
  { id: 'slow',        name: 'LEADEN CURSE',     desc: 'Your limbs grow heavy for seven seconds.', dur: 7, color: '#8f9e73' },
  { id: 'eclipse',     name: 'ABYSSAL ECLIPSE',  desc: 'Your lamp dims, but foes drop twice as many coins.', dur: 13, color: '#ad584b', horror: true },
  { id: 'berserk',     name: 'BLOOD OATH',       desc: 'Your weapons deal twice their usual damage.', dur: 12, color: '#b56b43' },
  { id: 'catward',     name: 'FAMILIAR WARD',    desc: 'A spectral cat circles you and strikes nearby foes.', dur: 14, color: '#a2b9b6' },
  { id: 'phase',       name: 'PALE WALK',        desc: 'Move swiftly through foes and acid in spectral form.', dur: 10, color: '#ad9dba' },
  { id: 'luck',        name: 'FORTUNE ELIXIR',   desc: 'Heightened luck, crits, and gold for a full minute.', dur: 60, color: '#ffd84d' },
  { id: 'armor',       name: 'IRONSKIN DRAUGHT', desc: 'Hardened skin reduces incoming damage for a full minute.', dur: 60, color: '#8fa8c8' },
  { id: 'nightvision', name: 'OWLSEYE TONIC',    desc: 'Piercing nightvision illuminates the catacomb for a full minute.', dur: 60, color: '#8cff9b' },
  { id: 'drunk',       name: 'TAVERN MOONSHINE', desc: 'You are hammered! Controls are reversed for 15 seconds.', dur: 15, color: '#ff8a4c' },
  { id: 'heal2',       name: 'MINOR MENDING',    desc: 'A warm draught replenishes +2 HP.', dur: 0, instant: true, heal: 2, color: '#ff5c7a' },
  { id: 'healFull',    name: 'ELIXIR OF LIFE',   desc: 'Pure vitality restores you to full HP!', dur: 0, instant: true, healFull: true, color: '#5effa1' }
];

export const POTION_FLASK_PALETTES = [
  { body: '#c43b5a', hi: '#ff9cb5', dark: '#70182d' },
  { body: '#3ca868', hi: '#9ef5be', dark: '#1b5936' },
  { body: '#3d7cd6', hi: '#9ecbff', dark: '#1b3d75' },
  { body: '#c9932e', hi: '#ffe58f', dark: '#704d10' },
  { body: '#9a42cc', hi: '#e1a8ff', dark: '#4f1b73' },
  { body: '#2da8a8', hi: '#9cf5f5', dark: '#145757' },
  { body: '#d4612c', hi: '#ffba8a', dark: '#782e10' },
  { body: '#89b334', hi: '#dcff8c', dark: '#476314' },
  { body: '#cc4599', hi: '#ffa3dc', dark: '#701c51' },
  { body: '#6c7c96', hi: '#c9d7ed', dark: '#364152' },
  { body: '#d9c452', hi: '#fff9b8', dark: '#7d6e22' },
  { body: '#5a52d4', hi: '#b5b0ff', dark: '#292475' }
];

export function rollPotionColors() {
  const palettes = [...POTION_FLASK_PALETTES];
  for (let i = palettes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [palettes[i], palettes[j]] = [palettes[j], palettes[i]];
  }
  const map = {};
  MAGIC_BONUSES.forEach((b, idx) => {
    map[b.id] = palettes[idx % palettes.length];
  });
  return map;
}

export function rollScrollQuest() {
  const nouns = ['Scroll', 'Book'];
  const adjs = ['Magic', 'Elden', 'Bizarre', 'Humongous'];
  const themes = ['Glaciers', 'Torments', 'Oddities'];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  const adj = adjs[Math.floor(Math.random() * adjs.length)];
  const theme = themes[Math.floor(Math.random() * themes.length)];
  return {
    itemName: noun + ' of ' + adj + ' ' + theme,
    reward: 7 + Math.floor(Math.random() * (3999 - 7 + 1)),
    targetFloor: 4 + Math.floor(Math.random() * 5),
    found: false,
    delivered: false
  };
}

export const DUNGEON_PALETTES = [
  {
    id: 'ashen', name: 'Ashen Crypt',
    shallow: { floorA: [36, 33, 44], floorB: [42, 38, 52], wallFace: [48, 41, 56], wallTop: [70, 61, 82], voidBg: [17, 13, 23], pillarBody: [58, 52, 71], pillarTop: [94, 85, 115], accent: [90, 120, 95], fog: [10, 6, 18] },
    deep:    { floorA: [24, 16, 38], floorB: [32, 20, 48], wallFace: [38, 22, 56], wallTop: [68, 38, 94], voidBg: [11, 6, 18],  pillarBody: [50, 30, 74], pillarTop: [96, 62, 134], accent: [122, 72, 148], fog: [16, 6, 28] }
  },
  {
    id: 'moss', name: 'Sunken Moss',
    shallow: { floorA: [32, 40, 38], floorB: [38, 47, 44], wallFace: [40, 50, 48], wallTop: [62, 78, 72], voidBg: [12, 18, 17], pillarBody: [48, 62, 58], pillarTop: [80, 102, 94], accent: [92, 145, 96], fog: [6, 14, 14] },
    deep:    { floorA: [16, 32, 30], floorB: [21, 41, 38], wallFace: [22, 44, 42], wallTop: [38, 76, 70], voidBg: [6, 14, 14],  pillarBody: [28, 58, 54], pillarTop: [54, 104, 94], accent: [86, 178, 124], fog: [4, 20, 18] }
  },
  {
    id: 'bloodstone', name: 'Bloodstone Vault',
    shallow: { floorA: [42, 33, 35], floorB: [49, 38, 40], wallFace: [54, 40, 42], wallTop: [78, 58, 60], voidBg: [20, 12, 14], pillarBody: [66, 48, 50], pillarTop: [104, 76, 78], accent: [130, 72, 68], fog: [18, 6, 10] },
    deep:    { floorA: [34, 16, 20], floorB: [44, 20, 26], wallFace: [52, 20, 26], wallTop: [88, 34, 42], voidBg: [16, 5, 8],   pillarBody: [66, 26, 32], pillarTop: [118, 50, 58], accent: [176, 54, 62], fog: [26, 5, 10] }
  },
  {
    id: 'ochre', name: 'Sepulchre Ochre',
    shallow: { floorA: [44, 39, 32], floorB: [52, 46, 37], wallFace: [56, 48, 38], wallTop: [84, 72, 56], voidBg: [20, 16, 12], pillarBody: [68, 58, 44], pillarTop: [110, 94, 72], accent: [134, 118, 76], fog: [16, 12, 6] },
    deep:    { floorA: [36, 26, 16], floorB: [46, 34, 21], wallFace: [54, 36, 20], wallTop: [92, 62, 34], voidBg: [16, 10, 5],  pillarBody: [68, 46, 26], pillarTop: [122, 84, 46], accent: [174, 122, 52], fog: [24, 14, 5] }
  },
  {
    id: 'indigo', name: 'Abyssal Indigo',
    shallow: { floorA: [30, 35, 46], floorB: [36, 42, 55], wallFace: [38, 44, 58], wallTop: [58, 68, 88], voidBg: [11, 14, 22], pillarBody: [48, 56, 74], pillarTop: [80, 94, 122], accent: [88, 122, 152], fog: [6, 10, 22] },
    deep:    { floorA: [16, 22, 42], floorB: [21, 30, 54], wallFace: [22, 32, 60], wallTop: [40, 58, 104], voidBg: [6, 9, 20],  pillarBody: [30, 44, 80], pillarTop: [60, 86, 142], accent: [74, 142, 198], fog: [5, 10, 30] }
  },
  {
    id: 'basalt', name: 'Sulfur Basalt',
    shallow: { floorA: [37, 36, 34], floorB: [44, 42, 39], wallFace: [48, 45, 42], wallTop: [72, 67, 60], voidBg: [15, 14, 13], pillarBody: [60, 56, 50], pillarTop: [96, 88, 76], accent: [122, 118, 68], fog: [14, 12, 8] },
    deep:    { floorA: [26, 24, 20], floorB: [34, 30, 24], wallFace: [42, 32, 24], wallTop: [78, 56, 36], voidBg: [12, 9, 7],   pillarBody: [54, 42, 32], pillarTop: [108, 80, 48], accent: [168, 142, 48], fog: [22, 14, 6] }
  }
];

export function rollDungeonTheme() {
  return DUNGEON_PALETTES[Math.floor(Math.random() * DUNGEON_PALETTES.length)];
}

export const ENEMY_TYPES = {
  ent: {name:'Barkbound Ent',sprite:'en_ent0',hp:22,spd:44,dmg:2,coins:65,ai:'knight',size:17,minFloor:99,specialOnly:true,isEnt:true,knockResist:.75},
  unicorn: {name:'Feral Unicorn',sprite:'en_unicorn0',hp:14,spd:112,dmg:1,coins:40,ai:'wolf',size:15,minFloor:99,specialOnly:true,isUnicorn:true,knockResist:.25},
  goldrat: { name: 'Gilded Rat', sprite: 'en_goldrat0', hp: 7, spd: 118, dmg: 0, coins: 0, ai: 'goldrat', size: 13, minFloor: 99, specialOnly: true, isGoldRat: true, knockResist: .1 },
  invader: { name: 'Dark Spirit', sprite: 'en_invader0', hp: 24, spd: 86, dmg: 2, coins: 0, ai: 'invader', size: 16, minFloor: 99, specialOnly: true, isInvader: true, knockResist: 0.35 },
  "thief": {
    "name": "Thief",
    "sprite": "en_thief",
    "hp": 5,
    "spd": 86,
    "dmg": 1,
    "coins": 12,
    "ai": "thief",
    "size": 16,
    "minFloor": 1
  },
  "bat": {
    "name": "Bat",
    "sprite": "en_bat0",
    "hp": 4,
    "spd": 76,
    "dmg": 1,
    "coins": 7,
    "ai": "bat",
    "size": 15,
    "minFloor": 1
  },
  "zombie": {
    "name": "Zombie",
    "sprite": "en_zombie",
    "hp": 9,
    "spd": 25,
    "dmg": 2,
    "coins": 10,
    "ai": "zombie",
    "size": 16,
    "minFloor": 1
  },
  "skeleton": {
    "name": "Skeleton",
    "sprite": "en_skeleton",
    "hp": 7,
    "spd": 52,
    "dmg": 1,
    "coins": 12,
    "ai": "ranged",
    "size": 16,
    "minFloor": 1
  },
  "sludge": {
    "name": "Sludge",
    "sprite": "en_sludge",
    "hp": 8,
    "spd": 28,
    "dmg": 1,
    "coins": 11,
    "ai": "sludge",
    "size": 16,
    "minFloor": 2
  },
  "wolf": {
    "name": "Wolf",
    "sprite": "en_wolf",
    "hp": 8,
    "spd": 68,
    "dmg": 2,
    "coins": 14,
    "ai": "wolf",
    "size": 16,
    "minFloor": 2
  },
  "mummy": {
    "name": "Mummy",
    "sprite": "en_mummy",
    "hp": 12,
    "spd": 36,
    "dmg": 2,
    "coins": 16,
    "ai": "mummy",
    "size": 16,
    "minFloor": 3
  },
  "knight": {
    "name": "Knight",
    "sprite": "en_knight",
    "hp": 15,
    "spd": 48,
    "dmg": 2,
    "coins": 20,
    "ai": "knight",
    "size": 17,
    "minFloor": 3
  },
  "bear": {
    "name": "Bear",
    "sprite": "en_bear",
    "hp": 18,
    "spd": 56,
    "dmg": 3,
    "coins": 24,
    "ai": "bear",
    "size": 19,
    "minFloor": 4
  },
  "vampire": {
    "name": "Vampire",
    "sprite": "en_vampire",
    "hp": 14,
    "spd": 66,
    "dmg": 2,
    "coins": 26,
    "ai": "vampire",
    "size": 16,
    "minFloor": 5
  },
  "warlock": {
    "name": "Warlock",
    "sprite": "en_warlock",
    "hp": 13,
    "spd": 46,
    "dmg": 2,
    "coins": 28,
    "ai": "warlock",
    "size": 16,
    "minFloor": 5
  },
  "ogre": {
    "name": "Ogre",
    "sprite": "en_ogre",
    "hp": 28,
    "spd": 38,
    "dmg": 5,
    "coins": 35,
    "ai": "ogre",
    "size": 22,
    "minFloor": 6
  },
  "dynamiter": {
    "name": "Tick-Drone",
    "sprite": "en_dynamiter",
    "hp": 16,
    "spd": 136,
    "dmg": 2,
    "coins": 34,
    "ai": "dynamiter",
    "size": 17,
    "minFloor": 6
  },
  "minotaur": {
    "name": "Minotaur",
    "sprite": "en_minotaur",
    "hp": 34,
    "spd": 56,
    "dmg": 4,
    "coins": 50,
    "ai": "minotaur",
    "size": 22,
    "minFloor": 7
  },
  "lich": {
    "name": "Lich",
    "sprite": "en_lich",
    "hp": 39,
    "spd": 46,
    "dmg": 3,
    "coins": 75,
    "ai": "lich",
    "size": 26,
    "minFloor": 9
  },
  "voidWarlock": {
    "name": "Void Warlock",
    "sprite": "en_void_warlock",
    "hp": 22,
    "spd": 40,
    "dmg": 4,
    "coins": 45,
    "ai": "voidWarlock",
    "size": 18,
    "minFloor": 8
  },
  "dreadSkeleton": {
    "name": "Dread Skeleton",
    "sprite": "en_dread_skeleton",
    "hp": 2,
    "spd": 122,
    "dmg": 2,
    "coins": 6,
    "ai": "dreadSkeleton",
    "size": 16,
    "minFloor": 99
  },
  "crossbowman": {
    "name": "Grave Arbalist",
    "sprite": "en_arbalist",
    "hp": 10,
    "spd": 42,
    "dmg": 2,
    "coins": 19,
    "ai": "arbalist",
    "size": 17,
    "minFloor": 2
  },
  "spitter": {
    "name": "Plague Crawler",
    "sprite": "en_spitter",
    "hp": 13,
    "spd": 40,
    "dmg": 1,
    "coins": 22,
    "ai": "spitter",
    "size": 18,
    "minFloor": 3
  },
  "wraith": {
    "name": "Ash Wraith",
    "sprite": "en_wraith",
    "hp": 15,
    "spd": 96,
    "dmg": 2,
    "coins": 29,
    "ai": "wraith",
    "size": 18,
    "minFloor": 4
  },
  "cultist": {
    "name": "Cinder Acolyte",
    "sprite": "en_cultist",
    "hp": 19,
    "spd": 35,
    "dmg": 3,
    "coins": 38,
    "ai": "cultist",
    "size": 18,
    "minFloor": 6
  }
};

// Encounter-only variants use the game's Grave Arbalist (crossbowman) definition.
Object.assign(ENEMY_TYPES, {
  gravelord: { name: 'THE GRAVELORD', sprite: 'en_gravelord0', hp: Math.round(ENEMY_TYPES.lich.hp * 15),
    spd: 15, dmg: 4, size: 64, knockResist: 0.9, coins: 0, ai: 'gravelord', minFloor: 99, specialOnly: true, isGravelord: true },
  glArbalist: { name: 'Gravelord Arbalist', sprite: 'en_gl_arbalist', hp: Math.round(ENEMY_TYPES.crossbowman.hp * 2),
    spd: Math.round(ENEMY_TYPES.crossbowman.spd * 1.5), dmg: ENEMY_TYPES.crossbowman.dmg, size: ENEMY_TYPES.crossbowman.size,
    coins: 0, ai: 'glArbalist', minFloor: 99, specialOnly: true },
  glSludge: { name: 'Gravelord Sludge', sprite: 'en_gl_sludge', hp: Math.round(ENEMY_TYPES.sludge.hp * 2),
    spd: Math.round(ENEMY_TYPES.sludge.spd * 1.5), dmg: ENEMY_TYPES.sludge.dmg, size: ENEMY_TYPES.sludge.size,
    coins: 0, ai: 'glSludge', minFloor: 99, specialOnly: true },
  glTickDrone: { name: 'Gravelord Tick-Drone', sprite: 'en_gl_tickdrone0', hp: Math.round(ENEMY_TYPES.dynamiter.hp * 2),
    spd: 170, dmg: ENEMY_TYPES.dynamiter.dmg, size: ENEMY_TYPES.dynamiter.size,
    coins: 0, ai: 'glTickDrone', minFloor: 99, specialOnly: true }
});

export function hasCollectedSnail(game) {
  return Boolean(game?.snailFound && !game.snailConsumed);
}

export function consumeSnailForShrine(game) {
  if (!hasCollectedSnail(game)) return false;
  // Retain the historical found flag so revisiting a floor never creates another Snail.
  game.snailConsumed = true;
  return true;
}

export function itemLevel(player, id) {
  if (!id) return 1;
  const lvl = player?.itemLevels?.[id] || 1;
  return Math.max(1, Math.min(player?.godforsaken && id==='katana' ? KATANA_CAP : MAX_ITEM_LEVEL, lvl));
}

export function getWeaponStats(player, weaponId) {
  const base = WEAPONS[weaponId] || WEAPONS.sword;
  const lvl = itemLevel(player, base.id);
  const w = { ...base, level: lvl };

  switch (base.id) {
    case 'sword':
      if (lvl >= 2) w.cooldown *= 0.90;
      if (lvl >= 3) w.range += 6;
      if (lvl >= 4) { w.dmg += 1; w.arc += 0.3; }
      if (lvl >= 5) { w.crit = (w.crit || 0.08) + 0.12; w.moveBonus = 1.1; }
      if (lvl >= 6) { w.dmg += 1; w.cooldown *= 0.90; }
      break;
    case 'katana':
      if (lvl >= 2) w.cooldown *= 0.90;
      if (lvl >= 3) w.moveBonus = 1.08;
      if (lvl >= 4) { w.crit += 0.10; w.dashStep += 4; }
      if (lvl >= 5) { w.dmg += 1; w.cooldown *= 0.90; }
      if (lvl >= 6) { w.moveBonus = 1.14; w.dmg += 0.5; }
      break;
    case 'flame':
      if (lvl >= 2) w.heatPerSwing = Math.max(10, w.heatPerSwing - 4);
      if (lvl >= 3) { w.lampBonus = 20; w.dmg += 0.5; }
      if (lvl >= 4) { w.heatPerSwing = Math.max(10, w.heatPerSwing - 4); w.novaBonus = 3; }
      if (lvl >= 5) { w.dashSpeedBonus = 1.12; w.dmg += 1; }
      if (lvl >= 6) { w.lampBonus = 35; w.novaBonus = 5; }
      break;
    case 'icehammer':
      if (lvl >= 2) { w.freeze += 2; w.freezeRange += 10; }
      if (lvl >= 3) { w.iceRadius = 30; w.iceDuration += 6; }
      if (lvl >= 4) { w.dmg += 1.5; w.knock += 35; }
      if (lvl >= 5) { w.freeze += 3; w.cooldown *= 0.86; }
      if (lvl >= 6) { w.dmg += 1.5; w.iceRadius = 48; }
      break;
    case 'mudmud':
      if (lvl >= 2) { w.dmg += 1; w.mudSlow += 2; }
      if (lvl >= 3) w.mudSlowFactor = 0.45;
      if (lvl >= 4) { w.dmg += 1.5; w.knock += 35; }
      if (lvl >= 5) { w.mudSlow = 14; w.mudSlowFactor = 0.35; w.moveBonus = 1.08; }
      if (lvl >= 6) w.cooldown *= 0.82;
      break;
    case 'vampire':
      if (lvl >= 2) w.moveBonus = 1.06;
      if (lvl >= 3) { w.dmg += 1; w.crit = (w.crit || 0.08) + 0.08; }
      if (lvl >= 4) w.lifesteal = 2;
      if (lvl >= 5) { w.dashCdMult = 0.85; w.moveBonus = 1.12; }
      if (lvl >= 6) { w.dmg += 1; w.crit = (w.crit || 0.08) + 0.07; }
      break;
    case 'ghostraffe':
      if (lvl >= 2) { w.range += 16; w.dmg += 0.5; w.cudDmg += 1.5; }
      if (lvl >= 3) { w.cooldown *= 0.88; w.dmg += 1.0; w.cudDmg += 1.5; }
      if (lvl >= 4) { w.maxCud = 2; w.tipRadius = 20; w.dmg += 0.5; w.crit = (w.crit || 0.08) + 0.10; w.cudDmg += 1.5; }
      if (lvl >= 5) { w.range += 20; w.dmg += 0.5; w.dashSpeedBonus = 1.12; w.cudDmg += 1.5; }
      if (lvl >= 6) { w.dmg += 1.0; w.cooldown *= 0.90; w.maxCud = 3; w.swallowWhole = true; w.cudDmg += 2.0; }
      break;
    case 'crossbow':
      if (lvl >= 2) w.cooldown *= 0.88;
      if (lvl >= 3) w.dmg += 0.5;
      if (lvl >= 4) { w.shots = 4; w.spread = 0.14; }
      if (lvl >= 5) w.pierce += 1;
      if (lvl >= 6) { w.dmg += 1; w.cooldown *= 0.88; }
      break;
    case 'grass':
      if (lvl >= 2) { w.range += 26; w.vineSpeed += 60; w.cooldown *= 0.96; w.strikeOdds = [0.40, 0.44, 0.16, 0, 0]; }
      if (lvl >= 3) { w.range += 28; w.vineSpeed += 64; w.cooldown *= 0.96; w.strikeOdds = [0.24, 0.46, 0.23, 0.07, 0]; }
      if (lvl >= 4) { w.range += 28; w.vineSpeed += 64;                    w.strikeOdds = [0.12, 0.42, 0.30, 0.16, 0]; }
      if (lvl >= 5) { w.range += 30; w.vineSpeed += 70; w.cooldown *= 0.95; w.strikeOdds = [0, 0.36, 0.38, 0.19, 0.07]; }
      if (lvl >= 6) { w.range += 30; w.vineSpeed += 75; w.dmg += 1;         w.strikeOdds = [0, 0.22, 0.38, 0.26, 0.14]; }
      break;
    case 'bow':
      if (lvl >= 2) w.cooldown *= 0.90;
      if (lvl >= 3) w.bounces = 2;
      if (lvl >= 4) w.moveBonus = 1.1;
      if (lvl >= 5) { w.pierce += 1; w.dmg += 1; }
      if (lvl >= 6) { w.dmg += 1; w.cooldown *= 0.90; }
      break;
    case 'colt':
      if (lvl >= 2) w.reloadTime *= 0.80;
      if (lvl >= 3) { w.maxAmmo = 7; w.recoil *= 0.75; }
      if (lvl >= 4) { w.sparkChance = 0.55; w.dmg += 1; }
      if (lvl >= 5) { w.maxAmmo = 8; w.pierce = 2; }
      if (lvl >= 6) { w.dmg += 1.5; w.recoil *= 0.65; }
      break;
    case 'laser':
      if (lvl >= 2) w.instabilityPerShot = Math.max(10, w.instabilityPerShot - 4);
      if (lvl >= 3) w.range += 40;
      if (lvl >= 4) { w.dmg += 1.5; w.instabilityPerShot = Math.max(10, w.instabilityPerShot - 3); }
      if (lvl >= 5) { w.cooldown *= 0.85; w.crit = (w.crit || 0.08) + 0.12; }
      if (lvl >= 6) { w.dmg += 2; w.range += 35; }
      break;
  }
  const modId = player?.weaponMods?.[base.id];
  switch (modId) {
    case 'rabid': w.cooldown *= .78; w.range = Math.round((w.range || 60) * .85); break;
    case 'cruel': w.dmg += 2; w.cooldown *= 1.22; break;
    case 'greedy': w.dmg = Math.max(1.5, w.dmg - .5); w.greedyGold = 1.5; break;
    case 'long': w.range = Math.round((w.range || 60) * 1.28); if(w.speed)w.speed=Math.round(w.speed*1.25); w.knock=Math.round((w.knock||80)*.9); break;
    case 'violent': w.knock=Math.round((w.knock||80)*2.2); w.crit=(w.crit||.08)+.10; w.recoil=75; break;
    case 'hollow': w.dmg+=2.5; w.hollowDim=.82; break;
  }
  w.mod = modId || null;
  w.name = weaponDisplayName(base.id, modId);
  if (player?.godforsaken && w.id==='katana') awakenBlade(w);
  return w;
}
export function rollGrassHits(w, extraCrit = 0) {
  const odds = w.strikeOdds || [0.55, 0.35, 0.10, 0, 0];
  const roll = Math.min(0.9999, Math.random() + Math.max(0, extraCrit) * 0.45);
  let acc = 0;
  let maxHits = 1;
  for (let i = 0; i < odds.length; i++) {
    if (odds[i] > 0) maxHits = i + 1;
    acc += odds[i];
    if (roll < acc) return i + 1;
  }
  return maxHits;
}

export function activeWeapon(player) {
  const id = player?.weapons?.[player.activeSlot] || 'sword';
  return getWeaponStats(player, id);
}
export function helmetArmor(player) {
  let armor = 0;
  if (player?.headgear === 'helmet') {
    const lvl = itemLevel(player, 'helmet');
    armor += lvl >= 6 ? 0.30 : lvl >= 5 ? 0.25 : lvl >= 3 ? 0.18 : 0.10;
  }
  if (player?.buff?.id === 'armor') armor += 0.30;
  return Math.min(0.65, armor);
}

export function dashCooldown(player) {
  let cd = 1.05;
  if (player?.headgear === 'hood') {
    const hl = itemLevel(player, 'hood');
    cd *= hl >= 6 ? 0.55 : hl >= 5 ? 0.65 : 0.80;
  }
  const j = jordanStats(player);
  if (j) cd *= j.cdMult;
  const w = activeWeapon(player);
  if (w.dashCdMult) cd *= w.dashCdMult;
  return Math.max(0.25, cd);
}
export function dashSpeed(player) {
  let spd = 290;
  if (player?.headgear === 'hood') {
    const hl = itemLevel(player, 'hood');
    if (hl >= 5) spd *= 1.20;
    else if (hl >= 2) spd *= 1.10;
  }
  if (player?.shoes === 'hazmat') {
    const sl = itemLevel(player, 'hazmat');
    if (sl >= 6) spd *= 1.22;
    else if (sl >= 5) spd *= 1.15;
  }
  const j = jordanStats(player);
  if (j) spd *= j.dashSpdMult;
  const w = activeWeapon(player);
  if (w.dashSpeedBonus) spd *= w.dashSpeedBonus;
  return spd;
}
export function playerLuck(player) {
  let luck = 0;
  if (player?.headgear === 'hat') {
    const hl = itemLevel(player, 'hat');
    if (hl >= 6) luck += 0.15;
    else if (hl >= 2) luck += 0.08;
  }
  if (player?.shoes === 'nokia3310' && itemLevel(player, 'nokia3310') >= 6) luck += 0.10;
  if (player?.buff?.id === 'luck') luck += 0.25;
  return luck;
}
export function goldMultiplier(player, depth = 0) {
  let mult = 1 + (player?.hasVaultRelic ? VAULT_RELIC_PASSIVE.goldMult : 0);
  if (player?.headgear === 'clover') {
    const lvl = itemLevel(player, 'clover');
    mult += lvl >= 5 ? 0.15 : lvl >= 3 ? 0.10 : 0;
  }
  if (player?.headgear === 'hat' && itemLevel(player, 'hat') >= 3) mult += 0.15;
  if (player?.shoes === 'nokia3310') {
    const sl = itemLevel(player, 'nokia3310');
    if (sl >= 6) mult += 0.15;
    else if (sl >= 4) mult += 0.08;
  }
  if (player?.buff?.id === 'luck') mult += 0.25;
  return mult * (player?.pourId === 'black_bile' && depth >= 1 && depth <= 3 ? 2 : 1);
}
export function hasSlowImmunity(player) {
  return (player?.headgear === 'helmet' && itemLevel(player, 'helmet') >= 5) ||
         (player?.shoes === 'hazmat' && itemLevel(player, 'hazmat') >= 5);
}

export const MAX_CROWN_JEWELS = 10;
export const MAX_BONUS_DEPTH = 15;
export const CROWN_VAULT_FLOORS = {
  11: {
    name: 'THE GILDED OSSUARY', gimmick: 'mines',
    hpMult: 1.28, spdMult: 1.05, dmgBonus: 0, wardenChance: 0.50,
    pool: ['knight', 'arbalist', 'cultist', 'thief'],
    palette: { floor: '#1c1921', floorAlt: '#231f2a', wall: '#2c2633', wallTop: '#4b4052', accent: '#c99b38', fog: [13, 10, 18] }
  },
  12: {
    name: 'THE CLOCKWORK KILN', gimmick: 'vents',
    hpMult: 1.56, spdMult: 1.10, dmgBonus: 0, wardenChance: 0.55,
    pool: ['dynamiter', 'knight', 'ogre'],
    palette: { floor: '#1f1716', floorAlt: '#291e1c', wall: '#33221f', wallTop: '#57362e', accent: '#e87a2e', fog: [20, 11, 8] }
  },
  13: {
    name: 'THE WEEPING RELIQUARY', gimmick: 'blight',
    hpMult: 1.84, spdMult: 1.15, dmgBonus: 1, wardenChance: 0.62,
    pool: ['vampire', 'voidWarlock', 'wraith', 'skeleton'],
    palette: { floor: '#131b19', floorAlt: '#192421', wall: '#1f2e29', wallTop: '#354f45', accent: '#6be08e', fog: [8, 18, 14] }
  },
  14: {
    name: 'THE SHATTERED ARMORY', gimmick: 'colosseum',
    hpMult: 2.12, spdMult: 1.20, dmgBonus: 1, wardenChance: 0.70,
    pool: ['minotaur', 'bear', 'lich', 'voidWarlock'],
    palette: { floor: '#1f1419', floorAlt: '#291a21', wall: '#331d26', wallTop: '#59303f', accent: '#d93654', fog: [20, 8, 13] }
  },
  15: {
    name: 'THE SOVEREIGN ABYSS', gimmick: 'sovereign',
    hpMult: 2.40, spdMult: 1.25, dmgBonus: 1, wardenChance: 0.75,
    pool: ['lich', 'knight', 'voidWarlock', 'minotaur', 'vampire'],
    palette: { floor: '#121021', floorAlt: '#18152e', wall: '#201a3b', wallTop: '#3b2e66', accent: '#ffd24d', fog: [9, 6, 20] }
  }
};

export function isWearingLegendaryCrown(player) {
  return (player?.crownLevel || 0) >= MAX_ITEM_LEVEL;
}

export function canSpawnCrownJewel(game) {
  const uncollected = (game?.curFloor?.pickups || []).filter(p => p.kind === 'crownJewel').length;
  return Boolean(game?.player && (game.player.crownJewels || 0) + uncollected < MAX_CROWN_JEWELS);
}

const JORDAN_STATS = Object.freeze([{"moveMult": 1.08, "dashMult": 1.65, "cdMult": 0.9, "dashSpdMult": 1, "dmg": 4, "breaksShield": false, "crit": 0}, {"moveMult": 1.08, "dashMult": 1.85, "cdMult": 0.82, "dashSpdMult": 1, "dmg": 5, "breaksShield": false, "crit": 0}, {"moveMult": 1.1, "dashMult": 2, "cdMult": 0.78, "dashSpdMult": 1.12, "dmg": 6, "breaksShield": false, "crit": 0}, {"moveMult": 1.14, "dashMult": 2, "cdMult": 0.72, "dashSpdMult": 1.12, "dmg": 7, "breaksShield": true, "crit": 0}, {"moveMult": 1.16, "dashMult": 2.2, "cdMult": 0.64, "dashSpdMult": 1.2, "dmg": 8, "breaksShield": true, "crit": 0}, {"moveMult": 1.2, "dashMult": 2.4, "cdMult": 0.56, "dashSpdMult": 1.28, "dmg": 10, "breaksShield": true, "crit": 0.15}].map(Object.freeze));
export function jordanStats(player) {
  return player?.shoes === 'jordans' ? JORDAN_STATS[itemLevel(player, 'jordans') - 1] : null;
}

const ROLLER_STATS = Object.freeze([{"moveMult": 1.65, "grip": 5.8, "decay": 0.89, "shieldSpeed": 135, "bounceKeep": 0.78, "grace": 0, "iceGrip": false, "bounceBoost": 0}, {"moveMult": 1.65, "grip": 8.5, "decay": 0.85, "shieldSpeed": 130, "bounceKeep": 0.84, "grace": 0, "iceGrip": false, "bounceBoost": 0}, {"moveMult": 1.85, "grip": 8.5, "decay": 0.85, "shieldSpeed": 122, "bounceKeep": 0.86, "grace": 0, "iceGrip": false, "bounceBoost": 0}, {"moveMult": 1.85, "grip": 8.5, "decay": 0.85, "shieldSpeed": 118, "bounceKeep": 0.9, "grace": 0.25, "iceGrip": false, "bounceBoost": 0}, {"moveMult": 2, "grip": 8.5, "decay": 0.85, "shieldSpeed": 110, "bounceKeep": 0.92, "grace": 0.25, "iceGrip": true, "bounceBoost": 0}, {"moveMult": 2.2, "grip": 8.5, "decay": 0.85, "shieldSpeed": 102, "bounceKeep": 0.96, "grace": 0.4, "iceGrip": true, "bounceBoost": 0.15}].map(Object.freeze));
export function rollerStats(player) {
  return player?.shoes === 'rollers' ? ROLLER_STATS[itemLevel(player, 'rollers') - 1] : null;
}

export function isRollerProtected(player) {
  const r = rollerStats(player);
  if (!r) return false;
  if ((player.rollerGrace || 0) > 0) return true;
  const vx = player.vx || 0, vy = player.vy || 0;
  return vx * vx + vy * vy >= r.shieldSpeed * r.shieldSpeed;
}

const SAHUR_STATS = Object.freeze([{"cd": 11, "maxTungs": 1, "hp": 10, "spd": 85, "life": 12, "crateCd": 2.3, "swingsBat": false}, {"cd": 9, "maxTungs": 1, "hp": 14, "spd": 98, "life": 13, "crateCd": 2.1, "swingsBat": false}, {"cd": 7.2, "maxTungs": 2, "hp": 19, "spd": 112, "life": 14, "crateCd": 2, "swingsBat": false}, {"cd": 5.6, "maxTungs": 2, "hp": 26, "spd": 126, "life": 15, "crateCd": 1.7, "swingsBat": false}, {"cd": 4.2, "maxTungs": 3, "hp": 34, "spd": 142, "life": 16, "crateCd": 1.6, "swingsBat": false}, {"cd": 2.8, "maxTungs": 4, "hp": 45, "spd": 162, "life": 18, "crateCd": 1.5, "swingsBat": true}].map(Object.freeze));
export function sahurStats(player) { return SAHUR_STATS[itemLevel(player, 'mudmud') - 1]; }

export function canGhostYoink(player, item) {
  switch(item?.kind) {
    case 'coin': case 'gem': case 'diamond': case 'vial': return true;
    case 'heart': return !player.ultra && player.hp < player.maxHp;
    default: return false;
  }
}

export function invaderArchetype(weaponId) {
  switch (weaponId) {
    case 'ghostraffe': case 'grass': return 'poker';
    case 'bow': case 'crossbow': case 'colt': case 'laser': return 'ranged';
    default: return 'melee';
  }
}

export function resonanceChance(player) {
  return 0.11 + playerLuck(player) * 0.24;
}

export function weaponDropWeights(depth, luck = 0) {
  const s = Math.max(0, Math.min(0.9, luck * 1.1 + Math.max(0, depth - 1) * 0.04));
  const mult = { common: 1.0 - 0.35 * s, uncommon: 1.0 + 0.15 * s, rare: 1.0 + 0.90 * s };
  const entries = [];
  let total = 0;
  for (const w of Object.values(WEAPONS)) {
    if ((w.minFloor || 1) > depth) continue;
    const tier = w.lootTier || 'uncommon';
    const weight = (w.lootWeight || 8) * (mult[tier] ?? 1);
    entries.push({ id: w.id, tier, weight });
    total += weight;
  }
  return { entries, total };
}

export function pickWeightedWeapon(depth, luck = 0, roll = Math.random()) {
  const { entries, total } = weaponDropWeights(depth, luck);
  if (!entries.length) return 'sword';
  let target = Math.max(0, Math.min(0.999999, roll)) * total;
  for (const entry of entries) {
    target -= entry.weight;
    if (target <= 0) return entry.id;
  }
  return entries[entries.length - 1].id;
}

export const CLOVER_SAVE_BY_LEVEL = [0, 0.10, 0.16, 0.22, 0.28, 0.34, 0.40];
export function gambleSaveChance(player) {
  if (!player || player.headgear !== 'clover') return 0;
  const lvl = Math.max(1, Math.min(MAX_ITEM_LEVEL, player.itemLevels?.clover || 1));
  const base = CLOVER_SAVE_BY_LEVEL[lvl] || 0.10;
  return Math.min(0.50, base + playerLuck(player) * 0.16);
}
export function rollGambleSafe(player, roll = Math.random()) {
  if (!player || player.headgear !== 'clover') {
    if (player) player.gambleSafe = false;
    return false;
  }
  player.gambleSafe = roll < gambleSaveChance(player);
  return player.gambleSafe;
}
export function cloverCritBonus(player) {
  return player?.headgear === 'clover' && itemLevel(player, 'clover') >= 4 ? 0.08 : 0;
}

export const WEAPON_MODS = {
  rabid: { id:'rabid', label:'RABID', color:'#ff5964', desc:'-22% cooldown, -15% reach.' },
  cruel: { id:'cruel', label:'CRUEL', color:'#ff8a3d', desc:'+2.0 damage, +22% slower swing.' },
  greedy: { id:'greedy', label:'GREEDY', color:'#ffd452', desc:'+50% kill gold, -0.5 damage.' },
  long: { id:'long', label:'LONG', color:'#6be5ff', desc:'+28% reach/speed, -10% knockback.' },
  violent: { id:'violent', label:'VIOLENT', color:'#ff4275', desc:'2.2x knockback & +10% crit, kicks you back.' },
  hollow: { id:'hollow', label:'HOLLOW', color:'#c86bff', desc:'+2.5 damage, -18% lamp radius while held.' }
};
export const PREFIX_CHANCE_BY_TIER = { common:.24, uncommon:.14, rare:.07 };
export function rollWeaponMod(weaponId, luck=0, bonusMult=1, roll=Math.random()) {
  const w=WEAPONS[weaponId];if(!w)return null;
  const chance=Math.min(.65,((PREFIX_CHANCE_BY_TIER[w.lootTier||'uncommon']??.14)+luck*.12)*bonusMult);
  if(roll>=chance)return null;
  const keys=Object.keys(WEAPON_MODS);return keys[Math.floor(Math.random()*keys.length)];
}
export function weaponDisplayName(weaponId, modId=null) {
  const base=WEAPONS[weaponId]?.name||weaponId.toUpperCase();
  return WEAPON_MODS[modId] ? WEAPON_MODS[modId].label+' '+base : base;
}
export const HOUSE_POUR_SPRITES = ['item_pour_tankard', 'item_pour_bottle', 'item_pour_chalice', 'item_pour_dram'];
export const HOUSE_POURS = [
  {id:'rotgut',name:'ROTGUT',line:'Tastes like rust. Swapped your sword for something meaner.'},
  {id:'hair_dog',name:'HAIR OF THE DOG',line:'Too hammered to die once. 1-hit hangover shield, but controls are inverted until it breaks.'},
  {id:'worm',name:'BOTTOM WORM',line:"Chewed it. Coughed up someone else's gear."},
  {id:'blood_debt',name:'BLOOD DEBT',line:'+250g now. Floor -1 has 2 extra wardens & a bonus chest.'},
  {id:'rage',name:'FERMENTED RAGE',line:'Floor -1: +2 Attack & 2.2x knockback. Swing wide.'},
  {id:'black_bile',name:'BLACK BILE',line:'Dimmer lamp on Floor -1. 2x gold on Floors -1 to -3.'},
  {id:'barrel_rot',name:'BARREL ROT',line:'Your next 4 smashed barrels burst with double loot.'},
  {id:'dead_measure',name:'DEAD MEASURE',line:'The glass cracked. Your starting steel drank a Twisted Prefix.'}
];
