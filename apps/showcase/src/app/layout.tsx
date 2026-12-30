import '@fontsource-variable/archivo/wdth.css';
import '../../.generated/ui.css';
import { presetCss } from '@flowact/theme';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { FIRST, HOUSE } from '../house.ts';
import { COMPANY, PRODUCT } from '../name.ts';

export const metadata: Metadata = {
  title: { default: `${PRODUCT}: the UI kit for apps that run on plans, by ${COMPANY}`, template: `%s, ${PRODUCT} by ${COMPANY}` },
  description: 'Gantt, grid, scheduler, board, timeline, charts, and more than 100 basic components, the same in React, Vue, Svelte, and Angular. Apache 2.0.',
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* The first look, in the page before any script. The script takes over the same variables. */}
        <style dangerouslySetInnerHTML={{ __html: presetCss(HOUSE, FIRST.display) }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
