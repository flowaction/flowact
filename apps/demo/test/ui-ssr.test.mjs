// Every example of the basic UI kit's documentation, rendered where there is no DOM, in React, Vue and Svelte. The
// examples draw every component, so this says which ones a server can render. Angular needs its own server package.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const demo = join(root, 'apps/demo');
const store = join(root, 'node_modules/.pnpm');
const esbuild = createRequire(join(store, readdirSync(store).find((name) => /^esbuild@/.test(name)), 'node_modules/esbuild/package.json'))('esbuild');
const svelte = createRequire(join(demo, 'package.json'))('svelte/compiler');
const sfc = createRequire(realpathSync(join(demo, 'node_modules/vue/package.json')))('@vue/compiler-sfc');
const dir = mkdtempSync(join(tmpdir(), 'ui-ssr-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const component = (filename, source) => svelte.compile(source, { generate: 'server', filename }).js.code;
const SVELTE = {
  name: 'svelte-on-the-server',
  setup(build) {
    build.onLoad({ filter: /\.svelte$/ }, ({ path }) => ({ contents: component(path, readFileSync(path, 'utf8')), loader: 'js', resolveDir: dirname(path) }));
    build.onLoad({ filter: /\.svelte\.[jt]s$/ }, async ({ path }) => {
      const { code } = await esbuild.transform(readFileSync(path, 'utf8'), { loader: 'ts', tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: true } } });
      return { contents: svelte.compileModule(code, { generate: 'server', filename: path }).js.code, loader: 'js', resolveDir: dirname(path) };
    });
  },
};

const FRAMEWORKS = {
  react: {
    fence: 'tsx',
    loader: 'tsx',
    compile: (_, source) => source,
    render: "import { renderToString } from 'react-dom/server'; import { createElement } from 'react'; export const render = (module) => renderToString(createElement(module.Example));",
  },
  vue: {
    fence: 'vue',
    loader: 'ts',
    compile: (id, source) => sfc.compileScript(sfc.parse(source, { filename: `${id}.vue` }).descriptor, { id, inlineTemplate: true, templateOptions: { ssr: true, ssrCssVars: [] } }).content,
    render: "import { renderToString } from 'vue/server-renderer'; import { createSSRApp } from 'vue'; export const render = (module) => renderToString(createSSRApp(module.default));",
  },
  svelte: {
    fence: 'svelte',
    loader: 'js',
    compile: (id, source) => component(`${id}.svelte`, source),
    render: "import { render as draw } from 'svelte/server'; export const render = (module) => draw(module.default, {}).body;",
    conditions: ['svelte'],
  },
};

for (const [framework, { fence, loader, compile, render, conditions }] of Object.entries(FRAMEWORKS))
  test(`${framework} renders every example without a DOM`, async () => {
    const readme = readFileSync(join(root, `packages/ui-${framework}/README.md`), 'utf8').split('ui-docs:start')[1];
    const examples = new Map([...readme.matchAll(/\n## (\w+)\n[\s\S]*?```(\w+)\n([\s\S]*?)```/g)].filter((m) => m[2] === fence).map((m) => [m[1], m[3]]));
    assert.ok(examples.size > 100, `only ${examples.size} examples found`);
    const names = [...examples.keys()];
    const outfile = join(dir, `${framework}.mjs`);
    await esbuild.build({
      stdin: { contents: `${render}\n${names.map((name) => `export * as ${name} from 'example:${name}';`).join('\n')}`, resolveDir: demo, loader: 'js' },
      bundle: true, platform: 'node', format: 'esm', outfile, jsx: 'automatic', logLevel: 'silent', ...(conditions && { conditions }),
      banner: { js: "import { createRequire as nodeRequire } from 'node:module'; const require = nodeRequire(import.meta.url);" },
      plugins: [SVELTE, {
        name: 'examples',
        setup(build) {
          // The README has the names of the one package; here the kit is a package of the workspace.
          build.onResolve({ filter: new RegExp(`^flowact/${framework}$`) }, () => build.resolve(`@flowact/ui-${framework}`, { kind: 'import-statement', resolveDir: demo }));
          build.onResolve({ filter: /^example:/ }, ({ path }) => ({ path: path.slice(8), namespace: 'example' }));
          build.onLoad({ filter: /.*/, namespace: 'example' }, ({ path }) => ({ contents: compile(path, examples.get(path)), loader, resolveDir: demo }));
        },
      }],
    });
    const { render: draw, ...modules } = await import(pathToFileURL(outfile).href);
    const said = [];
    const { error } = console;
    console.error = (...parts) => said.push(parts.join(' ').slice(0, 200));
    const failed = [];
    try {
      for (const name of names)
        try {
          assert.ok(await draw(modules[name]), 'nothing was drawn');
        } catch (e) {
          failed.push(`${name}: ${e.message}`);
        }
    } finally {
      console.error = error;
    }
    assert.deepEqual(failed, []);
    assert.deepEqual(said, [], 'the framework complained');
  });
