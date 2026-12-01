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

function traffic() {
  const context = {
    Math, ROADS: [-100, 0, 100], S: { t: 0 }, P: { x: 1000, z: 1000, car: null },
    cars: [], _p: {}, clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    wrap: a => Math.atan2(Math.sin(a), Math.cos(a)),
    pick: a => a[0], collide: () => null, groundAt: () => .25,
    chasePos: c => c.gx === undefined ? [1000, 1000] : [c.gx, c.gz],
    stars: () => 0, clearLine: () => false,
    streetScenes: [], humans: [], rayWorld: () => Infinity,
  };
  vm.createContext(context);
  vm.runInContext(
    section('function carStep(', '// ---------- city ----------') +
    section('const DX=', 'const signalMats=') +
    section('function redLightDistance(', 'function updateCop(') +
    section('function updateCop(', '// ---------- police management ----------') +
    section('function updatePatrol(', 'function patrolMgr(') +
    ';globalThis.api={signalPhase,redLightDistance,updateTraffic,updatePatrol,updateCop,carStep};', context);
  return context;
}

test('signals give each direction a green and an all-red clearance', () => {
  const g = traffic();
  assert.equal(g.api.signalPhase(true), 'green');
  assert.equal(g.api.signalPhase(false), 'red');
  g.S.t = 10;
  assert.equal(g.api.signalPhase(true), 'red');
  assert.equal(g.api.signalPhase(false), 'red');
  g.S.t = 12;
  assert.equal(g.api.signalPhase(true), 'red');
  assert.equal(g.api.signalPhase(false), 'green');
  g.S.t = 22;
  assert.equal(g.api.signalPhase(true), 'red');
  assert.equal(g.api.signalPhase(false), 'red');
});

test('visible signals face approaching traffic and match braking on both axes', () => {
  class Matrix4 { makeTranslation(x, y, z) { return { x, y, z }; } }
  class InstancedMesh {
    constructor(geometry, material) { this.material = material; this.instanceMatrix = {}; this.positions = []; }
    setMatrixAt(i, matrix) { this.positions[i] = matrix; }
  }
  class Material { constructor() { this.color = { setHex(value) { this.value = value; } }; } }
  const ctx = { Math, ROADS: [0], S: { t: 0 }, BX: () => ({}), MT: () => ({}),
    THREE: { Matrix4, InstancedMesh, MeshBasicMaterial: Material, SphereGeometry: class {} },
    scene: { add() {} } };
  vm.createContext(ctx);
  vm.runInContext(section('const DX=', 'function blockAhead(') +
    ';globalThis.api={signalLights,signalMats,updateSignals,redLightDistance};', ctx);
  const { signalLights, signalMats, updateSignals, redLightDistance } = ctx.api;
  assert.equal(signalLights[0][0].positions[0].x, -11.34);
  assert.equal(signalLights[0][0].positions[1].x, 11.34);
  assert.equal(signalLights[1][0].positions[0].z, 11.34);
  assert.equal(signalLights[1][0].positions[1].z, -11.34);
  for (const [time, greenAxis] of [[0, 0], [9, -1], [10, -1], [12, 1], [21, -1], [22, -1]]) {
    ctx.S.t = time;
    updateSignals();
    for (let axis = 0; axis < 2; axis++) {
      const car = axis === 0 ? { d: 0, x: -30 } : { d: 2, z: -30 };
      assert.equal(redLightDistance(car) === Infinity, axis === greenAxis);
      assert.equal(signalMats[axis][2].color.value === 0x33ee55, axis === greenAxis);
    }
  }
});

test('responding patrols drive normally and obey red lights outside a chase', () => {
  const g = traffic();
  const c = { x: 4, z: -30, y: .25, h: 0, vx: 0, vz: 8, sp: 8, d: 2, lane: 1,
    gx: 4, gz: 50, gt: 180, decided: -1, cruise: 8, hp: 100, maxv: 18, acc: 9,
    flat: false, hb: false, steer: 0, pull: 0, imm: false, stuck: 0, rev: 0, panic: 0 };
  g.cars.push(c);
  for (let i = 0; i < 200; i++) {
    g.api.updatePatrol(c, .05);
    g.api.carStep(c, .05);
    g.S.t += .05;
  }
  assert.ok(c.z < -11, `stopped at ${c.z}`);
  assert.ok(c.sp < .5, `speed ${c.sp}`);
  for (let i = 0; i < 140; i++) {
    g.api.updatePatrol(c, .05);
    g.api.carStep(c, .05);
    g.S.t += .05;
  }
  assert.ok(c.z > 0, `reached ${c.z}`);
});

test('pursuit cars resume normal traffic driving when the chase ends', () => {
  const g = traffic();
  const c = { x: 4, z: -30, y: .25, h: 0, vx: 0, vz: 8, sp: 8, d: 2, lane: 1,
    decided: -1, cruise: 15, hp: 100, maxv: 31, acc: 19, flat: false, hb: false,
    steer: 0, pull: 0, imm: false, stuck: 0, rev: 0, panic: 0 };
  g.cars.push(c);
  for (let i = 0; i < 200; i++) {
    g.api.updateCop(c, .05);
    g.api.carStep(c, .05);
    g.S.t += .05;
  }
  assert.equal(c.calmPatrol, true);
  assert.equal(c.cruise, 9);
  assert.ok(c.z < -11, `stopped at ${c.z}`);
  g.stars = () => 1;
  g.api.updateCop(c, .05);
  assert.equal(c.calmPatrol, false);
});

test('traffic brakes before a red light and resumes on green', () => {
  const g = traffic();
  const c = { x: 4, z: -30, y: .25, h: 0, vx: 0, vz: 8, sp: 8, d: 2, lane: 1,
    decided: -1, cruise: 8, hp: 100, maxv: 18, acc: 9, flat: false, hb: false,
    steer: 0, pull: 0, imm: false, stuck: 0, rev: 0, panic: 0 };
  g.cars.push(c);
  for (let i = 0; i < 200; i++) {
    g.api.updateTraffic(c, .05);
    g.api.carStep(c, .05);
    g.S.t += .05;
  }
  assert.ok(c.z < -11, `stopped at ${c.z}`);
  assert.ok(c.sp < .5, `speed ${c.sp}`);
  assert.equal(c.rev, 0);
  for (let i = 0; i < 140; i++) {
    g.api.updateTraffic(c, .05);
    g.api.carStep(c, .05);
    g.S.t += .05;
  }
  assert.ok(c.z > 0, `reached ${c.z}`);
  assert.equal(c.d, 2);
});
