import { compareRuns, runScore } from '../src/ranking.js?v=33';
import test from 'node:test';
import assert from 'node:assert/strict';
import { lootLocker } from '../src/lootlocker-config.js';
import { fetchRunPage, submitRun } from '../src/lootlocker.js?v=33';
import { formatGold, formatTime } from '../src/ledger.js?v=105';

test('board gold and elapsed time use capped display values', () => {
  assert.deepEqual([0, 999, 1000, 21749, 1e6, 999e6, 1e9].map(formatGold), ['0', '999', '1k', '21.7k', '1M', '999M', '999M']);
  assert.deepEqual([0, 59, 60, 3599, 3600, 359999, 360000].map(s => formatTime(s * 1000)),
    ['00:00', '00:59', '01:00', '59:59', '01:00:00', '99:59:59', '99:59:59']);
});

test('generic boards retain individual runs, renew an expired session and request only the selected page', async t => {
  const priorKey = lootLocker.gameKey;
  lootLocker.gameKey = 'dev_test';
  t.after(() => { lootLocker.gameKey = priorKey; });
  const slower = {id:'a', mode:'ultra', name:'Ash', victory:false, depth:5, elapsedMs:31000, coins:1_000_000_000_000, fate:'Lost in the vault'};
  const faster = {...slower, id:'b', elapsedMs:30000, coins:99};
  let sessions = 0, submits = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const {pathname, searchParams} = new URL(url);
    if (pathname === '/game/v2/session/guest') {
      const guest = JSON.parse(init.body);
      assert.equal(guest.game_key, 'dev_test');
      if (sessions) assert.equal(guest.player_identifier, 'guest');
      return Response.json({session_token:'token' + ++sessions, player_identifier:'guest'});
    }
    assert.equal(init.headers['x-session-token'], 'token' + sessions);
    if (pathname.endsWith('/submit')) {
      assert.equal(pathname, '/game/leaderboards/' + lootLocker.boards.ultra + '/submit');
      const body = JSON.parse(init.body);
      assert.equal(body.member_id, slower.id);
      assert.deepEqual(JSON.parse(body.metadata), slower);
      assert.equal(body.score, runScore(slower));
      if (++submits === 1) return new Response(null, {status:401});
      return Response.json(body);
    }
    assert.equal(pathname, '/game/leaderboards/' + lootLocker.boards.ultra + '/list');
    assert.equal(searchParams.get('count'), '8');
    const after = searchParams.get('after');
    assert.notEqual(after, '0');
    const row = after ? faster : slower;
    return Response.json({items:[{member_id:row.id, score:runScore(row), metadata:JSON.stringify(row)}], pagination:{next_cursor:after ? 0 : 'next'}});
  });
  await submitRun(slower);
  const first = await fetchRunPage('ultra', null, 8);
  assert.deepEqual(first.runs, [slower]);
  const second = await fetchRunPage('ultra', first.next, 8);
  assert.equal(second.next, null);
  assert.deepEqual([...first.runs, ...second.runs].sort(compareRuns), [slower, faster]);
  assert.equal(submits, 2);
  assert.equal(sessions, 2);
});

test('an empty LootLocker board with null items and cursor zero has no runs', async t => {
  t.mock.method(globalThis, 'fetch', async url => Response.json(url.endsWith('/session/guest')
    ? {session_token:'empty-board-token'} : {items:null, pagination:{total:0, next_cursor:0}}));
  assert.deepEqual(await fetchRunPage('normal', null, 8), {runs:[], next:null, total:0});
});
