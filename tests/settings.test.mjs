import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultKeys, loadPreferences, storePreferences } from '../src/preferences.js';
import { gameFixture } from './game-fixture.mjs';

function storage(t) {
  const values = new Map(), previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value:{
    getItem:key => values.get(key) ?? null, setItem:(key, value) => values.set(key, value)
  }});
  t.after(() => previous ? Object.defineProperty(globalThis, 'localStorage', previous) : delete globalThis.localStorage);
}

test('saved controls drive held movement and attacks and Ultra-only starts a one-HP run', async t => {
  storage(t);
  const prefs = loadPreferences();
  prefs.ultra = true;
  prefs.keys.left[0] = 'KeyZ';
  prefs.keys.attack[0] = 'KeyF';
  storePreferences(prefs);
  const {game, input, startNewRun, browser} = await gameFixture();
  startNewRun();
  assert.deepEqual([game.player.ultra, game.player.hp, game.player.maxHp], [true, 1, 1]);
  browser.dispatch('keydown', {code:'KeyA'});
  browser.dispatch('keydown', {code:'Space'});
  assert.equal(input.movement().x, 0);
  assert.equal(input.attacking(), false);
  browser.dispatch('keydown', {code:'KeyZ'});
  browser.dispatch('keydown', {code:'KeyF'});
  assert.equal(input.movement().x, -1);
  assert.equal(input.attacking(), true);
  browser.dispatch('keyup', {code:'KeyF'});
  assert.equal(input.attacking(), false);
});

test('a remapped Attack confirms results after a pause or deliberate hold, even through a burst', async t => {
  storage(t);
  const prefs = loadPreferences();
  prefs.keys.attack = ['KeyF', 'Enter'];
  prefs.keys.interact = ['KeyE', 'KeyU'];
  storePreferences(prefs);
  const {startNewRun, finishRun, elements} = await gameFixture();
  startNewRun();
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({apis:['setTimeout']});
  finishRun(false, 'zombie');
  t.mock.timers.tick(100);
  const result = elements.get('endOverlay'), button = elements.get('btnPlayAgain');
  let confirmations = 0;
  button.click = () => confirmations++;
  function key(type, code, repeat = false) {
    result.dispatch(type, {code, key:code === 'Enter' ? 'Enter' : 'f', target:button, repeat});
  }

  now = 100;
  key('keydown', 'Enter', true);
  key('keyup', 'Enter');
  for (let i = 0; i < 12; i++) {
    now += 150;
    key('keydown', 'KeyF');
    key('keyup', 'KeyF');
  }
  assert.equal(confirmations, 0);
  key('keydown', 'Enter');
  now += 180;
  key('keyup', 'Enter');
  assert.equal(confirmations, 1);
  now += 350;
  key('keydown', 'KeyF');
  key('keyup', 'KeyF');
  assert.equal(confirmations, 2);
});

test('a duplicate saved binding falls back to the full playable default layout', t => {
  storage(t);
  const prefs = loadPreferences();
  prefs.keys.attack[0] = prefs.keys.interact[0];
  prefs.brightness = 130;
  storePreferences(prefs);
  assert.deepEqual(loadPreferences().keys, defaultKeys);
  assert.equal(loadPreferences().brightness, 130);
});

test('saved field of view changes framing at automatic display resolution', async t => {
  storage(t);
  const prefs = loadPreferences();
  prefs.fieldOfView = 400;
  storePreferences(prefs);
  const {game, renderer, elements, startNewRun, metrics} = await gameFixture({width:640, height:480, devicePixelRatio:2});
  startNewRun();
  const saved = loadPreferences();
  assert.equal(saved.fieldOfView, 400);
  const canvas = elements.get('gameCanvas');
  metrics.captureTransforms = true;
  function actorScale(fieldOfView) {
    metrics.draws.length = 0;
    renderer.draw(game, {...saved, fieldOfView});
    return metrics.draws.find(d => d.contextId === canvas.getContext('2d').contextId && d.matrix).matrix[0];
  }
  assert.equal(actorScale(100) / actorScale(saved.fieldOfView), 4);
  assert.deepEqual([canvas.width, canvas.height], [1280, 960]);
});

test('High DPI and Performance mode independently control scene resolution', async t => {
  storage(t);
  const prefs = loadPreferences();
  assert.equal(prefs.highDpi, true);
  assert.equal(prefs.performanceMode, false);

  const {renderer, elements} = await gameFixture({width:800, height:600, devicePixelRatio:2});
  const canvas = elements.get('gameCanvas');
  const slowFrames = () => {
    for (let i = 0; i < 60; i++) renderer.observeFrame(34);
  };
  slowFrames();
  assert.equal(canvas.width, 1600);

  renderer.setDisplayOptions({highDpi:true, performanceMode:true});
  assert.equal(canvas.width, 1200);
  slowFrames();
  assert.equal(canvas.width, 780);
  renderer.setDisplayOptions({highDpi:true, performanceMode:false});
  assert.equal(canvas.width, 1600);

  storePreferences({...prefs, highDpi:false, performanceMode:true});
  const saved = loadPreferences();
  assert.equal(saved.highDpi, false);
  assert.equal(saved.performanceMode, true);
  renderer.setDisplayOptions(saved);
  assert.equal(canvas.width, 800);
  slowFrames();
  assert.equal(canvas.width, 520);
  renderer.setDisplayOptions({highDpi:false, performanceMode:false});
  slowFrames();
  assert.equal(canvas.width, 800);
  assert.equal(canvas.height, 600);
  assert.equal(canvas.style.width, '800px');
});

test('HUD clock shows whole seconds of active dungeon time and freezes during pause', async t => {
  storage(t);
  const {startNewRun, enterFloor, frame, game, elements} = await gameFixture();
  let now = 100;
  t.mock.method(performance, 'now', () => now);
  startNewRun();
  const clock = elements.get('dungeonTime');
  assert.equal(clock.textContent, '00:00');
  now += 5000;
  enterFloor(1, false);
  now += 1007;
  frame(now);
  assert.equal(clock.textContent, '00:01');
  game.setPaused(true);
  now += 5000;
  frame(now);
  assert.equal(clock.textContent, '00:01');
  game.setPaused(false);
  now += 993;
  frame(now);
  assert.equal(clock.textContent, '00:02');
});
