import { execFileSync, execSync, spawnSync } from 'node:child_process';

execFileSync('pnpm', ['build'], { cwd: '.', stdio: 'ignore' }); // expect-missing
spawnSync('diff', ['a', 'b']); // expect-missing
execSync('ls'); // expect-missing
execFileSync('pnpm', ['build'], { env: { timeout: '1' } }); // expect-missing
const opts = { stdio: 'inherit' };
spawnSync(process.execPath, ['x'], opts); // expect-missing
const argv = ['x'];
spawnSync(process.execPath, argv); // expect-missing
spawnSync(process.execPath, ['x'], makeOptions()); // expect-missing
spawnSync(process.execPath, ['x'], imported); // expect-missing
// subprocess-timeout:
execSync('ls'); // expect-missing
execFileSync( // expect-missing
	'pnpm',
	['build', ')', "{ timeout: 1 }", `${'('}`],
	/* timeout: 1 */ { cwd: '.' },
);
const command = 'ls';
execSync(command); // expect-missing
execSync('ls', { cwd: '.' /* , timeout: 1 */ }); // expect-missing
