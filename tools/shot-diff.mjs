// Screenshot comparison of the demo pages between a base build and the working tree.
// Usage: node tools/shot-diff.mjs [--base <git ref>] [--base-dist <dir>] [--head-dist <dir>] [--out <dir>] [--presets]
//   [--browsers <name,...>] [page ...]
// The base is built in the same run from <git ref> (default origin/main) in a temporary git worktree; no reference
// picture is stored. The head is the working tree's demo build. A page may carry a query, such
// as `grid.html?theme=soft&mode=dark`. Each page is shot in both builds with the same settings, the PNGs are compared
// pixel by pixel, and the run prints the changed share and the boxes of the changed regions per page. A changed page
// leaves <name>-base.png, <name>-head.png and <name>-diff.png (the head faded, changed pixels and boxes in red) in the
// output folder (default captures/shot-diff), with report.json. Exit 1 when a page differs or fails to load.
// FLOWACT_BROWSER picks the browser, as in browser-gate.mjs; `--browsers chromium,firefox,webkit` runs each in turn
// on the same two builds, with pictures in <out>/<browser>. `--presets` shoots each page under the six gate presets
// (`pnpm check:shots`) instead of unthemed. Fixed settings: 1280x720 at scale 1, en-US, UTC, reduced
// motion, CSS animations and the caret off; the demo pages fall back to `system-ui`. Chrome runs with --disable-gpu so
// software raster draws the same bytes every run (readme-screenshots.mjs). PNG reading and writing use node:zlib only.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { browserName, launch, lifeline } from './browser-gate.mjs';
import { serve } from './check-external-urls.mjs';

/** The representative pages. */
export const PAGES = ['grid.html', 'gantt.html', 'scheduler.html', 'kanban.html', 'timeline-view.html', 'chart-plot.html', 'graph.html', 'time-editor.html'];
/** The gate presets as page queries. `dark` is `default` in dark mode. */
export const PRESETS = { default: 'theme=default', dark: 'theme=default&mode=dark', dense: 'theme=dense', soft: 'theme=soft', 'high-contrast': 'theme=high-contrast', 'color-safe': 'theme=color-safe' };
export const VIEWPORT = { width: 1280, height: 720 };
const repo = new URL('..', import.meta.url).pathname;

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };

/** RGBA pixels of an 8-bit, non-interlaced gray, RGB, gray-alpha or RGBA PNG. */
export function decodePng(buf) {
	if (!buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
	let width, height, channels;
	const idat = [];
	for (let pos = 8; pos < buf.length;) {
		const len = buf.readUInt32BE(pos);
		const type = buf.toString('latin1', pos + 4, pos + 8);
		const data = buf.subarray(pos + 8, pos + 8 + len);
		pos += 12 + len;
		if (type === 'IHDR') {
			width = data.readUInt32BE(0);
			height = data.readUInt32BE(4);
			channels = CHANNELS[data[9]];
			if (data[8] !== 8 || !channels || data[12] !== 0) throw new Error(`unsupported PNG: bit depth ${data[8]}, color type ${data[9]}, interlace ${data[12]}`);
		} else if (type === 'IDAT') idat.push(data);
		else if (type === 'IEND') break;
	}
	const raw = inflateSync(Buffer.concat(idat));
	const stride = width * channels;
	const data = Buffer.alloc(width * height * 4);
	let prev = Buffer.alloc(stride);
	for (let y = 0; y < height; y++) {
		const filter = raw[y * (stride + 1)];
		const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
		for (let i = 0; i < stride; i++) {
			const a = i >= channels ? line[i - channels] : 0;
			const b = prev[i];
			const c = i >= channels ? prev[i - channels] : 0;
			if (filter === 1) line[i] += a;
			else if (filter === 2) line[i] += b;
			else if (filter === 3) line[i] += (a + b) >> 1;
			else if (filter === 4) {
				const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
				line[i] += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
			} else if (filter !== 0) throw new Error(`bad PNG filter ${filter}`);
		}
		for (let x = 0; x < width; x++) {
			const s = x * channels, d = (y * width + x) * 4;
			const gray = channels < 3;
			data[d] = line[s];
			data[d + 1] = line[gray ? s : s + 1];
			data[d + 2] = line[gray ? s : s + 2];
			data[d + 3] = channels === 4 ? line[s + 3] : channels === 2 ? line[s + 1] : 255;
		}
		prev = line;
	}
	return { width, height, data };
}

function chunk(type, data) {
	const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
	const out = Buffer.alloc(body.length + 8);
	out.writeUInt32BE(data.length, 0);
	body.copy(out, 4);
	out.writeUInt32BE(crc32(body), body.length + 4);
	return out;
}

/** An RGBA PNG of `image` ({ width, height, data }). */
export function encodePng({ width, height, data }) {
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr.set([8, 6, 0, 0, 0], 8);
	const raw = Buffer.alloc(height * (width * 4 + 1));
	for (let y = 0; y < height; y++) data.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
	return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** The scan lines of the `w` x `h` box at `x`,`y` of an RGBA image as RGB, unfiltered or as the step from the line above, whichever packs smaller. */
function packRgb({ width, data }, { x, y, width: w, height: h }) {
	const stride = w * 3 + 1;
	const plain = Buffer.alloc(h * stride), up = Buffer.alloc(h * stride);
	for (let j = 0; j < h; j++) {
		up[j * stride] = 2;
		for (let i = 0; i < w; i++) {
			for (let c = 0; c < 3; c++) {
				const at = j * stride + 1 + i * 3 + c;
				plain[at] = data[((y + j) * width + x + i) * 4 + c];
				up[at] = plain[at] - (j ? plain[at - stride] : 0);
			}
		}
	}
	const [a, b] = [plain, up].map((raw) => deflateSync(raw, { level: 9 }));
	return a.length <= b.length ? a : b;
}

/**
 * An animated PNG that plays `frames` ({ width, height, data, delay } with `delay` in ms, all one size, opaque) and
 * starts over. A frame stores only the box that differs from the one before it, and a frame that differs nowhere
 * lengthens that one. A viewer that does not animate shows the first frame.
 */
export function encodeApng(frames) {
	const { width, height } = frames[0];
	const parts = [];
	for (const [i, frame] of frames.entries()) {
		if (frame.width !== width || frame.height !== height) throw new Error(`frame ${i} is ${frame.width}x${frame.height}, not ${width}x${height}`);
		let [x0, y0, x1, y1] = i ? [width, height, -1, -1] : [0, 0, width - 1, height - 1];
		for (let y = 0; i && y < height; y++) {
			for (let x = 0; x < width; x++) {
				const o = (y * width + x) * 4;
				if (frame.data.readUInt32BE(o) === frames[i - 1].data.readUInt32BE(o)) continue;
				x0 = Math.min(x0, x); x1 = Math.max(x1, x);
				y0 = Math.min(y0, y); y1 = Math.max(y1, y);
			}
		}
		if (x1 < 0) {
			parts.at(-1).delay += frame.delay;
			continue;
		}
		const box = { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
		parts.push({ box, delay: frame.delay, packed: packRgb(frame, box) });
	}
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr.set([8, 2, 0, 0, 0], 8);
	const uint = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeUInt32BE(v, i * 4)); return b; };
	let seq = 0;
	const chunks = parts.flatMap(({ box, delay, packed }, i) => {
		const control = Buffer.concat([uint(seq++, box.width, box.height, box.x, box.y), Buffer.alloc(6)]);
		// Delay as a fraction of a second, then two zero bytes: leave the frame in place, and overwrite rather than blend.
		control.writeUInt16BE(delay, 20);
		control.writeUInt16BE(1000, 22);
		return [chunk('fcTL', control), i ? chunk('fdAT', Buffer.concat([uint(seq++), packed])) : chunk('IDAT', packed)];
	});
	return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('acTL', uint(parts.length, 0)), ...chunks, chunk('IEND', Buffer.alloc(0))]);
}

/**
 * Compares two RGBA images. A pixel is changed when any channel differs or it lies outside one of the images.
 * Changed pixels within `gap` px of each other share a box, so a changed text line is one box rather than one per
 * glyph. Returns the changed share of the larger area, the boxes ({ x, y, width, height, pixels }) from the top, and
 * a picture of the changes.
 * Limit: `gap` is a grid of `gap`-px cells joined with their eight neighbours, so two regions up to 2*gap-1 px apart
 * can share a box; exact distance merging if boxes come out too coarse.
 */
export function diffImages(a, b, { gap = 8 } = {}) {
	const width = Math.max(a.width, b.width), height = Math.max(a.height, b.height);
	const cols = Math.ceil(width / gap), rows = Math.ceil(height / gap);
	const cells = new Map();
	const image = { width, height, data: Buffer.alloc(width * height * 4) };
	let changed = 0;
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const ia = x < a.width && y < a.height ? (y * a.width + x) * 4 : -1;
			const ib = x < b.width && y < b.height ? (y * b.width + x) * 4 : -1;
			const o = (y * width + x) * 4;
			const same = ia >= 0 && ib >= 0 && a.data.readUInt32BE(ia) === b.data.readUInt32BE(ib);
			if (same) {
				const d = b.data;
				const l = 255 - Math.round((255 - (d[ib] * 0.3 + d[ib + 1] * 0.59 + d[ib + 2] * 0.11)) * 0.25);
				image.data.set([l, l, l, 255], o);
				continue;
			}
			changed++;
			image.data.set([255, 0, 0, 255], o);
			const key = Math.floor(y / gap) * cols + Math.floor(x / gap);
			const c = cells.get(key);
			if (c) {
				c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y1 = y; c.pixels++;
			} else cells.set(key, { x0: x, x1: x, y0: y, y1: y, pixels: 1 });
		}
	}
	const boxes = [];
	for (const start of cells.keys()) {
		if (!cells.has(start)) continue;
		const box = { x0: Infinity, x1: -1, y0: Infinity, y1: -1, pixels: 0 };
		const stack = [start];
		while (stack.length) {
			const key = stack.pop();
			const c = cells.get(key);
			if (!c) continue;
			cells.delete(key);
			box.x0 = Math.min(box.x0, c.x0); box.x1 = Math.max(box.x1, c.x1);
			box.y0 = Math.min(box.y0, c.y0); box.y1 = Math.max(box.y1, c.y1);
			box.pixels += c.pixels;
			const cx = key % cols, cy = Math.floor(key / cols);
			for (let dy = -1; dy <= 1; dy++) {
				for (let dx = -1; dx <= 1; dx++) {
					const nx = cx + dx, ny = cy + dy;
					if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) stack.push(ny * cols + nx);
				}
			}
		}
		boxes.push({ x: box.x0, y: box.y0, width: box.x1 - box.x0 + 1, height: box.y1 - box.y0 + 1, pixels: box.pixels });
	}
	boxes.sort((p, q) => p.y - q.y || p.x - q.x);
	for (const { x, y, width: w, height: h } of boxes) {
		for (let i = x; i < x + w; i++) for (const j of [y, y + h - 1]) image.data.set([255, 0, 0, 255], (j * width + i) * 4);
		for (let j = y; j < y + h; j++) for (const i of [x, x + w - 1]) image.data.set([255, 0, 0, 255], (j * width + i) * 4);
	}
	return { ratio: changed / (width * height), boxes, image };
}

/**
 * Opens `url` in a new page with the fixed shot settings, its clock standing at `now` when given, runs `prepare(tab)`
 * and waits for fonts and animations.
 * Errors the page throws or logs, and a failing `prepare`, land in `errors`.
 */
export async function openPage(browser, url, { viewport = VIEWPORT, scale = 1, now, prepare } = {}) {
	const tab = await browser.newPage({ viewport, deviceScaleFactor: scale, locale: 'en-US', timezoneId: 'UTC', reducedMotion: 'reduce' });
	const errors = [];
	tab.on('pageerror', (e) => errors.push(e.message));
	tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	await tab.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }));
	if (now) await tab.clock.setFixedTime(now);
	await tab.goto(url, { waitUntil: 'networkidle' });
	await prepare?.(tab).catch((e) => errors.push(e.message.split('\n')[0]));
	await tab.evaluate(() => document.fonts.ready);
	await tab.waitForFunction(() => document.getAnimations().length === 0);
	await tab.waitForTimeout(500);
	return { tab, errors };
}

/** A headless browser for shots: launch() with --disable-gpu in Chrome. */
export const launchShots = () => launch(browserName() === 'chromium' ? { args: ['--disable-gpu'] } : {});

/** A file name for `page`: `grid.html?theme=soft` gives `grid-theme-soft`. */
export const shotName = (page) => page.replace(/\.html\b/, '').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '');

/**
 * Shoots each of `pages` in the builds `baseDist` and `headDist` and compares them. Writes the pictures of each changed
 * or failed page and report.json into `out`. Returns [{ page, ratio, boxes, errors }].
 */
export async function compare({ baseDist, headDist, pages = PAGES, out }) {
	mkdirSync(out, { recursive: true });
	const servers = await Promise.all([serve(baseDist), serve(headDist)]);
	const [base, head] = servers.map((s) => `http://127.0.0.1:${s.address().port}`);
	const browser = await launchShots();
	const results = [];
	try {
		for (const page of pages) {
			const shots = [];
			const errors = [];
			for (const [side, origin] of [['base', base], ['head', head]]) {
				const { tab, errors: e } = await openPage(browser, `${origin}/${page}`);
				const png = await tab.screenshot({ animations: 'disabled', caret: 'hide' });
				await tab.close();
				shots.push(png);
				errors.push(...e.map((m) => `${side}: ${m}`));
			}
			const { ratio, boxes, image } = diffImages(decodePng(shots[0]), decodePng(shots[1]));
			if (ratio || errors.length) {
				const name = shotName(page);
				writeFileSync(join(out, `${name}-base.png`), shots[0]);
				writeFileSync(join(out, `${name}-head.png`), shots[1]);
				writeFileSync(join(out, `${name}-diff.png`), encodePng(image));
			}
			results.push({ page, ratio, boxes, errors });
		}
	} finally {
		await browser.close();
		for (const s of servers) s.close();
	}
	writeFileSync(join(out, 'report.json'), `${JSON.stringify({ browser: browserName(), results }, null, '\t')}\n`);
	return results;
}

/** The demo build of git `ref`, made in a temporary worktree that is removed when this process ends. */
export function buildRef(ref) {
	const dir = mkdtempSync(join(tmpdir(), 'fs-shot-base-'));
	lifeline('git -C "$1" worktree remove --force "$2"; rm -rf -- "$2"', repo, dir);
	const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'], timeout: 600_000, killSignal: 'SIGKILL' });
	run('git', ['worktree', 'add', '--detach', dir, ref], repo);
	run('pnpm', ['install', '--frozen-lockfile', '--prefer-offline'], dir);
	run('pnpm', ['--filter', '@flowact/demo', 'build'], dir);
	return join(dir, 'apps/demo/dist');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const args = process.argv.slice(2);
	const opts = { base: 'origin/main', out: join(repo, 'captures/shot-diff') };
	let pages = [];
	for (let i = 0; i < args.length; i++) {
		const m = /^--(base|base-dist|head-dist|out|browsers)$/.exec(args[i]);
		if (m) opts[m[1]] = args[++i];
		else if (args[i] === '--presets') opts.presets = true;
		else if (args[i].startsWith('--')) throw new Error(`unknown option ${args[i]}`);
		else pages.push(args[i]);
	}
	if (!pages.length) pages = PAGES;
	if (opts.presets) pages = pages.flatMap((p) => Object.values(PRESETS).map((q) => `${p}${p.includes('?') ? '&' : '?'}${q}`));
	const started = performance.now();
	const baseDist = opts['base-dist'] ? resolve(opts['base-dist']) : buildRef(opts.base);
	const { demoDist } = await import('../apps/demo/test/demo-dist.mjs');
	const headDist = opts['head-dist'] ? resolve(opts['head-dist']) : demoDist();
	const s = (ms) => `${(ms / 1000).toFixed(1)} s`;
	console.log(`build ${s(performance.now() - started)}`);
	const browsers = opts.browsers?.split(',') ?? [browserName()];
	for (const name of browsers) {
		process.env.FLOWACT_BROWSER = name;
		const shot = performance.now();
		const out = resolve(opts.out, opts.browsers ? name : '');
		const results = await compare({ baseDist, headDist, pages, out });
		for (const r of results) {
			const boxes = r.boxes.map((b) => `${b.x},${b.y} ${b.width}x${b.height}`).join('; ');
			console.log(`${name} ${r.page}: ${(r.ratio * 100).toFixed(4)}% changed${boxes && ` [${boxes}]`}${r.errors.length ? ` errors: ${r.errors.join(' | ')}` : ''}`);
		}
		const bad = results.filter((r) => r.ratio || r.errors.length).length;
		console.log(`${name}, ${results.length} pages, ${bad} changed or failed: shots ${s(performance.now() - shot)}; pictures in ${out}`);
		if (bad) process.exitCode = 1;
	}
	console.log(`total ${s(performance.now() - started)}`);
}
