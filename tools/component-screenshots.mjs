// Shoots every sample of the preset gallery on its own into docs/screenshots/components/<sample>-<preset>-<mode>.png:
// the lead samples of each group in six looks, each other sample in one light and one dark look, a pair that turns from
// sample to sample.
// docs/gallery.md and the READMEs show them.
// Usage: node tools/component-screenshots.mjs [group ...]   (no name: every group, such as Gantt or Chart)
// A sample is drawn at its own size, whole, at 1.5 device pixels. Same browser settings as theme-screenshots.mjs. A page
// that throws fails the run.
import { mkdirSync } from 'node:fs';
import { launch } from './browser-gate.mjs';
import { serve } from './check-external-urls.mjs';
import { demoDist } from '../apps/demo/test/demo-dist.mjs';

const OUT = new URL('../docs/screenshots/components/', import.meta.url).pathname;

/** Per group: its looks, light and dark in turn, and the samples shown in all of them. */
export const GROUPS = {
	Gantt: { looks: ['ocean-light', 'midnight-dark', 'soft-light', 'plum-dark', 'sunset-light', 'terminal-dark'], lead: ['Gantt', 'Gantt with resource load'] },
	Grid: { looks: ['frost-light', 'graphite-dark', 'paper-light', 'nocturne-dark', 'nature-light', 'dense-dark'], lead: ['Grid', 'Pivot with its panel'] },
	Kanban: { looks: ['pastel-light', 'midnight-dark', 'sand-light', 'graphite-dark', 'ocean-light', 'retro-dark'], lead: ['Kanban with a full board'] },
	Scheduler: { looks: ['soft-light', 'nocturne-dark', 'sunset-light', 'ocean-dark', 'paper-light', 'plum-dark'], lead: ['Scheduler week', 'Scheduler month'] },
	Timeline: { looks: ['nature-light', 'graphite-dark', 'frost-light', 'sunset-dark', 'pastel-light', 'midnight-dark'], lead: ['Timeline', 'Workload'] },
	Chart: { looks: ['ocean-light', 'nocturne-dark', 'pastel-light', 'sunset-dark', 'sand-light', 'terminal-dark'], lead: ['Bars', 'Donut', 'Stacked area'] },
	Graph: { looks: ['plum-light', 'midnight-dark', 'soft-light', 'nature-dark', 'paper-light', 'retro-dark'], lead: ['PERT network', 'Org chart'] },
	'Time editor': { looks: ['frost-light', 'graphite-dark', 'soft-light', 'plum-dark', 'sand-light', 'ocean-dark'], lead: ['Time editors'] },
	Controls: { looks: ['soft-light', 'graphite-dark', 'ocean-light', 'plum-dark', 'pastel-light', 'terminal-dark'], lead: ['Controls in context'] },
	'Basic UI': { looks: ['ocean-light', 'graphite-dark', 'soft-light', 'midnight-dark', 'nature-light', 'plum-dark'], lead: [] },
};

const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const wanted = process.argv.slice(2);
const unknown = wanted.filter((w) => !GROUPS[w]);
if (unknown.length) throw new Error(`unknown group: ${unknown.join(', ')}`);
const queue = (wanted.length ? wanted : Object.keys(GROUPS)).flatMap((group) => GROUPS[group].looks.map((look, i) => ({ group, look, pair: i >> 1, lead: GROUPS[group].lead })));

mkdirSync(OUT, { recursive: true });
const server = await serve(demoDist());
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await launch({ args: ['--disable-gpu'] });
const failed = [];
try {
	await Promise.all(Array.from({ length: 4 }, async () => { for (let shot; (shot = queue.shift());) {
		const [theme, mode] = shot.look.split('-');
		const tab = await browser.newPage({ viewport: { width: 1800, height: 1200 }, deviceScaleFactor: 1.5, locale: 'en-US', timezoneId: 'UTC', reducedMotion: 'reduce' });
		const errors = [];
		tab.on('pageerror', (e) => errors.push(e.message));
		await tab.route('**/favicon.ico', (r) => r.fulfill({ status: 204 }));
		await tab.goto(`${base}/theme-gallery.html?${new URLSearchParams({ view: 'samples', group: shot.group, theme, mode })}`, { waitUntil: 'networkidle' });
		// Every pane as wide as its page, so nothing is scaled.
		await tab.addStyleTag({ content: '.samples > .sample { flex: none; max-width: none; width: max-content; border-radius: 0; } .sample > div { width: calc(var(--w) * 1px); }' + (shot.group === 'Graph' ? '.sample > div { box-sizing: content-box; border: 16px solid var(--fs-bg); }' : '') });
		for (let i = 0; i < 100 && (await tab.locator('.sample:not([data-fitted])').count()); i++) {
			await tab.evaluate(() => document.querySelector('.sample:not([data-fitted])')?.scrollIntoView());
			await tab.waitForTimeout(100);
		}
		if (await tab.locator('.sample:not([data-fitted])').count()) errors.push('a sample was never measured');
		for (const frame of tab.frames()) await frame.evaluate(() => document.fonts.ready);
		await tab.waitForTimeout(800);
		if (errors.length) failed.push(`${shot.group} ${shot.look}: ${errors.join(' | ')}`);
		else for (const [i, pane] of (await tab.locator('.sample').all()).entries()) {
			const title = await pane.locator('a').first().textContent();
			if (i % 3 !== shot.pair && !shot.lead.includes(title)) continue;
			// The time editor page prints the saved record under its form.
			const form = title === 'Time editors' && pane.frameLocator('iframe').locator('#form');
			if (form) await form.evaluate((el) => { el.style.padding = '24px'; el.ownerDocument.body.style.margin = '0'; });
			await (form || pane.locator('> div')).screenshot({ path: `${OUT}${slug(title)}-${shot.look}.png` });
		}
		console.log(`${shot.group} ${shot.look}`);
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
