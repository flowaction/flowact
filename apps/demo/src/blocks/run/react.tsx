import { Toaster } from '@flowact/ui-react';
import type { ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { block, root } from './page.ts';

const { default: Block } = await block<{ default: ComponentType }>(import.meta.glob('../../../../showcase/src/blocks/*.tsx'));
createRoot(root).render(<><Block /><Toaster /></>);
