// The killing attack takes precedence over the creature's contact attack.
const contact = {
  ent:'Splintered', unicorn:'Impaled',
  goldrat: 'Outwitted',
  invader: 'Vanquished',
  thief: 'Ambushed', bat: 'Bitten', zombie: 'Clawed', skeleton: 'Battered',
  sludge: 'Engulfed', wolf: 'Savaged', mummy: 'Cursed', knight: 'Struck down',
  bear: 'Mauled', vampire: 'Drained', warlock: 'Struck down', ogre: 'Clubbed',
  dynamiter: 'Run down', minotaur: 'Gored', lich: 'Withered', voidWarlock: 'Struck down',
  dreadSkeleton: 'Mangled', crossbowman: 'Battered', spitter: 'Mauled', wraith: 'Consumed',
  cultist: 'Struck down', gravelord: 'Entombed', glArbalist: 'Battered',
  glSludge: 'Engulfed', glTickDrone: 'Run down'
};

const attacks = {
  invaderShot: 'Felled', invaderSlash: 'Cut down',
  vaultDart:'Impaled', vaultSpikes:'Impaled', sunDart:'Skewered', bolt: 'Pinned', bone: 'Pelted', skull: 'Frozen', homing: 'Hexed',
  voidOrb: 'Consumed', venom: 'Envenomed', acid: 'Dissolved', poison: 'Poisoned',
  hex: 'Hexed', grapple: 'Crushed', smash: 'Flattened', mine: 'Blasted'
};

const hazards = {
  royalMine: 'Blasted by Royal Mine',
  emberVent: 'Scorched by Ember Vent',
  blight: 'Lost to vault blight',
  cursedGround: 'Cursed by the Gravelord',
  gravelordBeam: 'Envenomed by the Gravelord',
  flameOverheat: 'Burned by Flame Sword',
  laserBackfire: 'Stray Laser backfired'
};

export function runFate(victory, source, viaRoyalPortal) {
  if (victory) return viaRoyalPortal ? 'Returned via Royal Portal' : 'Returned the Reliquary';
  if (typeof source === 'string') return hazards[source] || 'Slain by ' + source;
  if (hazards[source?.kind]) return hazards[source.kind];
  const name = source?.ownerName || source?.name;
  if (!name) return 'Lost to the catacomb';
  const verb = attacks[source.kind] || contact[source.type] || 'Slain';
  return verb + ' by ' + (name === 'THE GRAVELORD' ? 'the Gravelord' : name);
}
