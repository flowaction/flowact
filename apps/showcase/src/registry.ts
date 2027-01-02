/**
 * The blocks in the format the `shadcn` command reads (https://ui.shadcn.com/docs/registry), for each framework: an index, and an
 * item with the files an app gets. Every file is a `registry:file` with a target, so the command writes it as it is and asks
 * the app for no settings of its own.
 */
import { readFileSync } from 'node:fs';
import { type Block, BLOCK_GROUPS } from './blocks.ts';
import { PRODUCT, SITE } from './name.ts';
import { textOf } from './source-text.ts';

/** Where the blocks of a framework are in this repository, and the folder an app keeps such files in, under `src` if it has one. */
const HOMES = {
  react: { from: 'src/blocks', end: '.tsx', to: 'components/blocks' },
  vue: { from: '../demo/src/blocks/vue', end: '.vue', to: 'components/blocks' },
  svelte: { from: '../demo/src/blocks/svelte', end: '.svelte', to: 'lib/blocks' },
  angular: { from: '../demo/src/blocks/angular', end: '.ts', to: 'app/blocks' },
} as const;
export type Framework = keyof typeof HOMES;
export const FRAMEWORKS = Object.keys(HOMES) as Framework[];

const GROUP_OF = Object.fromEntries(BLOCK_GROUPS.flatMap(({ id, title, blocks }) => Object.entries<Block>(blocks).map(([block, one]) => [block, { ...one, group: id, groupTitle: title }])));

/** The files of a block by the name each has in the app: its own first, then the ones it imports. */
export async function filesOf(framework: Framework, id: string, root?: string): Promise<ReadonlyMap<string, string>> {
  const { from, end } = HOMES[framework];
  const files = new Map<string, string>();
  const add = async (name: string) => {
    // The records are one file for all frameworks.
    const text = await textOf(`${/^(plan|orders)\.ts$/.test(name) ? HOMES.react.from : from}/${name}`, root);
    // A page that a server draws may import a block only when the block says that it is for the browser.
    files.set(name, name.endsWith('.tsx') ? `'use client';\n${text}` : text);
    for (const [, next] of text.matchAll(/from '\.\/([\w.-]+)'/g)) {
      const file = next!.includes('.') ? next! : `${next}.ts`;
      if (!files.has(file)) await add(file);
    }
  };
  await add(id + end);
  return files;
}

async function item(framework: Framework, id: string) {
  const { title, text, group, groupTitle } = GROUP_OF[id]!;
  const { to } = HOMES[framework];
  const files = await filesOf(framework, id);
  const [[own, code]] = files as unknown as [[string, string]];
  const named = /export class (\w+)/.exec(code)?.[1];
  const name = named ?? id.replace(/(?:^|-)(\w)/g, (_, letter: string) => letter.toUpperCase());
  return {
    name: id,
    type: 'registry:item',
    title,
    description: text,
    categories: [groupTitle],
    dependencies: [`${PRODUCT}@^${JSON.parse(readFileSync(`${process.cwd()}/../../packages/theme/package.json`, 'utf8')).version}`],
    files: [...files].map(([file, content]) => ({ path: `${to}/${file}`, type: 'registry:file', target: `${to}/${file}`, content })),
    docs: `Import ${named ? `{ ${name} }` : name} from ${own.replace(/\.tsx?$/, '')}. The records in it are samples: put your own in their place. ${SITE}/blocks/${group}/${id}`,
  };
}

/** One file of the registry of a framework: `registry` is the index, every other name is a block. */
export async function registryFile(framework: Framework, name: string): Promise<object> {
  const schema = (of: string) => ({ $schema: `https://ui.shadcn.com/schema/${of}.json` });
  if (name !== 'registry') return { ...schema('registry-item'), ...(await item(framework, name)) };
  const items = await Promise.all(Object.keys(GROUP_OF).map((id) => item(framework, id)));
  return { ...schema('registry'), name: PRODUCT, homepage: `${SITE}/blocks`, items: items.map(({ docs: _, files, ...one }) => ({ ...one, files: files.map(({ content: _, ...file }) => file) })) };
}
