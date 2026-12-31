import Link from 'next/link';
import { Footer } from '../parts/footer.tsx';
import { Head } from '../parts/head.tsx';
import { DOCS } from '../name.ts';
import './(site)/site.css';

export const metadata = { title: 'Page not found' };
export default function NotFound() {
  return (
    <>
      <Head />
      <main id="content" className="page">
        <h1>There is no page at this address</h1>
        <p className="lead">Look for a component by its name, or open one of the templates.</p>
        <p className="band-more"><Link href="/components">Find a component</Link> <Link href="/screens">See the templates</Link> <a href={DOCS}>Read the docs</a></p>
      </main>
      <Footer />
    </>
  );
}
