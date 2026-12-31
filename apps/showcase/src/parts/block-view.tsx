'use client';
/** A block as a person uses it, at the width of a phone, or as code. It is made when it comes near the screen. */
import { CopyButton, TabPanel, Tabs, ToggleGroup } from '@flowact/ui-react';
import { type ComponentType, lazy, Suspense, useState } from 'react';
import { type Block, BLOCKS } from '../blocks.ts';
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
function BlockCode({ title, data, code }: { title: string; data: Block['data']; code: Readonly<Record<string, readonly string[]>> }) {
  const names = Object.keys(code);
  const [framework, setFramework] = useFramework(names);
  return (
    <Tabs label={`Framework of ${title}`} value={framework} onChange={setFramework} items={names.map((name) => ({ value: name, label: name }))}>
      <TabPanel value={framework} className="block-code">
        {code[framework]!.map((from, i) => <Code key={from} from={from} label={i ? `Part ${i} of ${title}` : `Code of ${title}`} />)}
        {data && <Code from={`/source/blocks/${data}.ts`} label={`Records of ${title}`} />}
      </TabPanel>
    </Tabs>
  );
}

export function BlockView({ id, block: { title, text, data }, code }: { id: string; block: Block; code: Readonly<Record<string, readonly string[]>> }) {
  const [room, near] = useNear();
  const [show, setShow] = useState('desktop');
  const Live = LIVE[id]!;
  return (
    <article id={id} className="block" aria-labelledby={`${id}-title`}>
      <header>
        <div><h3 id={`${id}-title`}><a href={`#${id}`}>{title}</a> <CopyButton value={() => `${location.origin}${location.pathname}#${id}`} title="Copy the link" variant="ghost" size="xs" messages={{ copy: `Copy the link to ${title}` }} /></h3><p>{text}</p></div>
        <ToggleGroup label={`Show ${title}`} items={SHOW} value={[show]} onChange={([next]) => next && setShow(next)} variant="segmented" size="sm" emptiable={false} />
      </header>
      <div ref={room} className="block-room" data-show={show} hidden={show === 'code'}>
        <div className="block-live">{near ? <Suspense fallback={<p className="wait" role="status">Loading</p>}><Live /></Suspense> : <p className="wait" />}</div>
      </div>
      {show === 'code' && <BlockCode title={title} data={data} code={code} />}
    </article>
  );
}
