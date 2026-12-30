// Server side of the Svelte consumer for tools/check-pack.mjs, in plain Node without a DOM: imports every installed
// @flowact package, then renders a Grid with Svelte's server renderer. The packages ship .svelte source, and the
// basic UI's behaviour library .svelte.js modules, so a module hook compiles both for the server, as a server bundler would. Prints the imported package names as JSON.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compile, compileModule } from 'svelte/compiler';
import { render } from 'svelte/server';

registerHooks({
  load(url, context, next) {
    const build = url.endsWith('.svelte') ? compile : url.endsWith('.svelte.js') ? compileModule : undefined;
    if (!build) return next(url, context);
    const filename = fileURLToPath(url);
    return { format: 'module', source: build(readFileSync(filename, 'utf8'), { filename, generate: 'server' }).js.code, shortCircuit: true };
  },
});

const imported = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies).filter((n) => n.startsWith('@flowact/'));
for (const name of imported) await import(name);

const { createStore } = await import('@flowact/data');
const { Grid } = await import('@flowact/svelte');
const store = createStore({ getId: (r) => r.id, records: [{ id: 1, name: 'item 1' }] });
const { body } = render(Grid, { props: { source: store, columns: [{ id: 'name', header: 'Name', value: (r) => r.name }], label: 'Items' } });
// The Grid has no class prop, so the server render is its empty host and Svelte's hydration marks, as Angular's.
if (body.replace(/<!--[^>]*-->/g, '') !== '<div></div>') throw new Error(`the server render is not an empty Grid host: ${body}`);
console.log(JSON.stringify(imported));
