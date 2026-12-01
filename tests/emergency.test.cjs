const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('index.html', 'utf8');
function section(start, end) {
  const first = source.indexOf(start), last = source.indexOf(end, first);
  assert.ok(first >= 0 && last > first);
  return source.slice(first, last);
}

function game() {
  class Group {
    constructor() {
      this.children = [];
      this.position = { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } };
      this.rotation = { y: 0 };
      this.visible = true;
    }
    add(child) { this.children.push(child); }
    traverse(fn) { fn(this); for (const child of this.children) fn(child); }
  }
  class Material { dispose() {} }
  class Geometry { setFromPoints() { return this; } dispose() {} }
  class Line { constructor(geometry, material) { this.geometry = geometry; this.material = material; } }
  const math = Object.create(Math);
  math.random = () => .1;
  const scene = new Group();
  scene.remove = child => { scene.children = scene.children.filter(item => item !== child); };
  const P = { x: 0, z: 0, hp: 40, max: 100, dead: false };
  const ctx = {
    Math: math, Set, scene, P, S: { t: 0 }, stores: [], station: { x: 100, z: 100 },
    patrolCars: [], responseCars: [], copCars: [], swatCars: [], patrolFoot: [], footCops: [], swatFoot: [], ROADS: [0, 56],
    spawnResponse: (c, x, z) => { c.alive = true; c.ai = 'response'; c.response = { x, z }; return true; },
    THREE: { Group, Line, LineBasicMaterial: Material, MeshBasicMaterial: Material,
      BufferGeometry: Geometry, Vector3: class { constructor(x, y, z) { Object.assign(this, { x, y, z }); } } },
    MT: () => ({}), BX: () => ({}), wheelGeo: {}, tireM: {}, groundAt: () => 0,
    makeHuman: () => ({ g: new Group() }), pose() {}, toast() {},
    mk(geometry, material, x, y, z, parent) { const g = new Group(); g.geometry = geometry; g.material = material; g.position.set(x, y, z); parent.add(g); return g; },
    moveH(e, dx, dz, speed, dt) { const d = Math.hypot(dx, dz); const step = Math.min(d, speed * dt); e.x += dx / d * step; e.z += dz / d * step; },
    killHuman(patient) { patient.dead = true; }, die() { P.dead = true; },
    updateTraffic() {}, copChoose() {}, parkCop(car) { car.alive = false; },
  };
  vm.createContext(ctx);
  vm.runInContext(section('// ---------- emergency response ----------', 'function civilianWitnesses(') +
    section('function dispatch(', 'function camAlert(') +
    section('function updateResponse(', 'function updatePatrol(') +
    ';globalThis.api={requestMedic,treatPatient,updateEmergency,dispatch,updateResponse,medicalQueue,medicalCalls,chalkMarks,streetScenes};', ctx);
  return ctx;
}

function patient(dead = false) {
  return { kind: 'civ', active: true, dead, x: 1, y: 0, z: 2, hp: dead ? 0 : 10, maxhp: 50,
    H: { body: { rotation: { set() {} }, position: {} } } };
}

test('medics use 90% for injured and 50% for critically wounded patients', () => {
  const g = game();
  g.Math.random = () => .89;
  const injured = patient();
  g.api.treatPatient(injured);
  assert.equal(injured.hp, 50);
  assert.equal(injured.dead, false);
  g.Math.random = () => .9;
  const injuredFail = patient();
  g.api.treatPatient(injuredFail);
  assert.equal(injuredFail.dead, true);
  assert.equal(g.api.chalkMarks.length, 1);
  g.Math.random = () => .49;
  const critical = patient(true);
  g.api.treatPatient(critical);
  assert.equal(critical.dead, false);
  assert.equal(critical.hp, 50);
  g.Math.random = () => .5;
  g.api.treatPatient(patient(true));
  assert.equal(g.api.chalkMarks.length, 2);
});

test('ambulance treats queued patients once and player injuries can be healed', () => {
  const g = game();
  g.api.requestMedic(g.P);
  g.api.requestMedic(g.P);
  assert.equal(g.api.medicalCalls.length, 1);
  g.api.updateEmergency(9.9);
  assert.equal(g.api.medicalQueue.length, 0);
  assert.equal(g.P.hp, 40);
  for (let i = 0; i < 250 && g.P.hp < 100; i++) { g.S.t += .1; g.api.updateEmergency(.1); }
  assert.equal(g.P.hp, 100);
  assert.equal(g.P.medical, false);
  g.P.hp = 60;
  g.api.requestMedic(g.P);
  for (let i = 0; i < 400; i++) { g.S.t += .1; g.api.updateEmergency(.1); }
  assert.equal(g.P.hp, 100);
  assert.equal(g.P.medical, false);
});

test('a failed attempt marks a body above the shop floor', () => {
  const g = game(), e = patient(true);
  g.stores.push({ x: 0, z: 0, th: 0 });
  g.Math.random = () => .5;
  g.api.treatPatient(e);
  assert.equal(g.api.chalkMarks.length, 1);
  assert.ok(g.api.chalkMarks[0].g.position.y > .2);
  g.api.updateEmergency(61);
  assert.equal(g.api.chalkMarks.length, 0);
});

test('stores close only after an officer arrives and reopen after the investigation', () => {
  const g = game(), store = { x: 0, z: 0, th: 0 };
  const car = { x: 100, z: 0, ai: 'patrol', alive: true, hp: 100, driver: { dead: false } };
  g.stores.push(store);
  g.patrolCars.push(car);
  g.api.dispatch(30, 30, 1);
  assert.equal(store.pendingScene, undefined);
  car.gx = undefined;
  g.api.dispatch(1, 1, 1);
  g.api.updateEmergency(1);
  assert.equal(store.cordon, undefined);
  car.x = 10;
  car.driver.dead = true;
  g.api.updateEmergency(1);
  assert.equal(store.cordon, undefined);
  car.driver.dead = false;
  g.api.updateEmergency(1);
  assert.ok(store.cordon);
  g.api.updateEmergency(40);
  g.api.dispatch(1, 1, 1);
  g.api.updateEmergency(.1);
  g.api.updateEmergency(30);
  assert.ok(store.cordon);
  g.api.updateEmergency(31);
  assert.equal(store.cordon, null);
});

test('injury calls wait ten seconds and a death brings a larger police response', () => {
  const g = game(), e = patient();
  g.responseCars.push({}, {}, {}, {});
  g.api.requestMedic(e);
  g.api.updateEmergency(9.9);
  assert.equal(g.responseCars.filter(c => c.alive).length, 0);
  e.dead = true;
  g.api.updateEmergency(.11);
  assert.equal(g.responseCars.filter(c => c.alive).length, 3);
  assert.equal(e.medicalCall, null);
  assert.equal(g.api.streetScenes.length, 0);
  const car = g.responseCars[0];
  Object.assign(car, { x: e.x + 2, z: e.z, gx: e.x, gz: e.z, gt: 180 });
  g.api.updateResponse(car, .1);
  assert.equal(car.ai, 'scene');
  assert.equal(g.api.streetScenes.length, 1);
  g.api.updateResponse(car, 60);
  assert.equal(car.alive, false);
});

test('dispatch scales response units and does not duplicate units on repeated calls', () => {
  const g = game();
  g.responseCars.push({}, {}, {}, {});
  g.api.dispatch(20, 20, 2);
  assert.equal(g.responseCars.filter(c => c.alive).length, 2);
  g.api.dispatch(20, 20, 2);
  assert.equal(g.responseCars.filter(c => c.alive).length, 2);
  g.api.dispatch(20, 20, 3);
  assert.equal(g.responseCars.filter(c => c.alive).length, 3);
});

test('cancelled medical calls do not dispatch after a respawn', () => {
  const g = game();
  g.responseCars.push({}, {});
  g.api.requestMedic(g.P);
  g.P.medical = false;
  g.P.medicalCall = null;
  g.api.updateEmergency(11);
  assert.equal(g.responseCars.filter(c => c.alive).length, 0);
  assert.equal(g.api.medicalCalls.length, 0);
});
