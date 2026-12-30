// Two independent bundles of the same kit on one page. One `vite build` of two entries would hoist what they share
// into one chunk, which is the opposite of what the scenario asks, so the second copy is built on its own, as a
// library, into second/ of the finished build.
import { join } from 'node:path';
import { build, defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    {
      name: 'second-copy',
      // Injected here, not written in index.html: the HTML build would try to resolve it and pull it into this bundle.
      transformIndexHtml: () => [{ tag: 'script', attrs: { type: 'module', src: '/second/second.js' }, injectTo: 'body' }],
      // After the page's own build, so its --emptyOutDir cannot wipe what this writes.
      async closeBundle() {
        const { build: options } = this.environment.config;
        if (options.lib) return;
        await build({
          configFile: false,
          root: import.meta.dirname,
          logLevel: 'silent',
          // A library build leaves this for the app's bundler, and this page has none.
          define: { 'process.env.NODE_ENV': '"production"' },
          build: { outDir: join(options.outDir, 'second'), emptyOutDir: true, lib: { entry: 'second.js', formats: ['es'], fileName: () => 'second.js' } },
        });
      },
    },
  ],
});
