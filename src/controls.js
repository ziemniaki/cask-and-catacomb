export const DEFAULT_CONTROLS = {
  p1: { up:'KeyW', down:'KeyS', left:'KeyA', right:'KeyD', attack:'Space', dash:'ShiftLeft', interact:'KeyE', swap:'KeyQ' },
  p2: { up:'ArrowUp', down:'ArrowDown', left:'ArrowLeft', right:'ArrowRight', attack:'Enter', dash:'ShiftRight', interact:'Quote', swap:'Slash' }
};
const key = 'cc_controls_v1';
const defaults = () => ({p1:{...DEFAULT_CONTROLS.p1}, p2:{...DEFAULT_CONTROLS.p2}});

export function rebindControl(controls, player, action, code) {
  const next = {p1:{...controls.p1},p2:{...controls.p2}};
  if (!code || code === 'Escape' || !next[player]?.[action]) return next;
  const old = next[player][action];
  for (const map of Object.values(next)) {
    for (const id of Object.keys(map)) if (map[id] === code) map[id] = old;
  }
  next[player][action] = code;
  return next;
}

export function loadControls(storage, legacy) {
  let result = defaults();
  try {
    const saved = JSON.parse((storage ?? globalThis.localStorage)?.getItem(key));
    if (!saved && legacy) {
      for (const action in result.p1) result=rebindControl(result,'p1',action,legacy[action]?.[0]);
    }
    for (const id of ['p1','p2']) for (const action in result[id]) {
      const code = saved?.[id]?.[action];
      if (typeof code === 'string') result = rebindControl(result,id,action,code);
    }
  } catch {}
  return result;
}
export function saveControls(controls,storage) {
  try { (storage ?? globalThis.localStorage)?.setItem(key,JSON.stringify(controls)); } catch {}
  return controls;
}
export const resetControls = storage => saveControls(defaults(),storage);
const labels = {ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',ShiftLeft:'L-Shift',ShiftRight:'R-Shift',Quote:"'",Slash:'/',Period:'.'};
export const formatKeyCode = code => labels[code] || code.replace(/^(Key|Digit)/,'');

export function keyboardMap(controls, coop, legacy) {
  const map = {};
  const used = new Set(Object.values(controls.p1));
  for (const [action,code] of Object.entries(controls.p1)) {
    map[action] = [code];
    const arrow = DEFAULT_CONTROLS.p2[action];
    if (!coop && arrow.startsWith('Arrow') && !used.has(arrow)) map[action].push(arrow);
    if (coop) used.add(controls.p2[action]);
  }
  if (!coop) for (const action of ['attack','dash','interact']) {
    for (const code of legacy[action]?.slice(1) || []) {
      if (!used.has(code) && !code.startsWith('Arrow')) map[action].push(code);
    }
  }
  map.pause=legacy.pause.filter(code=>!used.has(code));
  return map;
}

export function bindDesktopOptions(game, change, resetInput) {
  const byId = id => document.getElementById(id);
  const panel = byId('panelControls'), grid = byId('duoKeys'), button = byId('coopToggle');
  if (!panel || !grid || !button) return;
  byId('duoControls').hidden = false;
  const party = byId('partyToggle');
  let listening;
  function refresh(enabled=game.coop) {
    change(enabled, enabled && game.partyEnabled);
    party.disabled = !game.coop;
    party.textContent = 'Party Mode: '+(game.partyEnabled?'ON':'OFF');
    party.setAttribute('aria-pressed',String(!!game.partyEnabled));
    listening = null;
    resetInput();
    button.textContent = 'Local Co-op (2P): ' + (game.coop?'ON':'OFF');
    button.setAttribute('aria-pressed',String(game.coop));
    for (const b of grid.querySelectorAll('button')) b.textContent = formatKeyCode(game.controls[b.dataset.player][b.dataset.action]);

  }
  for (const action of Object.keys(DEFAULT_CONTROLS.p1)) {
    const label = document.createElement('span');
    label.textContent = action==='swap' ? 'Swap weapon' : action[0].toUpperCase()+action.slice(1);
    grid.append(label);
    for (const player of ['p1','p2']) {
      const b = document.createElement('button');
      b.type='button';
      Object.assign(b.dataset,{player,action});
      b.setAttribute('aria-label',player.toUpperCase()+' '+action);
      b.onclick = () => { listening=b; b.textContent='Press key...'; };
      b.onblur = () => { if (listening===b) refresh(); };
      grid.append(b);
    }
  }
  // Capture before the dialog's own keyboard navigation.
  panel.closest('dialog').addEventListener('keydown', e => {
    if (!listening) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    const {player,action} = listening.dataset;
    if (e.code !== 'Escape') game.controls=saveControls(rebindControl(game.controls,player,action,e.code));
    refresh();
  },true);
  party.onclick = () => { game.partyEnabled=!game.partyEnabled; refresh(); };
  button.onclick = () => refresh(!game.coop);
  byId('duoReset').onclick = () => { game.controls=resetControls(); refresh(); };
  refresh();
}
