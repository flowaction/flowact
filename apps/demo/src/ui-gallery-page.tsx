/** ui-gallery.html: one group of the basic UI a page (`?group=`). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GROUPS } from './ui-gallery.tsx';

const name = new URLSearchParams(location.search).get('group') ?? 'forms';
const Group = GROUPS[name] ?? GROUPS.forms!;
createRoot(document.getElementById('root') as HTMLElement).render(<StrictMode><main className="uig" data-group={name}><Group /></main></StrictMode>);
