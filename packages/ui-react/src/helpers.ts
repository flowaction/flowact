'use client';

import type { ClipboardOptions, CopyState, ElementSize, OpenActions } from '@flowact/ui';
import { createCopier, listenShortcut, openActions, sizeRef } from '@flowact/ui/internal';
import { announce, matchesShortcut } from '@ui-sdk/core';
import { type RefCallback, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { plainRef } from './compat.ts';

/** Runs `run` when the keys, such as `mod+s`, are pressed anywhere on the page. `false` turns it off. */
export function useShortcut(keys: string | false | undefined, run: () => void): void {
  const now = useRef({ keys, run });
  useEffect(() => {
    now.current = { keys, run };
  });
  useEffect(() => listenShortcut(() => now.current.keys, matchesShortcut, () => now.current.run()), []);
}

/** Copies text and says how the last copy went, on screen by `state` and to a screen reader by itself. */
export function useClipboard(options: ClipboardOptions = {}): { state: CopyState; copy(text: string): Promise<boolean> } {
  const [state, draw] = useState<CopyState>('idle');
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const [copier] = useState(() => createCopier(() => latest.current, draw, announce));
  useEffect(() => copier.stop, [copier]);
  const copy = useCallback((text: string) => copier.copy(text), [copier]);
  return { state, copy };
}

/** What a ref may return: the types of React 18 take no cleanup. */
type Leave = (() => void) extends ReturnType<RefCallback<Element>> ? () => void : void;

/** The size of the element that gets `ref`, undefined until it is on the page. */
export function useElementSize(): { size: ElementSize | undefined; ref(el: Element | null): Leave } {
  const [size, draw] = useState<ElementSize>();
  const [ref] = useState(() => plainRef(sizeRef(draw)));
  return { size, ref };
}

/** Whether something is open, and what opens and closes it. */
export function useOpen(initial = false): { open: boolean } & OpenActions {
  const [open, draw] = useState(initial);
  const now = useRef(open);
  const actions = useMemo(
    () =>
      openActions(
        () => now.current,
        (next) => draw((now.current = next)),
      ),
    [],
  );
  return { open, ...actions };
}
