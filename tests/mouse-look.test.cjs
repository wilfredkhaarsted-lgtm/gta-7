const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function input() {
  const source = fs.readFileSync('index.html', 'utf8');
  const start = source.indexOf('function lockFailed()');
  const end = source.indexOf("addEventListener('keydown'", start);
  assert.ok(start >= 0 && end > start);
  const handlers = {}, messages = [];
  let requests = 0;
  const canvas = { requestPointerLock() { requests++; } };
  const element = () => ({ style: {}, events: {}, addEventListener(name, fn) { this.events[name] = fn; } });
  const elements = { gl: canvas, menu: element(), resp: element(), startbtn: element(), settingsbtn: element(),
    controlsbtn: element(), settingspanel: element(), controlspanel: element(), volume: element(), sensitivity: element() };
  const document = { pointerLockElement: canvas, addEventListener(name, fn) { handlers[name] = fn; } };
  const S = { state: 'play', noLock: false, t: 10 };
  const P = { yaw: 0, pitch: 0, idleLook: 0 };
  const M = { l: false, r: false, lc: false };
  const K = {};
  const settings = { volume: .6, sensitivity: 1 }, master = { gain: { value: .6 } };
  const context = { document, S, P, M, K, settings, master, AC: null, initAudio() {}, $: id => elements[id], toast: m => messages.push(m),
    clamp: (v, min, max) => Math.max(min, Math.min(max, v)),
    addEventListener(name, fn) { handlers[name] = fn; } };
  vm.runInNewContext(source.slice(start, end), context);
  return { document, canvas, S, P, M, K, settings, master, elements, handlers, messages, requests: () => requests };
}

test('mouse look only moves while right click is held', () => {
  const g = input();
  const move = () => g.handlers.mousemove({ movementX: 100, movementY: 50 });
  move();
  assert.equal(g.P.yaw, 0);
  g.handlers.mousedown({ button: 2 });
  assert.equal(g.M.r, true);
  for (let i = 0; i < 10; i++) move();
  assert.ok(Math.abs(g.P.yaw + 2.4) < 1e-10);
  assert.equal(g.P.pitch, 1.2);
  g.handlers.mouseup({ button: 2 });
  move();
  assert.ok(Math.abs(g.P.yaw + 2.4) < 1e-10);
});

test('menu controls do not start play and settings change sound and look', () => {
  const g = input();
  g.S.state = 'menu';
  g.elements.settingsbtn.events.click();
  assert.equal(g.S.state, 'menu');
  assert.equal(g.elements.settingspanel.style.display, 'block');
  g.elements.volume.events.input({ target: { value: '25' } });
  g.elements.sensitivity.events.input({ target: { value: '200' } });
  assert.equal(g.master.gain.value, .25);
  g.elements.controlsbtn.events.click();
  assert.equal(g.elements.settingspanel.style.display, 'none');
  assert.equal(g.elements.controlspanel.style.display, 'block');
  g.elements.startbtn.events.click();
  assert.equal(g.S.state, 'play');
  g.handlers.mousedown({ button: 2 });
  g.handlers.mousemove({ movementX: 100, movementY: 0 });
  assert.equal(g.P.yaw, -.48);
});

test('capture failure retains right-drag fallback and allows retry', () => {
  const g = input();
  g.document.pointerLockElement = null;
  g.handlers.pointerlockerror();
  assert.equal(g.S.noLock, true);
  assert.match(g.messages[0], /continuous turning/);
  g.handlers.mousedown({ button: 2 });
  assert.equal(g.requests(), 1);
  g.handlers.mousemove({ movementX: 50, movementY: 0 });
  assert.equal(g.P.yaw, -.12);
  g.document.pointerLockElement = g.canvas;
  g.handlers.pointerlockchange();
  assert.equal(g.S.noLock, false);
  g.handlers.mousemove({ movementX: 50, movementY: 0 });
  assert.equal(g.P.yaw, -.24);
});

test('pause or focus loss clears right-click look and firing', () => {
  const g = input();
  g.handlers.mousedown({ button: 0 });
  g.handlers.mousedown({ button: 2 });
  g.document.pointerLockElement = null;
  g.handlers.pointerlockchange();
  assert.equal(g.S.state, 'paused');
  assert.equal(g.M.r, false);
  assert.equal(g.M.l, false);
  g.handlers.mousemove({ movementX: 100, movementY: 100 });
  assert.equal(g.P.yaw, 0);
  g.M.r = true;
  g.M.l = true;
  g.K.KeyW = true;
  g.handlers.blur();
  assert.equal(g.M.r, false);
  assert.equal(g.M.l, false);
  assert.equal(g.K.KeyW, false);
});
