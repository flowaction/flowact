// Writes the blocks for the other frameworks from the React ones: node tools/blocks/write.mjs [svelte|vue|angular] [name...]
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { format } from 'prettier';
import * as svelte from 'prettier-plugin-svelte';
import { ByHand, read } from './read.mjs';
import { plain } from './plain.mjs';

export const names = readdirSync(new URL('../../src/blocks/', import.meta.url)).filter((one) => one.endsWith('.tsx')).map((one) => one.slice(0, -4));
const WRITERS = { svelte: { consts: false }, vue: { consts: true }, angular: { consts: false } };

/** A Svelte file with a line for each element, which the formatter does not start by itself. */
const HEAD = /(?<=\{(?:[#:]|@const )(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})(?=<[a-zA-Z]|\{@const )/g;
const NEXT = /(?<=<\/[\w.]+>|\/>|\{\/(?:if|each|snippet|key|await)\})(?=<[a-zA-Z]|\{[#@/:](?!html))/g;
const lines = (text) => text.replace(/<\/script>[\s\S]*$/, (page) => page.replace(HEAD, '\n').replace(NEXT, '\n'));
/** Here a line break would show, inside a word. */
const TIGHT = /^find-in-table\./;
/** The text as a person would lay it out. Space between elements says nothing here: where it counts, the block says so. */
const tidy = (path, text) => format(path.endsWith('.svelte') && !TIGHT.test(path) ? lines(text) : text, { filepath: path, printWidth: 88, singleQuote: true, trailingComma: 'es5', htmlWhitespaceSensitivity: TIGHT.test(path) ? 'css' : 'ignore', plugins: [svelte] });

/** The files of one framework by name, and why a block could not be written. */
export async function blocks(framework, asked = names) {
  const { [framework]: write } = await import(`./${framework}.mjs`);
  const { file, checker, failed } = plain(asked, WRITERS[framework]);
  const files = new Map();
  for (const name of asked) {
    try {
      if (failed.has(name)) throw failed.get(name);
      for (const [path, text] of Object.entries(write(name, read(file(name), checker), checker))) files.set(path, await tidy(path, text));
    } catch (error) {
      if (!(error instanceof ByHand)) throw Object.assign(error, { message: `${name}: ${error.message}` });
      failed.set(name, error);
    }
  }
  for (const one of ['plan.ts', 'orders.ts']) files.set(one, `export * from '../../../../showcase/src/blocks/${one}';\n`);
  return { files, failed };
}

if (process.argv[1]?.endsWith('write.mjs')) {
  const [framework, ...asked] = process.argv.slice(2);
  for (const one of framework ? [framework] : Object.keys(WRITERS)) {
    const { files, failed } = await blocks(one, asked.length ? asked : undefined);
    const out = new URL(`../../../demo/src/blocks/${one}/`, import.meta.url);
    mkdirSync(out, { recursive: true });
    for (const [path, text] of files) writeFileSync(new URL(path, out), text);
    for (const [name, error] of failed) console.log(`by hand: ${name}: ${error.message}`);
    console.log(`${one}: ${files.size - 2} files`);
  }
}
