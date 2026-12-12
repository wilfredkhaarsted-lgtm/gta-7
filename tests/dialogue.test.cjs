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
  class Group {
    constructor() {
      this.children = [];
      this.position = { set(x, y, z) { Object.assign(this, { x, y, z }); } };
      this.rotation = { set() {}, x: 0, y: 0, z: 0 };
    }
    add(child) { this.children.push(child); }
  }
  const elements = {
    dialogue: { style: {} },
    cutbars: { style: {} },
    hud: { style: {} },
    blackout: { style: {} },
    dead: { style: {} },
    dt: { textContent: '' },
    dsub: { textContent: '' },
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
    emit() {}, poolFire: {}, poolBSmoke: {}, poolCollapse: {}, poolRubble: {}, updateFx() {}, sfx: { boom() {}, crunch() {} }, R: () => 0, pick: a => a[0], stars: () => 0, radioTick() {},
    THREE: { Group, MeshStandardMaterial: class {}, MeshBasicMaterial: class {} },
    scene: { add() {}, remove() {} }, BX: () => ({}), MT: () => ({}), wheelGeo: {},
    mk(_geometry, _material, _x, _y, _z, parent) { const mesh = { visible: true, position: { set() {} } }; parent.add(mesh); return mesh; },
    makeSceneTape: () => ({}), streetScenes: [], collapseSites: [],
    makeHuman: () => ({ g: new Group() }), pose() {}, alarmAt() {},
    dispatch(x, z, n) { ctx.dispatched = { x, z, n }; },
    tone() {}, addHeat() { ctx.heatCalls = (ctx.heatCalls || 0) + 1; }, hurtPlayer() { ctx.killed = true; }, M: {}, camera: { position: { set() {} }, lookAt() {}, updateProjectionMatrix() {} },
    Math,
    S: { state: 'play', noLock: true, heat: 0, cash: 0 },
    P: { x: 16, y: 0, z: 21.6, hp: 100, car: null, aim: true, h: { g: { visible: true, position: { set() {} } } } },
    K: {},
    boxes: [],
    stranger: { x: 14, y: 0, z: 21.6 },
    strangerDestination: { x: 100, z: -130, cx: 100, cz: -130, bw: 16, bd: 16, bh: 48, side: 1, tbox: {}, tower: { visible: true, position: { set() {} }, rotation: {}, scale: {}, userData: { extras: [] } }, debris: [], entry: { x: 500, z: 7 }, exit: { x: 500, z: 8.5 },
      door: { x: 500, z: -8, open: false, pivot: { rotation: {} }, box: {} },
      site: { x: 500, z: -13 }, bundle: { visible: false } },
    destinationMarker: { visible: false, position: { set() {} } },
    groundAt: () => 0.25,
    clearLine: () => true,
    exitCar() { ctx.P.car = null; },
    settings: { volume: 0.6 }, location: { protocol: 'https:' },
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
  const dieStart = source.indexOf('function die(');
  const dieEnd = source.indexOf('\nfunction respawn(', dieStart);
  vm.runInContext(source.slice(dieStart, dieEnd) + ';globalThis.die=die;', ctx);
  const first = source.indexOf('function nearStranger()');
  const last = source.indexOf('function stealEvidence()', first);
  assert.ok(first >= 0 && last > first);
  vm.runInContext(source.slice(first, last) +
    ';globalThis.api={nearStranger,openStrangerDialogue,answerStranger,closeStrangerDialogue,endStrangerCutscene,updateDynamiteFuse,updateStrangerDestination,nearStrangerDoor,openStrangerDoor,nearStrangerExit,leaveStrangerBuilding,nearDynamiteSite,placeDynamite,startCollapse,collapseTower,finishCollapse,updateCinematic,updateCollapseResponse,updateTowerDebris}', ctx);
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

test('exterior tower collapse cutscene is under five seconds', () => {
  const g = setup();
  g.api.startCollapse();
  assert.equal(g.S.state, 'cin');
  assert.equal(g.S.cin.len, 4.5);
  assert.equal(g.S.cin.piecesStarted, false);
});

test('the tower falls fully before breaking into debris', () => {
  const g = setup();
  const piece = { mesh: { visible: false, position: { set() {} }, rotation: { set() {} } },
    x: 103, y: 8, z: -130, half: 2, on: false };
  g.strangerDestination.debris = [piece];
  g.api.startCollapse();
  g.api.updateCinematic(2.79);
  assert.equal(g.strangerDestination.tower.visible, true);
  assert.ok(g.strangerDestination.tower.scale.y < 1);
  assert.equal(piece.mesh.visible, false);
  g.api.updateCinematic(.02);
  assert.equal(g.strangerDestination.tower.visible, false);
  assert.equal(g.strangerDestination.tbox.h, 3.3);
  assert.equal(piece.mesh.visible, true);
  assert.equal(piece.on, true);
  assert.equal(g.dispatched, undefined);
  assert.equal(g.streetScenes.length, 0);
  assert.equal(g.S.heat, 0);
  assert.equal(g.heatCalls || 0, 0);
});

test('emergency services arrive after ten seconds and close the site only after arrival', () => {
  const g = setup();
  g.api.collapseTower(g.strangerDestination);
  g.api.updateCollapseResponse(9.9);
  assert.equal(g.dispatched, undefined);
  assert.equal(g.streetScenes.length, 0);
  g.api.updateCollapseResponse(.11);
  assert.equal(g.dispatched.n, 3);
  assert.equal(g.collapseSites[0].vehicles.length, 2);
  assert.equal(g.streetScenes.length, 0);
  assert.ok(g.collapseSites[0].people.every(person => !person.visible));
  g.api.updateCollapseResponse(3.9);
  assert.equal(g.streetScenes.length, 0);
  g.api.updateCollapseResponse(.1);
  assert.equal(g.streetScenes.length, 1);
  assert.ok(g.collapseSites[0].people.every(person => person.visible));
  assert.equal(g.heatCalls || 0, 0);
});

test('collapsing the tower dispatches police without giving the player wanted heat', () => {
  const g = setup();
  g.S.cin = { inside: false, piecesStarted: true, vis: true };
  g.api.finishCollapse();
  assert.equal(g.S.state, 'play');
  assert.equal(g.S.cash, 5000);
  assert.equal(g.S.heat, 0);
  assert.equal(g.heatCalls || 0, 0);
});

test('dying in the collapsing building shows WASTED and a black mission-failed screen', () => {
  const g = setup();
  g.S.strangerInterior = true;
  g.S.cin = { inside: true, vis: true };
  g.api.finishCollapse();
  assert.equal(g.S.state, 'dead');
  assert.equal(g.elements.dt.textContent, 'WASTED');
  assert.match(g.elements.dsub.textContent, /MISSION FAILED/);
  assert.equal(g.elements.dead.style.background, '#000');
  assert.equal(g.S.heat, 0);
  assert.equal(g.heatCalls || 0, 0);
});
