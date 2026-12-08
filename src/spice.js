const KEY='cask_catacomb_last_death_v1';
function readTabs(){try{if(typeof localStorage!=='undefined')return JSON.parse(localStorage.getItem(KEY))||{};}catch{}return {};}
export function loadUnpaidTab(mode){const tab=readTabs()[mode];return tab&&Number.isInteger(tab.depth)&&tab.depth>=1&&tab.depth<=10&&Number.isFinite(tab.coins)&&tab.coins>=0?tab:null;}
export function saveUnpaidTab(mode,data){try{if(typeof localStorage!=='undefined')localStorage.setItem(KEY,JSON.stringify({...readTabs(),[mode]:data}));}catch{}}
export function clearUnpaidTab(mode){try{const tabs=readTabs();delete tabs[mode];if(typeof localStorage!=='undefined')localStorage.setItem(KEY,JSON.stringify(tabs));}catch{}}
