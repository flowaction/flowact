'use client';

import type { ResizableHandleProps, ResizablePanelProps, ResizableProps } from '@flowact/ui';
import { handleAttrs, mountGrip, RESIZABLE_CLASS as CLASS, RESIZABLE_STYLE } from '@flowact/ui/internal';
import { Resizable as Root, ResizableHandle as Handle, ResizablePanel as Panel } from '@ui-sdk/react/resizable';
import type { ComponentPropsWithRef } from 'react';
import { takesRef } from './compat.ts';
import { classes } from './dialog.tsx';
import { useAdopt } from './part.tsx';

type Native<P> = Omit<ComponentPropsWithRef<'div'>, keyof P> & { [data: `data-${string}`]: unknown };

/** Panels a person resizes: `ResizablePanel`, `ResizableHandle`, `ResizablePanel`. It fills its box. */
export const Resizable = /* @__PURE__ */ takesRef(function Resizable({ sizes, defaultSizes, onSizesChange, onSizesChangeEnd, orientation, disabled, step, largeStep, autoSaveId, className, ref, ...rest }: ResizableProps & Native<ResizableProps>) {
  const root = { layout: sizes, defaultLayout: defaultSizes, orientation, disabled, step, largeStep, autoSaveId };
  return <Root {...(rest as object)} {...(root as object)} onLayoutChange={(next) => onSizesChange?.(next)} onLayoutCommit={(next) => onSizesChangeEnd?.(next)} className={classes(CLASS.root, className)} ref={useAdopt(RESIZABLE_STYLE, ref as never)} />;
});

export const ResizablePanel = /* @__PURE__ */ takesRef(function ResizablePanel({ className, ...rest }: ResizablePanelProps & Native<ResizablePanelProps>) {
  return <Panel {...(rest as object)} className={classes(CLASS.panel, className)} />;
});

export const ResizableHandle = /* @__PURE__ */ takesRef(function ResizableHandle({ label, grip, className, ...rest }: ResizableHandleProps & Omit<Native<ResizableHandleProps>, 'children'>) {
  return (
    <Handle {...(rest as object)} {...handleAttrs({ label })} className={classes(CLASS.handle, className)}>
      {grip && <span className={CLASS.grip} ref={mountGrip} />}
    </Handle>
  );
});
