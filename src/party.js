// One attack rule and one movement rule per round. Each pairing appears
// exactly once before the deck is reshuffled. No inventory mutations.
const attacks = [
  ['fan', 'Confetti cannons', 'Two bonus shots per attack'],
  ['rapid', 'Double time', '40% faster attack recovery'],
  ['pinball', 'Pinball', 'Triple knockback'],
  ['duet', 'Duet', '+3 damage within 72px of your partner']
];
const tricks = [
  ['dash', 'Quickstep', 'Half dash cooldown'],
  ['burst', 'Fireworks', 'Dash fires eight sparks'],
  ['rush', 'Sugar rush', '+30% speed'],
  ['magnet', 'Money dance', 'Triple pickup range']
];
export const PARTY_SECONDS = 20;
const key = 'cc_party_v1';

export function loadParty(storage) {
  try { return (storage ?? globalThis.localStorage)?.getItem(key) === 'true'; }
  catch { return false; }
}

export function setPartyEnabled(game, enabled, storage) {
  game.partyEnabled = !!enabled && game.coop;
  if (!game.partyEnabled) game.party = null;
  try { (storage ?? globalThis.localStorage)?.setItem(key,String(game.partyEnabled)); } catch {}
}

export function tickParty(game, dt, random = Math.random) {
  if (!game.coop || !game.partyEnabled || game.paused || game.mode !== 'play') return false;
  const round = game.party ??= { deck:[], remaining:0 };
  round.remaining -= dt;
  if (round.remaining > 0) return false;
  const deck = round.deck;
  if (!deck.length) {
    for (let i=0; i<attacks.length*tricks.length; i++) deck.push(i);
    for (let i=deck.length-1; i>0; i--) {
      const j = Math.floor(random()*(i+1));
      [deck[i],deck[j]]=[deck[j],deck[i]];
    }
    if (deck.at(-1)===round.card) deck.unshift(deck.pop());
  }
  round.card=deck.pop();
  const [attack,name,attackHint]=attacks[Math.floor(round.card/tricks.length)];
  const [trick,title,trickHint]=tricks[round.card%tricks.length];
  Object.assign(round,{attack,trick,name:name+' + '+title,hint:attackHint+' · '+trickHint,
    remaining:PARTY_SECONDS, displayed:0});
  game.partyRun=true;
  return true;
}
