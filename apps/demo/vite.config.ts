import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createCompilerHost, formatDiagnostics, performCompilation, readConfiguration } from '@angular/compiler-cli';
import { needsLinking } from '@angular/compiler-cli/linker';
import linker from '@angular/compiler-cli/linker/babel';
import { transformAsync } from '@babel/core';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';
import { defineConfig, type Plugin } from 'vite';
import { otherReact } from '../../tools/react18.mjs';

// Every top-level *.html is a page, so a new component page needs no edit here.
const root = new URL('.', import.meta.url);
const input = Object.fromEntries(readdirSync(root).filter((f) => f.endsWith('.html')).map((f) => [f.slice(0, -'.html'.length), f]));

/**
 * Angular pages compiled ahead of time, as the Angular CLI builds them. One ngtsc program holds every page of `pages`
 * and the `@flowact/angular` sources they import, and its output replaces each file that imports
 * `@angular/core`. The Angular packages ship partial declarations (`ɵɵngDeclare*`), which the Angular linker turns into
 * full definitions. Compiled at runtime (JIT), a page would need `@angular/compiler` and `'unsafe-eval'` in its CSP.
 */
export function angularAot(pages: () => string[], config = 'tsconfig.json'): Plugin {
  const compiled = new Map<string, string>();
  return {
    name: 'angular-aot',
    enforce: 'pre',
    buildStart() {
      const { options } = readConfiguration(fileURLToPath(new URL(config, root)), {
        noEmit: false,
        outDir: fileURLToPath(new URL('aot/', root)),
        rewriteRelativeImportExtensions: true,
        disableTypeScriptVersionCheck: true,
        // Reached through node_modules, the wrapper sources would count as an external library, which tsc does not emit.
        paths: {
          '@flowact/angular': [fileURLToPath(new URL('../../packages/angular/src/index.ts', root))],
          '@flowact/ui-angular': [fileURLToPath(new URL('../../packages/ui-angular/src/index.ts', root))],
        },
      });
      const host = createCompilerHost({ options });
      host.writeFile = (_name, text, _bom, _error, sources) => {
        const file = sources?.[0];
        if (file?.text.includes('@angular/core')) compiled.set(file.fileName, text);
      };
      const errors = performCompilation({ rootNames: pages(), options, host }).diagnostics.filter((d) => d.category === 1);
      if (errors.length) this.error(formatDiagnostics(errors));
    },
    // Limit: build only. A dev server would need a recompile on edit and the prebundled Angular packages linked.
    async transform(code, id) {
      const file = id.split('?')[0]!;
      const own = compiled.get(file);
      if (own !== undefined) return own;
      if (!needsLinking(file, code)) return null;
      return (await transformAsync(code, { filename: file, plugins: [linker], configFile: false, babelrc: false }))?.code;
    },
  };
}

/**
 * Every page gets `src/theme-query.ts`, which applies `?theme=<preset>` (and the display keys) to the page. One plugin instead
 * of a script tag in 190 pages; the script applies a preset only when the query names a theme.
 */
function themeQuery(): Plugin {
  return {
    name: 'theme-query',
    // 'pre', so the build bundles the injected script as it does a script tag written in the page.
    transformIndexHtml: { order: 'pre', handler: (html) => html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<script type="module" src="/src/theme-query.ts"></script>') },
  };
}

const src = fileURLToPath(new URL('src/', root));
const angularPages = () => readdirSync(src).filter((f) => f.endsWith('-angular.ts')).map((f) => src + f);

export default defineConfig({
  plugins: [otherReact(), themeQuery(), angularAot(angularPages), react(), vue(), svelte()],
  // Angular's production mode, as the Angular CLI builds it.
  define: { ngDevMode: 'false' },
  build: { rollupOptions: { input } },
});
