import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { format } from 'prettier';
import { PRODUCT } from './name.ts';
import { paint } from './paint.ts';

const WIDTH = 88;
/** One name on a line would push the code of a block below the screen, so a long list of them fills its lines. */
const fill = (names: string, indent: string) => names.trim().split(/,\s*/).filter(Boolean).reduce((lines, name) => {
  const last = lines.at(-1)!;
  return last.length + name.length + 2 > WIDTH ? [...lines, `${indent}  ${name},`] : [...lines.slice(0, -1), `${last}${last.trim() ? ' ' : ''}${name},`];
}, [`${indent}  `]).join('\n');

/** A file of this repository as an app would write it: with the names an app installs, in lines that fit the page, and colored. Read when the site is built. */
export async function sourceOf(path: string, lang = path.slice(path.lastIndexOf('.') + 1) as 'tsx' | 'ts' | 'vue' | 'svelte'): Promise<Response> {
  const own = readFileSync(`${process.cwd()}/${path}`, 'utf8').replaceAll("'@flowact/ui-", `'${PRODUCT}/`).replaceAll("'@flowact/", `'${PRODUCT}/`);
  // The blocks of the other frameworks are laid out when they are written, and a line break may count there.
  const text = (path.startsWith('../demo/src/blocks/') ? own : await format(own, { filepath: path, printWidth: WIDTH, singleQuote: true, plugins: ['prettier-plugin-svelte'] }))
    .replace(/^( *)((?:import (?:type )?\{)|imports: \[)\n([^}\]]+)\n( *(?:\} from|\],))/gm, (_, indent: string, open: string, names: string, end: string) => `${indent}${open}\n${fill(names, indent)}\n${end}`);
  return Response.json({ file: basename(path), ...(await paint(text, text.includes("from '@angular/core'") ? 'angular-ts' : lang)) });
}
