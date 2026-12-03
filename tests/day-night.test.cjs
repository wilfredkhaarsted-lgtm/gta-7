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

test('random weather transitions between clear, cloudy, and rain with visible rain', () => {
  const start = source.indexOf('function updateWeather('), end = source.indexOf('function updateDayCycle(', start);
  const weather = { type: 'clear', cover: 0, target: 0, rain: 0, rainTarget: 0, timer: 0 };
  const positions = new Float32Array(6), clouds = [{ position: { set() {} } }];
  const context = {
    S: { state: 'play', t: 1 }, P: { x: 0, y: 0, z: 0, car: null }, weather,
    weatherNames: ['clear', 'cloudy', 'rain'], pick: options => options.includes('rain') ? 'rain' : options[0],
    R: (min, max) => (min + max) / 2, toast() {}, Math,
    cloudMaterial: {}, clouds, rainLines: { visible: false }, rainMaterial: {},
    RAIN_COUNT: 1, rainHeights: new Float32Array([10]), rainPositions: positions,
    rainGeometry: { attributes: { position: { needsUpdate: false } } }
  };
  vm.createContext(context);
  vm.runInContext(source.slice(start, end) + ';globalThis.tick=updateWeather;', context);
  context.tick(1);
  assert.equal(weather.type, 'rain');
  assert.equal(weather.rainTarget, 1);
  assert.ok(weather.cover > 0);
  assert.equal(context.rainLines.visible, true);
  assert.ok(positions[1] > positions[4]);
  weather.timer = 0;
  context.pick = options => options.includes('cloudy') ? 'cloudy' : options[0];
  context.tick(1);
  assert.equal(weather.type, 'cloudy');
  assert.equal(weather.target, .58);
  weather.timer = 0;
  context.pick = options => options[0];
  context.tick(1);
  assert.equal(weather.type, 'clear');
  assert.equal(weather.target, 0);
});
