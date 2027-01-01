/**
 * The blocks of the showcase in each framework: `react.html?name=bulk-actions`. test/blocks.test.mjs puts them side by
 * side. BLOCKS names the frameworks to build, all four unless said.
 */
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { otherReact } from '../../tools/react18.mjs';
import { angularAot } from './vite.config.ts';

const root = fileURLToPath(new URL('src/blocks/run/', import.meta.url));
const made = fileURLToPath(new URL('src/blocks/angular/', import.meta.url));
const pages = (process.env['BLOCKS'] ?? 'react,vue,svelte,angular').split(',');

export default defineConfig({
  root,
  plugins: [
    otherReact(),
    pages.includes('angular') && angularAot(() => [`${root}angular.ts`, ...readdirSync(made).map((file) => made + file)], 'tsconfig.blocks.json'),
    react(), vue(), svelte(),
  ],
  define: { ngDevMode: 'false' },
  publicDir: false,
  build: { emptyOutDir: true, rollupOptions: { input: Object.fromEntries(pages.map((page) => [page, `${root}${page}.html`])) } },
});
