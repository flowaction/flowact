// What a screen reader says over the Grid, the Gantt, the Scheduler and the Kanban, moved through by keyboard.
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
 * that took the arrow keys for itself has left it.
 */
const STEPS = [
	{
		id: 'B1', page: 'grid.html', focus: '[role=gridcell]',
		keys: ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown'], said: [], kept: '[role=gridcell]',
	},
	{
		id: 'B2', page: 'gantt.html?tasks=12', focus: '.fs-gantt-bar',
		keys: ['Enter', 'ArrowRight', 'Escape'], said: [/^Moving /, /start \d{4}-/, /Cancelled/], kept: '.fs-gantt-bar',
	},
	{
		id: 'B3', page: 'scheduler.html', focus: '.fs-sched-col .fs-sched-ev',
		keys: ['Enter', 'ArrowDown', 'Enter'], said: [/^Moving /, /\d:\d\d/, /^Moved /], kept: '.fs-sched-ev',
	},
	{
		id: 'B4', page: 'kanban.html', focus: '.fs-kb-card[data-id="2"]',
		keys: ['Space', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'Space'], said: [/^Picked up /, /^Dropped /], once: /^Dropped /, kept: '.fs-kb-card',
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
	return { press: (key) => nvda.press(key), mode: () => nvda.perform(nvda.keyboardCommands.toggleBetweenBrowseAndFocusMode), log: () => nvda.spokenPhraseLog(), clear: () => nvda.clearSpokenPhraseLog(), stop: () => nvda.stop() };
}

const real = process.platform === 'win32';
const server = await serve(resolve(process.argv[2] ?? 'apps/demo/dist'));
const browser = await launch(real ? { headless: false } : {});
const failed = [];
try {
	for (const how of ['focus mode', 'application'])
	for (const { id, page: path, focus, keys, said, once, kept } of STEPS.slice(1)) {
		const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
		await page.goto(`http://127.0.0.1:${server.address().port}/${path}`);
		const from = page.locator(focus).first();
		await from.waitFor();
		await page.bringToFront();
		const reader = await (real ? nvdaReader() : pageReader(page));
		const faults = [];
		try {
			if (how === 'application') await from.evaluate((el) => el.parentElement.setAttribute('role', 'application'));
			await from.focus();
			await page.waitForTimeout(real ? 1500 : 200);
			console.log(`[${how}] on focus: ${(await reader.log()).join(' / ')}`);
			if (how === 'focus mode') await reader.mode?.();
			await reader.clear();
			for (const key of keys) {
				await reader.press(key);
				await page.waitForTimeout(real ? 400 : 200);
			}
			await page.waitForTimeout(real ? 1500 : 300);
			const phrases = await reader.log();
			console.log(`${id} ${path}\n${phrases.map((p) => `  ${p}`).join('\n')}`);
			if (!phrases.length) faults.push('nothing was said');
			let at = 0;
			for (const want of said) {
				const next = phrases.findIndex((p, i) => i >= at && want.test(p));
				if (next < 0) faults.push(`not heard, in this order: ${want}`);
				else at = next + 1;
			}
			if (once && phrases.filter((p) => once.test(p)).length > 1) faults.push(`heard more than once: ${once}`);
			if (!(await page.evaluate((s) => document.activeElement.matches(s), kept))) faults.push(`the focus left ${kept}: the reader took the keys`);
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
