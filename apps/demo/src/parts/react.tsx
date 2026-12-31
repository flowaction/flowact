import { type ComponentType, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { example, root } from './page.ts';

const { Example } = await example<{ Example: ComponentType }>(import.meta.glob('../../.parts/react/*.tsx'));
createRoot(root).render(<StrictMode><Example /></StrictMode>);
