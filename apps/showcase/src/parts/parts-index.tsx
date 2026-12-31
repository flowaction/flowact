'use client';
import { SearchInput, Toaster, ToggleGroup } from '@flowact/ui-react';
import Link from 'next/link';
import { useState } from 'react';
import type { Part } from '../index-of-parts.ts';
import { SETS } from '../sets.ts';
import { SetScene } from './set-scene.tsx';
import { Shots } from './shots.tsx';
import { useShow } from './show-all.ts';

const Names = ({ parts }: { parts: readonly Part[] }) => (
  <ul className="names">{parts.map(({ name, text }) => <li key={name}><Link href={`/components/${name}`}>{name}</Link><p>{text}</p></li>)}</ul>
);

const Pictures = ({ parts }: { parts: readonly Part[] }) => <Shots from="parts" of={parts.map(({ name, text }) => ({ id: name, name, text, href: `/components/${name}` }))} />;
const SHOW = [{ value: 'cards', label: 'Pictures' }, { value: 'scenes', label: 'At work' }];

/** Every component by its set, as small pictures or in a scene where they work together. A search shows the pictures that fit. */
export function PartsIndex({ parts }: { parts: readonly Part[] }) {
  const [asked, setAsked] = useState('');
  const [show, setShow] = useShow('scenes');
  const word = asked.trim().toLowerCase();
  const found = parts.filter((part) => `${part.name} ${part.text}`.toLowerCase().includes(word));
  return (
    <>
      <div className="ask is-index">
        <SearchInput aria-label="Find a component" placeholder="Try date, menu, or file" value={asked} onChange={setAsked} />
        <ToggleGroup label="Show" items={SHOW} value={[show || 'cards']} onChange={([next]) => next && setShow(next === 'scenes' ? next : '')} variant="segmented" emptiable={false} />
        <nav aria-label="Sets">{SETS.map(({ id, title }) => <a key={id} href={`#${id}`} onClick={() => setAsked('')}>{title}</a>)}</nav>
      </div>
      {word ? (
        <section className="asked">
          <h2 role="status">{found.length ? `${found.length} of ${parts.length} components` : 'No component has that word'}</h2>
          {found.length ? <Pictures parts={found} /> : <p>Try a shorter word, or what it does, such as pick or upload.</p>}
        </section>
      ) : SETS.map(({ id, title, text }) => (show ? (
        <section key={id} id={id} className="asked set">
          <h2>{title}</h2>
          <p className="band-say">{text}</p>
          <SetScene id={id} />
          <Names parts={parts.filter((part) => part.set === id)} />
        </section>
      ) : (
        <section key={id} id={id} className="shelf">
          <header><h2>{title}</h2><p>{text}</p><p className="shelf-count">{parts.filter((part) => part.set === id).length} components</p></header>
          <Pictures parts={parts.filter((part) => part.set === id)} />
        </section>
      )))}
      <Toaster />
    </>
  );
}
