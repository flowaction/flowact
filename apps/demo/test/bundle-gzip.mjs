// Bundle size: an esbuild (vite's) minified ESM bundle of an entry module text, workspace
// packages resolved through their package.json `exports` (`src/*.ts`), gzipped with node zlib. Returns the gzip bytes and
// the modules that put bytes in the bundle (esbuild metafile).
// CLI, for a baseline at another checkout: node test/bundle-gzip.mjs <repo root> "<entry text>" prints the gzip bytes.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

export const repo = new URL('../../../', import.meta.url).pathname;
const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');

/** `@flowact/<pkg>[/<sub>]` to its file under `root`, by the package's `exports` (`./presets/*` style wildcards too). */
function workspace(root) {
  return {
    name: 'workspace',
    setup(b) {
      b.onResolve({ filter: /^@flowact\// }, (a) => {
        const [, pkg, ...rest] = a.path.split('/');
        const sub = ['.', ...rest].join('/');
        const ex = JSON.parse(readFileSync(`${root}packages/${pkg}/package.json`, 'utf8')).exports ?? { '.': './src/index.ts' };
        const entry = ex[sub] ?? ex[sub.replace(/[^/]+$/, '*')]?.replace('*', rest.at(-1));
        const file = entry?.browser ?? entry;
        return { path: `${root}packages/${pkg}/${file}` };
      });
    },
  };
}

/**
 * gzip bytes of a bundle of `contents` (module text, resolved from `root`), and the modules that put bytes in it.
 * `external` keeps those packages out, for a measurement of what a package adds to an app that already has them.
 */
export async function bundle(contents, root = repo, { external = [] } = {}) {
  const r = await esbuild.build({
    stdin: { contents, resolveDir: root, loader: 'ts' },
    bundle: true,
    external,
    minify: true,
    format: 'esm',
    write: false,
    metafile: true,
    plugins: [workspace(root)],
    logLevel: 'error',
  });
  const inputs = Object.values(r.metafile.outputs)[0].inputs;
  return { gzip: gzipSync(r.outputFiles[0].contents).length, modules: Object.keys(inputs).filter((p) => inputs[p].bytesInOutput > 0) };
}

/**
 * Bytes a bundle may be off its recorded gzip. The records were taken with zlib 1.2.12. Another zlib packs the same
 * text about 0.5% differently, so there the check only sees a change of more than 1%.
 */
export const slack = (recorded) => (process.versions.zlib === '1.2.12' ? 8 : recorded * 0.01);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [root, contents] = process.argv.slice(2);
  console.log((await bundle(contents, `${resolve(root)}/`)).gzip);
}
