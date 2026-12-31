'use client';
import { SearchInput, Toaster, ToggleGroup } from '@flowact/ui-react';
import Link from 'next/link';
import { useState } from 'react';
import type { Part } from '../index-of-parts.ts';
import { SETS } from '../sets.ts';
import { SetScene } from './set-scene.tsx';
import { ALSO, VARIANTS } from '../variants.ts';
import { Shots } from './shots.tsx';
import { useShow } from './show-all.ts';

type Card = Part & { readonly of?: string };
const withVariants = (parts: readonly Part[]): readonly Card[] => parts.flatMap((part) => [part, ...VARIANTS.filter(({ of }) => of === part.name).map(({ id, of, text }) => ({ name: id, of, text, set: part.set }))]);

const Names = ({ parts }: { parts: readonly Part[] }) => (
  <ul className="names">{parts.map(({ name, text }) => <li key={name}><Link href={`/components/${name}`}>{name}</Link><p>{text}</p></li>)}</ul>
);

/** A component, and after it what it also does under a name of its own. */
const Pictures = ({ parts }: { parts: readonly Card[] }) => <Shots from="parts" of={parts.map(({ name, text, of }) => ({ id: name, name, text, href: of ? `/components/${of}#${name}` : `/components/${name}`, note: of && `in ${of}` }))} />;
const SHOW = [{ value: 'cards', label: 'Pictures' }, { value: 'scenes', label: 'At work' }];

/** Every component by its set, as small pictures or in a scene where they work together. A search shows the pictures that fit. */
export function PartsIndex({ parts }: { parts: readonly Part[] }) {
  const [asked, setAsked] = useState('');
  const [show, setShow] = useShow('scenes');
  const words = asked.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const cards = withVariants(parts);
  // "Date range" finds DateRangePicker as written, and by its parts.
  const found = cards.filter(({ name, text }) => words.every((word) => `${name} ${name.replace(/(?<=[a-z])(?=[A-Z])/g, ' ')} ${text} ${ALSO[name] ?? ''}`.toLowerCase().includes(word)));
  return (
    <>
      <div className="ask is-index">
        <SearchInput aria-label="Find a component" placeholder="Try date, menu, or file" value={asked} onChange={setAsked} />
        <ToggleGroup label="Show" items={SHOW} value={[show || 'cards']} onChange={([next]) => next && setShow(next === 'scenes' ? next : '')} variant="segmented" emptiable={false} />
        <nav aria-label="Sets">{SETS.map(({ id, title }) => <a key={id} href={`#${id}`} onClick={() => setAsked('')}>{title}</a>)}</nav>
      </div>
      {words.length ? (
        <section className="asked">
          <h2 role="status">{found.length ? `${found.length} found` : 'No component has that word'}</h2>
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
          <Pictures parts={cards.filter((part) => part.set === id)} />
        </section>
      )))}
      <Toaster />
    </>
  );
}
