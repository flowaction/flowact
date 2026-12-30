import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frameVerdict } from './scroll-frames.mjs';

const frames = [0, 16, 33, 133, 150, 250];

test('a gap with an overlapping long task is the page\'s', () => {
	const v = frameVerdict({ frames, long: [{ start: 40, end: 120 }], loaf: [] });
	assert.deepEqual(v.ours, [{ ms: 100, work: 0 }]);
	assert.deepEqual(v.stalls, [{ ms: 100, work: 0 }]);
	assert.equal(v.longTasks, 1);
});

test('a gap whose long animation frames did over 50 ms of work is the page\'s', () => {
	const v = frameVerdict({ frames: frames.slice(0, 5), long: [], loaf: [{ start: 35, end: 130, work: 60 }] });
	assert.deepEqual(v.ours, [{ ms: 100, work: 60 }]);
	assert.deepEqual(v.stalls, []);
});

test('a gap with an idle main thread is a host stall', () => {
	const v = frameVerdict({ frames: frames.slice(0, 5), long: [], loaf: [{ start: 35, end: 130, work: 1 }] });
	assert.deepEqual(v.ours, []);
	assert.deepEqual(v.stalls, [{ ms: 100, work: 1 }]);
	assert.equal(v.max, 100);
});
