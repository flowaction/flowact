'use client';
import { CommandDialog, type CommandEntry } from '@flowact/ui-react';
import Link from 'next/link';
import { type ComponentProps, useEffect, useState } from 'react';
import { DOCS, PAGES } from '../name.ts';

const row = (href: string, label: string) => ({ value: href, label, href });
const START: readonly CommandEntry[] = [{ type: 'group', label: 'Pages', items: [...PAGES.map(([href, label]) => row(href, label)), row('/create', 'Make a look'), row('/open', 'Open a file'), row('/scale', 'A million rows'), row(DOCS, 'Docs')] }];

/** Every typed word has to be there. What starts with them comes before what holds them, and a name before its other words. */
const fits = ({ label, keywords = [] }: { label: string; keywords?: readonly string[] }, query: string) => {
  const [asked, name] = [query.trim().toLowerCase(), label.toLowerCase()];
  const all = [name, ...keywords].join(' ').toLowerCase();
  if (!asked.split(/\s+/).every((word) => all.includes(word))) return 0;
  return name === asked ? 1 : name.startsWith(asked) ? 0.9 : name.includes(asked) ? 0.7 : 0.4;
};
/** The list moves with every letter, so the pages in it are not fetched ahead. */
const To = (props: ComponentProps<typeof Link>) => <Link {...props} prefetch={false} />;

/** One search over the components, blocks, templates, charts, and the docs. The list is a file of this site, asked for once. */
export default function Search(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [found, setFound] = useState<readonly CommandEntry[] | 'failed'>();
  useEffect(() => {
    fetch('/search.json').then((answer) => answer.json()).then(setFound, () => setFound('failed'));
  }, []);
  return (
    <CommandDialog
      {...props}
      shortcut={false}
      label="Search the site and the docs"
      items={Array.isArray(found) ? [...START, ...found] : START}
      emptyItems={START}
      filter={fits}
      status={found === 'failed' ? 'error' : found ? 'idle' : 'loading'}
      messages={{ placeholder: 'Component, block, template, or guide', empty: 'Nothing has that word' }}
      linkAs={To}
    />
  );
}
