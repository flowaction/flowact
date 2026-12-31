import Link from 'next/link';
import kit from '../../../../packages/ui/package.json';
import { COMPANY, DOCS, NPM, PRODUCT, REPOSITORY } from '../name.ts';

export const Footer = () => (
  <footer className="foot">
    <p>{PRODUCT} {kit.version} by {COMPANY}. Apache 2.0.</p>
    <nav aria-label="More">
      <Link href="/open">Open a file</Link>
      <Link href="/scale">A million rows</Link>
      <Link href="/create">Make a look</Link>
      <a href={`${REPOSITORY}/blob/main/CHANGELOG.md`}>Changelog</a>
      <a href={`${REPOSITORY}/issues/new/choose`}>Report a problem</a>
      <a href={DOCS}>Docs</a>
      <a href={REPOSITORY}>GitHub</a>
      <a href={NPM}>npm</a>
    </nav>
  </footer>
);
