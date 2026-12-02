const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('index.html', 'utf8');
const start = source.indexOf('function nearEvidence()');
const end = source.indexOf('function openShop()', start);
assert.ok(start >= 0 && end > start);

function game() {
  const P = { x: 0, z: 0, car: null };
  const S = { cash: 0 };
  const station = { evidence: { x: 0, z: 0, value: 5000, taken: false, mesh: { visible: true } } };
  let heat = 0;
  const ctx = { Math, P, S, station, clearLine: () => true,
    addHeat: () => { heat++; }, toast() {} };
  vm.createContext(ctx);
  vm.runInContext(source.slice(start, end), ctx);
  return { ctx, P, S, station, heat: () => heat };
}

test('evidence can be stolen once on foot for its full value', () => {
  const g = game();
  g.ctx.stealEvidence();
  assert.equal(g.S.cash, 5000);
  assert.equal(g.station.evidence.taken, true);
  assert.equal(g.station.evidence.mesh.visible, false);
  assert.equal(g.heat(), 1);
  g.ctx.stealEvidence();
  assert.equal(g.S.cash, 5000);
  assert.equal(g.heat(), 1);
});

test('evidence requires proximity, a clear path, and being on foot', () => {
  const g = game();
  g.P.x = 2;
  g.ctx.stealEvidence();
  g.P.x = 0;
  g.P.car = {};
  g.ctx.stealEvidence();
  g.P.car = null;
  g.ctx.clearLine = () => false;
  g.ctx.stealEvidence();
  assert.equal(g.S.cash, 0);
  assert.equal(g.station.evidence.taken, false);
});

test('F handles cars while E handles interactions and fists remain available', () => {
  const first = source.indexOf("addEventListener('keydown'");
  const last = source.indexOf("addEventListener('keyup'", first);
  assert.ok(first >= 0 && last > first);
  let handler, entered = 0, exited = 0, interactions = 0, talks = 0, strangerNearby = true;
  const P = { dead: false, car: null, jack: null, wep: 0, owned: [1, 0, 0, 0] };
  const ctx = { P, S: { state: 'play' }, K: {}, toast() {},
    addEventListener(name, fn) { if (name === 'keydown') handler = fn; },
    nearDynamiteSite: () => false,
    nearStrangerDoor: () => false, nearStrangerExit: () => false,
    nearStranger: () => strangerNearby, openStrangerDialogue: () => { talks++; },
    nearEvidence: () => true, stealEvidence: () => { interactions++; },
    nearAmmu: () => false, tryEnter: () => { entered++; P.car = {}; },
    exitCar: () => { exited++; P.car = null; } };
  vm.createContext(ctx);
  vm.runInContext(source.slice(first, last), ctx);
  const key = code => handler({ code, repeat: false, preventDefault() {} });
  key('Digit1');
  assert.equal(P.wep, 0);
  key('KeyE');
  assert.equal(talks, 1);
  assert.equal(interactions, 0);
  strangerNearby = false;
  key('KeyE');
  assert.equal(interactions, 1);
  assert.equal(entered, 0);
  key('KeyF');
  assert.equal(entered, 1);
  key('KeyE');
  assert.equal(exited, 0);
  key('KeyF');
  assert.equal(exited, 1);
  P.owned[1] = 1;
  key('Digit1');
  assert.equal(P.wep, 1);
  key('Digit1');
  assert.equal(P.wep, 0);
});
