'use client';

import { useMessages } from '@flowact/react/language';
import type { TagsInputProps } from '@flowact/ui';
import { inputAttrs, mountTagsInput, TAGS_INPUT_CLASS, TAGS_INPUT_PROPS, type TagsHandle, type TagsInputState } from '@flowact/ui/internal';
import { Input as LibInput } from '@ui-sdk/react/input';
import { type ComponentPropsWithRef, useEffect, useReducer, useRef } from 'react';
import { takesRef } from './compat.ts';

interface Changes {
  onChange?: (value: string[]) => void;
}
type Native = Omit<ComponentPropsWithRef<'input'>, (typeof TAGS_INPUT_PROPS)[number] | 'type'>;

/** `className` goes to the box, every other native attribute to the text input. */
export const TagsInput = /* @__PURE__ */ takesRef(function TagsInput({ className, messages: said, ...rest }: TagsInputProps & Changes & Native) {
  const props = { ...rest, messages: useMessages('tagsInput', said) };
  const root = useRef<HTMLDivElement>(null);
  const handle = useRef<TagsHandle>(undefined);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const all = Object.entries(props);
  const mine = (name: string) => (TAGS_INPUT_PROPS as readonly string[]).includes(name);
  const own = Object.fromEntries(all.filter(([name, value]) => mine(name) && value !== undefined)) as TagsInputState;
  const latest = useRef(own);
  latest.current = {
    ...own,
    onChange: (value) => {
      own.onChange?.(value);
      // Also when the app keeps the old tags, so the field goes back to them.
      redraw();
    },
  };
  useEffect(() => {
    handle.current = mountTagsInput(root.current as HTMLElement, latest.current);
    return () => handle.current?.destroy();
  }, []);
  useEffect(() => handle.current?.update(latest.current));
  return (
    <div {...inputAttrs({ size: own.size })} className={className ? `${TAGS_INPUT_CLASS} ${className}` : TAGS_INPUT_CLASS} ref={root}>
      <LibInput
        autoComplete="off"
        {...(Object.fromEntries(all.filter(([name]) => !mine(name))) as object)}
        {...inputAttrs({ invalid: own.invalid })}
        {...(own.disabled && { disabled: true })}
        {...(own.readOnly && { readOnly: true })}
        placeholder={own.placeholder}
        data-draft=""
        className="fs-input"
      />
    </div>
  );
});
