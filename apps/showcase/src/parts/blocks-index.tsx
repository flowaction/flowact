'use client';
import { SearchInput, ToggleGroup, VisuallyHidden } from '@flowact/ui-react';
import Link from 'next/link';
import { useState } from 'react';
import { type Block, BLOCK_GROUPS, BLOCKS } from '../blocks.ts';
import { KINDS } from '../kinds.ts';
import { Mini } from './mini.tsx';
import { useShow } from './show-all.ts';
import { type Shot, Shots } from './shots.tsx';

const block = Object.fromEntries(BLOCKS) as Record<string, Block>;
const ALL = KINDS.flatMap((kind) => kind.blocks.map((id) => ({ id, name: block[id]!.title, text: block[id]!.text, href: `/blocks/${kind.in}#${id}`, group: kind.in, kind: kind.title }))) satisfies readonly Shot[];
const SHOW = [{ value: 'kinds', label: 'Categories' }, { value: 'all', label: `All ${BLOCKS.length}` }];

/** Every group with its kinds as small models, or every block as a small picture. A search shows the pictures that fit. */
export function BlocksIndex() {
  const [asked, setAsked] = useState('');
  const [show, setShow] = useShow('all');
  const words = asked.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = ALL.filter((one) => words.every((word) => `${one.name} ${one.text} ${one.kind} ${one.id}`.toLowerCase().includes(word)));
  return (
    <>
      <div className="ask is-index">
        <SearchInput aria-label="Find a block" placeholder="Try filter, upload, or late" value={asked} onChange={setAsked} />
        <ToggleGroup label="Show" items={SHOW} value={[show || 'kinds']} onChange={([next]) => next && setShow(next === 'all' ? 'all' : '')} variant="segmented" emptiable={false} />
        <nav aria-label="Groups">{BLOCK_GROUPS.map(({ id, title }) => <a key={id} href={`#${id}`} onClick={() => setAsked('')}>{title}</a>)}</nav>
      </div>
      {words.length ? (
        <section className="asked"><h2 role="status">{found.length ? `${found.length} of ${BLOCKS.length} blocks` : 'No block has that word'}</h2>{found.length ? <Shots from="blocks" of={found} /> : <p>Try a shorter word, or what it does, such as pick or load.</p>}</section>
      ) : BLOCK_GROUPS.map(({ id, title, text, blocks }) => (
        <section key={id} id={id} className={show ? 'shelf is-all' : 'shelf'}>
          <header><h2><Link href={`/blocks/${id}`}>{title}</Link></h2><p>{text}</p><p className="shelf-count">{Object.keys(blocks).length} blocks</p></header>
          {show ? <Shots from="blocks" of={ALL.filter(({ group }) => group === id)} /> : (
            <ul className="kinds">{KINDS.filter((kind) => kind.in === id).map((kind) => (
              <li key={kind.id}><Mini of={kind.mini} /><Link href={`/blocks/${id}#${kind.id}`}>{kind.title}</Link><span>{kind.blocks.length}<VisuallyHidden> blocks</VisuallyHidden></span></li>
            ))}</ul>
          )}
        </section>
      ))}
    </>
  );
}
