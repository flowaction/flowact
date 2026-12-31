'use client';
/** The example of a component as its README has it, running. It is made when it comes near the screen. */
import { type ComponentType, lazy, Suspense } from 'react';
import { EXAMPLES } from '../../.generated/examples/index.ts';
import { VARIANTS } from '../variants.ts';
import { useNear } from './set-scene.tsx';

const RUNS = { ...EXAMPLES, ...Object.fromEntries(VARIANTS.map(({ id }) => [id, lazy(() => import(`../variants/${id}.tsx`))])) } as Record<string, ComponentType>;

export function Example({ name }: { name: string }) {
  const [room, near] = useNear();
  const Shown = RUNS[name];
  return (
    // The links of the examples lead to pages of an app that is not here.
    <div ref={room} className="example" data-of={name} onClickCapture={(event) => (event.target as Element).closest('a[href]') && event.preventDefault()}>
      <div>{near && Shown && <Suspense><Shown /></Suspense>}</div>
    </div>
  );
}
