// Films the README film into docs/video: flowact.mp4 (1920x1080, 30 frames a second), and flowact-still.png,
// a picture of it with a play button. The README shows the picture, and a press on it opens the film.
// Usage: FFMPEG=<path of ffmpeg> node tools/readme-video.mjs [--draft]
// The repository has no ffmpeg of its own: `npm install ffmpeg-static` in a folder outside it brings one.
// readme-video/frame.jsx holds the scenes, which are the real components, blocks, and templates, and stage.html the
// film around them: what is on screen when, the captions, and the pointer. Vite builds both, and Chrome plays them a
// frame at a time with its clock stopped in between, so no frame is late or torn, however busy the machine is. The
// pointer is drawn where Playwright's mouse is, and the mouse really presses and drags. A page that throws or logs an
// error fails the run. FLOWACT_VIDEO_FRAMES names the folder of the frames and contact sheets; `--draft` takes two
// frames a second and stops at the sheet.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, suiteLock } from './browser-gate.mjs';
import { serve } from './check-external-urls.mjs';

const root = new URL('..', import.meta.url).pathname;
const pages = join(root, 'tools/readme-video');
const out = join(root, 'docs/video');
const FPS = 30;
const draft = process.argv.includes('--draft');
const ffmpeg = process.env.FFMPEG;
if (!ffmpeg) throw new Error('set FFMPEG to the path of an ffmpeg with libx264');
const work = process.env.FLOWACT_VIDEO_FRAMES ?? mkdtempSync(join(tmpdir(), 'flowact-video-'));
const frames = join(work, draft ? 'draft' : 'frames');

async function build(to) {
	const { build } = await import(pathToFileURL(createRequire(join(root, 'apps/demo/package.json')).resolve('vite')).href);
	await build({
		root: pages, configFile: false, logLevel: 'error', base: './',
		esbuild: { jsx: 'automatic' },
		build: { outDir: to, emptyOutDir: true, chunkSizeWarningLimit: 9999, rollupOptions: { input: { stage: join(pages, 'stage.html'), frame: join(pages, 'frame.html') } } },
		// tools/ installs none of this, so what the film imports is looked up where the demo and the showcase have it.
		plugins: [{ name: 'from-the-apps', enforce: 'pre', async resolveId(id, from) {
			if (/^[./\0]/.test(id) || !from?.startsWith(pages)) return null;
			for (const app of ['demo', 'showcase']) {
				const found = await this.resolve(id, join(root, 'apps', app, 'package.json'), { skipSelf: true });
				if (found) return found;
			}
			return null;
		} }],
	});
}

/** What happens in the film besides the pictures: `[time, what it does]`, and where the pointer goes: `[from, to, window, find, then]`. */
function script(T, stage) {
	const inside = (id, call, ...args) => () => stage.evaluate(([id, call, args]) => void window.inside(id, call, ...args), [id, call, args]);
	const key = (name) => () => stage.keyboard.press(name);
	const edge = (bar) => ({ x: bar.x + bar.width / 2 - 3, y: bar.y });
	return {
		cues: [
			...['plan-export', 'assistant-panel', 'upload-list', 'task-context-menu'].map((id, i) => [T.blocks - 0.6 + i * 0.15, inside(id, 'play')]), // the menu last: it closes when another window takes the focus
			[T.charts - 0.2, inside('charts', 'play')],
			[T.parts + 1.3, key('Tab')], [T.parts + 1.7, key('Space')], [T.many - 0.1, inside('many', 'play')],
			[T.looks + 0.95, inside('shop', 'look', 'midnight', 'dark')],
		],
		moves: [
			{ from: T.parts + 0.3, to: T.parts + 0.85, win: 'components', find: '.fs-day|28', press: [T.parts + 0.95, T.parts + 1.05], leave: T.parts + 1.7 },
			{ from: T.grid + 0.5, to: T.grid + 1.05, win: 'grid', find: 'button|Pivot', press: [T.grid + 1.15, T.grid + 1.25], leave: T.grid + 1.7 },
			{ start: { x: 1760, y: 620 }, from: T.plan + 0.5, to: T.plan + 1.3, win: 'plan', find: '.fs-gantt-bar[data-id="w4"]', by: edge, press: [T.plan + 1.45, T.plan + 3.3] },
			{ from: T.plan + 1.5, to: T.plan + 2.9, win: 'plan', find: '.fs-gantt-bar[data-id="w4"]', by: (bar) => ({ x: edge(bar).x + 27 * 4, y: bar.y }), leave: T.plan + 4 },
			{ from: T.files + 0.3, to: T.files + 0.75, win: 'files', find: 'button|A Project file', press: [T.files + 0.8, T.files + 0.9] },
			{ from: T.files + 1.35, to: T.files + 1.7, win: 'files', find: 'button|An Excel file', press: [T.files + 1.75, T.files + 1.85], leave: T.files + 2.3 },
		],
	};
}

async function film(stage) {
	const T = await stage.evaluate(() => window.T);
	const { cues, moves } = script(T, stage);
	const todo = [...cues, ...moves.flatMap(({ press }) => (press ? [[press[0], () => stage.mouse.down()], [press[1], () => stage.mouse.up()]] : []))].sort((a, b) => a[0] - b[0]);
	const hand = { x: 1300, y: 1000, seen: 0, down: false };
	const count = Math.round(T.over * FPS);

	for (let n = 0; n < count; n++) {
		const t = n / FPS;
		await stage.evaluate(([t, hand]) => window.draw(t, hand), [t, hand]);
		const now = moves.findLast((one) => t >= one.from);
		if (now) {
			if (!now.begin) {
				if (!hand.seen) Object.assign(hand, now.start ?? { x: 1500, y: 980 });
				now.begin = { x: hand.x, y: hand.y };
				const spot = await stage.evaluate(([id, find]) => window.spot(id, find), [now.win, now.find]);
				now.spot = now.by ? now.by(spot) : spot;
			}
			if (t < (now.leave ?? Infinity) + 0.3) {
				const to = await stage.evaluate(([id, spot]) => window.place(id, spot), [now.win, { x: now.spot.x, y: now.spot.y }]);
				const x = Math.min(1, (t - now.from) / (now.to - now.from));
				const e = (1 - Math.cos(Math.PI * x)) / 2;
				hand.x = now.begin.x + (to.x - now.begin.x) * e;
				hand.y = now.begin.y + (to.y - now.begin.y) * e;
				await stage.mouse.move(hand.x, hand.y);
			} else await stage.mouse.move(1, 1); // out of the way, so nothing under it looks pointed at
			hand.seen = now.leave && t > now.leave ? Math.max(0, 1 - (t - now.leave) / 0.25) : Math.min(1, hand.seen + 0.15);
			hand.down = moves.some(({ press }) => press && t >= press[0] && t < press[1]);
		}
		while (todo.length && todo[0][0] <= t + 1e-6) await todo.shift()[1]();
		await stage.clock.runFor(Math.round(((n + 1) * 1000) / FPS) - Math.round((n * 1000) / FPS));
		await stage.evaluate(([t, hand, ms]) => { window.draw(t, hand); window.tick(ms); }, [t, hand, 1000 / FPS]);
		if (draft && n % (FPS / 2)) continue;
		const file = join(frames, `${String(draft ? n / (FPS / 2) : n).padStart(4, '0')}.png`);
		await stage.screenshot({ path: file });
		if (!draft && n % 150 === 0) console.log(`${t} s, ${statSync(file).size >> 10} KB a frame`);
	}
	return { T };
}

/** Writes the picture that stands for the film: one of its frames, with a play button. */
async function still(browser, frame) {
	mkdirSync(out, { recursive: true });
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
	await page.setContent(`<body style="margin:0"><img src="data:image/png;base64,${readFileSync(frame, 'base64')}" style="display:block;width:100%">
		<svg viewBox="0 0 96 96" style="position:fixed;left:50%;top:82%;width:112px;translate:-50% -50%"><circle cx="48" cy="48" r="46" fill="#fff"/><path d="M39 30v36l30-18z" fill="#1740c8"/></svg>`);
	await page.screenshot({ path: join(out, 'flowact-still.png') });
	await page.close();
}

const run = (...args) => execFileSync(ffmpeg, ['-v', 'error', '-y', ...args], { stdio: 'inherit', timeout: 600_000, killSignal: 'SIGKILL' });
/** One frame a second, or every frame of a draft, on one picture. */
const sheet = (rate) => run('-framerate', rate, '-i', join(frames, '%04d.png'), '-vf', `fps=${draft ? rate : 1},scale=640:-1,tile=${draft ? '5x15' : '5x8'}:padding=8`, '-frames:v', '1', join(work, draft ? 'draft.png' : 'sheet.png'));

await suiteLock();
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });
const dist = join(work, 'dist');
await build(dist);
const server = await serve(dist);
const browser = await launch({ args: ['--disable-gpu'] });
const errors = [];
try {
	const stage = await browser.newPage({ viewport: { width: 1920, height: 1080 }, locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light' });
	stage.on('pageerror', (e) => errors.push(e.message));
	stage.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	await stage.route('**/favicon.ico', (route) => route.fulfill({ status: 204 }));
	await stage.clock.install({ time: new Date('2027-01-27T09:00:00Z') });
	await stage.goto(`http://127.0.0.1:${server.address().port}/stage.html`, { waitUntil: 'networkidle' });
	await stage.waitForFunction(() => window.ready);
	await stage.evaluate(() => document.fonts.ready);
	await stage.waitForTimeout(3000);
	await stage.clock.pauseAt(new Date('2027-01-27T09:05:00Z'));
	const { T } = await film(stage);
	if (!draft) await still(browser, join(frames, `${String(Math.round((T.parts - 0.6) * FPS)).padStart(4, '0')}.png`));
} finally {
	await browser.close();
	server.close();
}
if (errors.length) {
	console.error(`broken scenes:\n${[...new Set(errors)].join('\n')}`);
	process.exitCode = 1;
}
sheet(draft ? 2 : FPS);
if (!draft) {
	mkdirSync(out, { recursive: true });
	const input = ['-framerate', String(FPS), '-i', join(frames, '%04d.png')];
	run(...input, '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-vf', 'scale=out_color_matrix=bt709', '-movflags', '+faststart', join(out, 'flowact.mp4'));
	for (const name of ['flowact.mp4', 'flowact-still.png']) console.log(`docs/video/${name}: ${(statSync(join(out, name)).size / 1e6).toFixed(2)} MB`);
}
console.log(`frames and sheet: ${work}`);
