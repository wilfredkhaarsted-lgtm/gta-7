const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('index.html', 'utf8');
const start = source.indexOf('function dayCycle('), end = source.indexOf('function updateDayCycle(', start);
assert.ok(start >= 0 && end > start);
const ctx = { Math, clamp: (v, min, max) => Math.max(min, Math.min(max, v)) };
vm.createContext(ctx);
vm.runInContext(source.slice(start, end), ctx);

test('sun and moon move through 10-minute day and night halves', () => {
  const { dayCycle } = ctx;
  assert.ok(dayCycle(150).y > 0);
  assert.ok(dayCycle(450).y > 0);
  assert.ok(dayCycle(750).y < 0);
  assert.ok(dayCycle(1050).y < 0);
  assert.ok(Math.abs(dayCycle(600).y) < 1e-10);
  assert.ok(Math.abs(dayCycle(1200).y) < 1e-10);
  assert.ok(dayCycle(300).day > .99);
  assert.equal(dayCycle(900).day, 0);
  assert.ok(Math.abs(dayCycle(150).x - dayCycle(1350).x) < 1e-10);
});
