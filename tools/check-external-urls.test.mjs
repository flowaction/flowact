import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { findUrls, loadAllowlist, scanDir, runtimeCheck } from './check-external-urls.mjs';
import { browserSkip } from './browser-gate.mjs';

const allow = loadAllowlist(new URL('external-url-allowlist.txt', import.meta.url).pathname);
const fixture = (n) => new URL(`fixtures/air-gap/${n}`, import.meta.url).pathname;

test('finds absolute and protocol-relative URLs with offsets', () => {
	const hits = findUrls('a "https://x.io/a.js" url(//cdn.y.com/f.woff) b');
	assert.deepEqual(hits, [{ offset: 3, url: 'https://x.io/a.js' }, { offset: 26, url: '//cdn.y.com/f.woff' }]);
});

test('ignores comments, regex slashes and allowlisted namespaces', () => {
	assert.deepEqual(findUrls('// see docs\nconst r = /a\\/\\/b/;\nns="http://www.w3.org/2000/svg"', allow), []);
	assert.equal(findUrls('"http://www.w3.org/evil.js"', allow).length, 1);
});

test('scans fixture dirs', () => {
	assert.deepEqual(scanDir(fixture('clean'), allow), []);
	assert.deepEqual(scanDir(fixture('dirty'), allow).map((h) => `${h.file} ${h.url}`), ['app.css //fonts.example.com/x.woff2', 'app.js https://cdn.example.com/icons.css']);
});

const skip = browserSkip();

// The protocol-relative font URL resolves to http:// because the fixture is served over http.
test('runtime: dirty fixture attempts external requests, clean does not', { skip }, async () => {
	const dirty = await runtimeCheck(fixture('dirty'), { settleMs: 500 });
	assert.deepEqual(dirty.flatMap((r) => r.attempted).sort(), ['http://fonts.example.com/x.woff2', 'https://cdn.example.com/icons.css']);
	const clean = await runtimeCheck(fixture('clean'), { settleMs: 500 });
	assert.deepEqual(clean.flatMap((r) => r.attempted), []);
});

// A launch that failed once left the server listening, so check-pack.test.mjs never exited.
// `probe` fills process.argv[1], which the module's command-line check reads.
test('runtime: a failed Chrome launch rejects and leaves nothing that keeps the process alive', { skip }, async () => {
	const script = `import { runtimeCheck } from ${JSON.stringify(new URL('check-external-urls.mjs', import.meta.url).href)};\n`
		+ `await runtimeCheck(${JSON.stringify(fixture('clean'))}).then(() => process.exit(2), () => {});`;
	const run = promisify(execFile)(process.execPath, ['--input-type=module', '-e', script, 'probe'], { env: { ...process.env, CHROME_PATH: '/usr/bin/false' }, timeout: 30_000, killSignal: 'SIGKILL' });
	const { code, signal } = await run.then(() => ({ code: 0, signal: null }), (e) => e);
	assert.deepEqual({ code, signal }, { code: 0, signal: null }, 'the script ends by itself after the rejection');
});

test('serve answers 404 for missing files and paths outside the dir, and keeps serving', async () => {
	const { serve } = await import('./check-external-urls.mjs');
	const server = await serve(fixture('clean'));
	const base = `http://127.0.0.1:${server.address().port}`;
	try {
		assert.equal((await fetch(`${base}/missing.png`)).status, 404);
		assert.equal((await fetch(`${base}/%2e%2e/dirty/app.js`)).status, 404);
		assert.equal((await fetch(`${base}/app.js`)).status, 200);
	} finally { server.close(); }
});
