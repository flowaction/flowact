'use client';
/** A block as a person uses it, at the width of a phone, or as code. It is made when it comes near the screen. */
import { ToggleGroup } from '@flowact/ui-react';
import { type ComponentType, lazy, Suspense, useState } from 'react';
import { type Block, BLOCKS } from '../blocks.ts';
import { Code } from './code.tsx';
import { useNear } from './set-scene.tsx';

const LIVE: Readonly<Record<string, ComponentType>> = Object.fromEntries(BLOCKS.map(([id]) => [id, lazy(() => import(`../blocks/${id}.tsx`))]));
const SHOW = [{ value: 'desktop', label: 'Desktop' }, { value: 'mobile', label: 'Mobile' }, { value: 'code', label: 'Code' }];

/** One block at work at the top of the list, so the first thing to see is the real thing. */
export function BlockLead({ id }: { id: string }) {
  const [room, near] = useNear();
  const Live = LIVE[id]!;
  return <div ref={room} className="block-live">{near ? <Suspense fallback={<p className="wait" role="status">Loading</p>}><Live /></Suspense> : <p className="wait" />}</div>;
}

export function BlockView({ id, block: { title, text, data } }: { id: string; block: Block }) {
  const [room, near] = useNear();
  const [show, setShow] = useState('desktop');
  const Live = LIVE[id]!;
  return (
    <article id={id} className="block" aria-labelledby={`${id}-title`}>
      <header>
        <div><h3 id={`${id}-title`}>{title}</h3><p>{text}</p></div>
        <ToggleGroup label={`Show ${title}`} items={SHOW} value={[show]} onChange={([next]) => next && setShow(next)} variant="segmented" size="sm" emptiable={false} />
      </header>
      <div ref={room} className="block-room" data-show={show} hidden={show === 'code'}>
        <div className="block-live">{near ? <Suspense fallback={<p className="wait" role="status">Loading</p>}><Live /></Suspense> : <p className="wait" />}</div>
      </div>
      {show === 'code' && <div className="block-code"><Code from={`/source/blocks/${id}.tsx`} label={`Code of ${title}`} />{data && <Code from={`/source/blocks/${data}.ts`} label={`Records of ${title}`} />}</div>}
    </article>
  );
}
