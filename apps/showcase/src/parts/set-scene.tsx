'use client';
/** The components of a set, working together in one scene. It is made when it comes near the screen. */
import { type ComponentType, lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { SetId } from '../sets.ts';

const SCENES: Record<SetId, ComponentType> = {
  actions: lazy(() => import('../sets/actions.tsx')), fields: lazy(() => import('../sets/fields.tsx')), dates: lazy(() => import('../sets/dates.tsx')),
  overlays: lazy(() => import('../sets/overlays.tsx')), navigation: lazy(() => import('../sets/navigation.tsx')), feedback: lazy(() => import('../sets/feedback.tsx')),
  content: lazy(() => import('../sets/content.tsx')), chat: lazy(() => import('../sets/chat.tsx')), layout: lazy(() => import('../sets/layout.tsx')),
};

/** True from the first time the element comes near the screen. */
export function useNear() {
  const room = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => entry!.isIntersecting && (setNear(true), watch.disconnect()), { rootMargin: '300px' });
    watch.observe(room.current!);
    return () => watch.disconnect();
  }, []);
  return [room, near] as const;
}

export function SetScene({ id }: { id: SetId }) {
  const [room, near] = useNear();
  const Scene = SCENES[id];
  return <div ref={room} className="scene" data-set={id}>{near && <Suspense fallback={<p className="wait" role="status">Loading the set</p>}><Scene /></Suspense>}</div>;
}
