import type { ReactNode } from 'react';
import { Footer } from '../../parts/footer.tsx';
import { Head } from '../../parts/head.tsx';
import './site.css';

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skip" href="#content">Skip to content</a>
      <Head />
      <main id="content">{children}</main>
      <Footer />
    </>
  );
}
