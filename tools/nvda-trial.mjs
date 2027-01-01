// Trial: markup variants under real NVDA. Not for merge.
import { resolve } from 'node:path';
import { launch } from './browser-gate.mjs';
import { serve } from './check-external-urls.mjs';

const real = process.platform === 'win32';
const V = {
	gantt: { page: 'gantt.html?tasks=12', item: '.fs-gantt-bar', start: 'Enter', step: 'ArrowRight', drop: 'Enter' },
	scheduler: { page: 'scheduler.html', item: '.fs-sched-col .fs-sched-ev', start: 'Enter', step: 'ArrowDown', drop: 'Enter' },
	kanban: { page: 'kanban.html?card=controls', item: '.fs-kb-card[data-id="2"]', start: 'Space', step: 'ArrowRight', drop: 'Space' },
	timeline: { page: 'timeline-view.html', item: '.fs-tl-item', start: 'Enter', step: 'ArrowRight', drop: 'Enter' },
	graph: { page: 'graph.html?layered', item: '.fs-graph-node', start: 'Enter', step: 'ArrowRight', drop: 'Enter' },
};
const bar = (sel, word) => ({ [sel]: { role: 'toolbar', 'aria-roledescription': word } });
const app = (sel, word) => ({ [sel]: { role: 'application', 'aria-roledescription': word } });
const CASES = [
	['gantt', 'toolbar', bar('.fs-gantt-right', 'chart')],
	['gantt', 'application', app('.fs-gantt-bar', 'task')],
	['scheduler', 'toolbar', bar('.fs-sched-main', 'calendar')],
	['scheduler', 'application', { ...app('.fs-sched-ev', 'event'), ...app('.fs-sched-slot', 'time slot') }],
	['kanban', 'canvas none', { '.fs-kb-canvas': { role: 'none' } }],
	['timeline', 'toolbar', bar('.fs-tl-body', 'timeline')],
	['timeline', 'application', app('.fs-tl-item', 'item')],
	['graph', 'toolbar', bar('.fs-graph', 'graph')],
	['graph', 'application', app('.fs-graph-node', 'node')],
];
const server = await serve(resolve(process.argv[2] ?? 'apps/demo/dist'));
const browser = await launch(real ? { headless: false } : {});
const g = real ? await import('@guidepup/guidepup') : null;
for (const [view, name, map] of CASES) {
	const v = V[view];
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
	await page.addInitScript((map) => {
		window.keys = [];
		const fix = () => { for (const [s, a] of Object.entries(map)) for (const el of document.querySelectorAll(s)) for (const [k, x] of Object.entries(a)) if (el.getAttribute(k) !== x) el.setAttribute(k, x); };
		new MutationObserver(fix).observe(document, { subtree: true, childList: true });
		addEventListener('keydown', (e) => window.keys.push(e.key), true);
		addEventListener('click', (e) => window.keys.push(`click(${e.detail})`), true);
	}, map);
	const nvda = g?.nvda;
	const wait = (ms) => page.waitForTimeout(real ? ms : 150);
	const state = async (label) => {
		const s = await page.evaluate(() => {
			const a = document.activeElement;
			const keys = window.keys.splice(0);
			const live = [...document.querySelectorAll('[role=status]')].map((e) => e.textContent.trim()).filter(Boolean).join(' | ').slice(0, 110);
			return `page got [${keys}] focus ${a.className || a.tagName}${document.querySelector('dialog[open]') ? ' DIALOG' : ''} live "${live}"`;
		});
		const said = nvda ? (await nvda.spokenPhraseLog()).join(' / ') : '';
		if (nvda) await nvda.clearSpokenPhraseLog();
		console.log(`  ${label}: ${s}\n      said: ${said.slice(0, 600)}`);
	};
	const press = async (k) => { await (nvda ? nvda.press(k) : page.keyboard.press(k.replace('Control', 'ControlOrMeta'))); await wait(700); await state(k); };
	const open = async () => { await page.goto('about:blank'); await page.goto(`http://127.0.0.1:${server.address().port}/${v.page}`); await page.locator(v.item).first().waitFor(); await page.bringToFront(); await wait(2500); };
	console.log(`\n##### ${view}: ${name}`);
	try {
		await page.goto('about:blank');
		await nvda?.start();
		await open();
		await state('load');
		console.log(' move');
		await page.locator(v.item).first().focus();
		await wait(1500);
		await state('focus item');
		for (const k of [v.start, v.step, v.drop, v.start, v.step, 'Escape', 'Escape', 'ArrowRight']) await press(k);
		console.log(' press in browse mode, caret on the item');
		await open();
		await page.locator(v.item).first().focus();
		await wait(1500);
		await state('focus item');
		if (name === 'application') { await press('Control+Home'); for (let i = 0; i < 40 && nvda; i++) { await nvda.press('ArrowDown'); await wait(150); if (new RegExp(map[v.item]['aria-roledescription']).test(await nvda.lastSpokenPhrase())) break; } await state('walk to the item'); } else await press('Escape');
		for (const k of ['Enter', 'Enter', 'Escape']) await press(k);
		console.log(' read from the top');
		await open();
		await page.locator(v.item).first().evaluate((el) => el.ownerDocument.body.focus());
		await press('Control+Home');
		for (let i = 0; i < 30 && nvda; i++) { await nvda.press('ArrowDown'); await wait(150); }
		await state('30 lines down');
		console.log(' tab in');
		await open();
		for (let i = 0; i < 14; i++) { await (nvda ?? page.keyboard).press('Tab'); await wait(300); if (await page.evaluate((s) => document.activeElement.closest(s) !== null, view === 'graph' ? '.fs-graph' : view === 'scheduler' ? '.fs-sched-main' : v.item)) break; }
		await state('tabs');
		for (const k of ['ArrowDown', 'ArrowDown']) await press(k);
		if (view === 'kanban') {
			console.log(' the button in the card');
			await open();
			await page.locator(`${v.item} button`).focus();
			await wait(1500);
			await state('focus');
			for (const k of ['Enter', 'Space']) await press(k);
		}
	} catch (e) { console.log(`  ERROR ${e.stack}`); } finally {
		await nvda?.stop().catch(() => {});
		await page.close();
	}
}
await browser.close();
server.close();
