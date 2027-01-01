// Shoots the pictures of the root README into docs/screenshots.
// Usage: node tools/readme-showcase.mjs [name ...]   (no name: every picture)
// They come from two pages the demo serves: apps/demo/showcase.html, and showcase-views.html for `showcase-views` and
// `showcase-presets`. The `home/` pictures are the row of views on the documentation site's home page, every one in the
// default preset, and they come from a tile of showcase-views.html or from the view's own demo page. The two `showcase-drag` pictures are animated PNGs: Chrome drags a bar on the page and every step
// is a frame. A screenshot holds no mouse pointer, so the page draws one while it is filmed. `social-preview` is the
// 1280x640 card GitHub shows for a link to the repository; it is uploaded by hand in the repository settings.
// Builds apps/demo once, or serves the build that FLOWACT_DEMO_DIST names. Same browser settings as
// readme-screenshots.mjs, with more device pixels per CSS pixel. A page that throws or logs an error fails the run.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { serve } from './check-external-urls.mjs';
import { demoDist } from '../apps/demo/test/demo-dist.mjs';
import { decodePng, encodeApng, launchShots, openPage } from './shot-diff.mjs';

const OUT = new URL('../docs/screenshots/', import.meta.url).pathname;
/** The day the page calls today (showcase-data.ts), so no view marks the day of the run. */
const NOW = new Date('2027-01-27T09:00:00Z');

/** The page at `path` with no error, handed to `use(tab)`. `prepare` runs before the page is judged settled. */
async function page(path, { viewport, scale, prepare }, use) {
	const { tab, errors } = await openPage(browser, `${base}/${path}`, { viewport, scale, now: NOW, prepare });
	const result = await use(tab);
	await tab.close();
	if (errors.length) throw new Error(`${path}: ${errors.join(' | ')}`);
	return result;
}

/** The whole page. */
const screen = (query) => page(`showcase.html?${query}`, { viewport: { width: 1280, height: 1000 }, scale: 2 }, (tab) => tab.screenshot());

/** The Gantt at day zoom with the first project folded, so the whole of the second one is in the pane. Returns its box. */
const closeUp = async (tab) => {
	await tab.evaluate(() => {
		document.querySelector('.sc-gantt').style.borderRadius = '0';
		window.gantt.setZoom('day');
		window.gantt.setCollapsed('warehouse', true);
		window.gantt.scrollToTime(window.store.get('portal').start - 600);
	});
	await tab.waitForTimeout(300);
	const card = await tab.locator('.sc-gantt').boundingBox();
	const last = await tab.locator('.fs-gantt-bar[data-id="t4"]').boundingBox();
	return { x: card.x, y: card.y, width: card.width, height: Math.round(last.y + last.height + 8 - card.y) };
};

/**
 * A block of four tiles of showcase-views.html, on no background, so it sits on a light and on a dark page. The scale is
 * whole: at 1.5 a border ends inside a pixel, and Chrome leaves a see-through line there.
 */
const tiles = (id) => page('showcase-views.html', { viewport: { width: 1320, height: 1000 }, scale: 2 }, async (tab) => {
	await tab.addStyleTag({ content: 'body { background: none !important; } .sc-head { display: none; } .sc-tiles { grid-template-columns: 620px 620px; width: max-content; padding: 0; }' });
	return tab.locator(`#${id}`).screenshot({ omitBackground: true });
});

/**
 * The views as the documentation site's home page shows them, every one in the default preset so the row reads as one
 * product rather than a preset sampler. All eight are tiles of showcase-views.html, drawn at the size of a tile and
 * holding one scene of the same plan, so the row tells one story and each picture is still readable where the site
 * shows it at about half this size. The ninth tile of that row, Basic UI, has no demo page of its own yet and keeps
 * the picture its README was shot in.
 */
const HOME = {
	gantt: '#plan',
	grid: '#cost',
	scheduler: '#week',
	kanban: '#boards > div:first-child',
	timeline: '#lanes',
	chart: '#weeks',
	graph: '#map',
	'time-editor': '#dates',
};

/** One tile of the row, at the tile's own size. */
function home(selector, mode) {
	const prepare = async (tab) => {
		await tab.addStyleTag({ content: '.sc-head { display: none; }' });
		// The date field is worth showing with its grid down, which is the state a reader meets it in.
		// Not .fs-time-clear, the button that empties the field, which comes first in the markup.
		if (selector === '#dates') await tab.locator('#dates button:not(.fs-time-clear)').first().click();
	};
	return page(`showcase-views.html?theme=default&mode=${mode}`, { viewport: { width: 1320, height: 1000 }, scale: 2, prepare }, (tab) =>
		tab.locator(selector).screenshot());
}

/** Drags the right edge of one bar three working days later and leaves it there. */
const film = (tab) => closeUp(tab).then(async (clip) => {
	await tab.evaluate(() => {
		const arrow = 'M2 1v17l4.2-4 2.7 6.2 2.9-1.2-2.7-6.1h5.9z';
		const resize = 'M1 10l5-5v3.5h8V5l5 5-5 5v-3.5H6V15z';
		const pointer = document.body.appendChild(document.createElement('div'));
		pointer.style.cssText = 'position:fixed;inset:0 auto auto 0;z-index:9999;pointer-events:none';
		pointer.innerHTML = '<svg width="20" height="22" viewBox="0 0 20 22"><path fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
		const path = pointer.querySelector('path');
		addEventListener('pointermove', (e) => {
			const over = document.elementFromPoint(e.clientX, e.clientY);
			const sizing = e.buttons > 0 || /resize/.test(over ? getComputedStyle(over).cursor : '');
			path.setAttribute('d', sizing ? resize : arrow);
			pointer.style.translate = sizing ? `${e.clientX - 10}px ${e.clientY - 10}px` : `${e.clientX - 2}px ${e.clientY - 1}px`;
		}, true);
	});
	const frames = [];
	const shoot = async (delay) => frames.push({ ...decodePng(await tab.screenshot({ clip })), delay });
	const glide = async (from, to, steps, delay) => {
		for (let i = 1; i <= steps; i++) {
			const t = (1 - Math.cos((Math.PI * i) / steps)) / 2;
			await tab.mouse.move(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
			await tab.waitForTimeout(60);
			await shoot(delay);
		}
	};
	const bar = await tab.locator('.fs-gantt-bar[data-id="p3"]').boundingBox();
	const edge = { x: bar.x + bar.width - 3, y: bar.y + bar.height / 2 };
	const rest = { x: edge.x + 150, y: edge.y + 130 };
	const drop = { x: edge.x + 3 * 24, y: edge.y };
	await tab.mouse.move(rest.x, rest.y);
	await shoot(1200);
	await glide(rest, edge, 12, 50);
	await shoot(400);
	await tab.mouse.down();
	await glide(edge, drop, 18, 70);
	await shoot(900);
	await tab.mouse.up();
	await tab.waitForTimeout(200);
	await shoot(1400);
	await glide(drop, rest, 12, 50);
	await shoot(1800);
	return frames;
});
const DRAG = { viewport: { width: 980, height: 900 }, scale: 2 };

const SHOTS = {
	...Object.fromEntries(['light', 'dark'].flatMap((mode) => {
		const query = `theme=default&mode=${mode}`;
		return [
			[`showcase-${mode}`, () => screen(query)],
			[`showcase-drag-${mode}`, async () => encodeApng(await page(`showcase.html?${query}`, DRAG, film))],
			// What a reader who asked for less motion gets in place of the film.
			[`showcase-still-${mode}`, () => page(`showcase.html?${query}`, DRAG, async (tab) => tab.screenshot({ clip: await closeUp(tab) }))],
		];
	})),
	'social-preview': async () => {
		const picture = await screen('theme=default');
		const tab = await browser.newPage({ viewport: { width: 1280, height: 640 }, reducedMotion: 'reduce' });
		// The logo draws itself, so the picture is taken as for a reader who asked for less motion.
		const [logo, frameworks] = ['flowact', 'frameworks'].map((name) => readFileSync(new URL(`../docs/brand/${name}-light.svg`, import.meta.url), 'utf8'));
		await tab.setContent(`<style>
			body { margin: 0; height: 640px; overflow: hidden; background: #fff; color: #14181f; font-family: system-ui, sans-serif; }
			svg { position: absolute; left: 64px; top: 150px; height: 92px; }
			svg + svg { top: 432px; width: 370px; }
			p { margin: 0; position: absolute; left: 64px; width: 370px; font-size: 27px; line-height: 1.4; }
			img { position: absolute; left: 480px; top: 56px; width: 1000px; border-radius: 12px; box-shadow: 0 0 0 1px #14181f1f, 0 24px 60px #14181f33; }
		</style>${logo}${frameworks}<p style="top: 274px">117 basic components, plus Gantt, grid, scheduler, board, and charts</p><img src="data:image/png;base64,${picture.toString('base64')}">`);
		await tab.evaluate(() => document.images[0].decode());
		const png = await tab.screenshot();
		await tab.close();
		return png;
	},
	'showcase-views': () => tiles('views'),
	'showcase-presets': () => tiles('boards'),
	...Object.fromEntries(
		Object.entries(HOME).flatMap(([name, selector]) => ['light', 'dark'].map((mode) => [`home/${name}-${mode}`, () => home(selector, mode)])),
	),
};

const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SHOTS);
const unknown = names.filter((n) => !Object.hasOwn(SHOTS, n));
if (unknown.length) throw new Error(`unknown picture: ${unknown.join(', ')}`);

const server = await serve(demoDist());
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await launchShots();
try {
	for (const name of names) {
		const png = await SHOTS[name]();
		if (name.includes('/')) mkdirSync(`${OUT}${name.slice(0, name.lastIndexOf('/'))}`, { recursive: true });
		writeFileSync(`${OUT}${name}.png`, png);
		console.log(`${name}: ${Math.round(png.length / 1024)} KB`);
	}
} finally {
	await browser.close();
	server.close();
}
