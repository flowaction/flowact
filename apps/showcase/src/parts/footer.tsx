import Link from 'next/link';
import { COMPANY, DOCS, NPM, PRODUCT, REPOSITORY } from '../name.ts';

export const Footer = () => (
  <footer className="foot">
    <p>{PRODUCT} by {COMPANY}. Apache 2.0.</p>
    <nav aria-label="More">
      <Link href="/open">Open a file</Link>
      <Link href="/scale">A million rows</Link>
      <Link href="/create">Make a look</Link>
      <a href={DOCS}>Docs</a>
      <a href={REPOSITORY}>GitHub</a>
      <a href={NPM}>npm</a>
    </nav>
  </footer>
);
