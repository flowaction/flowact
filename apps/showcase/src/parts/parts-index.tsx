'use client';
import { SearchInput, Toaster } from '@flowact/ui-react';
import Link from 'next/link';
import { useState } from 'react';
import type { Part } from '../index-of-parts.ts';
import { SETS } from '../sets.ts';
import { SetScene } from './set-scene.tsx';

const Names = ({ parts }: { parts: readonly Part[] }) => (
  <ul className="names">{parts.map(({ name, text }) => <li key={name}><Link href={`/components/${name}`}>{name}</Link><p>{text}</p></li>)}</ul>
);

/** Every component by its set: a scene where they work together, and their names under it. A search shows the names alone. */
export function PartsIndex({ parts }: { parts: readonly Part[] }) {
  const [asked, setAsked] = useState('');
  const word = asked.trim().toLowerCase();
  const found = parts.filter((part) => `${part.name} ${part.text}`.toLowerCase().includes(word));
  return (
    <>
      <div className="ask">
        <nav aria-label="Sets">{SETS.map(({ id, title }) => <a key={id} href={`#${id}`} onClick={() => setAsked('')}>{title}</a>)}</nav>
        <SearchInput aria-label="Find a component" placeholder="Try date, menu, or file" value={asked} onChange={setAsked} />
      </div>
      {word ? (
        <section className="asked">
          <h2 role="status">{found.length ? `${found.length} of ${parts.length} components` : 'No component has that word'}</h2>
          {found.length ? <Names parts={found} /> : <p>Try a shorter word, or what it does, such as pick or upload.</p>}
        </section>
      ) : SETS.map(({ id, title, text }) => (
        <section key={id} id={id} className="asked set">
          <h2>{title}</h2>
          <p className="band-say">{text}</p>
          <SetScene id={id} />
          <Names parts={parts.filter((part) => part.set === id)} />
        </section>
      ))}
      <Toaster />
    </>
  );
}
