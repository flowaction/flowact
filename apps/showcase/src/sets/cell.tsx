import type { ReactNode } from 'react';

/** One place in the scene of a set. Every scene is twelve columns wide. */
export const Cell = ({ title, span = 4, children }: { title: string; span?: 3 | 4 | 5 | 6 | 7 | 8 | 12; children: ReactNode }) => (
  <section className="cell" style={{ gridColumn: `span ${span}` }}><h3>{title}</h3>{children}</section>
);
