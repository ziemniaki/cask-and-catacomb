export const defaultKeys = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  attack: ['Space', 'KeyJ'], dash: ['ShiftLeft', 'ShiftRight', 'KeyK'],
  interact: ['KeyE', 'Enter'], swap: ['KeyQ'], pause: ['KeyP']
};

export function actionForKey(keys, code) {
  return Object.keys(keys).find(action => keys[action].includes(code));
}

// Translate physical bindings to the equivalent menu keystroke. Tab and Escape
// also work in dialogs when the player has customized all gameplay bindings.
const menuKeys = {attack:'Enter', interact:'Enter', pause:'Escape',
  up:'ArrowUp', down:'ArrowDown', left:'ArrowLeft', right:'ArrowRight'};

export function menuKey(keys, code) {
  return menuKeys[actionForKey(keys, code)] ?? (['Escape', 'Tab', 'Home', 'End'].includes(code) ? code : null);
}

const special = {ArrowUp:'↑', ArrowDown:'↓', ArrowLeft:'←', ArrowRight:'→',
    ShiftLeft:'Left Shift', ShiftRight:'Right Shift', Backquote:'`', Minus:'−', Equal:'=',
    BracketLeft:'[', BracketRight:']', Backslash:'\\', Semicolon:';', Quote:"'", Comma:',', Period:'.', Slash:'/'};

export function keyLabel(code) {
  return special[code] || code.replace(/^(Key|Digit)/, '');
}

export function assignable(code) {
  return /^(Key[A-Z]|Digit[0-9]|Numpad(?:[0-9]|Add|Subtract|Multiply|Divide|Enter|Decimal)|Arrow(?:Up|Down|Left|Right)|Shift(?:Left|Right)|Space|Enter|Backspace|Delete|Home|End|PageUp|PageDown|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$/.test(code);
}

const storageKey = 'cask_catacomb_settings';
export function loadPreferences() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  const keys = saved?.keys;
  const validKeys = Object.entries(defaultKeys).every(([action, slots]) =>
    Array.isArray(keys?.[action]) && keys[action].length === slots.length && keys[action].every(assignable));
  const codes = validKeys ? Object.keys(defaultKeys).flatMap(action => keys[action]) : [];
  const inRange = (value, min, max, step) => Number.isFinite(value) && value >= min && value <= max &&
    Number.isInteger(value / step);
  const percent = value => inRange(value, 50, 150, 1) ? value : 100;
  return {ultra: saved?.ultra === true, sound: saved?.sound !== false,
    showFps: saved?.showFps === true,
    highDpi: saved?.highDpi !== false, performanceMode: saved?.performanceMode === true,
    compassArrows: saved?.compassArrows !== false,
    fieldOfView: inRange(saved?.fieldOfView, 100, 400, 5) ? saved.fieldOfView : 100,
    brightness: percent(saved?.brightness), contrast: percent(saved?.contrast),
    keys: validKeys && new Set(codes).size === codes.length ? keys : structuredClone(defaultKeys)};
}

export function storePreferences(prefs) {
  try { localStorage.setItem(storageKey, JSON.stringify(prefs)); } catch { /* Session-only settings. */ }
}

export function applyGraphicsFilter(canvas, {brightness, contrast}) {
  canvas.style.filter = brightness === 100 && contrast === 100 ? 'none' :
    'brightness(' + brightness / 100 + ') contrast(' + contrast / 100 + ')';
}
