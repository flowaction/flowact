// Demo gate. Usage: node tools/check-demo.mjs [dist]   (dist defaults to apps/demo/dist)
// Every top-level *.html in dist is a page, so a new page needs no edit here. Runs the static and
// runtime external-URL scans, then check-ui (axe and first render, 3 runs) on every page. A page
// declares its first-render budget with <meta name="fs-budget-ms" content="100">; a page without
// the tag gets the axe check and an unbudgeted render time. The browser runs follow browser-gate.mjs.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { browserSkip } from './browser-gate.mjs';

const META = /<meta\b[^>]*\bname\s*=\s*["']fs-budget-ms["'][^>]*>/i;
const CONTENT = /\bcontent\s*=\s*["']([^"']*)["']/i;

/** The page's declared budget in ms, or undefined without the tag. Throws on a tag whose content is not a positive number. */
export function budgetOf(html, page = 'page') {
	const tag = META.exec(html)?.[0];
	if (!tag) return undefined;
	const raw = CONTENT.exec(tag)?.[1];
	const ms = Number(raw);
	if (!raw || !(ms > 0)) throw new Error(`${page}: fs-budget-ms must be a positive number, got ${JSON.stringify(raw)}`);
	return ms;
}

/** Top-level pages of `dir` grouped by budget, in name order: Map<number | undefined, string[]>. */
export function pagesByBudget(dir) {
	const groups = new Map();
	for (const page of readdirSync(dir).filter((f) => f.endsWith('.html')).sort()) {
		const budget = budgetOf(readFileSync(join(dir, page), 'utf8'), page);
		groups.set(budget, [...(groups.get(budget) ?? []), page]);
	}
	return groups;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const dir = process.argv[2] ?? 'apps/demo/dist';
	const tool = (name) => new URL(name, import.meta.url).pathname;
	const groups = pagesByBudget(dir);
	if (!groups.size) {
		console.error(`no *.html pages in ${dir}`);
		process.exit(1);
	}
	const skip = browserSkip();
	if (skip) console.error(`browser checks skipped: ${skip}`);
	const runs = [
		[tool('check-external-urls.mjs'), dir],
		...(skip ? [] : [
			[tool('check-external-urls.mjs'), dir, '--runtime'],
			...[...groups].map(([budget, pages]) => [tool('check-ui.mjs'), dir, ...pages.flatMap((p) => ['--page', p]), '--runs', '3', ...(budget === undefined ? [] : ['--budget-ms', String(budget)])]),
		]),
	];
	let failed = 0;
	for (const args of runs) {
		const r = spawnSync(process.execPath, args, { stdio: 'inherit', timeout: 600_000, killSignal: 'SIGKILL' });
		if (r.error) console.error(`${args.map((a) => basename(a)).join(' ')}: ${r.error.message}`);
		if (r.status !== 0) failed++;
	}
	process.exit(failed ? 1 : 0);
}
