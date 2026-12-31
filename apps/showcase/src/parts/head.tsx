'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { COMPANY, DOCS, NPM, PAGES, REPOSITORY } from '../name.ts';
import { restoreLook, setLook, useLook } from '../look.ts';
import { Find, GitHub, Logo, Menu, Moon, Npm, Sun } from './marks.tsx';

/** The search and its list come when it is first opened. */
const Search = lazy(() => import('./search.tsx'));

export function Head() {
  const path = usePathname();
  const { display } = useLook();
  const dark = display.mode !== 'light' && display.mode !== undefined;
  const turn = dark ? 'Use light colors' : 'Use dark colors';
  useEffect(restoreLook, []);
  const menu = useRef<HTMLElement>(null);
  const [asked, setAsked] = useState(false);
  const [finds, setFinds] = useState(false);
  const find = (open: boolean) => (setAsked(true), setFinds(open));
  // On the window, so an example on the page that answers the same keys comes first.
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const held = /Mac|iPhone|iPad/.test(navigator.platform) ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
      if (event.defaultPrevented || event.repeat || event.isComposing || !held || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      setAsked(true);
      setFinds((open) => !open);
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);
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
      {/* A row on a wide page, and what the menu button opens on a narrow one. */}
      <nav aria-label="Main" id="menu" ref={menu} popover="auto" onClick={() => menu.current!.hidePopover()}>
        {PAGES.map(([href, text]) => <Link key={href} href={href} aria-current={path.startsWith(href) || (href === '/themes' && path === '/create') ? 'page' : undefined}>{text}</Link>)}
        <a className="only-menu" href={DOCS}>Docs</a>
      </nav>
      <div className="head-out">
        <button type="button" className="head-find" aria-label="Search" aria-keyshortcuts="Control+K Meta+K" title="Search (Ctrl K or ⌘ K)" onClick={() => find(true)}><Find /><span>Search</span></button>
        <a className="head-docs" href={DOCS}>Docs</a>
        <a className="head-icon" href={REPOSITORY} aria-label="GitHub" title="GitHub"><GitHub /></a>
        <a className="head-icon" href={NPM} aria-label="npm" title="npm"><Npm /></a>
        <button type="button" className="head-icon" aria-label={turn} title={turn} onClick={() => setLook({ display: { ...display, mode: dark ? 'light' : 'dark' } })}>{dark ? <Sun /> : <Moon />}</button>
        <button type="button" className="head-icon head-menu" aria-label="Menu" title="Menu" popoverTarget="menu"><Menu /></button>
      </div>
      {asked && <Suspense><Search open={finds} onOpenChange={setFinds} /></Suspense>}
    </header>
  );
}
