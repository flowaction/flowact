import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { browserSkip } from './browser-gate.mjs';
import { checkLocale } from './check-locale.mjs';

const dir = new URL('fixtures/locale', import.meta.url).pathname;
const skip = browserSkip();

test('marked messages, data, punctuation, inline markup inside a marker, and hidden text pass', { skip }, async () => {
	const [r] = await checkLocale(dir, ['clean.html'], { all: false, settleMs: 0 });
	assert.deepEqual(r.offenders, []);
	assert.equal(r.pass, true);
});

test('unmarked text, digits, and names are reported as page, selector, text', { skip }, async () => {
	const [r] = await checkLocale(dir, ['dirty.html'], { all: false, settleMs: 0 });
	assert.equal(r.pass, false);
	assert.deepEqual(r.offenders.map((o) => `${o.selector} | ${o.text}`).sort(), [
		'#heading | items',
		'body > button @aria-label | Close',
		'body > button.save | Save',
		'body > img @alt | Photo',
		'body > input @placeholder | YYYY-MM-DD',
		'body > p | 2000',
		'body > span @title | Help',
	]);
});

// A launch that failed once left the server listening, so the test file never exited.
// `probe` fills process.argv[1], which the module's command-line check reads.
test('a failed Chrome launch rejects and leaves nothing that keeps the process alive', { skip }, async () => {
	const script = `import { checkLocale } from ${JSON.stringify(new URL('check-locale.mjs', import.meta.url).href)};\n`
		+ `await checkLocale(${JSON.stringify(dir)}, ['clean.html'], { all: false, settleMs: 0 }).then(() => process.exit(2), () => {});`;
	const run = promisify(execFile)(process.execPath, ['--input-type=module', '-e', script, 'probe'], { env: { ...process.env, CHROME_PATH: '/usr/bin/false' }, timeout: 30_000, killSignal: 'SIGKILL' });
	const { code, signal } = await run.then(() => ({ code: 0, signal: null }), (e) => e);
	assert.deepEqual({ code, signal }, { code: 0, signal: null }, 'the script ends by itself after the rejection');
});
