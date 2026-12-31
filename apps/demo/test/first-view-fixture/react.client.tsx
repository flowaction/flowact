import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { App } from './react.tsx';
hydrateRoot(document.getElementById('app')!, <StrictMode><App /></StrictMode>, { onRecoverableError: (e) => console.error('recovered', e) });
