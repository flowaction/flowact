// Air-gap gate. Usage: node tools/check-external-urls.mjs <dir> [--runtime] [--allowlist <file>]
// Static (default): scans built .js/.mjs/.cjs/.css/.html/.svg/.json under <dir> for http(s):// and protocol-relative
// //host URLs, skips URLs matching a regex in tools/external-url-allowlist.txt, prints file:offset URL, exits 1 on any hit.
// --runtime: serves <dir> on 127.0.0.1, opens every .html in a fresh headless Chrome (temp profile) that aborts
// non-local requests, prints each attempted URL, exits 1 if any request was attempted. Static hits are not checked.
// Runtime needs playwright-core (PLAYWRIGHT_CORE=<dir> or resolvable) and Chrome (CHROME_PATH or the macOS default).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './browser-gate.mjs';

const EXTS = new Set(['.js', '.mjs', '.cjs', '.css', '.html', '.svg', '.json']);
const ABSOLUTE = /https?:\/\/[^\s"'`)<>\\]+/g;
// Protocol-relative only after a quote, "(", "=" or whitespace, and only when a dotted host follows, so `// comment` is skipped.
const RELATIVE = /(?<=["'`(=\s])\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s"'`)<>\\]*/gi;

export function loadAllowlist(file) {
	return readFileSync(file, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => new RegExp(l));
}

export function findUrls(text, allow = []) {
	const hits = [];
	for (const re of [ABSOLUTE, RELATIVE]) for (const m of text.matchAll(re)) {
		if (!allow.some((a) => a.test(m[0]))) hits.push({ offset: m.index, url: m[0] });
	}
	return hits.sort((a, b) => a.offset - b.offset);
}

export function walk(dir) {
	return readdirSync(dir).flatMap((n) => {
		const p = join(dir, n);
		return statSync(p).isDirectory() ? walk(p) : [p];
	});
}

export function scanDir(dir, allow) {
	return walk(dir).filter((f) => EXTS.has(extname(f))).flatMap((f) => findUrls(readFileSync(f, 'utf8'), allow).map((h) => ({ file: relative(dir, f), ...h })));
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };

export function serve(dir, headers = {}) {
	const root = resolve(dir);
	const server = createServer((req, res) => {
		const p = resolve(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
		let body;
		try {
			if (!(p + sep).startsWith(root + sep)) throw new Error('outside');
			body = readFileSync(p); // read before writing headers so a missing file still gets a 404
		} catch { return res.writeHead(404).end(); }
		res.writeHead(200, { ...headers, 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }).end(body);
	});
	return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

export async function runtimeCheck(dir, { settleMs = 1500 } = {}) {
	const server = await serve(dir);
	const base = `http://127.0.0.1:${server.address().port}`;
	const results = [];
	let browser;
	try {
		browser = await launch();
		for (const page of walk(dir).filter((f) => f.endsWith('.html')).map((f) => relative(dir, f).split(sep).join('/'))) {
			const context = await browser.newContext();
			const attempted = [];
			await context.route('**/*', (route) => {
				const u = new URL(route.request().url());
				if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return route.continue();
				attempted.push(route.request().url());
				return route.abort();
			});
			const tab = await context.newPage();
			await tab.goto(`${base}/${page}`, { waitUntil: 'load' });
			await tab.waitForTimeout(settleMs);
			await context.close();
			results.push({ page, attempted: [...new Set(attempted)] });
		}
	} finally {
		server.close();
		await browser?.close();
	}
	return results;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const args = process.argv.slice(2);
	const dir = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--allowlist');
	if (!dir) { console.error('usage: node tools/check-external-urls.mjs <dir> [--runtime] [--allowlist <file>]'); process.exit(2); }
	if (args.includes('--runtime')) {
		const results = await runtimeCheck(dir);
		let n = 0;
		for (const r of results) for (const u of r.attempted) { console.log(`${r.page}: ${u}`); n++; }
		console.log(`${results.length} pages, ${n} external requests attempted`);
		process.exit(n ? 1 : 0);
	}
	const i = args.indexOf('--allowlist');
	const allow = loadAllowlist(i >= 0 ? args[i + 1] : new URL('external-url-allowlist.txt', import.meta.url).pathname);
	const hits = scanDir(dir, allow);
	for (const h of hits) console.log(`${h.file}:${h.offset} ${h.url}`);
	console.log(`${hits.length} external URLs`);
	process.exit(hits.length ? 1 : 0);
}
