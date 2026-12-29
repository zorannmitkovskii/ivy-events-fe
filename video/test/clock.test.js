import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { installClock, stepAll } from '../src/clock.js';

// Only what the clock touches; the real browser is in the filming itself.
let kept;
let animations;
class Animation {
  playState = 'running';
  currentTime = 400; // ran by the real clock before it was seen
  playbackRate = 1;
  effect = { getComputedTiming: () => ({ endTime: 100 }) };
  finished = 0;
  pause() { this.playState = 'paused'; }
  finish() { this.finished++; }
}
beforeEach(() => {
  kept = { setTimeout, setInterval, clearTimeout, clearInterval, Date, now: performance.now };
  animations = [];
  globalThis.window = globalThis;
  globalThis.frames = [];
  globalThis.CSSAnimation = class {};
  globalThis.document = { getAnimations: () => animations };
  installClock();
});
afterEach(() => {
  const { now, ...timers } = kept;
  Object.assign(globalThis, timers);
  performance.now = now;
  for (const name of ['window', 'frames', 'CSSAnimation', 'document', '__clock']) delete globalThis[name];
});

test('nothing moves by itself; timers fire in order and on time', () => {
  const said = [];
  setTimeout(() => said.push(['b', performance.now()]), 50);
  setTimeout(() => { said.push(['a', performance.now()]); setTimeout(() => said.push(['c', performance.now()]), 5); }, 10);
  const off = setTimeout(() => said.push('never'), 20);
  clearTimeout(off);
  assert.deepEqual(said, []);
  stepAll(33);
  assert.deepEqual(said, [['a', 10], ['c', 15]]);
  stepAll(33);
  assert.deepEqual(said.at(-1), ['b', 50]);
});

test('intervals, frames and dates go by the same clock', () => {
  let ticks = 0;
  const id = setInterval(() => { ticks++; }, 10);
  const from = Date.now();
  let frame = 0;
  requestAnimationFrame((at) => { frame = at; });
  stepAll(40);
  assert.equal(ticks, 4);
  assert.equal(frame, 40);
  assert.equal(Date.now() - from, 40);
  assert.equal(new Date().getTime() - from, 40);
  assert.equal(new Date(0).getTime(), 0);
  clearInterval(id);
  stepAll(40);
  assert.equal(ticks, 4);
});

test('an animation starts when it is first seen, and its end is told once', () => {
  const animation = new Animation();
  animations.push(animation);
  stepAll(33);
  assert.equal(animation.currentTime, 0);
  stepAll(33);
  assert.equal(animation.currentTime, 33);
  stepAll(80);
  stepAll(33);
  assert.equal(animation.finished, 1);
});
