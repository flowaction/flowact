import { execFileSync, execSync, spawnSync } from 'node:child_process';

execFileSync('pnpm', ['build'], { cwd: '.', stdio: 'ignore', timeout: 600_000, killSignal: 'SIGKILL' });
const bounded = { timeout: 60_000 };
spawnSync('diff', ['a', 'b'], bounded);
execSync('ls', { 'timeout': 1000 });
const TIMEOUT_MS = 1;
spawnSync('python3', ['-c', 'print(1)'], { stdio: ['ignore', 'pipe', 'pipe'], timeout: TIMEOUT_MS, killSignal: 'SIGKILL' });
const timeout = 5;
execSync('ls', { cwd: '.', timeout });
execFileSync(
	'pnpm',
	['build'],
	{
		cwd: '.',
		// builds are slow on a cold cache
		timeout: 600_000,
	},
);
execFileSync('pnpm', ['build'], { /* don't ) stop here */ timeout: 1 });
// execSync('commented out');
/**
 * spawnSync(cmd) in a doc comment.
 */
