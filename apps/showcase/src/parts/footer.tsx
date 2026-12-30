import Link from 'next/link';
import { COMPANY, PRODUCT } from '../name.ts';

export const Footer = () => (
  <footer className="foot">
    <p>{PRODUCT} is made by {COMPANY} and given out under Apache 2.0. No license key, no telemetry, and no component calls the network.</p>
    <nav aria-label="More">
      <Link href="/views">Views</Link>
      <Link href="/screens">Screens</Link>
      <Link href="/charts">Charts</Link>
      <Link href="/components">Components</Link>
      <Link href="/themes">Themes</Link>
      <Link href="/open">Open a file</Link>
      <Link href="/scale">A million rows</Link>
      <Link href="/create">Make a look</Link>
    </nav>
  </footer>
);
