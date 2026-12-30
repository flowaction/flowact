import { execFileSync } from 'node:child_process';

// subprocess-timeout: interactive probe, the operator interrupts it
execFileSync('npm', ['install'], { stdio: 'inherit' });
