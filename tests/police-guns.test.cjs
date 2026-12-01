const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('index.html', 'utf8');
const start = source.indexOf('function surrendering()');
const end = source.indexOf('function updateCars(dt)', start);
assert.ok(start >= 0 && end > start);

for (const swat of [false, true]) {
  test(`${swat ? 'SWAT' : 'regular'} officers shoot only at three or more stars`, () => {
    let level = 1, shots = 0, hits = 0;
    const noop = () => {};
    const H = { g: { position: { set: noop }, rotation: {} }, pistol: {}, smg: {}, flash: {} };
    const e = { kind: 'cop', active: true, dead: false, state: 'chase', swat, armed: true,
      x: 0, z: 10, yaw: 0, fireT: 0, H };
    const ctx = { Math, humans: [e], civs: [], P: { x: 0, z: 0, y: 0, vx: 0, vz: 0, onGround: true, dead: false },
      K: {}, M: {}, die: noop,
      S: { lost: false, t: 0 }, stars: () => level, chasePos: () => [0, 0],
      copShoot: () => { shots++; }, hurtPlayer: () => { hits++; },
      moveH: noop, pose: noop, clearLine: () => true, wrap: x => x, R: () => 1,
      sfx: { thud: noop } };
    vm.createContext(ctx);
    vm.runInContext(source.slice(start, end), ctx);
    ctx.updateHumans(.1);
    assert.equal(shots, 0);
    assert.equal(e.armed, false);
    assert.equal(H.pistol.visible || H.smg.visible, false);
    level = 2;
    ctx.updateHumans(.1);
    assert.equal(shots, 0);
    level = 3;
    ctx.updateHumans(.1);
    assert.equal(shots, 1);
    assert.equal(swat ? H.smg.visible : H.pistol.visible, true);
    level = 1;
    ctx.updateHumans(.1);
    assert.equal(shots, 1);
    assert.equal(H.pistol.visible || H.smg.visible, false);
    e.z = 1;
    e.fireT = 0;
    ctx.updateHumans(.1);
    assert.equal(hits, 1);
  });
}
