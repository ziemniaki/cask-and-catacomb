import { defaultKeys, menuKey } from './preferences.js?v=87';
import { getHighScore, updateHighScore, getRunAchievementPoints, loadSavedAchievements } from './achievements.js?v=37';
import { SFX } from './audio.js?v=34';
const COLORS={base:'#e8cc8e',silver:'#cfd9e8',gold:'#ffd84d',odd:'#7be89c'};
export function createAchievementUI(game, bindings = () => defaultKeys) {
  if(typeof document==='undefined')return {notify(){},reset(){},showEnd(){}};
  const el=id=>document.getElementById(id);
  let timer=null, active=false, generation=0, returnFocus=null;
  if (typeof ResizeObserver === 'function') {
    const hud=el('hud');
    if(hud)new ResizeObserver(entries=>{
      const h=entries[0]?.contentRect?.height || 0;
      el('ach-toast')?.style.setProperty?.('--ach-top',Math.max(52,h+6)+'px');
    }).observe(hud);
  }
  const schedule=(fn,ms)=>{timer=setTimeout(fn,ms);timer?.unref?.();};
  function notify() {
    if(active||!game.achievements?.toastQueue.length)return;
    const banner=el('ach-toast');if(!banner)return;
    const a=game.achievements.toastQueue.shift();active=true;
    el('ach-glyph').textContent={base:'•',silver:'◇',gold:'◆',odd:'✦'}[a.tier];
    el('ach-title').textContent=a.title;el('ach-points').textContent='+'+a.pts;
    banner.style.color=COLORS[a.tier];banner.style.borderLeftColor=COLORS[a.tier];banner.classList.add('show');SFX.achievement();
    const token=generation;
    schedule(()=>{if(token!==generation)return;banner.classList.remove('show');
      schedule(()=>{if(token!==generation)return;active=false;notify();},150);
    },2200);
  }
  function reset() {generation++;clearTimeout(timer);active=false;el('ach-toast')?.classList.remove('show');}
  function list(id, achievements, flavor) {
    const container=el(id);if(!container)return;
    container.textContent='';container.style.display=achievements.length?'':'none';
    for(const a of achievements){const row=document.createElement('p');row.style.color=COLORS[a.tier];row.textContent=a.title+'  +'+a.pts+' pts'+(flavor?'\n'+a.desc:'');container.appendChild?.(row);}
  }
  function showEnd() {
    const coins=game.coins||0,points=getRunAchievementPoints(game),score=coins+points;
    let previous=Math.max(game.highScore||0,getHighScore());
    const separate=game.coopRun || game.player.godforsaken;
    if (separate) {
      const key=(game.player.godforsaken?'godforsaken_':'')+(game.partyRun?'cc_best_party_':game.coopRun?'cc_best_2p_':'cc_best_solo_')+(game.player.ultra?'ultra':'normal');
      previous=0;
      try {
        previous=Number(globalThis.localStorage?.getItem(key)) || 0;
        if (score>previous) globalThis.localStorage?.setItem(key,String(score));
      } catch {}
    } else game.highScore=Math.max(previous,updateHighScore(score));
    game.finalScore=score;
    el('endScore').textContent=String(score);el('endBest').textContent=String(separate ? Math.max(previous,score) : game.highScore);
    el('endAchievements').textContent='Achievements: +'+points+' pts';
    el('newHighScore').classList.toggle('hidden',score<=previous);
    list('run-trophies',game.achievements?.unlockedList||[],true);
  }
  function close() {el('trophy-modal')?.classList.add('hidden');returnFocus?.focus?.();}
  function open(event) {
    returnFocus=event?.target;
    const saved=loadSavedAchievements().reverse();list('lifetime-trophies',saved,true);
    el('trophy-empty').style.display=saved.length?'none':'';
    el('trophy-best').textContent='All-Time High Score: '+Math.max(game.highScore||0,getHighScore());
    el('trophy-modal').classList.remove('hidden');el('trophy-close').focus?.();
  }
  el('pause-trophies')?.addEventListener('click',open);
  el('trophy-close')?.addEventListener('click',close);
  if(typeof window!=='undefined')window.addEventListener('keydown',event=>{
    if(el('trophy-modal')?.classList.contains('hidden')!==false)return;
    event.stopImmediatePropagation?.();
    const key = menuKey(bindings(), event.code);
    if (key === 'Escape' || key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) close();
    } else if (key === 'Tab') {
      event.preventDefault();
      el('trophy-close')?.focus?.();
    } else if (event.key === ' ' || event.key === 'Enter') event.preventDefault();
  },true);
  return {notify,reset,showEnd};
}
