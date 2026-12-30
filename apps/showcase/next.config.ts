import { readdirSync } from 'node:fs';
import type { NextConfig } from 'next';

const root = new URL('../../', import.meta.url).pathname;

export default {
  // The packages are read as TypeScript, so the site always shows this commit and needs no package build first.
  transpilePackages: readdirSync(`${root}packages`).map((name) => `@flowact/${name}`),
  // Pictures are served as they are: no image service, no native library.
  images: { unoptimized: true },
  turbopack: { root },
  poweredByHeader: false,
  // `next dev` would write an AGENTS.md of its own here. The repository has its own rules.
  agentRules: false,
  experimental: { agentUpgrade: false },
} satisfies NextConfig;
