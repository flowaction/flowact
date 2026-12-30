'use client';
import { Button } from '@flowact/ui-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { COMPANY, PRODUCT } from '../name.ts';
import { restoreLook, setLook, useLook } from '../look.ts';

const PAGES = [['/views', 'Views'], ['/screens', 'Screens'], ['/charts', 'Charts'], ['/components', 'Components'], ['/themes', 'Themes']] as const;

export function Head() {
  const path = usePathname();
  const { display } = useLook();
  const dark = display.mode !== 'light' && display.mode !== undefined;
  useEffect(restoreLook, []);
  return (
    <header className="head">
      <Link className="head-name" href="/">
        {/* The logo in one color, since the field takes the color of any preset. */}
        <svg viewBox="17 6 70 88" aria-hidden="true"><path d="M29 92V47A29 29 0 0 1 58 18H84" fill="none" stroke="currentColor" strokeWidth="20" /><circle cx="66" cy="61" r="15" fill="currentColor" /></svg>
        {COMPANY} <span>{PRODUCT}</span>
      </Link>
      <nav aria-label="Main">
        {PAGES.map(([href, text]) => <Link key={href} href={href} aria-current={path.startsWith(href) || (href === '/themes' && path === '/create') ? 'page' : undefined}>{text}</Link>)}
      </nav>
      <Button variant="ghost" size="sm" onPress={() => setLook({ display: { ...display, mode: dark ? 'light' : 'dark' } })}>{dark ? 'Light' : 'Dark'}</Button>
    </header>
  );
}
