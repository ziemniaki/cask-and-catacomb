export const wardenSpriteSize = size => Math.round(size * 18 / 16);

export function paintWardenDetails(enemyType, buffTrim, px) {
  if (enemyType === 'zombie') {
    // Iron cleaver / spike lodged into the zombie's head + ragged shoulder bone
    px('#121018', 11, 0, 4, 4);
    px('#b8c4d4', 12, 1, 2, 2);
    px('#9e2432', 11, 3, 2, 1);
    px(buffTrim, 4, 9, 2, 1);
  } else if (enemyType === 'knight' || enemyType === 'crossbowman') {
    // Horned gothic helm spikes + buff-colored plume/shoulder trim
    px('#100c14', 3, 1, 2, 3); px('#d6dce6', 3, 1, 1, 2);
    px('#100c14', 13, 1, 2, 3); px('#d6dce6', 14, 1, 1, 2);
    px(buffTrim, 7, 0, 4, 2);
    px(buffTrim, 2, 8, 2, 2); px(buffTrim, 14, 8, 2, 2);
  } else if (enemyType === 'ogre') {
    // Prominent white tusks + spiked iron pauldron
    px('#f5ebd6', 5, 6, 1, 2); px('#f5ebd6', 12, 6, 1, 2);
    px('#121018', 0, 7, 3, 4); px('#8b96a6', 1, 7, 2, 2); px(buffTrim, 1, 9, 2, 1);
  } else if (enemyType === 'minotaur') {
    // Longer blood-tipped horns + bright brass nose ring
    px('#f5ebd6', 0, 0, 2, 2); px('#d9263e', 0, 0, 1, 1);
    px('#f5ebd6', 16, 0, 2, 2); px('#d9263e', 17, 0, 1, 1);
    px('#ffd84d', 8, 7, 2, 2);
  } else if (enemyType === 'wolf' || enemyType === 'bear') {
    // Pale fangs + spiked iron collar with buff gem
    px('#f5f7fa', 6, 7, 1, 2); px('#f5f7fa', 11, 7, 1, 2);
    px('#1c1824', 5, 9, 8, 2); px(buffTrim, 8, 9, 2, 2);
  } else if (enemyType === 'bat') {
    // Sharp crimson-tipped bat wings
    px(buffTrim, 0, 3, 2, 2); px(buffTrim, 16, 3, 2, 2);
  } else if (enemyType === 'sludge' || enemyType === 'spitter') {
    // Toxic dorsal spines & glowing poison bubbles
    px('#b8ff6b', 6, 1, 1, 2); px('#b8ff6b', 11, 1, 1, 2);
    px(buffTrim, 4, 8, 2, 2); px(buffTrim, 12, 9, 2, 2);
  } else if (enemyType === 'mummy') {
    // Tarnished gold funerary collar & tattered aura wrap
    px('#d9a841', 5, 8, 8, 2); px(buffTrim, 8, 8, 2, 2);
  } else if (enemyType === 'thief' || enemyType === 'dynamiter') {
    // Buff-colored bandana/goggle trim & dagger/fuse glint
    px(buffTrim, 4, 6, 10, 1);
    px('#ffe866', 15, 7, 2, 2);
  } else if (enemyType === 'vampire' || enemyType === 'warlock' || enemyType === 'voidWarlock' || enemyType === 'cultist') {
    // High gothic collar peaks & occult buff rune on chest
    px('#100a14', 2, 5, 2, 4); px(buffTrim, 3, 6, 1, 3);
    px('#100a14', 14, 5, 2, 4); px(buffTrim, 14, 6, 1, 3);
    px(buffTrim, 8, 10, 2, 2);
  } else if (enemyType === 'lich') {
    // Extra jagged frost-iron crown prongs
    px('#4ef5ff', 3, 0, 1, 2); px('#4ef5ff', 13, 0, 1, 2);
    px(buffTrim, 8, 11, 2, 2);
  }
}
