'use client';
/** The example of a component as its README has it, running. It is made when it comes near the screen. */
import { type ComponentType, Suspense } from 'react';
import { EXAMPLES } from '../../.generated/examples/index.ts';
import { useNear } from './set-scene.tsx';

export function Example({ name }: { name: string }) {
  const [room, near] = useNear();
  const Shown = (EXAMPLES as Record<string, ComponentType>)[name];
  return (
    // The links of the examples lead to pages of an app that is not here.
    <div ref={room} className="example" data-of={name} onClickCapture={(event) => (event.target as Element).closest('a[href]') && event.preventDefault()}>
      <div>{near && Shown && <Suspense><Shown /></Suspense>}</div>
    </div>
  );
}
