// Each form adds to the one before it. The final form restores the original
// Godforsaken attack, including the close sweep and every-third-cut storm.
const training = [
  ['燕', 'Swallow · Faster flight', {speed:340}],
  ['一寸', 'One Inch · +0.5 damage', {dmg:5}],
  ['遠山', 'Distant Peaks · Longer reach', {range:184}],
  ['居合', 'Quick Draw · Shorter recovery', {cooldown:.31}],
  ['針穴', 'Needle Eye · +5% critical chance', {crit:.20}],
  ['貫通', 'Thread the Needle · Pierce a second foe', {pierce:2}],
  ['白刃', 'Naked Steel · +0.5 damage', {dmg:5.5}],
  ['流星', 'Meteor · Faster flight', {speed:390}],
  ['霞', 'Mist · Longer reach', {range:210}],
  ['抜刀', 'Unsheathed · Shorter recovery', {cooldown:.28}],
  ['断鉄', 'Iron Cutter · +1 damage', {dmg:6.5}],
  ['鷹の目', 'Hawk Eye · +5% critical chance', {crit:.25}],
  ['雷光', 'Lightning · Faster flight', {speed:440}],
  ['鎧砕き', 'Armor Splitter · Break knight guards', {breaksShield:true}],
  ['鋭牙', 'Sharp Fang · +1 damage', {dmg:7.5}],
  ['千里', 'Far Horizon · Longer reach', {range:240}],
  ['残心', 'Steady Mind · Shorter recovery', {cooldown:.25}],
  ['一文字', 'Straight Line · Pierce a third foe', {pierce:3}],
  ['紅月', 'Red Moon · +1 damage', {dmg:8.5}],
  ['疾風', 'Gale · Faster flight', {speed:490}],
  ['天眼', 'Heavenly Eye · +10% critical chance', {crit:.35}],
  ['神速', 'Divine Speed · Shorter recovery', {cooldown:.21}],
  ['月蝕', 'Eclipse · +1.5 damage', {dmg:10}],
  ['百花繚乱', 'Ten Thousand Blossoms · Triple waves, full sweep and a storm every third cut']
];
export const FORMS=training.map(([name,text])=>[name,text]);
export const KATANA_CAP=6+FORMS.length;

// Build the progression once, outside continuous-fire and HUD updates.
const stages=[{
  type:'ranged', projectile:'moonBlade', sound:'katana', speed:290, range:154,
  pierce:1, bounces:0, dmg:4.5, crit:.15, cooldown:.35, dashStep:0, arc:0
}];
for (const [, ,upgrade] of training.slice(0,-1)) stages.push({...stages.at(-1),...upgrade});

export function awakenBlade(w) {
  w.name='妖刀・神無月';
  if(w.level<KATANA_CAP) {
    Object.assign(w,stages[Math.max(0,w.level-6)]);
    w.color='#ff91b6';
    return;
  }
  Object.assign(w,{
    color:'#ffe784', dmg:19.5, range:76, arc:Math.PI*2, moonWaves:3,
    breaksShield:true, knock:190, cooldown:w.cooldown*.76, moveBonus:1.30,
    burn:1.8, frostWaves:true, crit:1, blossomStorm:true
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
