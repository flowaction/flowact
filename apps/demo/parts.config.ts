/**
 * The example of every component README, running: one page for each framework, `react.html?name=Button`. The docs site
 * shows them beside the code. apps/site/tools/parts.mjs writes `.parts/` from the READMEs and runs this build.
 */
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { angularAot } from './vite.config.ts';

const parts = fileURLToPath(new URL('.parts/', import.meta.url));
const root = fileURLToPath(new URL('src/parts/', import.meta.url));
const pages = ['react', 'vue', 'svelte', 'angular'];

export default defineConfig({
  root,
  plugins: [
    angularAot(() => [`${root}angular.ts`, ...readdirSync(`${parts}angular`).map((file) => `${parts}angular/${file}`)]),
    react(), vue(), svelte(),
  ],
  define: { ngDevMode: 'false' },
  publicDir: false,
  build: { rollupOptions: { input: Object.fromEntries(pages.map((page) => [page, `${root}${page}.html`])) } },
});
