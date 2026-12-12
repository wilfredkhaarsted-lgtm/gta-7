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
  const clerk = { dead: false, state: 'idle' };
  const register = { x: 0, z: 1.4, hits: 0, broken: false, mesh: { rotation: {}, position: {} } };
  const store = { x: 0, z: 0, th: 0, type: 'mart', st: 'idle', cd: 0, tossed: false, clerk, register };
  const drops = [], reports = [];
  const ctx = { Math, P: { x: 0, y: 0, z: 0, face: 0, wep: 0 }, S: { shake: 0 },
    WEP: [{ range: 1.9, dmg: 12 }, { range: 2.4, dmg: 32 }], stores: [store], humans: [],
    lampData: [], hydData: [], wins: [], groundAt: () => 0, clearLine: () => true,
    RI: a => a, toast() {}, addHeat() {}, civilianWitnesses: (...a) => reports.push(a),
    dropCash: (...a) => drops.push(a), sfx: { thud() {} }, cams: [] };
  vm.createContext(ctx);
  vm.runInContext(section('function punchRegister(', 'function nearestCar(') +
    section('function insideStore(', 'function updatePickups('), ctx);
  return { ctx, store, register, drops, reports };
}

test('fists break a register after three hits and trigger one robbery', () => {
  const g = game();
  g.ctx.meleeHit();
  g.ctx.meleeHit();
  assert.equal(g.register.broken, false);
  assert.equal(g.drops.length, 0);
  g.ctx.meleeHit();
  assert.equal(g.register.broken, true);
  assert.equal(g.drops.length, 3);
  assert.equal(g.store.clerk.state, 'cower');
  assert.equal(g.store.report.identified, false);
  assert.equal(g.reports.length, 1);
  g.ctx.meleeHit();
  assert.equal(g.drops.length, 3);
  g.store.report = null;
  g.ctx.updateStores(131);
  assert.equal(g.register.broken, false);
  assert.equal(g.register.hits, 0);
});

test('register punches require fists, range, line of sight, and an open store', () => {
  const g = game();
  g.ctx.P.wep = 1;
  g.ctx.meleeHit();
  g.ctx.P.wep = 0;
  g.ctx.P.face = Math.PI;
  g.ctx.meleeHit();
  g.ctx.P.face = 0;
  g.ctx.P.z = -4;
  g.ctx.meleeHit();
  g.ctx.P.z = 0;
  g.ctx.clearLine = () => false;
  g.ctx.meleeHit();
  g.ctx.clearLine = () => true;
  g.store.cordon = {};
  g.ctx.meleeHit();
  assert.equal(g.register.hits, 0);
});

test('register robberies retain camera identification and delayed clerk reports', () => {
  const g = game(), calls = [];
  g.ctx.cameraSeesPlayer = () => true;
  g.ctx.cams.push({ store: g.store });
  g.ctx.dispatch = (...args) => calls.push(args);
  g.ctx.stars = () => 0;
  g.ctx.applyHeat = () => {};
  g.ctx.P.car = null;
  g.ctx.P.aim = false;
  g.ctx.P.dead = false;
  for (let i = 0; i < 3; i++) g.ctx.meleeHit();
  g.ctx.updateStores(.1);
  assert.equal(g.store.report.identified, true);
  g.ctx.P.x = 50;
  g.ctx.updateStores(19);
  assert.equal(calls.length, 0);
  g.ctx.updateStores(1.1);
  assert.equal(calls.length, 1);
  assert.equal(g.store.report, null);
});
