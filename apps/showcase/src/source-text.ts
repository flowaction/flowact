import { readFileSync } from 'node:fs';
import { PRODUCT } from './name.ts';

/** A file of this repository as an app would write it: with the names an app installs. Read when the site is built. */
export const sourceOf = (path: string): Response =>
  new Response(readFileSync(`${process.cwd()}/${path}`, 'utf8').replaceAll("'@flowact/ui-", `'${PRODUCT}/`).replaceAll("'@flowact/", `'${PRODUCT}/`), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
