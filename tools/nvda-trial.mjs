// Trial: empty cells and the graph's own Tab stop. Not for merge.
import { resolve } from 'node:path';
import { launch } from './browser-gate.mjs';
import { serve } from './check-external-urls.mjs';
const real = process.platform === 'win32';
const nvda = real ? (await import('@guidepup/guidepup')).nvda : null;
const server = await serve(resolve(process.argv[2]));
const browser = await launch({ headless: !real });
const none = () => {};
const R = 'ArrowRight', L = 'ArrowLeft', D = 'ArrowDown', U = 'ArrowUp';
const CASES = [
	['empty cell is a listbox', 'kanban.html?rows=12', '.fs-kb-card', () => { for (const c of document.querySelectorAll('.fs-kb-cell')) if (/ 0( of \d+)? cards/.test(c.getAttribute('aria-label'))) c.setAttribute('role', 'listbox'); }, [R, R, R, L, L, L, R, R, R, R, R, L, L, L, L, L, D, D, U, U]],
	['graph as is', 'graph.html?layered', '.fs-graph', none, [D, D, 'Enter', R, 'Enter']],
	['graph as is, small', 'graph-org-chart.html', '.fs-graph', none, [D, D, 'Enter', R, 'Enter']],
	['graph in a toolbar', 'graph.html?layered', '.fs-graph', () => { const g = document.querySelector('.fs-graph'); g.setAttribute('role', 'group'); g.parentElement.setAttribute('role', 'toolbar'); }, [D, D, 'Enter', R, 'Enter']],
	['graph without its description', 'graph.html?layered', '.fs-graph', () => document.querySelector('.fs-graph').removeAttribute('aria-roledescription'), [D, D, 'Enter', R, 'Enter']],
	['graph by Tab', 'graph.html?layered', null, none, ['Tab', D, D, 'Enter', R, 'Enter']],
	['graph by Shift+Tab', 'graph.html?layered', '.fs-graph-table summary', none, ['Shift+Tab', D, D, 'Enter', R, 'Enter']],
	['kanban Escape', 'kanban.html', '.fs-kb-card', none, ['Space', R, 'Escape', 'Escape', R, 'Tab', 'Shift+Tab', R]],
];
for (const [name, path, item, map, walk] of CASES) {
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
	await page.addInitScript(() => { window.got = []; addEventListener('keydown', (e) => !['Control', 'Shift'].includes(e.key) && window.got.push(e.key), true); addEventListener('click', () => window.got.push('click'), true); });
	await nvda?.start();
	await page.goto(`http://127.0.0.1:${server.address().port}/${path}`);
	await page.waitForTimeout(1000);
	await page.evaluate(map);
	await page.bringToFront();
	await page.waitForTimeout(real ? 4000 : 100);
	console.log(`##### ${name}`);
	if (item) { await nvda?.clearSpokenPhraseLog(); await page.locator(item).first().focus(); await page.waitForTimeout(real ? 2000 : 100); }
	for (const k of ['focus', ...walk]) {
		if (k !== 'focus') { await nvda?.clearSpokenPhraseLog(); await (nvda ?? page.keyboard).press(k); await page.waitForTimeout(real ? 1000 : 50); }
		const at = await page.evaluate(() => { const a = document.activeElement; return `${window.got.splice(0)} -> ${a.className || a.tagName} ${(a.getAttribute('aria-label') ?? a.textContent).trim().slice(0, 40)}`; });
		console.log(`  ${k}: ${at}   said: ${nvda ? (await nvda.spokenPhraseLog()).join(' / ').slice(0, 200) : ''}`);
	}
	await nvda?.stop();
	await page.close();
}
await browser.close();
server.close();
