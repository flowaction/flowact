'use client';
import { CodeBlock, TabPanel, Tabs } from '@flowact/ui-react';
import type { Painted } from '../paint.ts';

export const CodeTabs = ({ code }: { code: Readonly<Record<string, Painted>> }) => (
  <Tabs className="frameworks" label="Framework" defaultValue="React" items={Object.keys(code).map((name) => ({ value: name, label: name }))}>
    {Object.entries(code).map(([name, { code: text, tokens }]) => <TabPanel key={name} value={name}><CodeBlock title={name} code={text} tokens={tokens} /></TabPanel>)}
  </Tabs>
);
