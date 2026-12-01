const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('index.html', 'utf8');
function section(start, end) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first);
  assert.ok(first >= 0 && last > first, `Missing game section: ${start}`);
  return source.slice(first, last);
}

function game() {
  const S = { state: 'play', heat: 0, t: 10, pend: null, lost: false, seenT: 0, sus: 0, wT: 0 };
  const P = { x: 0, z: 0, car: null, dead: false, aim: true, wep: 2, jack: null };
  const camera = { x: 0, z: 0, yaw: 0, rng: 4.5, half: .5, dead: false, alert: 0 };
  const noop = () => {};
  const context = {
    S, P, Math, cams: [camera], wit: [{ k: 'cam', cm: camera }], _wo: {},
    humans: [], cars: [], stores: [], patrolCars: [], responseCars: [], copCars: [], swatCars: [],
    footCops: [], swatFoot: [], patrolFoot: [],
    bloodAt: noop, pose: noop, dropCash: noop, toast: noop, emit: noop, crashFx: noop, civilianWitnesses: noop,
    requestMedic: noop, queueCrimeScene: noop, reportCrash: noop,
    spawnResponse: (c, x, z) => { c.alive = true; c.ai = 'response'; c.response = { x, z }; return true; },
    aimingAt: () => true, poolSpark: {},
    sfx: { thud: noop, scream: noop, chirp: noop, buzz: noop, beep: noop },
    R: (a, b) => (a + b) / 2, RI: (a) => a,
    wrap: (a) => Math.atan2(Math.sin(a), Math.cos(a)),
    clearLine: () => true,
  };
  vm.createContext(context);
  vm.runInContext(
    section('const stars=()', 'function hurtPlayer(') +
    section('function hurtCar(', 'function carStep(') +
    section('function insideStore(', 'function updatePickups(') +
    section('function wInfo(w,o)', 'function heatDecay(dt)') +
    ';globalThis.api={hurt,hurtCar,updateStores,witnessTick,stars};', context);
  return { ...context, camera, api: context.api };
}

function person(kind, hp = 100) {
  return { kind, hp, active: true, dead: false, x: 0, y: 0, z: 1,
    H: { body: { rotation: { set() {} }, position: {} } } };
}

test('weapons and stolen cars do not trigger a camera without violence', () => {
  const g = game();
  g.P.z = 1;
  for (let i = 0; i < 50; i++) g.api.witnessTick(.1);
  g.P.car = { x: 0, z: 1, sp: 30, stolen: true, hp: 10 };
  for (let i = 0; i < 50; i++) g.api.witnessTick(.1);
  assert.equal(g.api.stars(), 0);
  assert.equal(g.camera.alert, 0);
});

test('witnessed player violence alerts police, including attacks on clerks', () => {
  for (const kind of ['civ', 'cop', 'clerk']) {
    const g = game();
    g.P.z = 1;
    g.api.hurt(person(kind), 10, 0, 0, true);
    g.api.witnessTick(.1);
    assert.ok(g.api.stars() > 0, kind);
    assert.ok(g.camera.alert > 0, kind);
  }
});

test('unwitnessed or non-player violence does not immediately alert police', () => {
  const g = game();
  g.P.z = 10;
  g.api.hurt(person('civ'), 200, 0, 0, true);
  g.api.witnessTick(.1);
  assert.equal(g.api.stars(), 0);
  g.S.pend = null;
  g.P.z = 1;
  g.api.hurt(person('civ'), 200, 0, 0, false);
  g.api.witnessTick(.1);
  assert.equal(g.api.stars(), 0);
  assert.equal(g.camera.alert, 0);
});

test('robbery without hurting anyone does not alert police', () => {
  const g = game();
  g.P.z = 1;
  const clerk = person('clerk');
  const store = { type: 'jewel', x: 0, z: 0, th: 0, clerk, st: 'idle', cd: 0, look: 0, w2: (x, z) => [x, z] };
  clerk.store = store;
  g.stores.push(store);
  for (let i = 0; i < 120; i++) {
    g.api.updateStores(.1);
    g.api.witnessTick(.1);
  }
  assert.equal(store.st, 'cool');
  assert.equal(g.api.stars(), 0);
  assert.equal(g.camera.alert, 0);
});

test('clerk reports anonymously after 20 continuous seconds outside', () => {
  const g = game();
  const clerk = person('clerk');
  const store = { type: 'mart', x: 0, z: 0, th: 0, clerk, st: 'idle', cd: 0, look: 0, w2: (x, z) => [x, z] };
  clerk.store = store;
  g.stores.push(store);
  g.responseCars.push({}, {}, {});
  g.P.z = 1;
  for (let i = 0; i < 30; i++) g.api.updateStores(.1);
  g.P.z = 30;
  for (let i = 0; i < 190; i++) g.api.updateStores(.1);
  assert.equal(g.responseCars.filter(c => c.alive).length, 0);
  g.P.z = 1;
  g.api.updateStores(.1);
  g.P.z = 30;
  for (let i = 0; i < 201; i++) g.api.updateStores(.1);
  assert.equal(g.responseCars.filter(c => c.alive).length, 2);
  assert.equal(g.api.stars(), 0);
});

test('a camera recording identifies the robber even if destroyed later', () => {
  const g = game();
  const clerk = person('clerk');
  const store = { type: 'jewel', x: 0, z: 0, th: 0, clerk, st: 'idle', cd: 0, look: 0, w2: (x, z) => [x, z] };
  clerk.store = store;
  g.camera.store = store;
  g.stores.push(store);
  g.P.z = 1;
  for (let i = 0; i < 30; i++) g.api.updateStores(.1);
  assert.equal(store.report.identified, true);
  g.camera.dead = true;
  g.P.z = 100;
  for (let i = 0; i < 201; i++) g.api.updateStores(.1);
  assert.equal(g.api.stars(), 1);
  assert.equal(g.S.lost, true);
  assert.equal(g.S.sz, 0);
});

test('a camera that never sees the robber cannot identify them', () => {
  const g = game();
  const clerk = person('clerk');
  const store = { type: 'jewel', x: 0, z: 0, th: 0, clerk, st: 'idle', cd: 0, look: 0, w2: (x, z) => [x, z] };
  clerk.store = store;
  g.camera.store = store;
  g.camera.yaw = Math.PI;
  g.stores.push(store);
  g.P.z = 1;
  for (let i = 0; i < 30; i++) g.api.updateStores(.1);
  assert.equal(store.report.identified, false);
  g.P.z = 100;
  for (let i = 0; i < 201; i++) g.api.updateStores(.1);
  assert.equal(g.api.stars(), 0);
  assert.ok(g.S.dsp);
});

test('a dead clerk cannot make a delayed report', () => {
  const g = game();
  const clerk = person('clerk');
  const store = { type: 'mart', x: 0, z: 0, th: 0, clerk, st: 'idle', cd: 0, look: 0, w2: (x, z) => [x, z] };
  clerk.store = store;
  g.stores.push(store);
  g.P.z = 1;
  for (let i = 0; i < 30; i++) g.api.updateStores(.1);
  clerk.dead = true;
  g.P.z = 100;
  for (let i = 0; i < 201; i++) g.api.updateStores(.1);
  assert.equal(store.report, null);
  assert.equal(g.S.dsp, undefined);
});

test('car damage alone does not create wanted heat', () => {
  const g = game();
  g.P.car = { x: 0, y: 0, z: 1, hp: 100, dmgAcc: 0 };
  g.S.shake = 0;
  g.api.hurtCar(g.P.car, 8);
  g.api.witnessTick(.1);
  assert.equal(g.api.stars(), 0);
  assert.equal(g.camera.alert, 0);
});

test('police response remains small at low and high wanted levels', () => {
  for (const [level, cars, swat, officers] of [[1, 1, 0, 1], [5, 2, 1, 4]]) {
    const math = Object.create(Math);
    math.random = () => .1;
    const context = {
      Math: math, S: {}, P: { x: 0, z: 0 }, copCars: [], swatCars: [],
      blockCars: [], footCops: [], swatFoot: [], stars: () => level,
      anc: () => ({ x: 0, z: 0 }), RI: () => 0, pick: () => 1, bc: () => 30,
      deployStrip() {}, deployBlock() {}, removeCop() {}, deactivate() {},
    };
    context.spawnCruiser = (big) => (big ? context.swatCars : context.copCars).push({ alive: true, x: 0, z: 0 });
    context.spawnFoot = () => context.footCops.push({ active: true, x: 0, z: 0 });
    vm.createContext(context);
    vm.runInContext(section('let mgrT=0,', '// ---------- population ----------'), context);
    for (let i = 0; i < 10; i++) context.manageCops(1.2);
    assert.equal(context.copCars.length, cars);
    assert.equal(context.swatCars.length, swat);
    assert.equal(context.footCops.length, officers);
  }
});
