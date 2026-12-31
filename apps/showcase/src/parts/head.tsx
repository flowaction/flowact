'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { DOCS, NPM, PRODUCT, REPOSITORY } from '../name.ts';
import { restoreLook, setLook, useLook } from '../look.ts';
import { GitHub, Mark, Moon, Npm, Sun } from './marks.tsx';

const PAGES = [['/views', 'Views'], ['/screens', 'Screens'], ['/charts', 'Charts'], ['/components', 'Components'], ['/themes', 'Themes']] as const;

export function Head() {
  const path = usePathname();
  const { display } = useLook();
  const dark = display.mode !== 'light' && display.mode !== undefined;
  const turn = dark ? 'Use light colors' : 'Use dark colors';
  useEffect(restoreLook, []);
  return (
    <header className="head">
      <Link className="head-home" href="/" aria-label={`${PRODUCT}, home`}><Mark /></Link>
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
