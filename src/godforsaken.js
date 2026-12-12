// Each form names one highlight. Core melee stats grow on every upgrade.
export const FORMS = [
  ['燕', 'Swallow · Faster cuts'],
  ['一寸', 'One Inch · Deeper cuts'],
  ['遠山', 'Distant Peaks · Longer reach'],
  ['居合', 'Quick Draw · Shorter recovery'],
  ['針穴', 'Needle Eye · More critical hits'],
  ['貫通', 'Thread the Needle · Waves pierce two foes'],
  ['白刃', 'Naked Steel · Stronger knockback'],
  ['流星', 'Meteor · Waves every other cut'],
  ['霞', 'Mist · Wider sweep'],
  ['抜刀', 'Unsheathed · Twin waves'],
  ['断鉄', 'Iron Cutter · Deeper cuts'],
  ['花吹雪', 'Petal Storm · Every third landed cut'],
  ['雷光', 'Lightning · Faster cuts'],
  ['鎧砕き', 'Armor Splitter · Break knight guards'],
  ['鋭牙', 'Sharp Fang · Burning steel'],
  ['千里', 'Far Horizon · Triple waves'],
  ['残心', 'Steady Mind · Shorter recovery'],
  ['一文字', 'Straight Line · Waves pierce three foes'],
  ['紅月', 'Red Moon · Frost waves'],
  ['疾風', 'Gale · Faster footwork'],
  ['天眼', 'Heavenly Eye · Ricocheting waves'],
  ['神速', 'Divine Speed · Faster cuts'],
  ['月蝕', 'Eclipse · Eleven-blade storm'],
  ['百花繚乱', 'Ten Thousand Blossoms · Full circle, twelve blades']
];
export const KATANA_CAP=6+FORMS.length;

// Start from the regular Legendary katana, including its dash step and parry.
export function awakenBlade(w) {
  const level=w.level;
  const t=Math.max(0,level-6)/(KATANA_CAP-6);
  Object.assign(w,{
    name:'妖刀・神無月', color:level>=25?'#ffe784':'#ff91b6',
    dmg:w.dmg+15*t, range:w.range+38*t, arc:w.arc+(2*Math.PI-w.arc)*t,
    cooldown:w.cooldown*(1-.24*t), moveBonus:w.moveBonus+.16*t,
    knock:w.knock+95*t, crit:w.crit+(1-w.crit)*t,
    breaksShield:level>=20, burn:level>=21 ? (level-20)*.18 : 0,
    moonWaves:level>=22?3:level>=16?2:1, waveInterval:level>=14?2:3,
    wavePierce:level>=24?3:level>=12?2:1, wavePower:.30+.15*t,
    frostWaves:level>=25, waveBounce:level>=27,
    stormBlades:level<18?0:4+Math.floor((level-18)*2/3)
  });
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
    body.blossomCuts=body.waveCuts=0;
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
