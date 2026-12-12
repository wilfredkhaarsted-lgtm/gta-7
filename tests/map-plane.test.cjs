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

test('plane keeps moving around the city during day and night', () => {
  const plane = { position: { set(x, y, z) { Object.assign(this, { x, y, z }); } }, rotation: {} };
  const ctx = { Math, airplane: plane };
  vm.createContext(ctx);
  vm.runInContext(section('function updatePlane(', 'updatePlane(0)'), ctx);
  ctx.updatePlane(0);
  const first = { ...plane.position };
  ctx.updatePlane(600);
  assert.notEqual(plane.position.x, first.x);
  assert.ok(Math.abs(Math.hypot(plane.position.x, plane.position.z) - 110) < 1e-8);
  assert.equal(plane.position.y, 105);
  ctx.updatePlane(1200);
  assert.notEqual(plane.position.z, first.z);
});

test('M opens the city map, clears input and closes without losing play state', () => {
  const draws = [], noop = () => {}, context2d = {
    fillRect(...args) { draws.push({ args, color: this.fillStyle }); }, beginPath: noop, arc: noop, fill: noop,
  };
  const canvas = { width: 900, height: 576, getContext: () => context2d };
  const overlay = { style: {} }, doc = { pointerLockElement: {}, exitPointerLock() { this.pointerLockElement = null; } };
  let handler, lock = 0;
  const ctx = { Math, document: doc, $: id => id === 'mapcanvas' ? canvas : overlay,
    S: { state: 'play', noLock: false }, P: { x: 1, z: 2, aim: true, dead: false },
    K: { KeyW: true }, M: { l: true, r: true, lc: true }, ROADS: [-140, -84, -28, 28, 84, 140],
    storeCol: () => '#3be06a', boxes: [], atms: [], stores: [{ x: 0, z: 0, type: 'mart' }], station: { x: 10, z: 10 },
    reLock() { lock++; }, addEventListener(name, fn) { if (name === 'keydown') handler = fn; } };
  vm.createContext(ctx);
  vm.runInContext(section('function drawCityMap()', "$('mapclose').addEventListener") +
    section("addEventListener('keydown'", "addEventListener('keyup'"), ctx);
  const key = code => handler({ code, repeat: false, preventDefault: noop });
  key('KeyM');
  assert.equal(ctx.S.state, 'map');
  assert.equal(overlay.style.display, 'flex');
  assert.equal(ctx.K.KeyW, false);
  assert.equal(ctx.M.l, false);
  assert.equal(ctx.P.aim, false);
  assert.ok(draws.length > 10);
  assert.equal(draws.some(draw => draw.color === '#ff45df'), false);
  assert.equal(doc.pointerLockElement, null);
  key('KeyM');
  assert.equal(ctx.S.state, 'play');
  assert.equal(overlay.style.display, 'none');
  assert.equal(lock, 1);
  key('KeyM');
  key('Escape');
  assert.equal(ctx.S.state, 'play');
  ctx.S.destination = { x: 100, z: -130 };
  key('KeyM');
  assert.ok(draws.some(draw => draw.color === '#ff45df'));
  key('KeyM');
});

test('the initial day-cycle time is in daylight', () => {
  const start = source.indexOf('let dayClock='), end = source.indexOf('function updateDayCycle(', start);
  const ctx = { Math, clamp: (v, min, max) => Math.max(min, Math.min(max, v)) };
  vm.createContext(ctx);
  vm.runInContext(source.slice(start, end) + ';globalThis.initial=dayCycle(dayClock)', ctx);
  assert.ok(ctx.initial.y > 0);
  assert.ok(ctx.initial.day > 0);
});
