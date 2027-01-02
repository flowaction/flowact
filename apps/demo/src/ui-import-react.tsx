/** A file brought in with its errors shown first, React. */
import { Grid } from '@flowact/react';
import { Button } from '@flowact/ui-react';
import { createRoot } from 'react-dom/client';
import { FileImport } from './outside/FileImport.tsx';
import { mountPage } from './ui-basics-setup.ts';
import { columns, flow, store, trySample } from './ui-import-setup.ts';

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <main className="ui-import">
    <FileImport flow={flow} />
    <div><Button size="sm" onPress={trySample}>Try it with a file of five orders</Button></div>
    <div className="orders"><Grid source={store} columns={columns} label="Orders" /></div>
  </main>,
);
mountPage({ unmount: () => root.unmount() });
