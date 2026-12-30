'use client';
import { SearchInput } from '@flowact/ui-react';
import Link from 'next/link';
import { useState } from 'react';
import type { Part } from '../index-of-parts.ts';
import { Example } from './example.tsx';

export function PartsIndex({ parts }: { parts: readonly Part[] }) {
  const [asked, setAsked] = useState('');
  const word = asked.trim().toLowerCase();
  const found = parts.filter((part) => `${part.name} ${part.text}`.toLowerCase().includes(word));
  return (
    <>
      <div className="parts-find">
        <SearchInput aria-label="Find a component" placeholder="Try date, menu, or file" value={asked} onChange={setAsked} />
        <p role="status">{found.length} of {parts.length} components</p>
      </div>
      <ul className="parts">
        {found.map(({ name, text }) => (
          <li key={name}>
            <h2><Link href={`/components/${name}`}>{name}</Link></h2>
            <p>{text}</p>
            <Example name={name} />
          </li>
        ))}
      </ul>
      {!found.length && <p>No component has that word. Try a shorter one, or what it does, such as pick or upload.</p>}
    </>
  );
}
