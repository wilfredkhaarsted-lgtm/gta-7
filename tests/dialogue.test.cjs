const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('index.html', 'utf8');
function setup() {
  const elements = {
    dialogue: { style: {} },
    'dialogue-text': { textContent: '' },
    'dialogue-hint': { textContent: '' },
    'dialogue-choices': {
      children: [],
      replaceChildren() { this.children = []; },
      appendChild(button) { this.children.push(button); }
    },
    strangerVoice: {
      pause() {},
      play() { return Promise.resolve(); },
      currentTime: 0,
      volume: 0,
      src: ''
    }
  };
  const ctx = {
    Math,
    S: { state: 'play', noLock: true },
    P: { x: 16, y: 0, z: 21.6, car: null, aim: true },
    stranger: { x: 14, y: 0, z: 21.6 },
    strangerDestination: { x: 100, z: -130 },
    destinationMarker: { visible: false },
    settings: { volume: 0.6 },
    document: {
      pointerLockElement: null,
      createElement() {
        return {
          addEventListener(_type, handler) { this.handler = handler; }
        };
      }
    },
    $: id => elements[id],
    elements,
    toast() {},
    reLock() {}
  };
  vm.createContext(ctx);
  const first = source.indexOf('function nearStranger()');
  const last = source.indexOf('function stealEvidence()', first);
  assert.ok(first >= 0 && last > first);
  vm.runInContext(source.slice(first, last) +
    ';globalThis.api={nearStranger,openStrangerDialogue,answerStranger,closeStrangerDialogue,updateStrangerDestination}', ctx);
  return ctx;
}

test('dialogue markup includes the elements updated by its interaction code', () => {
  for (const id of ['dialogue', 'dialogue-text', 'dialogue-hint', 'dialogue-choices', 'strangerVoice']) {
    assert.match(source, new RegExp(`id="${id}"`));
  }
});

test('stranger interaction is limited to nearby players on foot', () => {
  const g = setup();
  assert.equal(g.api.nearStranger(), true);
  g.P.car = {};
  assert.equal(g.api.nearStranger(), false);
  g.P.car = null;
  g.P.x = 40;
  assert.equal(g.api.nearStranger(), false);
});

test('conversation opens with voice and offers two replies', () => {
  const g = setup();
  g.api.openStrangerDialogue();
  assert.equal(g.S.state, 'dialogue');
  assert.equal(g.elements.dialogue.style.display, 'flex');
  assert.equal(g.elements.strangerVoice.src, 'assets/stranger-1.mp3');
  assert.equal(g.elements['dialogue-choices'].children.length, 2);

  g.elements['dialogue-choices'].children[0].handler();
  assert.equal(g.elements.strangerVoice.  src, 'assets/stranger-3.mp3');
  assert.equal(g.S.destination, g.strangerDestination);
  assert.equal(g.destinationMarker.visible, true);
  assert.equal(g.elements['dialogue-choices'].children.length, 1);
  g.api.closeStrangerDialogue();
  assert.equal(g.S.state, 'play');
  assert.equal(g.elements.dialogue.style.display, 'none');
});

test('second reply plays its matching voice clip', () => {
  const g = setup();
  g.api.openStrangerDialogue();
  g.elements['dialogue-choices'].children[1].handler();
  assert.equal(g.elements.strangerVoice.  src, 'assets/stranger-2.mp3');
  assert.equal(g.S.destination, undefined);
  assert.equal(g.destinationMarker.visible, false);
});

test('destination stays active until the player reaches it on foot or in a car', () => {
  for (const inCar of [false, true]) {
    const g = setup();
    g.api.openStrangerDialogue();
    g.api.answerStranger(0);
    g.api.updateStrangerDestination();
    assert.equal(g.destinationMarker.visible, true);
    if (inCar) g.P.car = { ...g.strangerDestination };
    else Object.assign(g.P, g.strangerDestination);
    g.api.updateStrangerDestination();
    assert.equal(g.S.destination, null);
    assert.equal(g.destinationMarker.visible, false);
  }
});
