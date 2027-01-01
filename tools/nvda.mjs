// What a screen reader says over the views, moved through by keyboard.
//   node tools/nvda.mjs <demo dist>
// On Windows it drives real NVDA through @guidepup/guidepup (`npx @guidepup/setup setup --ci`, then `install nvda`; see
// .github/workflows/nvda.yml). Elsewhere it sends the same keys to the page and reads what the page hands a reader: the
// name of the focused element and the live regions. That run checks the steps and the pages, not a reader, so only a
// Windows run counts for docs/accessibility-conformance.md.
// Prints every phrase, so a failed step shows what was said. Exits 1 when a step fails.
import { resolve } from 'node:path';
import { launch } from './browser-gate.mjs';
import { serve } from './check-external-urls.mjs';

/**
 * `focus` picks the element the step starts on, `keys` are sent one at a time, and `said` are phrases that must be
 * heard in this order. `once` must not be heard twice. `kept` is a selector the focus must match at the end: a reader
 * that took the arrow keys for itself has left it. `done` must return true in the page at the end.
 * NVDA takes the first Escape to leave its focus mode, outside an `application`, so a cancel is two presses.
 */
const STEPS = [
	{
		id: 'B1', page: 'grid.html', focus: '[role=gridcell]',
		keys: ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown'], said: [], kept: '[role=gridcell]',
	},
	{
		id: 'B2', page: 'gantt.html?tasks=12', focus: '.fs-gantt-bar',
		keys: ['Enter', 'ArrowRight', 'Escape', 'Escape'], said: [/^Moving /, /start \d{4}-/, /Cancelled/], kept: '.fs-gantt-bar',
	},
	{
		id: 'B3', page: 'scheduler.html', focus: '.fs-sched-col .fs-sched-ev',
		keys: ['Enter', 'ArrowDown', 'Enter'], said: [/^Moving /, /\d:\d\d/, /^Moved /], kept: '.fs-sched-ev',
	},
	{
		id: 'B4', page: 'kanban.html', focus: '.fs-kb-card[data-id="2"]',
		keys: ['Space', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'Space'], said: [/^Picked up /, /^Dropped /], once: /^Dropped /, kept: '.fs-kb-card',
	},
	{
		id: 'B5', page: 'kanban.html?rows=12', focus: '.fs-kb-card',
		keys: ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft'], said: [], kept: '.fs-kb-card',
	},
	{
		id: 'B6', page: 'kanban.html?card=controls', focus: '.fs-kb-card button',
		keys: ['Enter', 'Space'], said: [], kept: '.fs-kb-card button', done: () => window.probe.filter((e) => e === 'click').length === 2,
	},
	{
		id: 'B7', page: 'scheduler.html', focus: '.fs-sched-slot',
		keys: ['ArrowDown', 'ArrowRight', 'ArrowDown'], said: [/Time slot, .*7:15/, /Time slot, .*7:30/], kept: '.fs-sched-slot',
	},
	{
		id: 'B8', page: 'scheduler.html?view=month', focus: '.fs-sched-month .fs-sched-ev',
		keys: ['Enter', 'ArrowRight', 'Enter'], said: [/^Moving /, /^Moved /], kept: '.fs-sched-ev',
	},
	{
		id: 'B9', page: 'scheduler.html?view=resource-week', focus: '.fs-sched-main .fs-sched-ev:not([data-recurring]):nth-of-type(n+4)',
		keys: ['Enter', 'ArrowRight', 'Enter'], said: [/^Moving /, /^Moved /], kept: '.fs-sched-ev',
	},
	{
		id: 'B10', page: 'scheduler.html?view=agenda', focus: '.fs-sched-agenda-row[tabindex="0"]',
		keys: ['ArrowDown', 'ArrowDown', 'ArrowDown'], said: [], kept: '.fs-sched-agenda-row:not([tabindex="-1"])', done: () => document.querySelectorAll('.fs-sched-agenda-row[data-key]')[3] === document.activeElement,
	},
	{
		id: 'B11', page: 'timeline-view.html', focus: '.fs-tl-item',
		keys: ['Enter', 'ArrowRight', 'Enter'], said: [/^Moving /, /^Moved: /], kept: '.fs-tl-item',
	},
	{
		id: 'B12', page: 'graph.html?layered', focus: '.fs-graph',
		keys: ['ArrowDown', 'Enter', 'ArrowRight', 'Enter'], said: [/^Moving /, /^Moved /], kept: '.fs-graph-node',
	},
];

/** The page's own words: focused names and live region texts, in the order they came. */
async function pageReader(page) {
	const log = [];
	await page.exposeFunction('heard', (text) => log.push(text));
	await page.evaluate(() => {
		const say = (el) => { const t = el.textContent.trim(); if (t) window.heard(t); };
		new MutationObserver((list) => {
			for (const live of new Set(list.map((m) => (m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest('[aria-live],[role=status],[role=alert]')))) if (live) say(live);
		}).observe(document.body, { subtree: true, childList: true, characterData: true });
		addEventListener('focusin', (e) => window.heard(e.target.getAttribute('aria-label') ?? e.target.textContent.trim().slice(0, 200)));
	});
	return { press: (key) => page.keyboard.press(key), log: async () => log, clear: async () => void (log.length = 0), stop: async () => {} };
}

async function nvdaReader() {
	const { nvda } = await import('@guidepup/guidepup');
	await nvda.start();
	return { press: (key) => nvda.press(key), log: () => nvda.spokenPhraseLog(), clear: () => nvda.clearSpokenPhraseLog(), stop: () => nvda.stop() };
}

const real = process.platform === 'win32';
const server = await serve(resolve(process.argv[2] ?? 'apps/demo/dist'));
const browser = await launch(real ? { headless: false } : {});
const failed = [];
try {
	for (const { id, page: path, focus, keys, said, once, kept, done } of STEPS) {
		const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
		await page.goto(`http://127.0.0.1:${server.address().port}/${path}`);
		const from = page.locator(focus).first();
		await from.waitFor();
		await page.bringToFront();
		const reader = await (real ? nvdaReader() : pageReader(page));
		const faults = [];
		try {
			// A long page takes NVDA a moment to read in, and it misses a focus that comes before.
			await page.waitForTimeout(real ? 2500 : 0);
			await from.focus();
			await page.waitForTimeout(real ? 1500 : 200);
			await reader.clear();
			for (const key of keys) {
				await reader.press(key);
				await page.waitForTimeout(real ? 400 : 200);
			}
			await page.waitForTimeout(real ? 1500 : 300);
			const phrases = await reader.log();
			console.log(`${id} ${path}\n${phrases.map((p) => `  ${p}`).join('\n')}`);
			if (!phrases.length && !done) faults.push('nothing was said');
			let at = 0;
			for (const want of said) {
				const next = phrases.findIndex((p, i) => i >= at && want.test(p));
				if (next < 0) faults.push(`not heard, in this order: ${want}`);
				else at = next + 1;
			}
			if (once && phrases.filter((p) => once.test(p)).length > 1) faults.push(`heard more than once: ${once}`);
			if (!(await page.evaluate((s) => document.activeElement.matches(s), kept))) faults.push(`the focus left ${kept}: the reader took the keys`);
			if (done && !(await page.evaluate(done))) faults.push(`the keys did not do their work: ${done}`);
		} finally {
			await reader.stop();
			await page.close();
		}
		for (const fault of faults) console.log(`  FAIL ${fault}`);
		if (faults.length) failed.push(id);
	}
} finally {
	await browser.close();
	server.close();
}
console.log(`${real ? 'NVDA' : 'page only, no reader'}: ${STEPS.length - failed.length} of ${STEPS.length} steps pass${failed.length ? `, failed ${failed.join(', ')}` : ''}`);
process.exitCode = failed.length ? 1 : 0;
