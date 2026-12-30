import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

test('the component icon copies match what tools/icons.mjs writes from the line set', () => {
	const r = spawnSync(process.execPath, [fileURLToPath(new URL('./icons.mjs', import.meta.url)), '--check'], { encoding: 'utf8', timeout: 60_000 });
	assert.equal(r.status, 0, r.stderr);
});
