const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('index.html', 'utf8');
function open(g) {
  g.api.openStrangerDialogue();
  g.api.endStrangerCutscene();
}
function setup() {
  const elements = {
    dialogue: { style: {} },
    cutbars: { style: {} },
    hud: { style: {} },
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
    emit() {}, poolFire: {}, poolBSmoke: {}, sfx: { boom() {} }, R: () => 0, pick: a => a[0],
    tone() {}, addHeat() {}, hurtPlayer() { ctx.killed = true; }, M: {}, camera: { updateProjectionMatrix() {} },
    Math,
    S: { state: 'play', noLock: true },
    P: { x: 16, y: 0, z: 21.6, car: null, aim: true, h: { g: { visible: true, position: { set() {} } } } },
    K: {},
    boxes: [],
    stranger: { x: 14, y: 0, z: 21.6 },
    strangerDestination: { x: 100, z: -130, entry: { x: 500, z: 7 }, exit: { x: 500, z: 8.5 },
      door: { x: 500, z: -8, open: false, pivot: { rotation: {} }, box: {} },
      site: { x: 500, z: -13 }, bundle: { visible: false } },
    destinationMarker: { visible: false, position: { set() {} } },
    groundAt: () => 0.25,
    clearLine: () => true,
    exitCar() { ctx.P.car = null; },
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
    ';globalThis.api={nearStranger,openStrangerDialogue,answerStranger,closeStrangerDialogue,endStrangerCutscene,updateDynamiteFuse,updateStrangerDestination,nearStrangerDoor,openStrangerDoor,nearStrangerExit,leaveStrangerBuilding,nearDynamiteSite,placeDynamite}', ctx);
  return ctx;
}

test('dialogue markup includes the elements updated by its interaction code', () => {
  for (const id of ['dialogue', 'dialogue-text', 'dialogue-hint', 'dialogue-choices', 'strangerVoice', 'cutbars', 'fuse']) {
    assert.match(source, new RegExp(`id="${id}"`));
  }
});

test('stranger interaction is limited to nearby players on foot', () => {
  const g = setup();
  assert.equal(g.api.nearStranger(), true);
  g.P.car = { x: 100, z: -130 };
  assert.equal(g.api.nearStranger(), false);
  g.P.car = null;
  g.P.x = 40;
  assert.equal(g.api.nearStranger(), false);
});

test('conversation opens with voice and offers two replies', () => {
  const g = setup();
  open(g);
  assert.equal(g.S.state, 'dialogue');
  assert.equal(g.elements.dialogue.style.display, 'flex');
  assert.equal(g.elements.strangerVoice.src, 'assets/stranger-1.mp3');
  assert.equal(g.elements['dialogue-choices'].children.length, 2);

  g.elements['dialogue-choices'].children[0].handler();
  assert.equal(g.elements.strangerVoice.  src, 'assets/stranger-3.mp3');
  assert.equal(g.S.destination, g.strangerDestination);
  assert.equal(g.destinationMarker.visible, true);
  assert.equal(g.S.hasDynamite, true);
  assert.equal(g.S.strangerMission, 'travel');
  assert.equal(g.elements['dialogue-choices'].children.length, 1);
  g.api.closeStrangerDialogue();
  assert.equal(g.S.state, 'play');
  assert.equal(g.elements.dialogue.style.display, 'none');
});

test('second reply plays its matching voice clip', () => {
  const g = setup();
  open(g);
  g.elements['dialogue-choices'].children[1].handler();
  assert.equal(g.elements.strangerVoice.  src, 'assets/stranger-2.mp3');
  assert.equal(g.S.destination, undefined);
  assert.equal(g.S.hasDynamite, undefined);
  assert.equal(g.destinationMarker.visible, false);
});

test('arrival teleports the player inside, opens the room and allows one placement', () => {
  const g = setup();
  open(g);
  g.api.answerStranger(0);
  g.api.closeStrangerDialogue();
  g.api.placeDynamite();
  assert.equal(g.S.strangerMission, 'travel');
  Object.assign(g.P, { x: 100, z: -130 });
  g.P.car = { x: 100, z: -130 };
  g.api.updateStrangerDestination();
  assert.equal(g.P.car, null);
  assert.equal(g.S.strangerMission, 'inside');
  assert.equal(g.S.strangerInterior, true);
  assert.equal(g.P.x, g.strangerDestination.entry.x);
  assert.equal(g.S.destination, g.strangerDestination.site);
  g.api.placeDynamite();
  assert.equal(g.S.hasDynamite, true);
  Object.assign(g.P, { x: 500, z: -7 });
  g.boxes.push(g.strangerDestination.door.box);
  g.api.openStrangerDoor();
  assert.equal(g.strangerDestination.door.open, true);
  assert.equal(g.boxes.length, 0);
  Object.assign(g.P, g.strangerDestination.site);
  g.api.placeDynamite();
  assert.equal(g.S.strangerMission, 'placed');
  assert.equal(g.S.hasDynamite, false);
  assert.equal(g.S.destination, null);
  assert.equal(g.destinationMarker.visible, false);
  assert.equal(g.strangerDestination.bundle.visible, true);
  Object.assign(g.P, { x: 14, z: 21.6 });
  open(g);
  g.api.answerStranger(0);
  assert.equal(g.S.hasDynamite, false);
});

test('leaving the interior does not immediately teleport the player back inside', () => {
  const g = setup();
  open(g);
  g.api.answerStranger(0);
  g.api.closeStrangerDialogue();
  Object.assign(g.P, { x: 100, z: -130 });
  g.api.updateStrangerDestination();
  Object.assign(g.P, g.strangerDestination.exit);
  g.api.leaveStrangerBuilding();
  assert.equal(g.S.strangerInterior, false);
  assert.equal(g.S.destination, g.strangerDestination);
  g.api.updateStrangerDestination();
  assert.equal(g.S.strangerInterior, false);
  g.P.x += 5;
  g.api.updateStrangerDestination();
  g.P.x -= 5;
  g.api.updateStrangerDestination();
  assert.equal(g.S.strangerInterior, true);
});

test('opening the conversation starts a skippable cutscene before the reply card', () => {
  const g = setup();
  g.api.openStrangerDialogue();
  assert.equal(g.S.cut, 0);
  assert.equal(g.elements.dialogue.style.display, 'none');
  assert.equal(g.elements.cutbars.style.display, 'block');
  g.api.answerStranger(0);
  assert.equal(g.S.strangerMission, undefined);
  g.api.endStrangerCutscene();
  assert.equal(g.S.cut, null);
  assert.equal(g.elements.dialogue.style.display, 'flex');
});

test('placed dynamite counts down 20 seconds then starts a collapse cutscene', () => {
  const g = setup();
  open(g);
  g.api.answerStranger(0);
  g.api.closeStrangerDialogue();
  Object.assign(g.P, { x: 100, z: -130 });
  g.api.updateStrangerDestination();
  Object.assign(g.P, g.strangerDestination.site);
  g.api.placeDynamite();
  assert.equal(g.S.fuse, 20);
  g.api.updateDynamiteFuse(19);
  assert.ok(g.S.fuse > 0 && g.S.cin === undefined);
  g.api.updateDynamiteFuse(2);
  assert.equal(g.S.strangerMission, 'done');
  assert.equal(g.S.state, 'cin');
  assert.equal(g.S.cin.inside, true);
});
