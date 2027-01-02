'use client';
/** A block as a person uses it, at the width of a phone, or as code. It is made when it comes near the screen. */
import { CodeBlock, CopyButton, TabPanel, Tabs, ToggleGroup } from '@flowact/ui-react';
import Link from 'next/link';
import { type ComponentType, lazy, Suspense, useState } from 'react';
import { type Block, BLOCKS } from '../blocks.ts';
import { DOCS, SITE } from '../name.ts';
import { Code } from './code.tsx';
import { useFramework } from './framework.ts';
import { useNear } from './set-scene.tsx';

const LIVE: Readonly<Record<string, ComponentType>> = Object.fromEntries(BLOCKS.map(([id]) => [id, lazy(() => import(`../blocks/${id}.tsx`))]));
const SHOW = [{ value: 'desktop', label: 'Desktop' }, { value: 'mobile', label: 'Mobile' }, { value: 'code', label: 'Code' }];

/** One block at work at the top of the list, so the first thing to see is the real thing. */
export function BlockLead({ id }: { id: string }) {
  const [room, near] = useNear();
  const Live = LIVE[id]!;
  return <div ref={room} className="block-live">{near ? <Suspense fallback={<p className="wait" role="status">Loading</p>}><Live /></Suspense> : <p className="wait" />}</div>;
}

/** The code in the framework the reader chose. */
function BlockCode({ id, title, data, code }: { id: string; title: string; data: Block['data']; code: Readonly<Record<string, readonly string[]>> }) {
  const names = Object.keys(code);
  const [framework, setFramework] = useFramework(names);
  return (
    <Tabs label={`Framework of ${title}`} value={framework} onChange={setFramework} items={names.map((name) => ({ value: name, label: name }))}>
      <TabPanel value={framework} className="block-code">
        <div className="block-add">
          <CodeBlock title="Add it to your app" code={`npx shadcn@latest add ${SITE}/r/${framework.toLowerCase()}/${id}.json`} />
          <p>The command writes the files below and installs flowact. <a href={`${DOCS}/guides/blocks/`}>How it works</a></p>
        </div>
        {code[framework]!.map((from, i) => <Code key={from} from={from} label={i ? `Part ${i} of ${title}` : `Code of ${title}`} />)}
        {data && <Code from={`/source/blocks/${data}.ts`} label={`Records of ${title}`} />}
      </TabPanel>
    </Tabs>
  );
}

/** One of many on the page of its group, or `alone` on its own page, with the code under it. */
export function BlockView({ id, group, block: { title, text, data }, code, alone = false }: { id: string; group: string; block: Block; code: Readonly<Record<string, readonly string[]>>; alone?: boolean }) {
  const [room, near] = useNear();
  const [show, setShow] = useState('desktop');
  const Live = LIVE[id]!;
  return (
    <article id={id} className="block" aria-labelledby={`${id}-title`}>
      <header>
        {alone ? <CopyButton value={() => location.origin + location.pathname} showLabel size="sm" messages={{ copy: 'Copy the link' }} /> : <div><h3 id={`${id}-title`}><Link href={`/blocks/${group}/${id}`}>{title}</Link> <CopyButton value={() => `${location.origin}/blocks/${group}/${id}`} title="Copy the link" variant="ghost" size="xs" messages={{ copy: `Copy the link to ${title}` }} /></h3><p>{text}</p></div>}
        <ToggleGroup label={`Show ${title}`} items={alone ? SHOW.slice(0, 2) : SHOW} value={[show]} onChange={([next]) => next && setShow(next)} variant="segmented" size="sm" emptiable={false} />
      </header>
      <div ref={room} className="block-room" data-show={show} hidden={show === 'code'}>
        <div className="block-live">{near ? <Suspense fallback={<p className="wait" role="status">Loading</p>}><Live /></Suspense> : <p className="wait" />}</div>
      </div>
      {(alone || show === 'code') && <BlockCode id={id} title={title} data={data} code={code} />}
    </article>
  );
}
