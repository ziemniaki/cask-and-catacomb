import { MAX_BONUS_DEPTH } from './content.js?v=36';
import { FINAL_DEPTH } from './util.js?v=26';

export const MAX_BOARD_GOLD = 999_000_000;
export const MAX_BOARD_SECONDS = 100 * 3600 - 1;

const SCORES_PER_DEPTH = 1_000_000;
// Published wins start here. Keeping this offset preserves their online places.
const WIN_BASE = 976_000_000;

export function validRun(run) {
  const count = n => Number.isSafeInteger(n) && n >= 0;
  if (!run || typeof run.id !== 'string' || typeof run.name !== 'string' || typeof run.fate !== 'string' ||
      !['normal', 'ultra'].includes(run.mode) || ![run.elapsedMs, run.coins, run.depth].every(count) ||
      run.depth > MAX_BONUS_DEPTH) return false;
  return typeof run.victory === 'boolean' && (!run.victory || run.depth >= FINAL_DEPTH);
}

// LootLocker pages by this integer. Equal server scores must be read together
// at a page boundary before their exact metadata can determine the places.
export function runScore(run) {
  const max = SCORES_PER_DEPTH - 1;
  const secondary = run.victory
    ? max - Math.min(max, Math.floor(run.elapsedMs / 1000))
    : Math.min(max, run.coins);
  const base = run.victory ? WIN_BASE + (run.depth - FINAL_DEPTH) * SCORES_PER_DEPTH : run.depth * SCORES_PER_DEPTH;
  return base + secondary;
}

export function compareRuns(a, b) {
  return Number(b.victory) - Number(a.victory) || b.depth - a.depth
    || (a.victory && b.victory ? a.elapsedMs - b.elapsedMs : 0)
    || b.coins - a.coins;
}
