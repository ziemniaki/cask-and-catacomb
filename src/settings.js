import { assignable, defaultKeys, applyGraphicsFilter, keyLabel, menuKey } from './preferences.js?v=87';

const actions = {attack:'Attack', interact:'Interact', pause:'Pause', swap:'Swap weapon', dash:'Dash'};
const directions = {up:'Up', down:'Down', left:'Left', right:'Right'};
const labels = {...actions, ...directions};
const tabs = ['Player', 'Graphics', 'Audio', 'Controls'];

export function bindSettings(preferences, getName, save, drawScene) {
  const byId = id => document.getElementById(id);
  const dialog = byId('endSettings'), preview = byId('graphicsPreview');
  const status = byId('bindingStatus'), closeButton = byId('closeSettings');
  const saveButton = byId('settingsSave'), backButton = byId('settingsBack');
  let caller, screen, draftKeys, listening, activeTab;

  for (const button of [saveButton, backButton]) {
    button.addEventListener('pointermove', event => {
      // Keep typing, sliders and key capture with the control being edited.
      if (event.pointerType === 'mouse' && document.activeElement !== button &&
          !document.activeElement?.closest('.settings-content')) button.focus({preventScroll:true});
    });
  }

  const desktopPointer = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
  const controlsTab = byId('tabControls');
  let keyboardUsed = false;

  function updateControlsTab() {
    controlsTab.hidden = !desktopPointer.matches && !keyboardUsed;
    if (controlsTab.hidden && activeTab === 'Controls') {
      showTab('Player');
      if (dialog.open) byId('tabPlayer').focus();
    }
  }

  // A tablet can gain a hardware keyboard without its pointer capabilities changing.
  window.addEventListener('keydown', event => {
    if (keyboardUsed || !event.isTrusted || event.isComposing || !event.code || event.code === 'Unidentified') return;
    if (event.target.isContentEditable || ['INPUT', 'TEXTAREA'].includes(event.target.tagName)) {
      if (!['Tab', 'Escape'].includes(event.key)) return;
    }
    keyboardUsed = true;
    updateControlsTab();
  }, true);
  desktopPointer.addEventListener?.('change', updateControlsTab);
  updateControlsTab();

  function stopListening() {
    if (listening) listening.textContent = keyLabel(draftKeys[listening.dataset.action][listening.dataset.slot]);
    listening = null;
    status.hidden = true;
  }

  function showTab(name) {
    stopListening();
    activeTab = name;
    byId('settingsForm').querySelector('.settings-content').scrollTop = 0;
    for (const tab of tabs) {
      const active = name === tab;
      const button = byId('tab' + tab);
      button.tabIndex = active ? 0 : -1;
      button.setAttribute('aria-selected', String(active));
      byId('panel' + tab).hidden = !active;
    }
  }

  function drawGroup(list, bindings) {
    list.replaceChildren();
    for (const [action, label] of Object.entries(bindings)) {
      const row = document.createElement('div'), keys = document.createElement('div');
      row.className = 'binding-row';
      const title = document.createElement('span');
      title.textContent = label;
      for (const [slot, code] of draftKeys[action].entries()) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.action = action;
        button.dataset.slot = slot;
        button.textContent = keyLabel(code);
        button.setAttribute('aria-label', label + ' · ' + keyLabel(code));
        button.addEventListener('click', () => {
          stopListening();
          listening = button;
          button.textContent = 'Press a key';
        });
        button.addEventListener('blur', () => {
          if (listening === button) stopListening();
        });
        keys.append(button);
      }
      row.append(title, keys);
      list.append(row);
    }
  }

  function drawBindings() {
    drawGroup(byId('actionBindings'), actions);
    drawGroup(byId('directionBindings'), directions);
  }

  function capturePreview() {
    const canvas = byId('gameCanvas');
    const scale = Math.max(preview.width / canvas.width, preview.height / canvas.height);
    if (Number.isFinite(scale)) preview.getContext('2d').drawImage(canvas,
      (preview.width - canvas.width * scale) / 2, (preview.height - canvas.height * scale) / 2,
      canvas.width * scale, canvas.height * scale);
  }

  const toneControls = ['brightness', 'contrast'];
  const sceneToggles = ['compassArrows', 'highDpi', 'performanceMode'];
  const sceneControls = ['fieldOfView', ...sceneToggles];
  const multipliers = [...toneControls, 'fieldOfView'];

  function draftGraphics() {
    const values = {};
    for (const id of sceneToggles) values[id] = byId(id).checked;
    for (const id of multipliers) values[id] = Math.round(byId(id).valueAsNumber * 100);
    return values;
  }

  function updatePreview() {
    for (const id of multipliers) {
      const input = byId(id);
      const value = input.valueAsNumber.toFixed(2);
      byId(id + 'Value').value = value;
      input.setAttribute('aria-valuetext', value);
    }
    applyGraphicsFilter(preview, draftGraphics());
  }

  for (const name of tabs) {
    byId('tab' + name).addEventListener('click', () => showTab(name));
  }

  // Group by rendered row so wrapped bindings and the narrow layout navigate as drawn.
  function panelRows() {
    const rows = [];
    const panel = byId('panel' + activeTab);
    const controls = Array.from(panel.querySelectorAll('input, button'), element => {
      const rect = element.getBoundingClientRect();
      return {element, x:rect.left + rect.width / 2, y:rect.top + rect.height / 2};
    }).sort((a, b) => a.y - b.y || a.x - b.x);
    for (const control of controls) {
      let row = rows.at(-1);
      if (!row || control.y - row[0].y > 2) {
        row = [];
        rows.push(row);
      }
      row.push(control);
    }
    return rows.map(row => row.sort((a, b) => a.x - b.x));
  }

  function navigate(event) {
    const {target} = event;
    // Keep ordinary typing and caret movement in the name field.
    const editingName = target === byId('nextName');
    const key = editingName ? event.key : menuKey(preferences.keys, event.code);
    const tab = byId('tab' + activeTab);
    if (key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) dialog.close();
      return;
    }
    if (key === 'Tab') {
      if (event.shiftKey && target === closeButton) { event.preventDefault(); backButton.focus(); }
      if (!event.shiftKey && target === backButton) { event.preventDefault(); closeButton.focus(); }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (!editingName && !key && ['Enter', ' '].includes(event.key)) event.preventDefault();
    if (event.repeat && (key === 'Enter' || key === ' ')) {
      if (target !== byId('nextName') || key === 'Enter') event.preventDefault();
      return;
    }
    if (target === tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) {
      event.preventDefault();
      const step = key === 'ArrowRight' ? 1 : -1;
      const visibleTabs = tabs.filter(name => !byId('tab' + name).hidden);
      let index = (visibleTabs.indexOf(activeTab) + step + visibleTabs.length) % visibleTabs.length;
      if (key === 'Home') index = 0;
      if (key === 'End') index = visibleTabs.length - 1;
      showTab(visibleTabs[index]);
      byId('tab' + activeTab).focus();
      return;
    }
    if (key === 'Enter' && (target.tagName === 'BUTTON' || target.type === 'checkbox')) {
      event.preventDefault();
      target.click();
      return;
    }
    if (target.type === 'range' && (key === 'ArrowLeft' || key === 'ArrowRight')) {
      event.preventDefault();
      if (key === 'ArrowLeft') target.stepDown();
      else target.stepUp();
      target.dispatchEvent(new Event('input', {bubbles:true}));
      return;
    }
    if ((key === 'ArrowLeft' || key === 'ArrowRight') && target.dataset.action) {
      event.preventDefault();
      const row = panelRows().find(row => row.some(control => control.element === target));
      const column = row.findIndex(control => control.element === target);
      row[column + (key === 'ArrowRight' ? 1 : -1)]?.element.focus();
      return;
    }
    const finishEditing = key === 'Enter' && (target === byId('nextName') || target.type === 'range');
    if (!finishEditing && key !== 'ArrowDown' && key !== 'ArrowUp') return;
    event.preventDefault();
    if (target === tab && key === 'ArrowDown') {
      byId('panel' + activeTab).querySelector('input, button').focus();
      return;
    }
    const rows = [[{element:closeButton}], [{element:tab}], ...panelRows(), [{element:saveButton}], [{element:backButton}]];
    const index = rows.findIndex(row => row.some(control => control.element === target));
    if (index < 0) return;
    const next = rows[index + (key === 'ArrowUp' ? -1 : 1)];
    if (!next) return;
    const current = rows[index].find(control => control.element === target);
    let destination = next[0];
    if (next.length > 1 && current.x !== undefined) {
      for (const control of next) {
        if (Math.abs(control.x - current.x) < Math.abs(destination.x - current.x)) destination = control;
      }
    }
    destination.element.focus();
  }

  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.isComposing) return;
    if (!listening || event.target !== listening) { navigate(event); return; }
    if (event.key === 'Tab') { stopListening(); return; }
    event.preventDefault();
    if (event.repeat) return;
    if (event.key === 'Escape') { stopListening(); return; }
    const {action, slot} = listening.dataset;
    const owner = Object.keys(labels).find(id => draftKeys[id].includes(event.code));
    if (draftKeys[action][slot] === event.code) { stopListening(); return; }
    if (!assignable(event.code) || event.ctrlKey || event.metaKey || event.altKey || owner) {
      status.hidden = false;
      status.textContent = owner ? keyLabel(event.code) + ' is assigned to ' + labels[owner] + '.' : 'Choose another key.';
      return;
    }
    draftKeys[action][slot] = event.code;
    listening.setAttribute('aria-label', labels[action] + ' · ' + keyLabel(event.code));
    stopListening();
  });
  byId('resetControls').addEventListener('click', () => {
    stopListening();
    draftKeys = structuredClone(defaultKeys);
    drawBindings();
  });
  for (const id of sceneControls) byId(id).addEventListener('input', () => {
    drawScene(draftGraphics());
    capturePreview();
    updatePreview();
  });
  for (const id of toneControls) byId(id).addEventListener('input', updatePreview);
  byId('settingsForm').addEventListener('submit', () => {
    save({...draftGraphics(), showFps:byId('showFps').checked, ultra:byId('ultraOnly').checked, sound:byId('soundEffects').checked, keys:draftKeys});
  });
  for (const button of [backButton, closeButton]) button.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    const draft = draftGraphics();
    if (sceneControls.some(id => draft[id] !== preferences[id])) drawScene(preferences);
    stopListening();
    screen.classList.remove('hidden');
    caller.focus({preventScroll:true});
  });
  return (button, overlay) => {
    caller = button;
    screen = overlay;
    byId('nextName').value = getName();
    byId('ultraOnly').checked = preferences.ultra;
    byId('showFps').checked = preferences.showFps;
    byId('soundEffects').checked = preferences.sound;
    for (const id of multipliers) byId(id).value = preferences[id] / 100;
    for (const id of sceneToggles) byId(id).checked = preferences[id];
    capturePreview();
    updatePreview();
    draftKeys = structuredClone(preferences.keys);
    drawBindings();
    showTab('Player');
    screen.classList.add('hidden');
    dialog.showModal();
    byId('tabPlayer').focus();
  };
}
