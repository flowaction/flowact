import { readFileSync } from 'node:fs';
import type { CommandEntry, CommandItem } from '@flowact/ui-react';
import { BLOCK_GROUPS, type Block } from '../../blocks.ts';
import { QUESTIONS } from '../../chart-names.ts';
import { partsOf } from '../../index-of-parts.ts';
import { DOCS } from '../../name.ts';
import { SCREENS } from '../../screens.ts';
import { ALSO, VARIANTS } from '../../variants.ts';

/** What the search looks through, written when the site is built and asked for when a reader opens it. */
export const dynamic = 'force-static';

const row = (href: string, label: string, description: string, ...keywords: string[]): CommandItem => ({ value: href, label, description, href, keywords });
/** "date range" finds DateRangePicker. */
const apart = (name: string) => name.replace(/(?<=[a-z])(?=[A-Z])/g, ' ');

export const GET = () => {
  const docs: { path: string; title: string; text: string }[] = JSON.parse(readFileSync(`${process.cwd()}/.generated/docs.json`, 'utf8'));
  return Response.json([
    { type: 'group', label: 'Components', items: [
      ...partsOf().map(({ name, text }) => row(`/components/${name}`, name, text, apart(name), ALSO[name] ?? '')),
      ...VARIANTS.map(({ id, of, text }) => row(`/components/${of}#${id}`, id, text, apart(id))),
    ] },
    { type: 'group', label: 'Blocks', items: BLOCK_GROUPS.flatMap(({ id, title, blocks }) => Object.entries<Block>(blocks).map(([block, one]) => row(`/blocks/${id}/${block}`, one.title, one.text, title))) },
    { type: 'group', label: 'Templates', items: Object.entries(SCREENS).map(([name, { title, text, views }]) => row(`/screens/${name}`, title, text, ...views)) },
    { type: 'group', label: 'Charts', items: QUESTIONS.flatMap(({ charts }) => Object.entries(charts).map(([name, [ask, kind]]) => row(`/charts#${name}`, kind, ask, ask, 'chart'))) },
    { type: 'group', label: 'Docs', items: docs.map(({ path, title, text }) => row(DOCS + path, title, text)) },
  ] satisfies CommandEntry[]);
};
