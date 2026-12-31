import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { PRODUCT } from './name.ts';
import { paint } from './paint.ts';

/** A file of this repository as an app would write it: with the names an app installs, and colored. Read when the site is built. */
export async function sourceOf(path: string, lang = path.slice(path.lastIndexOf('.') + 1) as 'tsx' | 'ts' | 'vue' | 'svelte'): Promise<Response> {
  const text = readFileSync(`${process.cwd()}/${path}`, 'utf8').replaceAll("'@flowact/ui-", `'${PRODUCT}/`).replaceAll("'@flowact/", `'${PRODUCT}/`);
  return Response.json({ file: basename(path), ...(await paint(text, text.includes("from '@angular/core'") ? 'angular-ts' : lang)) });
}
