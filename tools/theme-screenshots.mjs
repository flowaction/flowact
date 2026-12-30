// Shoots the theme screenshots into docs/screenshots/presets/: the highlights of the preset gallery in each built-in preset, light and dark
// (<preset>-light.png, <preset>-dark.png), plus the other gallery views, the editor, the interface
// styles, and high-contrast and color-vision variants. Every sample is shown whole: a pane grows to its page's content.
// Usage: node tools/theme-screenshots.mjs [shot ...]   (such as ocean-dark or gallery; no name: every shot)
// Needs apps/demo/dist (pnpm --filter @flowact/demo build). Same browser settings as readme-screenshots.mjs:
// headless Chrome, --disable-gpu, en-US, UTC, reduced motion. A page that throws fails the run.
import { mkdirSync } from 'node:fs';
import { launch } from './browser-gate.mjs';
import { serve } from './check-external-urls.mjs';
import { demoDist } from '../apps/demo/test/demo-dist.mjs';
import { PRESETS } from '@flowact/theme/presets';

const OUT = new URL('../docs/screenshots/presets/', import.meta.url).pathname;
const VIEWPORT = { width: 1600, height: 1000 };
const HIGHLIGHTS = 'theme-gallery.html?view=samples&group=highlights';

const shots = PRESETS.flatMap((p) => ['light', 'dark'].map((mode) => ({ name: `${p.name}-${mode}`, page: `${HIGHLIGHTS}&theme=${p.name}&mode=${mode}` })));
shots.push(
	{ name: 'gallery', page: 'theme-gallery.html', viewport: { width: 1280, height: 1000 } },
	{ name: 'gallery-sample', page: 'theme-gallery.html?view=sample&sample=Gantt' },
	{ name: 'gallery-charts', page: 'theme-gallery.html?view=samples&group=Chart&theme=ocean' },
	{ name: 'gallery-graphs', page: 'theme-gallery.html?view=samples&group=Graph&theme=plum' },
	{ name: 'editor', page: 'theme-editor.html', viewport: { width: 1600, height: 1500 } },
	{ name: 'default-high-contrast', page: `${HIGHLIGHTS}&theme=default&contrast=high` },
	{ name: 'default-red-green', page: `${HIGHLIGHTS}&theme=default&vision=red-green` },
	{ name: 'default-blue-yellow', page: `${HIGHLIGHTS}&theme=default&vision=blue-yellow` },
	{ name: 'dense-compact', page: `${HIGHLIGHTS}&theme=dense&density=compact` },
	// The four interface styles side by side (ui-kit.html without `ui`), the row that shows them in context.
	{ name: 'ui-styles', page: 'ui-kit.html?section=context', viewport: { width: 1760, height: 1000 } },
	{ name: 'ui-styles-dark', page: 'ui-kit.html?section=context&theme=graphite&mode=dark', viewport: { width: 1760, height: 1000 } },
);
const wanted = process.argv.slice(2);
const unknown = wanted.filter((w) => !shots.some((s) => s.name === w));
if (unknown.length) throw new Error(`unknown shot: ${unknown.join(', ')}`);

mkdirSync(OUT, { recursive: true });
const server = await serve(demoDist());
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await launch({ args: ['--disable-gpu'] });
const failed = [];
try {
	const queue = shots.filter((s) => !wanted.length || wanted.includes(s.name));
	// Four pages at a time. Each has its own viewport, and software raster gives the same bytes under load.
	await Promise.all(Array.from({ length: 4 }, async () => { for (let shot; (shot = queue.shift());) {
		const tab = await browser.newPage({ viewport: shot.viewport ?? VIEWPORT, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'UTC', reducedMotion: 'reduce' });
		const errors = [];
		tab.on('pageerror', (e) => errors.push(e.message));
		await tab.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }));
		await tab.goto(`${base}/${shot.page}`, { waitUntil: 'networkidle' });
		// A long view loads its samples as they come near the viewport, so scroll through it until every one is measured.
		for (let i = 0; i < 100 && (await tab.locator('.sample:not([data-fitted])').count()); i++) {
			if (shot.page.includes('view=')) await tab.evaluate(() => document.querySelector('.sample:not([data-fitted])')?.scrollIntoView());
			await tab.waitForTimeout(100);
		}
		if (await tab.locator('.sample:not([data-fitted])').count()) errors.push('a sample was never measured');
		await tab.evaluate(() => scrollTo(0, 0));
		for (const frame of tab.frames()) await frame.evaluate(() => document.fonts.ready);
		await tab.waitForTimeout(800);
		if (errors.length) failed.push(`${shot.name}: ${errors.join(' | ')}`);
		else {
			await tab.screenshot({ path: `${OUT}${shot.name}.png`, fullPage: true });
			console.log(`${shot.name}: ${shot.page}`);
		}
		await tab.close();
	} }));
} finally {
	await browser.close();
	server.close();
}
if (failed.length) {
	console.error(`broken pages:\n${failed.join('\n')}`);
	process.exit(1);
}
