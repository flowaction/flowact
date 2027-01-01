// Offline a11y and first-render gate. Usage:
//   node tools/check-ui.mjs <dir> --page <file.html> [--page ...] [--rows N] [--runs N] [--budget-ms MS] [--cpu RATE] [--axe-exclude <css> ...]
// Serves <dir> on 127.0.0.1 and opens each page in a fresh headless Chrome context that aborts non-local requests.
// a11y: injects axe-core from tools/node_modules (no CDN), reports violations by rule id, fails on serious or critical.
// --axe-exclude skips matching elements in axe only; name each one and its reason where the gate is invoked.
// first render: the page's performance mark `fs:first-render` (ms since navigation), else the load event end.
//   A page that sets `fs:render-start` is measured from that mark instead. Set it after harness-only work
//   (seeding an in-browser mock server) and before the product path (store.load: decode and merge), so
//   fixture time is excluded but loading is not. The time since navigation is still printed.
//   With --budget-ms a page must set `fs:render-start`: time since navigation adds module fetch and evaluation,
//   which swing by hundreds of ms on a loaded machine, so a budgeted page without the mark fails.
//   median of --runs (default 5); fails above --budget-ms when given. --rows N is passed to the page as ?rows=N.
// --cpu RATE throttles each run's page through CDP Emulation.setCPUThrottlingRate before navigation, so the
//   4x CPU budgets (List 300 ms, Workload 200 ms) are checked here, in one tool.
// Each page runs as a timing gate (timing-gate.mjs): a page over budget is measured once more after the host
//   load falls, and fails only if that run is over budget too.
// FLOWACT_BROWSER=firefox or webkit runs axe and first render in that browser; --budget-ms, --cpu and the retry
//   are Chrome-only and are not applied there.
// Setup: (cd tools && npm ci). Chrome: CHROME_PATH or the macOS default path.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { browserName, launch } from './browser-gate.mjs';
import { serve } from './check-external-urls.mjs';
import { reportOnly, timing, timingGate } from './timing-gate.mjs';

const require = createRequire(import.meta.url);
const FAILING = new Set(['serious', 'critical']);
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function measure(tab, markWaitMs) {
	await tab.waitForLoadState('load');
	const read = () => tab.evaluate(() => {
		const mark = performance.getEntriesByName('fs:first-render', 'mark')[0];
		if (!mark) return null;
		const start = performance.getEntriesByName('fs:render-start', 'mark')[0];
		return start ? { source: 'render-start..mark', ms: mark.startTime - start.startTime, sinceNavigation: mark.startTime } : { source: 'mark', ms: mark.startTime };
	});
	const until = Date.now() + markWaitMs;
	let got = await read();
	while (!got && Date.now() < until) { await tab.waitForTimeout(50); got = await read(); }
	return got ?? { source: 'load', ms: await tab.evaluate(() => performance.getEntriesByType('navigation')[0].loadEventEnd) };
}

export async function checkUi(dir, pages, { rows, runs = 5, budgetMs, cpu = 1, markWaitMs = 3000, axeExclude = [] } = {}) {
	const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
	const server = await serve(dir);
	const base = `http://127.0.0.1:${server.address().port}`;
	const results = [];
	let browser;
	try {
		browser = await launch();
		for (const page of pages) {
			const url = `${base}/${page}${rows ? `${page.includes('?') ? '&' : '?'}rows=${rows}` : ''}`;
			const times = [];
			const sinceNav = [];
			let a11y, source, external = [], errors = [];
			for (let i = 0; i < runs; i++) {
				const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
				await context.route('**/*', (r) => {
					const u = new URL(r.request().url());
					if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return r.continue();
					external.push(r.request().url());
					return r.abort();
				});
				const tab = await context.newPage();
				tab.on('pageerror', (e) => errors.push(String(e.message).split('\n')[0]));
				if (cpu > 1) await (await context.newCDPSession(tab)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
				await tab.goto(url);
				const m = await measure(tab, markWaitMs);
				times.push(m.ms);
				if (m.sinceNavigation !== undefined) sinceNav.push(m.sinceNavigation);
				source = m.source;
				if (i === 0) {
					// Evaluated, not added as a script tag: a page under a strict CSP refuses inline scripts.
					await tab.evaluate(axeSource);
					a11y = await tab.evaluate(async (exclude) => {
						// A color on its way to another one has the contrast of neither. A spinner never ends, so it is not waited for.
						const ending = document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime));
						await Promise.race([Promise.allSettled(ending.map((a) => a.finished)), new Promise((done) => setTimeout(done, 2000))]);
						const context = exclude.length ? { include: [document], exclude: exclude.map((s) => [s]) } : document;
						const r = await window.axe.run(context, { resultTypes: ['violations'] });
						// Two results that are not defects. axe counts the text of an open tree item's children as its own label, while
						// aria-labelledby names the item alone. A SearchInput nobody named is named by its title, so a field label still wins.
						const fine = {
							'label-content-name-mismatch': (el) => el.matches('[role=treeitem][aria-labelledby]:has([role=group])'),
							'label-title-only': (el) => el.matches('input[type=search][title=Search]:not([aria-label])'),
						};
						return r.violations
							.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.filter((n) => !fine[v.id]?.(document.querySelector(n.target[0]))).length, help: v.help }))
							.filter((v) => v.nodes);
					}, axeExclude);
				}
				await context.close();
			}
			const firstRender = { source, runs: times.map((t) => +t.toFixed(1)), median_ms: +median(times).toFixed(1), ...(sinceNav.length ? { since_navigation_median_ms: +median(sinceNav).toFixed(1) } : {}) };
			const failing = a11y.filter((v) => FAILING.has(v.impact));
			const overBudget = budgetMs !== undefined && firstRender.median_ms > budgetMs;
			const noRenderStart = budgetMs !== undefined && source !== 'render-start..mark';
			results.push({ page, url, violations: a11y, firstRender, budgetMs, overBudget, cpu, noRenderStart, external: [...new Set(external)], errors: [...new Set(errors)], pass: !failing.length && !overBudget && !noRenderStart });
		}
	} finally {
		server.close();
		await browser?.close();
	}
	return results;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const args = process.argv.slice(2);
	const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
	const pages = args.flatMap((a, i) => (args[i - 1] === '--page' ? [a] : []));
	const axeExclude = args.flatMap((a, i) => (args[i - 1] === '--axe-exclude' ? [a] : []));
	const dir = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
	if (!dir || !pages.length) { console.error('usage: node tools/check-ui.mjs <dir> --page <file.html> [--rows N] [--runs N] [--budget-ms MS] [--cpu RATE] [--axe-exclude <css>]'); process.exit(2); }
	const budget = opt('--budget-ms');
	const cpu = Number(opt('--cpu') ?? 1);
	if (!(cpu >= 1)) { console.error(`--cpu must be a number >= 1, got ${opt('--cpu')}`); process.exit(2); }
	// Budgets and CPU throttling are Chrome measurements; other browsers check axe and report first render.
	const chrome = browserName() === 'chromium';
	if (!chrome) console.log(`${browserName()}: first-render budget, --cpu and the timing retry apply only in Chrome; first render is reported, not gated`);
	const options = { rows: opt('--rows'), runs: Number(opt('--runs') ?? 5), budgetMs: budget === undefined || !chrome ? undefined : Number(budget), cpu: chrome ? cpu : 1, axeExclude };
	const results = [];
	for (const page of pages) {
		let r;
		if (!chrome) {
			[r] = await checkUi(dir, [page], options);
			results.push(r);
			continue;
		}
		try {
			await timingGate({ diagnostic: console.log }, `${page} first render`, async () => {
				[r] = await checkUi(dir, [page], options);
				timing.ok(!r.overBudget, `median ${r.firstRender.median_ms} ms over budget ${r.budgetMs} ms`);
			});
		} catch (e) {
			if (!e.timing) throw e;
		}
		results.push(r);
	}
	// In report mode a page that fails only its budget passes; timing.ok above logged the overrun.
	const passed = (r) => r.pass || (reportOnly() && r.overBudget && !r.noRenderStart && !r.violations.some((v) => FAILING.has(v.impact)));
	for (const r of results) {
		console.log(`${passed(r) ? 'PASS' : 'FAIL'} ${r.page}`);
		for (const v of r.violations) console.log(`  a11y ${v.impact} ${v.id} (${v.nodes} nodes): ${v.help}`);
		console.log(`  first render ${r.firstRender.median_ms} ms median (${r.firstRender.source}; runs ${r.firstRender.runs.join(', ')})${r.budgetMs !== undefined ? ` budget ${r.budgetMs} ms` : ''}${r.cpu > 1 ? ` at ${r.cpu}x CPU` : ''}${r.firstRender.since_navigation_median_ms !== undefined ? `; ${r.firstRender.since_navigation_median_ms} ms since navigation` : ''}`);
		if (r.noRenderStart) console.log('  no fs:render-start mark: a budgeted page must set it after module evaluation and fixture seeding');
		if (r.external.length) console.log(`  external requests aborted: ${r.external.length} (see check-external-urls)`);
		if (r.errors.length) console.log(`  page errors: ${r.errors.join(' | ')}`);
	}
	process.exit(results.every(passed) ? 0 : 1);
}
