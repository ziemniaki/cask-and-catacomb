// Extra levels are local to the vow. Ordinary equipment still stops at Legendary.
export const FORMS = [
  ['月牙', 'Moon Fang · Each cut launches a piercing crescent.'],
  ['大蛇', 'Great Serpent · Double reach and a sweeping half-circle.'],
  ['三日月', 'Triple Moon · Three waves per swing.'],
  ['鎧砕き', 'Armor Splitter · Break guards and double knockback.'],
  ['疾風', 'Gale · Faster cuts and 30% more running speed.'],
  ['紅蓮', 'Crimson Lotus · Set enemies ablaze.'],
  ['雪女', 'Snow Maiden · Waves slow foes and ricochet.'],
  ['八方斬り', 'Eight Directions · Strike in a full circle.'],
  ['天眼', 'Heavenly Eye · Every melee strike is critical.'],
  ['百花繚乱', 'Ten Thousand Blossoms · Every third cut unleashes a storm.']
];
export const KATANA_CAP=6+FORMS.length;

export function awakenBlade(w) {
  const rank=w.level-6;
  w.name='妖刀・神無月';
  w.color=rank===10?'#ffe784':'#ff91b6';
  w.dmg+=rank*1.5;
  if (rank>=1) w.moonWaves=rank>=3?3:1;
  if (rank>=2) { w.range*=2; w.arc=Math.PI; }
  if (rank>=4) { w.breaksShield=true; w.knock*=2; }
  if (rank>=5) { w.cooldown*=.76; w.moveBonus=1.30; }
  if (rank>=6) w.burn=1.8;
  if (rank>=7) w.frostWaves=true;
  if (rank>=8) w.arc=Math.PI*2;
  if (rank>=9) w.crit=1;
  if (rank>=10) w.blossomStorm=true;
}

export function bindBlade(game) {
  const p=game.player;
  p.godforsaken=true;
  p.weapons[0]='katana';
  p.weapons[1]=null;
  p.itemLevels.katana=6;
  p.weaponUses={};
  delete p.weaponMods.katana;
  for (const body of [p,game.player2]) {
    if (!body) continue;
    body.activeSlot=0;
    body.heat=body.instability=body.ghostCud=body.reloadTimer=body.atkCd=0;
    body.blossomCuts=0;
  }
  const f=game.curFloor;
  for(const item of f.pickups) if(item.kind==='weapon') {
    item.weaponId='katana';
    item.mod=null;
  }
  const offer=f.merchant?.offer;
  if(offer?.kind==='weapon') Object.assign(offer,{id:'katana',name:'妖刀・神無月'});
  for(const list of [game.projectiles,game.slashes,game.tungs,game.vines,game.beams]) list.length=0;
}

const prompts={
  up:'上る',down:'下りる',barkeep:'酒場の主人',housePour:'一献',cat:'猫をなでる',
  merchant:'吸血鬼の商人',scholar:'記録官',pocketEnter:'異界へ',pocketExit:'帰還',
  crownStairs:'王の階段',royalPortal:'帰還',whiteboard:'記録',pickup:'拾う',
  vaultChest:'宝箱',vaultGate:'真鍮の門',sunlitShrine:'日輪の祠',gravelordShrine:'墓王の祭壇'
};
export function japanesePrompt(interaction) {
  const jp=prompts[interaction.type];
  return jp ? jp+' · '+interaction.label : interaction.label;
}
