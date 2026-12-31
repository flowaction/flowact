'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { COMPANY, DOCS, NPM, REPOSITORY } from '../name.ts';
import { restoreLook, setLook, useLook } from '../look.ts';
import { GitHub, Logo, Moon, Npm, Sun } from './marks.tsx';

/** The views first, then the pieces from small to whole, then how they look. */
const PAGES = [['/views', 'Gantt & grid'], ['/charts', 'Charts'], ['/components', 'Components'], ['/blocks', 'Blocks'], ['/screens', 'Templates'], ['/themes', 'Themes']] as const;

export function Head() {
  const path = usePathname();
  const { display } = useLook();
  const dark = display.mode !== 'light' && display.mode !== undefined;
  const turn = dark ? 'Use light colors' : 'Use dark colors';
  useEffect(restoreLook, []);
  // On a phone the header leaves while the page is read down, and comes back with the first scroll up.
  useEffect(() => {
    let last = scrollY;
    const follow = () => {
      if (Math.abs(scrollY - last) < 6) return;
      document.documentElement.toggleAttribute('data-reading', scrollY > last && scrollY > 120);
      last = scrollY;
    };
    addEventListener('scroll', follow, { passive: true });
    return () => {
      removeEventListener('scroll', follow);
      document.documentElement.removeAttribute('data-reading');
    };
  }, [path]);
  return (
    <header className="head">
      <Link className="head-home" href="/" aria-label={`${COMPANY}, home`}><Logo /></Link>
      <nav aria-label="Main">
        {PAGES.map(([href, text]) => <Link key={href} href={href} aria-current={path.startsWith(href) || (href === '/themes' && path === '/create') ? 'page' : undefined}>{text}</Link>)}
      </nav>
      <div className="head-out">
        <a className="head-docs" href={DOCS}>Docs</a>
        <a className="head-icon" href={REPOSITORY} aria-label="GitHub" title="GitHub"><GitHub /></a>
        <a className="head-icon" href={NPM} aria-label="npm" title="npm"><Npm /></a>
        <button type="button" className="head-icon" aria-label={turn} title={turn} onClick={() => setLook({ display: { ...display, mode: dark ? 'light' : 'dark' } })}>{dark ? <Sun /> : <Moon />}</button>
      </div>
    </header>
  );
}
