// Run: node tests/quality.test.mjs
import assert from 'node:assert/strict';
import { VIEW, PERF } from '../src/ui/helpers.js';
import { frameGuard, stepDown, useLightArcs } from '../src/ui/quality.js';

const run = (feed, gap, seconds) => {
  for (let ms = 0; ms < seconds * 1000; ms += gap) feed(gap);
};

// 60 FPS never lowers anything, long gaps (hidden tab) don't count
let calls = 0;
const smooth = frameGuard(() => calls++);
run(smooth, 16.7, 60);
for (let i = 0; i < 100; i++) smooth(5000);
assert.equal(calls, 0);

// 25 FPS lowers after the warm-up and two slow windows, not earlier
const slow = frameGuard(() => calls++);
run(slow, 40, 10);
assert.equal(calls, 0);
run(slow, 40, 2);
assert.equal(calls, 1);

// two steps down, then nothing left
Object.assign(VIEW, { zoom: 2 });
PERF.low = false;
assert.equal(stepDown(), true);
assert.deepEqual([PERF.low, VIEW.zoom], [true, 1.5]);
// already light: 35 FPS is accepted
calls = 0;
run(frameGuard(() => calls++), 1000 / 35, 40);
assert.equal(calls, 0);
assert.equal(stepDown(), true);
assert.equal(VIEW.zoom, 1);
assert.equal(stepDown(), false);

// light arcs: same start and end point, far fewer points than Phaser's 101
const pen = { arc: () => assert.fail('original arc'), points: [], lineTo(x, y) { this.points.push([x, y]); } };
useLightArcs(pen);
pen.arc(10, 10, 20, -Math.PI / 2, 0);
assert.ok(pen.points.length >= 5 && pen.points.length < 20);
const near = ([x, y], ex, ey) => Math.hypot(x - ex, y - ey) < 1e-6;
assert.ok(near(pen.points[0], 10, -10) && near(pen.points.at(-1), 30, 10));
// a full circle and a counter-clockwise quarter
pen.points = [];
pen.arc(0, 0, 100, 0, Math.PI * 2);
assert.ok(near(pen.points.at(-1), 100, 0) && pen.points.length <= 97);
pen.points = [];
pen.arc(0, 0, 10, 0, -Math.PI / 2, true);
assert.ok(near(pen.points.at(-1), 0, -10) && pen.points.every(([x, y]) => x >= -1e-6 && y <= 1e-6));

console.log('quality: ok');
