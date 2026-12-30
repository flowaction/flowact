'use client';
/** The example of a component as its README has it, running. It is made when it comes near the screen. */
import { type ComponentType, Suspense, useEffect, useRef, useState } from 'react';
import { EXAMPLES } from '../../.generated/examples/index.ts';

export function Example({ name }: { name: string }) {
  const room = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => entry!.isIntersecting && (setNear(true), watch.disconnect()), { rootMargin: '300px' });
    watch.observe(room.current!);
    return () => watch.disconnect();
  }, []);
  const Shown = (EXAMPLES as Record<string, ComponentType>)[name];
  return (
    // The links of the examples lead to pages of an app that is not here.
    <div ref={room} className="example" data-of={name} onClickCapture={(event) => (event.target as Element).closest('a[href]') && event.preventDefault()}>
      <div>{near && Shown && <Suspense><Shown /></Suspense>}</div>
    </div>
  );
}
