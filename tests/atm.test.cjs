const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function game() {
  const source = fs.readFileSync('index.html', 'utf8');
  const start = source.indexOf('let atmRobbery=null;');
  const end = source.indexOf('// cash pickups', start);
  assert.ok(start >= 0 && end > start);
  const atm = { x: 0, z: 0, store: {}, cool: 0, alarm: 0 };
  const calls = [], messages = [];
  const ctx = { Math, atms: [atm], P: { x: 0, z: 1, y: .25, car: null, dead: false },
    S: { cash: 0 }, groundAt: () => .25, clearLine: () => true,
    civilianWitnesses: () => calls.push('witness'), dispatch: () => calls.push('dispatch'),
    RI: () => 500, sfx: { chime() {} }, toast: text => messages.push(text) };
  vm.createContext(ctx);
  vm.runInContext(source.slice(start, end), ctx);
  return { ctx, atm, calls, messages };
}

test('ATM pays once after five seconds, calls police after ten and has a cooldown', () => {
  const { ctx, atm, calls } = game();
  assert.equal(ctx.nearAtm(), atm);
  ctx.startAtmRobbery(atm);
  ctx.updateAtms(4);
  assert.equal(ctx.S.cash, 0);
  ctx.updateAtms(1);
  assert.equal(ctx.S.cash, 500);
  ctx.startAtmRobbery(atm);
  ctx.updateAtms(5);
  assert.equal(ctx.S.cash, 500);
  assert.deepEqual(calls, ['witness', 'dispatch']);
  ctx.updateAtms(175);
  ctx.startAtmRobbery(atm);
  ctx.updateAtms(5);
  assert.equal(ctx.S.cash, 1000);
});

test('leaving or police closing the scene interrupts robbery without payout', () => {
  const { ctx, atm, calls } = game();
  ctx.startAtmRobbery(atm);
  ctx.P.x = 5;
  ctx.updateAtms(5);
  assert.equal(ctx.S.cash, 0);
  ctx.P.x = 0;
  ctx.startAtmRobbery(atm);
  atm.store.cordon = true;
  ctx.updateAtms(5);
  assert.equal(ctx.S.cash, 0);
  assert.deepEqual(calls, ['witness', 'witness', 'dispatch']);
});
