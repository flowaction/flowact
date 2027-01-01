// Takes over the page of server.tsx. What React and the page say goes to the console, which the check reads.
import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { examples } from './examples';
import { Refs } from './refs';

const report = (missing: string[]): void => void (document.documentElement.dataset['refs'] = missing.length ? missing.join(' ') : 'all');
for (const { name, Example } of [...examples, { name: 'refs', Example: () => <Refs report={report} /> }]) {
  hydrateRoot(document.querySelector(`[data-example="${name}"]`)!, <StrictMode><Example /></StrictMode>, {
    identifierPrefix: name,
    onRecoverableError: (error) => console.error(`${name}: ${String(error)}`),
  });
}
