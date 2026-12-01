const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('index.html', 'utf8');
function section(start, end) {
  const first = source.indexOf(start), last = source.indexOf(end, first);
  assert.ok(first >= 0 && last > first, start);
  return source.slice(first, last);
}
function setup() {
  const calls = [], S = { heat: 0, lost: false }, P = { x: 1, z: 1, car: null };
  const ctx = { Math, S, P, civs: [], toast() {}, dispatch: (...a) => calls.push(a),
    clearLine: () => true, crackGlass: (c, n) => { c.crack = n; } };
  vm.createContext(ctx);
  vm.runInContext(
    section('const stars=()', 'function clearWanted()') +
    section('function civilianWitnesses(', 'function copShoot(') +
    section('function shootCar(', 'function fire()') +
    ';globalThis.api={civilianWitnesses,civilianReportTick,shootCar,policeCarCrime,stars}', ctx);
  ctx.calls = calls;
  return ctx;
}
function civ(x, z) {
  return { kind: 'civ', x, z, y: 0, active: true, dead: false, state: 'walk' };
}

test('witnesses flee and a single police call happens after ten seconds', () => {
  const g = setup(), a = civ(2, 2), b = civ(3, 3), victim = civ(0, 0);
  g.civs.push(a, b, victim);
  g.api.civilianWitnesses(0, 0, victim);
  assert.equal(victim.report, undefined);
  assert.equal(a.state, 'flee');
  g.api.civilianReportTick(a, 9.9);
  assert.equal(g.calls.length, 0);
  g.P.x = 100;
  g.api.civilianReportTick(a, .2);
  g.api.civilianReportTick(b, 11);
  assert.equal(g.calls.length, 1);
  assert.equal(g.api.stars(), 1);
  assert.equal(g.S.lost, true);
  assert.equal(g.S.sx, 1);
});

test('blocked or distant witnesses do not report', () => {
  const g = setup(), blocked = civ(2, 2), distant = civ(100, 100);
  g.civs.push(blocked, distant);
  g.clearLine = () => false;
  g.api.civilianWitnesses(0, 0, null);
  assert.equal(blocked.report, undefined);
  assert.equal(distant.report, undefined);
});

test('a witness keeps fleeing and completes the call after other alarms', () => {
  const g = setup(), e = civ(2, 2), noop = () => {};
  e.H = { g: { position: { set: noop }, rotation: {} } };
  g.civs.push(e);
  g.humans = [e];
  g.cars = [];
  g.S.t = 10;
  g.sfx = { scream: noop };
  g.R = (a, b) => a;
  g.moveH = noop;
  g.pose = noop;
  g.retarget = noop;
  vm.runInContext(
    section('let lastScream=0;', 'function hurt(') +
    section('function updateHumans(', 'function updateCars('), g);
  g.api.civilianWitnesses(0, 0, null);
  g.alarmAt(0, 0, 20);
  assert.equal(e.t, 5);
  for (let i = 0; i < 101; i++) g.updateHumans(.1);
  assert.equal(g.calls.length, 1);
  assert.equal(g.api.stars(), 1);
});

test('shot cars show damage, can burn, and police cars cause a wanted level', () => {
  const g = setup(), car = { hp: 100, kind: 'civ' };
  g.api.shootCar(car, 20);
  assert.equal(car.hp, 86);
  assert.equal(car.crack, 1);
  assert.equal(g.api.stars(), 0);
  g.api.shootCar(car, 200);
  assert.equal(car.hp, 0);
  assert.equal(car.burning, true);
  assert.equal(car.stalled, true);
  g.api.shootCar({ hp: 100, kind: 'cop' }, 20);
  assert.equal(g.api.stars(), 1);
});

test('stealing a police car immediately marks the player wanted', () => {
  const g = setup(), noop = () => {};
  const part = { visible: true };
  g.startCar = {};
  g.pose = noop;
  Object.assign(g.P, { h: { g: { position: { set: noop }, rotation: { set: noop }, scale: { setScalar: noop } },
    body: { position: {} }, pistol: part, smg: part, bat: part }, aim: true });
  vm.runInContext(section('function enterCar(', 'function exitCar('), g);
  const car = { kind: 'cop', x: 4, z: 5, inn: { add: noop } };
  g.enterCar(car);
  assert.equal(g.api.stars(), 1);
  assert.equal(g.S.sx, 4);
  assert.equal(car.stolen, true);
});
