import { cacheInvaderRuns } from './invaders.js?v=9';
import { defaultKeys, menuKey } from './preferences.js?v=87';
import { compareRuns, MAX_BOARD_GOLD, MAX_BOARD_SECONDS, runScore, validRun } from './ranking.js?v=40';
import { lootLocker } from './lootlocker-config.js';
import { fetchRunPage, submitRun } from './lootlocker.js?v=40';
import { HEADGEAR, SHOES, WEAPONS } from './content.js?v=38';
import { gearIcon, spriteIcon } from './item-icons.js?v=93';
import { compactGold, pick } from './util.js?v=27';

const NAME_KEY = 'cask_catacomb_name_v1';
const RUN_PREFIX = 'cask_catacomb_runs/';
// One key per run lets two open tabs finish independently.
const unsavedRuns = new Map();

export function suggestedName() {
  try {
    const saved = localStorage.getItem(NAME_KEY)?.trim();
    if (saved) return saved.slice(0, 24);
  } catch { /* Storage can be disabled. */ }
  const first = pick(['Ash', 'Bram', 'Flint', 'Moss', 'Rue', 'Wren']);
  const last = pick(['Bellwick', 'Caskfoot', 'Emberkin', 'Hearth', 'Underhill', 'Wick']);
  // Eight independent base32 characters fit beside even the longest name.
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const tag = Array.from(bytes, byte => alphabet[byte & 31]).join('');
  return first + ' ' + last + '#' + tag;
}

export function saveName(name) {
  try { localStorage.setItem(NAME_KEY, name); } catch { /* The current session keeps the name. */ }
}

export function favourite(usage, fallback) {
  let best = fallback;
  for (const [id, uses] of Object.entries(usage)) {
    if (uses > (usage[best] || 0)) best = id;
  }
  return best;
}

export const formatGold = value => compactGold(Math.min(value, MAX_BOARD_GOLD));

function clockTime(ms, showMilliseconds, showHours) {
  const total = Math.floor(ms / 1000);
  const parts = [Math.floor(total / 60) % 60, total % 60];
  if (showHours) parts.unshift(Math.floor(total / 3600));
  const clock = parts.map(part => String(part).padStart(2, '0')).join(':');
  return showMilliseconds ? clock + '.' + String(ms % 1000).padStart(3, '0') : clock;
}

export function formatTime(elapsedMs) {
  const ms = Math.min(Math.floor(elapsedMs), (MAX_BOARD_SECONDS + 1) * 1000 - 1);
  return clockTime(ms, false, ms >= 3_600_000);
}

function saveRun(run) {
  try {
    localStorage.setItem(RUN_PREFIX + run.id, JSON.stringify(run));
    unsavedRuns.delete(run.id);
  } catch {
    unsavedRuns.set(run.id, run);
  }
}

function localRuns() {
  const runs = new Map(unsavedRuns);
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(RUN_PREFIX)) continue;
      try {
        const run = JSON.parse(localStorage.getItem(key));
        if (validRun(run) && !runs.has(run.id)) runs.set(run.id, run);
      } catch { /* Ignore an unreadable entry. */ }
    }
  } catch { /* Session-only entries are still available. */ }
  return [...runs.values()];
}

const uploads = new Map();
const newlySubmitted = new Map();
const destination = mode => lootLocker.gameKey + '/' + lootLocker.boards[mode];

function upload(entry) {
  if (!uploads.has(entry.id)) {
    const { pending, ...run } = entry;
    uploads.set(run.id, submitRun(run).then(() => {
      saveRun(run);
      newlySubmitted.set(run.id, {run, time: Date.now()});
    }).finally(() => uploads.delete(run.id)));
  }
  return uploads.get(entry.id);
}

export async function recordRun(run, stillViewing = () => true) {
  const entry = lootLocker.gameKey && !run.coop && !run.godforsaken ? {...run, pending: destination(run.mode)} : run;
  saveRun(entry);
  let standings;
  if (entry.pending) {
    try {
      await upload(entry);
      if (!stillViewing()) return null;
      const sources = new Map();
      const score = runScore(run);
      await readThrough(sources, run.mode, s => stillViewing() && (s.lastScore === undefined || s.lastScore >= score), 100);
      standings = publishedRuns(sources, run.mode);
    } catch { return null; }
  } else {
    standings = localRuns().filter(other => other.mode === run.mode && !!other.coop===!!run.coop && !!other.party===!!run.party && !!other.godforsaken===!!run.godforsaken);
  }
  return 1 + standings.filter(other => compareRuns(other, run) < 0).length;
}

function retryPending(mode) {
  const pending = localRuns().filter(run => (!mode || mode === run.mode) && run.pending === destination(run.mode));
  return Promise.allSettled(pending.map(upload));
}

function textElement(tag, className, value) {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = value;
  return el;
}

export function runFields(run, fate) {
  const gear = document.createElement('div');
  gear.className = 'ledger-gear';
  if (run.victory) gear.append(spriteIcon('reliquary', 'Returned the Astral Reliquary'));
  if (run.mode === 'ultra') {
    const heart = document.createElement('img');
    heart.className = 'item-icon';
    heart.src = './assets/ultra-heart.png';
    heart.alt = heart.title = 'Ultra-nightmare';
    gear.append(heart);
  }
  gear.append(
    gearIcon(WEAPONS[run.weapon], 'Weapon'),
    gearIcon(HEADGEAR[run.hat], 'Hat'),
    gearIcon(SHOES[run.shoes], 'Shoes')
  );
  const duration = textElement('time', 'ledger-time', formatTime(run.elapsedMs));
  duration.title = run.elapsedMs.toLocaleString('en') + ' ms in the dungeon';
  const gold = textElement('span', 'ledger-coins', formatGold(run.coins));
  gold.title = run.coins.toLocaleString('en') + ' gold';
  return { fate: textElement('span', 'ledger-fate', fate), gear,
    depth: textElement('span', 'ledger-depth', run.depth ? '−' + run.depth : 'Tavern'), duration, gold };
}

function fitScoreColumns(rows) {
  const showHours = rows.some(({run}) => run.elapsedMs >= 3_600_000);
  // Whole seconds suffice when they distinguish every distinct finish time.
  const times = new Set(rows.map(({run}) => run.elapsedMs));
  const seconds = new Set(Array.from(times, ms => Math.floor(ms / 1000)));
  const showMilliseconds = seconds.size < times.size;
  const fields = rows.map(({run, duration, gold}) => {
    const time = document.createElement('span');
    time.textContent = clockTime(run.elapsedMs, showMilliseconds, showHours);
    duration.replaceChildren(time);
    const coins = document.createElement('span');
    coins.textContent = String(run.coins);
    gold.replaceChildren(coins);
    return {duration, time, gold, coins, run};
  });
  // Read all widths before changing text so the whole time column shares one precision.
  const overflows = (text, cell) => text.getBoundingClientRect().width > cell.getBoundingClientRect().width + 0.05;
  const hideMilliseconds = showMilliseconds && fields.some(({time, duration}) => overflows(time, duration));
  const compactCoins = fields.filter(({coins, gold}) => overflows(coins, gold));
  if (hideMilliseconds) {
    for (const {time} of fields) time.textContent = time.textContent.split('.')[0];
  }
  for (const {coins, run} of compactCoins) coins.textContent = compactGold(run.coins);
}

function renderRow(run, rank, currentId) {
  const row = document.createElement('li');
  row.className = 'ledger-row' + (run.id === currentId ? ' latest-run' : '');
  const player = textElement('strong', 'ledger-name', (run.godforsaken?'[侍] ':'')+(run.party?'[2P] PARTY ':run.coop?'[2P] ':'')+run.name);
  const boardFate = run.fate.replace(/ (?:on floor [−-]\d+|in the Tavern)\.$/, '');
  const { fate, gear, depth, duration, gold } = runFields(run, boardFate);
  // Reserve room for full values before measuring how many rows fit vertically.
  duration.textContent = clockTime(run.elapsedMs, true);
  gold.textContent = String(run.coins);
  gold.title = run.coins + ' gold';
  const stats = document.createElement('div');
  stats.className = 'ledger-stats';
  stats.append(depth, duration, gold);
  row.append(textElement('span', 'ledger-rank', rank == null ? '—' : String(rank).padStart(2, '0')),
    player, fate, gear, stats);
  return {row, run, duration, gold};
}

async function readThrough(sources, mode, needsMore, count) {
  if (!sources.has(mode)) sources.set(mode, {
    published: new Map(), cursors: new Set(), complete: 0, next: undefined
  });
  const source = sources.get(mode);
  while (sources.get(mode) === source && source.next !== null && needsMore(source)) {
    source.reading ??= fetchRunPage(mode, source.next, count).then(batch => {
      if (batch.next !== null && source.cursors.has(batch.next)) throw new Error('Repeated leaderboard cursor');
      source.cursors.add(batch.next);
      for (const run of batch.runs) {
        const score = runScore(run);
        if (score !== source.lastScore) source.complete = source.published.size;
        source.lastScore = score;
        source.published.set(run.id, run);
      }
      cacheInvaderRuns(mode, [...source.published.values()]);
      source.next = batch.next;
      source.total = batch.next === null ? source.published.size : batch.total ?? source.published.size + 1;
    }).finally(() => { source.reading = null; });
    await source.reading;
  }
  return source;
}
function publishedRuns(sources, mode) {
  const scores = new Map(sources.get(mode)?.published);
  for (const [id, entry] of newlySubmitted) {
    if (Date.now() - entry.time > 60000) newlySubmitted.delete(id);
    else if (entry.run.mode === mode && !scores.has(id)) scores.set(id, entry.run);
  }
  return [...scores.values()].sort(compareRuns);
}

export function bindLedger(bindings = () => defaultKeys) {
  const byId = id => document.getElementById(id);
  const dialog = byId('ledger');
  const buttons = { normal: byId('normiesBoard'), ultra: byId('ultraBoard'), personal: byId('personalBoard') };
  const tabs = Object.keys(buttons);
  const maxRows = 8;
  const results = byId('ledgerResults'), pager = byId('ledgerPager');
  const prev = byId('ledgerPrev'), next = byId('ledgerNext'), status = byId('ledgerStatus');
  const boards = new Map();
  const sources = new Map();
  let latestId, board;
  function render() {
    const {runs, page, message} = board;
    status.textContent = message;
    status.hidden = !message && !(board.loading && !board.ready);
    const start = board.starts[page];
    const list = byId('ledgerRows');
    list.replaceChildren();
    const personal = board.mode === 'personal';
    let rank = start + 1;
    if (!personal) {
      while (rank > 1 && runs[start] && compareRuns(runs[rank - 2], runs[start]) === 0) rank--;
    }
    const rows = runs.slice(start, start + maxRows).map((run, i) => {
      if (personal) rank = board.places.get(run.id);
      else if (i && compareRuns(run, runs[start + i - 1])) rank = start + i + 1;
      return renderRow(run, rank, latestId);
    });
    for (const {row} of rows) list.append(row);
    const total = Math.max(runs.length, board.total);
    byId('ledgerEmpty').hidden = runs.length > 0 || !status.hidden;
    pager.hidden = start === 0 && list.children.length >= total;
    // Keep the footer in the measurement once it becomes necessary.
    while (list.children.length > 1 && results.scrollHeight > results.clientHeight) {
      pager.hidden = false;
      rows.pop().row.remove();
    }
    fitScoreColumns(rows);
    const end = start + rows.length;
    if (board.starts[page + 1] !== end) board.starts.length = page + 1;
    board.end = end;
    prev.disabled = page === 0 || board.loading;
    next.disabled = end >= total || board.loading;
    byId('ledgerPage').textContent = (start + 1) + '–' + end + ' / ' + total;
  }
  function mergeOnline(state) {
    state.runs = publishedRuns(sources, state.mode);
    const pending = localRuns().filter(run => run.pending === destination(state.mode));
    state.message = pending.length ? 'Waiting to sync ' + pending.length + (pending.length === 1 ? ' run' : ' runs') : '';
  }
  async function loadPage(state, target) {
    state.loading = true;
    render();
    try {
      const needed = state.starts[target] + maxRows;
      const source = await readThrough(sources, state.mode, s => s.complete < needed, maxRows + 1);
      if (boards.get(state.mode) !== state) return;
      state.next = source.next;
      state.total = source.total;
      state.ready = true;
      mergeOnline(state);
      if (state.starts[target] < state.runs.length) state.page = target;
    } catch {
      if (boards.get(state.mode) !== state) return;
      if (state.ready) {
        state.message = 'Could not load this page · Try again';
      } else {
        state.runs = localRuns().filter(run => !run.coop && !run.godforsaken && run.mode === state.mode).sort(compareRuns);
        state.total = state.runs.length;
        state.next = null;
        state.message = state.runs.length ? 'Online scores unavailable · Showing local runs' : 'Online scores unavailable';
      }
    } finally {
      state.loading = false;
      if (state === board) render();
    }
  }
  async function loadPersonal(state) {
    const runs = localRuns();
    state.places = new Map();
    state.next = null;
    state.loading = true;
    render();
    const modes = ['normal', 'ultra'];
    const results = await Promise.allSettled(modes.map(async mode => {
      const own = runs.filter(run => !run.coop && !run.godforsaken && run.mode === mode).sort(compareRuns);
      if (!own.length) return [];
      let standings = own;
      if (lootLocker.gameKey) {
        const lowestScore = runScore(own[own.length - 1]);
        await retryPending(mode);
        if (boards.get('personal') !== state) return;
        // Read through the last relevant server-score tie before assigning exact places.
        await readThrough(sources, mode, s => s.lastScore === undefined || s.lastScore >= lowestScore, 100);
        if (boards.get('personal') !== state) return;
        standings = publishedRuns(sources, mode);
      }
      const ids = new Set(own.map(run => run.id));
      let place = 1;
      standings.forEach((run, i) => {
        if (i && compareRuns(run, standings[i - 1]) !== 0) place = i + 1;
        if (ids.has(run.id)) state.places.set(run.id, place);
      });
      return own.filter(run => state.places.has(run.id) || run.pending === destination(mode));
    }));
    if (boards.get('personal') !== state) return;
    const place = run => state.places.get(run.id) ?? Infinity;
    state.runs = results.flatMap((result, i) => result.status === 'fulfilled'
      ? result.value : runs.filter(run => !run.coop && !run.godforsaken && run.mode === modes[i]));
    state.runs.push(...runs.filter(run => run.coop || run.godforsaken));
    state.runs.sort((a, b) => place(a) - place(b)
      || a.mode.localeCompare(b.mode) || compareRuns(a, b) || a.id.localeCompare(b.id));
    state.message = results.some(result => result.status === 'rejected') ? 'Some board places are unavailable' : '';
    state.loading = false;
    state.ready = true;
    if (board === state) render();
  }
  function changePage(delta) {
    if (delta > 0 ? next.disabled : prev.disabled) return;
    const target = board.page + delta;
    if (delta > 0) board.starts[target] = board.end;
    if (board.ready && board.next !== null && delta > 0) {
      loadPage(board, target);
    } else {
      board.page = target;
      render();
    }
    byId('ledgerResults').scrollTop = 0;
  }
  function show(mode) {
    byId('ledgerResults').scrollTop = 0;
    for (const [key, button] of Object.entries(buttons)) {
      const selected = mode === key;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    results.setAttribute('aria-labelledby', buttons[mode].id);
    board = boards.get(mode);
    if (board) {
      render();
      return;
    }
    const state = {
      mode, runs: [], starts: [0], end: 0, page: 0, message: '',
      next: undefined, total: 0, ready: false, loading: false
    };
    boards.set(mode, state);
    board = state;
    if (mode !== 'personal' && !lootLocker.gameKey) {
      state.next = null;
      state.runs = localRuns().filter(run => !run.coop && !run.godforsaken && run.mode === mode).sort(compareRuns);
      render();
      return;
    }
    const loadingHint = setTimeout(() => {
      if (boards.get(mode) !== state) return;
      state.message = 'Loading scores…';
      if (state === board) render();
    }, 250);
    if (mode === 'personal') {
      loadPersonal(state).finally(() => clearTimeout(loadingHint));
      return;
    }
    loadPage(state, 0).finally(() => clearTimeout(loadingHint));
    retryPending(mode).then(() => {
      if (boards.get(mode) !== state || !state.ready || state.loading) return;
      mergeOnline(state);
      if (state === board) render();
    });
  }
  const viewport = window.visualViewport;
  function positionDialog() {
    if (!viewport || !dialog.open) return;
    dialog.style.setProperty('--viewport-x', viewport.offsetLeft + 'px');
    dialog.style.setProperty('--viewport-y', viewport.offsetTop + 'px');
  }
  function sizeDialog() {
    if (!viewport) return;
    dialog.style.setProperty('--viewport-width', viewport.width + 'px');
    dialog.style.setProperty('--viewport-height', viewport.height + 'px');
    positionDialog();
  }
  function refit() {
    if (!dialog.open) return;
    sizeDialog();
    for (const state of boards.values()) {
      state.page = 0;
      state.starts = [0];
    }
    render();
  }
  window.addEventListener('resize', refit);
  viewport?.addEventListener('resize', refit);
  viewport?.addEventListener('scroll', positionDialog);
  document.fonts?.addEventListener('loadingdone', refit);
  prev.addEventListener('click', () => changePage(-1));
  next.addEventListener('click', () => changePage(1));
  if (lootLocker.gameKey) {
    const reconnect = () => {
      if (dialog.open) {
        sources.clear();
        boards.clear();
        show(board.mode);
      }
      else retryPending().catch(() => {});
    };
    window.addEventListener('online', reconnect);
    reconnect();
  }
  for (const [mode, button] of Object.entries(buttons)) button.addEventListener('click', () => show(mode));
  dialog.addEventListener('pointerdown', event => {
    // The browser reports backdrop presses as presses on the dialog itself.
    if (event.target !== dialog) return;
    const {left, right, top, bottom} = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom) {
      event.preventDefault();
    }
  });
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const keys = bindings();
    const key = menuKey(keys, event.code);
    const arrow = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key);
    const closeKey = key === 'Escape' || keys.interact.includes(event.code);
    const tabEdge = event.target === buttons[board.mode] && ['Home', 'End'].includes(key);
    if (!arrow && !closeKey && !tabEdge && key !== 'Enter') {
      if ([' ', 'Enter'].includes(event.key)) event.preventDefault();
      return;
    }
    event.preventDefault();
    if (event.repeat) return;
    if (closeKey) dialog.close();
    else if (key === 'Enter') event.target.closest('button')?.click();
    else if (key === 'ArrowUp' || key === 'ArrowDown') changePage(key === 'ArrowUp' ? -1 : 1);
    else {
      const step = key === 'ArrowRight' ? 1 : -1;
      let index = (tabs.indexOf(board.mode) + step + tabs.length) % tabs.length;
      if (tabEdge) index = key === 'Home' ? 0 : tabs.length - 1;
      show(tabs[index]);
      buttons[board.mode].focus({ preventScroll: true });
    }
  });
  byId('closeLedger').addEventListener('click', () => dialog.close());
  return (mode, id) => {
    boards.clear();
    sources.clear();
    latestId = id;
    dialog.showModal();
    sizeDialog();
    show(mode);
    buttons[mode].focus({preventScroll:true});
  };
}
