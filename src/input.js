import { clamp } from './util.js?v=26';
import { actionForKey, defaultKeys } from './preferences.js?v=87';

// A browser can omit the click when a player taps a menu with a second
// finger while their first is still on the joystick.
function bindSecondaryTaps(root) {
  const taps = new Map();
  root.addEventListener('touchstart', event => {
    if (event.touches.length < 2) return;
    for (const touch of event.changedTouches) {
      const button = touch.target.closest?.('button');
      if (!button || button.disabled || button.matches('.act-btn, #promptUse, #btn-pause, #resumeIcon')) continue;
      taps.set(touch.identifier, {button, x: touch.clientX, y: touch.clientY});
    }
  }, {passive: true});

  root.addEventListener('touchmove', event => {
    for (const touch of event.changedTouches) {
      const tap = taps.get(touch.identifier);
      if (tap && Math.hypot(touch.clientX - tap.x, touch.clientY - tap.y) > 10) taps.delete(touch.identifier);
    }
  }, {passive: true});

  root.addEventListener('touchcancel', event => {
    for (const touch of event.changedTouches) taps.delete(touch.identifier);
  });
  root.addEventListener('touchend', event => {
    for (const touch of event.changedTouches) {
      const tap = taps.get(touch.identifier);
      taps.delete(touch.identifier);
      if (!tap || tap.button.disabled) continue;
      if (!tap.button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) continue;
      event.preventDefault(); // Suppress a compatibility click on browsers that send one.
      tap.button.click();
    }
  }, {passive: false});
}

// Pointer capture keeps the joystick and attack hold independent during multitouch.
export function bindInputs({ partner = () => null, partnerAction, playing, attack, dash, interact, swap, enableSound, bindings = () => defaultKeys, paused = () => false, togglePause = () => {}, resume = () => {}, confirming = () => false, cancelConfirmation = () => {} }) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { reset() {}, attacking: () => false, movement: () => ({ x: 0, y: 0 }) };
  }
  bindSecondaryTaps(document.getElementById('game-root'));
  const keys = new Set();
  const zone = document.getElementById('joystickZone');
  const knob = document.getElementById('joystickKnob');
  const stick = { id: null, x: 0, y: 0 };
  const actionPointers = new Map();
  const attackButton = document.getElementById('btnAttack');
  const useButton = document.getElementById('btnInteract');

  const actions = { attack, dash, interact, swap };
  const held = action => bindings()[action].some(code => keys.has(code));

  window.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const { code } = event;
    const map = playing() && partner();
    if (map) for (const id in map) {
      if (map[id] !== code) continue;
      event.preventDefault();
      if (!event.repeat && !keys.has(code)) {
        keys.add(code);
        enableSound();
        partnerAction(id);
      }
      return;
    }
    const action = actionForKey(bindings(), code);
    const pauseKey = action === 'pause' || code === 'Escape';
    const resumeKey = pauseKey || action === 'attack' || action === 'interact';
    if (paused() && confirming()) {
      if (pauseKey) {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) cancelConfirmation();
      }
      // Enter/Space activate the focused confirmation button through native button behavior.
      return;
    }
    if ((paused() && resumeKey) || (playing() && pauseKey)) {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (paused()) resume();
      else togglePause();
      return;
    }
    if (!playing()) return;
    if (!action) return;
    if (typeof HTMLButtonElement !== 'undefined' && event.target instanceof HTMLButtonElement && (code === 'Space' || code === 'Enter')) return;
    event.preventDefault();
    if (keys.has(code) || event.repeat) return;
    keys.add(code);
    if (actions[action]) {
      enableSound();
      actions[action]();
    }
  });

  window.addEventListener('keyup', event => keys.delete(event.code));

  function moveStick(event) {
    const rect = zone.getBoundingClientRect();
    const radius = rect.width * 0.27;
    const dx = event.clientX - rect.left - rect.width / 2;
    const dy = event.clientY - rect.top - rect.height / 2;
    const distance = Math.hypot(dx, dy);
    const deadZone = 5;
    const strength = clamp((distance - deadZone) / (radius - deadZone), 0, 1);
    const directionX = distance ? dx / distance : 0;
    const directionY = distance ? dy / distance : 0;
    const travel = Math.min(distance, radius);
    stick.x = directionX * strength;
    stick.y = directionY * strength;
    knob.style.transform = `translate(${directionX * travel}px, ${directionY * travel}px)`;
  }

  function releaseStick() {
    const id = stick.id;
    stick.id = null;
    stick.x = 0;
    stick.y = 0;
    knob.style.transform = '';
    if (id !== null && zone.hasPointerCapture(id)) zone.releasePointerCapture(id);
  }

  zone.addEventListener('pointerdown', event => {
    if (!playing() || stick.id !== null || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    enableSound();
    stick.id = event.pointerId;
    zone.setPointerCapture(stick.id);
    moveStick(event);
  });
  zone.addEventListener('pointermove', event => {
    if (event.pointerId === stick.id) moveStick(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    zone.addEventListener(type, event => {
      if (event.pointerId === stick.id) releaseStick();
    });
  }

  // Captured touch events still target Attack when the thumb is over Use.
  function overAvailableUse(event) {
    return event.pointerType === 'touch' && playing() && !useButton.disabled &&
      !actionPointers.has(useButton) && document.elementFromPoint(event.clientX, event.clientY) === useButton;
  }

  attackButton.addEventListener('pointermove', event => {
    if (actionPointers.get(attackButton) === event.pointerId) {
      useButton.classList.toggle('slide-target', overAvailableUse(event));
    }
  });

  function releaseAction(button) {
    const pointerId = actionPointers.get(button);
    actionPointers.delete(button);
    button.classList.remove('pressed');
    if (button === attackButton) useButton.classList.remove('slide-target');
    if (button.hasPointerCapture(pointerId)) button.releasePointerCapture(pointerId);
  }

  // Each button captures its own finger, even while the joystick holds the primary pointer.
  function bindActionButton(button, action) {
    button.addEventListener('pointerdown', event => {
      if (!playing() || button.disabled || actionPointers.has(button) || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      enableSound();
      actionPointers.set(button, event.pointerId);
      button.setPointerCapture(event.pointerId);
      button.classList.add('pressed');
      if (button === useButton) useButton.classList.remove('slide-target');
      action();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => {
        if (actionPointers.get(button) !== event.pointerId) return;
        const confirmUse = button === attackButton && type === 'pointerup' &&
          useButton.classList.contains('slide-target') && overAvailableUse(event);
        releaseAction(button);
        if (confirmUse) interact();
      });
    }
    button.addEventListener('click', event => {
      // Keyboard/assistive activation only; ignore synthesized touch/mouse clicks.
      if (!playing() || button.disabled || event.detail !== 0) return;
      enableSound();
      action();
    });
  }

  bindActionButton(attackButton, attack);
  bindActionButton(document.getElementById('btnDash'), dash);
  bindActionButton(document.getElementById('btnSwap'), swap);
  bindActionButton(useButton, interact);
  bindActionButton(document.getElementById('promptUse'), interact);

  let padAttack=false, padDash=false, padUse=false, padSwap=false, axisX=0, axisY=0;
  function pollPad() {
    let pad;
    try { pad = globalThis.navigator?.getGamepads?.()?.[0]; } catch {}
    const pressed = i => !!pad?.buttons[i]?.pressed;
    axisX = (pad?.axes[0] || 0) + pressed(15) - pressed(14);
    axisY = (pad?.axes[1] || 0) + pressed(13) - pressed(12);
    if (Math.hypot(axisX,axisY)<.18) axisX=axisY=0;
    const hit=pressed(0)||pressed(2), dash=pressed(1)||pressed(5), use=pressed(3)||pressed(4);
    if (hit && !padAttack) partnerAction('attack');
    if (dash && !padDash) partnerAction('dash');
    if (use && !padUse) partnerAction('interact');
    if (pressed(6) && !padSwap) partnerAction('swap');
    padSwap=pressed(6);
    padAttack=hit; padDash=dash; padUse=use;
  }
  function reset() {
    padAttack=padDash=padUse=padSwap=false;
    axisX=axisY=0;
    keys.clear();
    for (const button of actionPointers.keys()) releaseAction(button);
    releaseStick();
  }
  window.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) reset();
  });

  return {
    reset,
    pollPad,
    attacking(id) {
      if (id===2) return padAttack || keys.has(partner()?.attack);
      return actionPointers.has(attackButton) || held('attack');
    },
    movement(id) {
      if (id===2) {
        const map=partner();
        const x=axisX+keys.has(map.right)-keys.has(map.left);
        const y=axisY+keys.has(map.down)-keys.has(map.up);
        const scale=Math.max(1,Math.hypot(x,y));
        return {x:x/scale,y:y/scale};
      }
      let x = stick.x, y = stick.y;
      if (held('left')) x--;
      if (held('right')) x++;
      if (held('up')) y--;
      if (held('down')) y++;
      const length = Math.hypot(x, y);
      if (length > 1) return { x: x / length, y: y / length };
      return { x, y };
    }
  };
}
