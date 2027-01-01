'use client';

import { useMessages } from '@flowact/react/language';
import { mountCheck, type TagProps } from '@flowact/ui';
import { mountClose, removeName, removeTag, TAG_STYLE, tagAttrs, tagClass, tagKey } from '@flowact/ui/internal';
import { Toggle } from '@ui-sdk/react/toggle';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { takesRef } from './compat.ts';
import { ItemIcon } from './item-icon.tsx';
import { useAdopt } from './part.tsx';

type Native = Omit<ComponentPropsWithRef<'span'>, keyof TagProps | 'children'> & { [data: `data-${string}`]: unknown };

/** `icon` is SVG path data or trusted markup as text, or an element such as an icon component. */
export const Tag = /* @__PURE__ */ takesRef(function Tag({ label, icon, tone, variant, size, removable, onRemove, selectable, selected, defaultSelected, onChange, disabled, messages: said, className, ref, onKeyDown, ...rest }: TagProps<ReactNode> & Native) {
  const messages = useMessages('tag', said);
  const cls = tagClass(disabled);
  const remove = () => onRemove?.();
  const text = <span className="fs-tag-text">{label}</span>;
  return (
    <span
      {...rest}
      {...tagAttrs({ ...(tone && { tone }), ...(variant && { variant }), ...(size && { size }) })}
      className={className ? `${cls} ${className}` : cls}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        tagKey(event.nativeEvent, { removable: removable === true, disabled: disabled === true }, remove);
      }}
      ref={useAdopt(TAG_STYLE, ref as never)}
    >
      {selectable ? (
        <Toggle className="fs-tag-press" disabled={disabled === true} {...({ pressed: selected, defaultPressed: defaultSelected } as object)} onPressedChange={(next) => onChange?.(next)}>
          <span className="fs-tag-on" ref={mountCheck} />
          {icon !== undefined && (
            <span className="fs-tag-icon fs-icon">
              <ItemIcon icon={icon} />
            </span>
          )}
          {text}
        </Toggle>
      ) : (
        <>
          <ItemIcon icon={icon} />
          {text}
        </>
      )}
      {removable && (
        <button type="button" className="fs-tag-x" aria-label={removeName(label, messages)} disabled={disabled} onClick={(event) => removeTag(event.currentTarget, remove)}>
          <span className="fs-icon fs-icon-slot" ref={mountClose} />
        </button>
      )}
    </span>
  );
});
