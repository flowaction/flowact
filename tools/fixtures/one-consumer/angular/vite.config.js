import { transformAsync } from '@babel/core';
import linker from '@angular/compiler-cli/linker/babel';
import { needsLinking } from '@angular/compiler-cli/linker';
import { defineConfig } from 'vite';

// The app is compiled by ngc (tsconfig.json) and Vite bundles its output. Libraries ship partial
// declarations (`ɵɵngDeclare*`), so the Angular linker turns them into full definitions here, as the
// Angular CLI does; without it they would need `@angular/compiler` at runtime. ngDevMode is
// Angular's production mode: without it the bundle keeps dev-mode messages whose docs and image CDN
// example URLs fail the air-gap check.
export default defineConfig({
  define: { ngDevMode: 'false', ngJitMode: 'false' },
  plugins: [
    {
      name: 'angular-linker',
      async transform(code, id) {
        if (!needsLinking(id, code)) return null;
        const r = await transformAsync(code, { filename: id, plugins: [linker], configFile: false, babelrc: false, sourceMaps: true });
        return { code: r.code, map: r.map };
      },
    },
  ],
});
