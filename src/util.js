export const TILE = 24;
export const FINAL_DEPTH = 10;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const rand = (min, max) => min + Math.random() * (max - min);
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
export const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
export const pick = values => values[randInt(0, values.length - 1)];

const compactNumber = new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 1});
export const compactGold = value => value < 1000 ? String(value) : compactNumber.format(value).replace('K', 'k');

const HIGH_SCORE_KEY = 'cask_catacomb_highscore_v1';

export function loadHighScore() {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const value = parseInt(localStorage.getItem(HIGH_SCORE_KEY) || '0', 10);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(value) {
  try {
    if (typeof localStorage !== 'undefined' && value > loadHighScore()) localStorage.setItem(HIGH_SCORE_KEY, String(Math.floor(value)));
  } catch {
    // The current run still holds its score when storage is unavailable.
  }
}
