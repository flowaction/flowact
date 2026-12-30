// Build config for the fixture pages that mount the Svelte and Angular wrappers: `vite build <fixture> --config` this
// file. Vite looks for a config in the fixture folder, not here, so the demo's own config does not apply.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [svelte()], define: { ngDevMode: 'false' } });
