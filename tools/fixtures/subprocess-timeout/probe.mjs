import { execSync } from 'node:child_process';

execSync('npm ci', { stdio: 'inherit' }); // expect-missing
