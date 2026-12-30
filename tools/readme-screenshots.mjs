// Shoots the README pictures that need an open editor, a pointer, or a page of their own into docs/screenshots/<name>.png.
// component-screenshots.mjs and theme-screenshots.mjs shoot the rest.
// Usage: node tools/readme-screenshots.mjs [name ...]   (no name: every shot)
// Builds apps/demo once, serves the build on 127.0.0.1, and opens each page in headless Chrome at 1280x720. A page that
// throws or logs an error fails the run, so a broken page is never written as a screenshot. The output shot reads Arial
// from the macOS system fonts, as apps/demo/test/output.test.mjs does; the repo holds no font file. Chrome runs with
// --disable-gpu: GPU raster drew the same DOM with a few anti-aliasing pixels apart on some runs under load, and its
// output follows the machine's GPU. Software raster gives the same bytes every run.
import { mkdirSync } from 'node:fs';
import { serve } from './check-external-urls.mjs';
import { demoDist } from '../apps/demo/test/demo-dist.mjs';
import { launchShots, openPage, VIEWPORT } from './shot-diff.mjs';

const OUT = new URL('../docs/screenshots/', import.meta.url).pathname;
const ARIAL = '/System/Library/Fonts/Supplemental/Arial.ttf';

/**
 * A shot with its own viewport height adds 55px for the demo page header (apps/demo/src/controls.css), so the component
 * keeps the box it had before the header.
 * `clip` is a selector whose box, grown by `pad` px left, right, and up and cut to the viewport, is the picture; without
 * it the viewport is. `pad` leaves the bottom alone, where a plot's table toggle starts right under its box.
 */
const SHOTS = [
	{ name: 'grid-time-editor', page: 'grid-time.html', viewport: { width: 1610, height: 500 }, prepare: async (tab) => {
		await tab.locator('[role="gridcell"]', { hasText: '2026-11-16' }).first().dblclick();
	} },
	{ name: 'kanban-editor', page: 'kanban.html', prepare: async (tab) => {
		await tab.locator('.fs-kb-card').first().click();
		await tab.keyboard.press('Enter');
		await tab.locator('dialog[open]').waitFor();
	} },
	{ name: 'chart-points', page: 'chart-perf.html', clip: '.fs-chart' },
	{ name: 'chart-radial', page: 'chart-radial.html', clip: '#root', pad: 8, prepare: (tab) => tab.evaluate(() => {
		// The page stacks its three plots. Side by side, they fit one picture.
		Object.assign(document.getElementById('root').style, { maxWidth: 'none', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' });
	}) },
	{ name: 'chart-tooltip', page: 'chart-plot-tooltip.html', clip: '#axis .fs-plot', pad: 8, prepare: async (tab) => {
		const box = await tab.locator('#axis .fs-plot-box').boundingBox();
		await tab.mouse.move(box.x + box.width * 0.42, box.y + box.height * 0.5);
	} },
	{ name: 'time-editor-date-grid', page: 'time-editor.html?dateGrid&calendar=gantt', clip: ':popover-open', prepare: (tab) => tab.locator('button[aria-haspopup=dialog]').first().click() },
	{ name: 'time-editor-range-grid', page: 'time-editor.html?dateGrid&months=2', clip: ':popover-open', prepare: (tab) => tab.locator('button[aria-haspopup=dialog]').nth(3).click() },
	{ name: 'time-editor-clock', page: 'time-editor.html?picker=clock', clip: ':popover-open', prepare: (tab) => tab.locator('button[aria-haspopup]').first().click() },
	{ name: 'mspdi', page: 'mspdi.html', viewport: { width: 1280, height: 1012 } },
	{ name: 'output', page: 'gantt-output.html?tasks=40', clip: 'section', prepare: async (tab) => {
		await tab.setInputFiles('#font', ARIAL);
		await tab.locator('#page > svg').waitFor();
	} },
	{ name: 'output-timeline-view', page: 'timeline-view-output.html', clip: '#output svg', prepare: async (tab) => {
		await tab.setInputFiles('#output input[type=file]', ARIAL);
		await tab.locator('#output svg').first().waitFor();
	} },
	{ name: 'output-chart', page: 'chart-output.html?recipe=flow', clip: '#root > div:last-child', prepare: async (tab) => {
		await tab.setInputFiles('#root input[type=file]', ARIAL);
		await tab.locator('#root > div:last-child svg').first().waitFor();
	} },
	{ name: 'rtl', page: 'gantt-rtl.html?tasks=40&resources=4' },
	{ name: 'rtl-scheduler', page: 'scheduler-rtl.html?events=200' },
	{ name: 'rtl-timeline-view', page: 'timeline-view-rtl.html', viewport: { width: 1280, height: 535 } },
	{ name: 'reference', page: 'reference.html', viewport: { width: 1280, height: 1200 } },
	...['roster', 'factory', 'plans', 'dispatch', 'analysis', 'staffing'].flatMap((screen) =>
		['light', 'dark'].map((mode) => ({ name: `screen-${screen}-${mode}`, page: `ui-screens-react.html?screen=${screen}`, viewport: { width: 1440, height: 960 }, clip: 'main.screen' }))),
];

/** The preset and mode each shot is drawn in. A shot not named here keeps the look without a theme. */
const LOOKS = {
	'paper-light': ['grid-time-editor', 'screen-plans-light'],
	'graphite-dark': ['time-editor-range-grid', 'screen-factory-dark', 'screen-staffing-dark'],
	'ocean-light': ['chart-points', 'reference', 'screen-factory-light', 'screen-dispatch-light'],
	'midnight-dark': ['kanban-editor', 'rtl', 'screen-roster-dark', 'screen-analysis-dark'],
	'soft-light': ['screen-roster-light', 'time-editor-date-grid', 'rtl-scheduler'],
	'plum-dark': ['time-editor-clock', 'screen-plans-dark', 'screen-dispatch-dark'],
	'nature-light': ['mspdi', 'screen-staffing-light'],
	'pastel-light': ['chart-tooltip'],
	'sand-light': ['rtl-timeline-view'],
	'nocturne-light': ['chart-radial', 'screen-analysis-light'],
};
/** `page` with the theme query of its shot. */
const themed = ({ name, page }) => {
	const look = Object.keys(LOOKS).find((k) => LOOKS[k].includes(name));
	return look ? `${page}${page.includes('?') ? '&' : '?'}theme=${look.replace('-', '&mode=')}` : page;
};

const wanted = process.argv.slice(2);
const unknown = wanted.filter((w) => !SHOTS.some((s) => s.name === w));
if (unknown.length) throw new Error(`unknown shot: ${unknown.join(', ')}`);
const shots = wanted.length ? SHOTS.filter((s) => wanted.includes(s.name)) : SHOTS;

mkdirSync(OUT, { recursive: true });
const server = await serve(demoDist());
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await launchShots();
const failed = [];
try {
	for (const shot of shots) {
		const viewport = shot.viewport ?? VIEWPORT;
		const { tab, errors } = await openPage(browser, `${base}/${themed(shot)}`, { viewport, prepare: shot.prepare });
		if (errors.length) {
			failed.push(`${shot.name} (${shot.page}): ${errors.join(' | ')}`);
		} else {
			const path = `${OUT}${shot.name}.png`;
			const target = shot.clip && tab.locator(shot.clip).first();
			await target?.evaluate((el) => el.scrollIntoView());
			// A popover has round corners, and the page behind it would show in them.
			if (shot.clip === ':popover-open') await target.evaluate((el) => { document.body.style.visibility = 'hidden'; el.style.visibility = 'visible'; });
			const box = await target?.boundingBox();
			const pad = shot.pad ?? 0;
			// Whole pixels out from the box: the screenshot drops a part pixel, which cut a 1px border on the box's edge.
			const x = box && Math.max(0, Math.floor(box.x - pad));
			const y = box && Math.max(0, Math.floor(box.y - pad));
			const clip = box && { x, y, width: Math.min(Math.ceil(box.x + box.width + pad), viewport.width) - x, height: Math.min(Math.ceil(box.y + box.height), viewport.height) - y };
			await tab.screenshot({ path, ...(clip && { clip }) });
			console.log(`${shot.name}: ${shot.page} -> ${path}`);
		}
		await tab.close();
	}
} finally {
	await browser.close();
	server.close();
}
if (failed.length) {
	console.error(`broken pages:\n${failed.join('\n')}`);
	process.exit(1);
}
