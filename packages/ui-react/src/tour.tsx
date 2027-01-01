'use client';

import { useMessages } from '@flowact/react/language';
import type { TourProps } from '@flowact/ui';
import { mountTour, TOUR_CLASS as CLASS, tourStays, tourView } from '@flowact/ui/internal';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from './button.tsx';
import { takesRef } from './compat.ts';
import { classes, type OverlayAttributes } from './dialog.tsx';
import { Popover } from './popover.tsx';

/** Leads through a screen, one part at a time. */
export const Tour = /* @__PURE__ */ takesRef(function Tour({ steps, step, defaultStep = 0, onStepChange, onFinish, messages: said, open, defaultOpen = false, onOpenChange, className, ...rest }: TourProps & OverlayAttributes) {
  const messages = useMessages('tour', said);
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const [ownStep, setOwnStep] = useState(defaultStep);
  const view = tourView(steps, step ?? ownStep, messages);
  const latest = useRef({ step: view.step, start: defaultStep });
  latest.current = { step: view.step, start: defaultStep };
  const handle = useRef<ReturnType<typeof mountTour>>(undefined);
  const mount = useCallback((el: HTMLElement) => {
    handle.current = mountTour(el);
    handle.current.update(latest.current.step);
    return () => {
      handle.current?.stop();
      handle.current = undefined;
      // Opened again, it starts over.
      setOwnStep(latest.current.start);
    };
  }, []);
  useEffect(() => handle.current?.update(view.step));
  const go = (next: number) => {
    setOwnStep(next);
    onStepChange?.(next);
  };
  const change = (next: boolean) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };
  return (
    <Popover
      {...rest}
      modal
      closeButton
      title={view.step?.title ?? ''}
      {...(view.step?.description !== undefined && { description: view.step.description })}
      {...(view.step?.side && { side: view.step.side })}
      {...(view.step?.align && { align: view.step.align })}
      {...(view.anchor && { anchor: view.anchor })}
      sideOffset={12}
      messages={view.words}
      open={(open ?? ownOpen) && steps.length > 0}
      onOpenChange={(next, details) => tourStays(next, details) || change(next)}
      className={classes(CLASS.root, className)}
    >
      <div className={CLASS.foot}>
        <span ref={mount} />
        <span className={CLASS.progress}>{view.progress}</span>
        {!view.first && <Button size="sm" onPress={() => go(view.at - 1)}>{view.words.previous}</Button>}
        <Button size="sm" variant="primary" onPress={() => (view.last ? (onFinish?.(), change(false)) : go(view.at + 1))}>{view.last ? view.words.done : view.words.next}</Button>
      </div>
    </Popover>
  );
});
