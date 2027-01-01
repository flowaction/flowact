'use client';

import { useMessages } from '@flowact/react/language';
import type { SearchInputProps } from '@flowact/ui';
import { mountSearch, SEARCH_MESSAGES, searcher } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, useEffect, useRef, useState } from 'react';
import { takesRef } from './compat.ts';
import { Input, InputClear, InputGroup } from './input.tsx';
import { InputGroupAddon, Spinner } from './parts.tsx';

/** A box to search with. Attributes go to the input, `className` to the box around it. */
export const SearchInput = /* @__PURE__ */ takesRef(function SearchInput({ onSearch, delay, loading, clearable, messages: said, size, className, onChange, onKeyDown, ...rest }: SearchInputProps & { onChange?: (value: string) => void } & Omit<ComponentPropsWithRef<'input'>, keyof SearchInputProps | 'onChange' | 'type'>) {
  const messages = useMessages('search', said);
  const latest = useRef<Parameters<typeof searcher>[0]>(() => ({}));
  latest.current = () => ({ onSearch, delay, clearable });
  const [search] = useState(() => searcher(() => latest.current()));
  useEffect(() => () => search.stop(), [search]);
  return (
    <InputGroup {...(size && { size })} {...(className !== undefined && { className })}>
      <InputGroupAddon>{loading ? <Spinner size="sm" label={messages?.loading ?? SEARCH_MESSAGES.loading} /> : <span className="fs-icon fs-icon-slot" ref={mountSearch} />}</InputGroupAddon>
      <Input
        title={messages?.search ?? SEARCH_MESSAGES.search}
        {...rest}
        type="search"
        onChange={(next) => {
          onChange?.(next);
          search.changed(next);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (!event.isDefaultPrevented()) search.key(event.nativeEvent);
        }}
      />
      {clearable !== false && <InputClear messages={{ clear: messages?.clear ?? SEARCH_MESSAGES.clear }} />}
    </InputGroup>
  );
});
