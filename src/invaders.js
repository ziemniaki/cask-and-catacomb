import { WEAPONS, HEADGEAR, SHOES } from './content.js?v=38';
import { fetchRunPage } from './lootlocker.js?v=40';
import { lootLocker } from './lootlocker-config.js';
import { compareRuns, validRun } from './ranking.js?v=40';
import { pick } from './util.js?v=26';

const CACHE_KEY = 'cask_catacomb_invaders_v1';
const MODES = new Set(['normal', 'ultra']);
let prefetched = false;
export const normalizeNick = name => typeof name === 'string' ? name.trim().toLowerCase() : '';
export const FALLBACK_INVADERS = [
  { name: 'Sir Cask', weapon: 'katana', hat: 'hood', shoes: 'jordans', rank: 1, mode: 'normal' },
  { name: 'Old Maren', weapon: 'flame', hat: 'helmet', shoes: 'nokia3310', rank: 2, mode: 'normal' },
  { name: 'Wick', weapon: 'colt', hat: 'hat', shoes: 'rollers', rank: 3, mode: 'normal' },
  { name: 'Ashen Pip', weapon: 'ghostraffe', hat: 'hood', shoes: 'hazmat', rank: 1, mode: 'ultra' }
];

function sanitize(entry, mode, rank = entry.rank) {
  return {
    name: entry.name.trim(), mode,
    weapon: Object.hasOwn(WEAPONS, entry.weapon) ? entry.weapon : 'sword',
    hat: Object.hasOwn(HEADGEAR, entry.hat) ? entry.hat : null,
    shoes: Object.hasOwn(SHOES, entry.shoes) ? entry.shoes : null,
    rank: Number.isSafeInteger(rank) && rank > 0 ? rank : null
  };
}

export function loadCachedInvaders(mode) {
  try {
    if (typeof localStorage !== 'undefined') {
      const entries = JSON.parse(localStorage.getItem(CACHE_KEY))?.[mode];
      if (Array.isArray(entries)) return entries;
    }
  } catch { /* Private browsing and corrupt caches use local runs or built-in spirits. */ }
  return [];
}

// The ledger feeds its existing response here; refreshing never adds a request.
export function cacheInvaderRuns(mode, runs) {
  if (!MODES.has(mode)) return;
  const entries = runs.filter(r => r?.mode === mode && normalizeNick(r.name))
    .sort(compareRuns).slice(0, 15).map((r, i) => sanitize(r, mode, i + 1));
  try {
    if (typeof localStorage === 'undefined') return;
    let saved;
    try { saved = JSON.parse(localStorage.getItem(CACHE_KEY)); } catch { /* Replace corrupt cache. */ }
    localStorage.setItem(CACHE_KEY, JSON.stringify({ normal: saved?.normal || [], ultra: saved?.ultra || [], [mode]: entries }));
  } catch { /* Built-in spirits remain available without storage. */ }
}

export async function prefetchInvaders(mode) {
  if (prefetched || !lootLocker.gameKey || typeof fetch === 'undefined' || !MODES.has(mode)) return;
  prefetched = true; // One silent attempt per boot, including failures and empty boards.
  try {
    const batch = await fetchRunPage(mode, null, 15);
    cacheInvaderRuns(mode, batch.runs);
  } catch { /* Never interrupt a run or announce a failed background read. */ }
}

export function loadLocalOtherRuns(mode) {
  const runs = [];
  try {
    if (typeof localStorage === 'undefined') return runs;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith('cask_catacomb_runs/')) continue;
      try {
        const run = JSON.parse(localStorage.getItem(key));
        if (validRun(run) && run.mode === mode) runs.push(run);
      } catch { /* Skip unreadable saved runs. */ }
    }
  } catch { /* Offline play needs no storage. */ }
  return runs.sort(compareRuns).map((r, i) => sanitize(r, mode, i + 1));
}

export function pickInvaderProfile(mode, currentPlayerName, candidatesOverride = null) {
  const self = normalizeNick(currentPlayerName);
  function topDistinctOthers(list) {
    const seen = new Set(), others = [];
    if (!Array.isArray(list)) return others;
    for (const entry of list) {
      const nick = normalizeNick(entry?.name);
      if (!nick || nick === self || seen.has(nick) || (entry.mode && entry.mode !== mode)) continue;
      seen.add(nick);
      others.push(sanitize(entry, mode));
      if (others.length === 3) break;
    }
    return others;
  }
  let pool = topDistinctOthers(candidatesOverride);
  if (!pool.length) pool = topDistinctOthers(loadCachedInvaders(mode));
  if (!pool.length) pool = topDistinctOthers(loadLocalOtherRuns(mode));
  if (!pool.length) pool = topDistinctOthers(FALLBACK_INVADERS);
  if (!pool.length) pool = topDistinctOthers(FALLBACK_INVADERS.map(p => ({ ...p, mode })));
  return pool.length ? pick(pool) : { name: 'Hollow Stranger', weapon: 'sword', hat: 'hood', shoes: null, rank: 1, mode };
}
