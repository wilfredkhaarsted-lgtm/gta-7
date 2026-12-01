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
function vector(x = 0, y = 0, z = 0) {
  return { x, y, z, clone() { return vector(this.x, this.y, this.z); },
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; } };
}
function mesh(x = 0, y = 0, z = 0) {
  return { position: vector(x, y, z), rotation: vector(), scale: vector(1, 1, 1), visible: true };
}
function game() {
  const ctx = { Math, Number, P: { x: 100, z: 100 }, S: { t: 1, shake: 0 },
    R: (a, b) => (a + b) / 2, RI: () => 0, poolGlass: {}, emit() {}, crackGlass() {},
    crackWall() {}, detachWheel() {}, toast() {}, policeCarCrime() {}, sfx: { crunch() {}, glass() {} } };
  vm.createContext(ctx);
  vm.runInContext(section('function impactZone(', 'function crackGlass(') +
    section('function shootCar(', 'function fire()') +
    section('function resetCar(', 'const wit=') +
    ';globalThis.api={impactZone,crashFx,shootCar,resetCar};', ctx);
  return ctx.api;
}
function car(heading = 0) {
  const ws = mesh(), windows = { f: ws, b: mesh(), l: mesh(), r: mesh() };
  return { x: 0, y: 0, z: 0, h: heading, hp: 100, kind: 'civ', len: 4.4, big: false,
    chassis: mesh(0, .62), cab: mesh(), roof: mesh(), hood: mesh(0, .93, 1.5),
    trunk: mesh(0, .93, -1.55), fb: mesh(0, .45, 2.2), bb: mesh(0, .45, -2.2),
    pl: mesh(-.97, .68, .2), pr: mesh(.97, .68, .2), door: mesh(.97, .8, .9), leftDoor: mesh(-.97, .8, .9),
    hl: [mesh(), mesh()], tail: [mesh(-.65, .72, -2.22), mesh(.65, .72, -2.22)],
    ws, windows, glassDamage: { f: 0, b: 0, l: 0, r: 0 }, wheels: [mesh()], bodyMat: { color: { setHex() {} } }, col0: 0,
    dm: { f: 0, b: 0, l: 0, r: 0 }, dmgAcc: 0, stage: 0, hsm: 0, hlOff: -1 };
}

test('collisions deform the front, back, and both sides in car-local coordinates', () => {
  const g = game();
  for (const [heading, nx, nz, zone] of [[0, 0, -1, 'f'], [0, 0, 1, 'b'],
    [0, 1, 0, 'l'], [0, -1, 0, 'r'], [Math.PI / 2, 1, 0, 'b'],
    [Math.PI / 2, 0, 1, 'r']]) {
    const c = car(heading);
    g.crashFx(c, 9, 15, nx, nz);
    assert.ok(c.dm[zone] > 0, zone);
    for (const other of ['f', 'b', 'l', 'r'].filter(z => z !== zone)) assert.equal(c.dm[other], 0);
    if (zone === 'b') {
      assert.ok(c.trunk.scale.z < 1);
      assert.ok(c.bb.position.z > -2.2);
      assert.ok(c.tail[0].position.z > -2.22);
    }
    if (zone === 'l') assert.ok(c.pl.position.x > -.97);
    if (zone === 'r') assert.ok(c.door.position.x < .97);
  }
});

test('shots damage the impacted side and repairs restore the complete body', () => {
  const g = game(), c = car();
  g.resetCar(c);
  g.shootCar(c, 26, 0, 1);
  g.shootCar(c, 26, -1, 0);
  assert.ok(c.dm.b > 0 && c.dm.r > 0);
  assert.ok(c.trunk.scale.z < 1 && c.pr.position.x < .97);
  g.resetCar(c, true);
  assert.equal(c.dm.b, 0);
  assert.equal(c.dm.r, 0);
  assert.equal(c.trunk.scale.z, 1);
  assert.equal(c.bb.position.z, -2.2);
  assert.equal(c.tail[0].position.z, -2.22);
  assert.equal(c.door.position.x, .97);
  assert.equal(c.leftDoor.position.x, -.97);
  assert.equal(c.door.rotation.z, 0);
});

test('collisions and shots crack the window on the impacted side', () => {
  const calls = [], noop = () => {};
  const ctx = { Math, Number, P: { x: 100, z: 100 }, S: { t: 1 }, R: (a, b) => (a + b) / 2,
    RI: () => 0, poolGlass: {}, emit: noop, crackGlass: (c, lv, zone) => calls.push(zone),
    crackWall: noop, detachWheel: noop, toast: noop, policeCarCrime: noop, sfx: { crunch: noop, glass: noop } };
  vm.createContext(ctx);
  vm.runInContext(section('function impactZone(', 'function crackGlass(') + section('function shootCar(', 'function fire()'), ctx);
  ctx.crashFx(car(), 9, 15, 1, 0);
  ctx.shootCar(car(), 26, 0, 1);
  ctx.shootCar(car(), 26, -1, 0);
  assert.deepEqual(calls, ['l', 'b', 'r']);
});

test('firing from behind damages the rear rather than the front', () => {
  const c = car(), g = game(), noop = () => {}, hits = [];
  const ctx = { Math, WEP: [{}, {}, { dmg: 26, cd: .4, sp: 0, hip: 0 }],
    P: { x: 0, y: 0, z: -5, wep: 2, ammo: [0, 0, 10], aim: true, face: 0,
      h: { handR: { getWorldPosition(w) { w.x = 0; w.y = .9; w.z = -5; } } } },
    camera: { position: { x: 0, y: .9, z: -5 }, getWorldDirection(w) { w.x = 0; w.y = 0; w.z = 1; } },
    _w: {}, _fw: {}, S: { shake: 0 }, R: () => 0, poolSpark: {}, poolCase: {},
    hitscan() { return { t: 3, c }; }, shootCar: (...args) => { hits.push(args); g.shootCar(...args); },
    tracer: noop, emit: noop, alarmAt: noop, sfx: { shot: noop } };
  vm.createContext(ctx);
  vm.runInContext(section('function fire()', 'function punchRegister('), ctx);
  ctx.fire();
  assert.equal(hits.length, 1);
  assert.ok(c.dm.b > 0);
  assert.equal(c.dm.f, 0);
});
