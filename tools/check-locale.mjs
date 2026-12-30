// Pseudo-locale gate. Usage: node tools/check-locale.mjs <dir> [--page <file.html?query> ...] [--settle-ms MS]
// Serves <dir> on 127.0.0.1 and opens every .html under it, plus each --page, with ?locale=qps in a fresh headless
// Chrome context that aborts non-local requests. Under qps every message and formatted value renders inside ⟦ ⟧ and
// fixture data inside ⟪ ⟫ (apps/gallery/src/locale.ts). Any letter or digit outside both markers is hardcoded copy.
// Visible text is scanned per block, joining the text of inline descendants so markup inside one marked string
// (a <strong> in a comment body) stays inside it. Names are scanned per attribute (NAME_ATTRS).
// Prints each offender as page, selector, text; exits 1 on any offender or page error.
// Setup: (cd tools && npm ci). Chrome: CHROME_PATH or the macOS default path.
import { relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './browser-gate.mjs';
import { serve, walk } from './check-external-urls.mjs';

const NAME_ATTRS = ['aria-label', 'aria-description', 'aria-roledescription', 'aria-valuetext', 'title', 'placeholder', 'alt'];

function scanPage(attrs) {
	const outside = (s) => {
		let depth = 0, out = '';
		for (const c of s) {
			if (c === '⟦' || c === '⟪') depth++;
			else if (c === '⟧' || c === '⟫') depth = Math.max(0, depth - 1);
			else out += depth ? '\u0000' : c;
		}
		const parts = out.split('\u0000').map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => /[\p{L}\p{N}]/u.test(p));
		return parts.length ? parts.join(' … ') : null;
	};
	const selector = (el) => {
		const parts = [];
		for (let e = el; e && e !== document.documentElement && parts.length < 4; e = e.parentElement) {
			if (e.id) { parts.unshift(`#${CSS.escape(e.id)}`); break; }
			const role = e.getAttribute('role');
			const testid = e.getAttribute('data-testid');
			parts.unshift(e.localName + [...e.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join('') + (role ? `[role=${role}]` : '') + (testid ? `[data-testid=${testid}]` : ''));
		}
		return parts.join(' > ');
	};
	const inline = (el) => ['inline', 'contents'].includes(getComputedStyle(el).display);
	const blocks = new Map();
	const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
	for (let n = walker.nextNode(); n; n = walker.nextNode()) {
		const el = n.parentElement;
		if (!el || ['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT'].includes(el.tagName) || !el.checkVisibility()) continue;
		let block = el;
		while (block.parentElement && block !== document.body && inline(block)) block = block.parentElement;
		blocks.set(block, (blocks.get(block) ?? '') + n.data);
	}
	const seen = new Map();
	const report = (sel, text) => {
		const key = `${sel}\u0000${text}`;
		const o = seen.get(key);
		if (o) o.count++;
		else seen.set(key, { selector: sel, text, count: 1 });
	};
	for (const [el, text] of blocks) {
		const bad = outside(text);
		if (bad) report(selector(el), bad);
	}
	for (const el of document.body.querySelectorAll(attrs.map((a) => `[${a}]`).join(','))) {
		if (!el.checkVisibility()) continue;
		for (const a of attrs) {
			const bad = el.hasAttribute(a) ? outside(el.getAttribute(a)) : null;
			if (bad) report(`${selector(el)} @${a}`, bad);
		}
	}
	return { offenders: [...seen.values()], textLength: document.body.innerText.trim().length };
}

export async function checkLocale(dir, extraPages = [], { settleMs = 1000, all = true } = {}) {
	const pages = [...(all ? walk(dir).filter((f) => f.endsWith('.html')).map((f) => relative(dir, f).split(sep).join('/')).sort() : []), ...extraPages];
	const server = await serve(dir);
	const base = `http://127.0.0.1:${server.address().port}`;
	let browser;
	const results = [];
	try {
		browser = await launch();
		for (const page of pages) {
			const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
			await context.route('**/*', (r) => {
				const u = new URL(r.request().url());
				return u.hostname === '127.0.0.1' || u.hostname === 'localhost' ? r.continue() : r.abort();
			});
			const tab = await context.newPage();
			const errors = [];
			tab.on('pageerror', (e) => errors.push(String(e.message).split('\n')[0]));
			// The query goes before any #fragment, so hash routes (app.html#/board) still get the locale.
			const url = new URL(page, `${base}/`);
			url.searchParams.set('locale', 'qps');
			await tab.goto(url.href, { waitUntil: 'load' });
			await tab.waitForTimeout(settleMs);
			const { offenders, textLength } = await tab.evaluate(scanPage, NAME_ATTRS);
			if (!textLength) errors.push('page rendered no text');
			await context.close();
			results.push({ page, offenders, errors, pass: !offenders.length && !errors.length });
		}
	} finally {
		server.close();
		await browser?.close();
	}
	return results;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const args = process.argv.slice(2);
	const pages = args.flatMap((a, i) => (args[i - 1] === '--page' ? [a] : []));
	const dir = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
	if (!dir) { console.error('usage: node tools/check-locale.mjs <dir> [--page <file.html?query> ...] [--settle-ms MS]'); process.exit(2); }
	const i = args.indexOf('--settle-ms');
	const results = await checkLocale(dir, pages, i >= 0 ? { settleMs: Number(args[i + 1]) } : {});
	let n = 0;
	for (const r of results) {
		console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.page}`);
		for (const o of r.offenders) console.log(`  ${r.page} | ${o.selector} | ${o.text}${o.count > 1 ? ` (x${o.count})` : ''}`);
		for (const e of r.errors) console.log(`  page error: ${e}`);
		n += r.offenders.length;
	}
	console.log(`${results.length} pages, ${n} unmarked strings`);
	process.exit(results.every((r) => r.pass) ? 0 : 1);
}
