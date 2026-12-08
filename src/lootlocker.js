import { runScore, validRun } from './ranking.js?v=33';
import { lootLocker } from './lootlocker-config.js';

const api = 'https://api.lootlocker.io/game';
let session;
let guestId;

async function request(path, token, body) {
  const headers = {};
  if (token) headers['x-session-token'] = token;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(api + path, {
    method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body),
    cache: 'no-store', signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw Object.assign(new Error('LootLocker request failed'), {status: response.status});
  const data = await response.json();
  if (data.success === false) throw new Error('LootLocker rejected the request');
  return data;
}

async function startSession() {
  const key = 'cask_catacomb_guest/' + lootLocker.gameKey;
  try { guestId ||= localStorage.getItem(key); } catch { /* Session-only play. */ }
  const guest = await request('/v2/session/guest', null, {
    game_key: lootLocker.gameKey, game_version: '1.0.0', player_identifier: guestId || undefined
  });
  if (!guest.session_token) throw new Error('Missing guest session');
  guestId = guest.player_identifier || guestId;
  try { if (guestId) localStorage.setItem(key, guestId); } catch { /* In-memory identity remains available. */ }
  return guest.session_token;
}

function getSession() {
  return session ||= startSession().catch(error => { session = undefined; throw error; });
}

async function boardRequest(mode, suffix, body) {
  const path = '/leaderboards/' + encodeURIComponent(lootLocker.boards[mode]) + suffix;
  const token = await getSession();
  try { return await request(path, token, body); }
  catch (error) {
    if (error.status !== 401) throw error;
    if (await getSession() === token) session = undefined;
    return request(path, await getSession(), body);
  }
}

export function submitRun(run) {
  return boardRequest(run.mode, '/submit', {
    member_id: run.id, score: runScore(run), metadata: JSON.stringify(run)
  });
}

export async function fetchRunPage(mode, after, count) {
  const query = new URLSearchParams({count: String(count)});
  if (after != null) query.set('after', after);
  const data = await boardRequest(mode, '/list?' + query);
  const items = data.items ?? (data.pagination?.total === 0 ? [] : null);
  if (!Array.isArray(items)) throw new Error('Missing leaderboard entries');
  const runs = [];
  for (const item of items) {
    let run;
    try { run = JSON.parse(item.metadata); } catch { continue; }
    if (validRun(run) && run.mode === mode && run.id === item.member_id && runScore(run) === item.score) runs.push(run);
  }
  const cursor = data.pagination?.next_cursor;
  return {
    runs, total: data.pagination?.total,
    next: items.length && cursor != null && cursor !== '' && String(cursor) !== '0' ? String(cursor) : null
  };
}
