'use client';
import { SearchInput, Toaster } from '@flowact/ui-react';
import Link from 'next/link';
import { useState } from 'react';
import { type Block, BLOCK_GROUPS, BLOCKS } from '../blocks.ts';
import { BlockView } from './block-view.tsx';

const Names = ({ of }: { of: readonly { id: string; group: string; block: Block }[] }) => (
  <ul className="names">{of.map(({ id, group, block }) => <li key={id}><Link href={`/blocks/${group}#${id}`}>{block.title}</Link><p>{block.text}</p></li>)}</ul>
);
const ALL = BLOCK_GROUPS.flatMap(({ id: group, title, blocks }) => Object.entries<Block>(blocks).map(([id, block]) => ({ id, group, in: title, block })));

/** Every group with its first block at work and the names of the rest. A search shows the names alone. */
export function BlocksIndex() {
  const [asked, setAsked] = useState('');
  const word = asked.trim().toLowerCase();
  const found = ALL.filter((one) => `${one.block.title} ${one.block.text} ${one.in}`.toLowerCase().includes(word));
  return (
    <>
      <div className="ask">
        <nav aria-label="Groups">{BLOCK_GROUPS.map(({ id, title }) => <Link key={id} href={`/blocks/${id}`}>{title}</Link>)}</nav>
        <SearchInput aria-label="Find a block" placeholder="Try filter, upload, or late" value={asked} onChange={setAsked} />
      </div>
      {word ? (
        <section className="asked"><h2 role="status">{found.length ? `${found.length} of ${BLOCKS.length} blocks` : 'No block has that word'}</h2>{found.length ? <Names of={found} /> : <p>Try a shorter word, or what it does, such as pick or load.</p>}</section>
      ) : BLOCK_GROUPS.map(({ id, title, text, blocks }) => {
        const [first, block] = Object.entries<Block>(blocks)[0]!;
        return (
          <section key={id} className="asked set">
            <h2><Link href={`/blocks/${id}`}>{title}</Link></h2>
            <p className="band-say">{text}</p>
            <BlockView id={first} block={block} />
            <Names of={ALL.filter((one) => one.group === id && one.id !== first)} />
          </section>
        );
      })}
      <Toaster />
    </>
  );
}
