// Bundle size: an esbuild (vite's) minified ESM bundle of an entry module text, workspace
// packages resolved through their package.json `exports` (`src/*.ts`), gzipped with node zlib. Returns the gzip bytes and
// the modules that put bytes in the bundle (esbuild metafile).
// CLI, for a baseline at another checkout: node test/bundle-gzip.mjs <repo root> "<entry text>" prints the gzip bytes.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { compile } from 'svelte/compiler';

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
        const file = ex[sub] ?? ex[sub.replace(/[^/]+$/, '*')]?.replace('*', rest.at(-1));
        return { path: `${root}packages/${pkg}/${typeof file === 'object' ? (file.browser ?? file.svelte ?? file.default) : file}` };
      });
      b.onLoad({ filter: /\.svelte$/ }, ({ path }) => ({ contents: compile(readFileSync(path, 'utf8'), { filename: path, generate: 'client' }).js.code, loader: 'ts' }));
    },
  };
}

const options = (contents, root, external) => ({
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

/**
 * gzip bytes of a bundle of `contents` (module text, resolved from `root`), and the modules that put bytes in it.
 * `external` keeps those packages out, for a measurement of what a package adds to an app that already has them.
 */
export async function bundle(contents, root = repo, { external = [] } = {}) {
  const r = await esbuild.build(options(contents, root, external));
  const inputs = Object.values(r.metafile.outputs)[0].inputs;
  return { gzip: gzipSync(r.outputFiles[0].contents).length, modules: Object.keys(inputs).filter((p) => inputs[p].bytesInOutput > 0) };
}

/**
 * The same bundle cut at each `import()`, as an app's bundler cuts it: `first`, the gzip bytes of the entry and what it
 * imports at once, `later`, those of the chunks that wait for a call, and the modules of `first`.
 */
export async function chunks(contents, root = repo, { external = [] } = {}) {
  const r = await esbuild.build({ ...options(contents, root, external), splitting: true, outdir: '/out' });
  const { outputs } = r.metafile;
  const now = new Set();
  const follow = (key) => {
    if (now.has(key)) return;
    now.add(key);
    for (const { path, kind } of outputs[key].imports) if (kind === 'import-statement' && outputs[path]) follow(path);
  };
  follow(Object.keys(outputs).find((key) => outputs[key].entryPoint));
  const name = (path) => path.split('/').at(-1);
  const size = (keys) => (keys.length ? gzipSync(Buffer.concat(keys.map((key) => r.outputFiles.find((f) => name(f.path) === name(key)).contents))).length : 0);
  const modules = [...now].flatMap((key) => Object.entries(outputs[key].inputs).flatMap(([path, { bytesInOutput }]) => (bytesInOutput > 0 ? [path] : [])));
  return { first: size([...now]), later: size(Object.keys(outputs).filter((key) => !now.has(key))), modules };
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
