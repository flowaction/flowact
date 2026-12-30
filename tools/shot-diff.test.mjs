import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browserSkip } from './browser-gate.mjs';
import { compare, decodePng, diffImages, encodeApng, encodePng, shotName, VIEWPORT } from './shot-diff.mjs';

const skip = browserSkip();

/** A one-page build: text and two boxes, the second in `color`. */
function build(t, color) {
	const dir = mkdtempSync(join(tmpdir(), 'shot-diff-'));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	writeFileSync(join(dir, 'page.html'), `<!doctype html><html lang="en"><title>shot</title><style>
body { margin: 0; font: 16px system-ui; }
div { position: absolute; }
#a { left: 40px; top: 60px; width: 100px; height: 50px; background: #36c; }
#b { left: 300px; top: 200px; width: 120px; height: 80px; background: ${color}; }
</style><p>Same text in both builds</p><div id="a"></div><div id="b"></div></html>`);
	return dir;
}

test('PNG round trip and changed boxes, merged within the gap', () => {
	const image = { width: 40, height: 30, data: Buffer.alloc(40 * 30 * 4, 255) };
	assert.deepEqual(decodePng(encodePng(image)), image);
	const other = { ...image, data: Buffer.from(image.data) };
	for (const [x, y] of [[2, 3], [5, 6], [30, 20]]) other.data[(y * 40 + x) * 4] = 0;
	const { ratio, boxes } = diffImages(image, other);
	assert.equal(ratio, 3 / 1200);
	assert.deepEqual(boxes, [{ x: 2, y: 3, width: 4, height: 4, pixels: 2 }, { x: 30, y: 20, width: 1, height: 1, pixels: 1 }]);
	const wider = diffImages(image, { width: 41, height: 30, data: Buffer.alloc(41 * 30 * 4, 255) });
	assert.deepEqual(wider.boxes, [{ x: 40, y: 0, width: 1, height: 30, pixels: 30 }]);
	assert.equal(shotName('grid.html?theme=soft&mode=dark'), 'grid-theme-soft-mode-dark');
});

test('an animated PNG keeps the changed box of each frame, and a viewer that does not animate shows the first', () => {
	const frame = (delay, ...marks) => {
		const image = { width: 40, height: 30, data: Buffer.alloc(40 * 30 * 4, 255), delay };
		for (const [x, y] of marks) image.data.set([200, 30, 7], (y * 40 + x) * 4);
		return image;
	};
	const first = frame(100, [1, 1]);
	const apng = encodeApng([first, frame(50, [1, 1]), frame(70, [1, 1], [10, 5], [12, 8])]);
	assert.deepEqual(decodePng(apng), { width: 40, height: 30, data: first.data });
	const chunks = [];
	for (let pos = 8; pos < apng.length; pos += 12 + apng.readUInt32BE(pos)) chunks.push([apng.toString('latin1', pos + 4, pos + 8), apng.subarray(pos + 8, pos + 8 + apng.readUInt32BE(pos))]);
	assert.deepEqual(chunks.map(([type]) => type), ['IHDR', 'acTL', 'fcTL', 'IDAT', 'fcTL', 'fdAT', 'IEND']);
	// Sequence number, width, height, x, y, then the delay in ms: the second frame changed nothing, so its 50 ms join the first.
	const control = (c) => [0, 4, 8, 12, 16].map((o) => c.readUInt32BE(o)).concat(c.readUInt16BE(20));
	assert.deepEqual(chunks.filter(([type]) => type === 'fcTL').map(([, c]) => control(c)), [[0, 40, 30, 0, 0, 150], [1, 3, 4, 10, 5, 70]]);
	assert.equal(chunks[5][1].readUInt32BE(0), 2);
	assert.throws(() => encodeApng([first, { ...first, width: 20 }]), /frame 1 is 20x30/);
});

test('same build twice gives zero difference', { skip }, async (t) => {
	const dist = build(t, '#c63');
	const out = mkdtempSync(join(tmpdir(), 'shot-diff-out-'));
	t.after(() => rmSync(out, { recursive: true, force: true }));
	const [r] = await compare({ baseDist: dist, headDist: dist, pages: ['page.html'], out });
	assert.deepEqual(r, { page: 'page.html', ratio: 0, boxes: [], errors: [] });
	assert.ok(!existsSync(join(out, 'page-diff.png')));
});

test('a build with one color changed catches only that region', { skip }, async (t) => {
	const out = mkdtempSync(join(tmpdir(), 'shot-diff-out-'));
	t.after(() => rmSync(out, { recursive: true, force: true }));
	const [r] = await compare({ baseDist: build(t, '#c63'), headDist: build(t, '#3c6'), pages: ['page.html'], out });
	assert.deepEqual(r.boxes, [{ x: 300, y: 200, width: 120, height: 80, pixels: 120 * 80 }]);
	assert.equal(r.ratio, (120 * 80) / (VIEWPORT.width * VIEWPORT.height));
	const diff = decodePng(readFileSync(join(out, 'page-diff.png')));
	assert.deepEqual([diff.width, diff.height], [VIEWPORT.width, VIEWPORT.height]);
});
