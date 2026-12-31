import { readdirSync } from 'node:fs';
import { BLOCKS } from './blocks.ts';

const IDS = new Set<string>(BLOCKS.map(([id]) => id));
const ENDS = { vue: '.vue', svelte: '.svelte', angular: '.ts' };
const RECORDS = ['plan.ts', 'orders.ts'];
type Framework = keyof typeof ENDS;

/** The files written for a framework. The records are the same everywhere and are not among them. */
export const filesIn = (framework: Framework) => readdirSync(`${process.cwd()}/../demo/src/blocks/${framework}`).filter((file) => file.endsWith(ENDS[framework]) && !RECORDS.includes(file));

/** Where the code of each block is, by framework: its own file first, then the parts that Vue and Svelte keep in files of their own. */
export const codeOfBlocks = (): Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> => {
  const all = (Object.keys(ENDS) as Framework[]).map((framework) => [framework, filesIn(framework).map((file) => file.slice(0, -ENDS[framework].length))] as const);
  return Object.fromEntries([...IDS].map((id) => [id, {
    React: [`/source/blocks/${id}.tsx`],
    ...Object.fromEntries(all.map(([framework, files]) => [framework[0]!.toUpperCase() + framework.slice(1), [id, ...files.filter((file) => file.startsWith(`${id}-`) && !IDS.has(file))].map((file) => `/source/blocks-in/${framework}/${file}${ENDS[framework]}`)])),
  }]));
};
