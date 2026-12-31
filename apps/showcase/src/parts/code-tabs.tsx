'use client';
import { CodeBlock, TabPanel, Tabs } from '@flowact/ui-react';
import type { Painted } from '../paint.ts';
import { useFramework } from './framework.ts';

export const CodeTabs = ({ code }: { code: Readonly<Record<string, Painted>> }) => {
  const names = Object.keys(code);
  const [framework, setFramework] = useFramework(names);
  return (
    <Tabs className="frameworks" label="Framework" value={framework} onChange={setFramework} items={names.map((name) => ({ value: name, label: name }))}>
      {Object.entries(code).map(([name, { code: text, tokens }]) => <TabPanel key={name} value={name}><CodeBlock title={name} code={text} tokens={tokens} /></TabPanel>)}
    </Tabs>
  );
};
