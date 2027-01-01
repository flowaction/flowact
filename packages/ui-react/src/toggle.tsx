'use client';

import { mountCheck, type ToggleGroupProps, type ToggleItem as Item, type ToggleProps } from '@flowact/ui';
import { TOGGLE_CLASS, TOGGLE_STYLE, toggleAttrs, toggleGroupAttrs, toggleGroupClass, toggleItemAttrs, toggleItemClass } from '@flowact/ui/internal';
import { Toggle as ToggleRoot, ToggleGroup as ToggleGroupRoot } from '@ui-sdk/react/toggle';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { takesRef } from './compat.ts';
import { ItemIcon } from './item-icon.tsx';
import { useAdopt } from './part.tsx';

/** `icon` is SVG path data or trusted markup as text, or an element such as an icon component. */
export type ToggleItem = Item<ReactNode>;

type Native<Tag extends 'button' | 'div', P> = Omit<ComponentPropsWithRef<Tag>, keyof P | 'type' | 'value' | 'defaultValue'> & { [data: `data-${string}`]: unknown };

export const Toggle = /* @__PURE__ */ takesRef(function Toggle({ pressed, defaultPressed, onChange, variant, size, label, className, ref, children, ...rest }: ToggleProps & Native<'button', ToggleProps>) {
  return (
    <ToggleRoot
      {...(rest as object)}
      {...toggleAttrs({ ...(variant && { variant }), ...(size && { size }), ...(label !== undefined && { label }) })}
      {...({ pressed, defaultPressed } as object)}
      className={className ? `${TOGGLE_CLASS} ${className}` : TOGGLE_CLASS}
      onPressedChange={(next) => onChange?.(next)}
      ref={useAdopt(TOGGLE_STYLE, ref as never)}
    >
      {children}
    </ToggleRoot>
  );
});

export const ToggleGroup = /* @__PURE__ */ takesRef(function ToggleGroup({ items, label, value, defaultValue, onChange, multiple, emptiable, orientation, gap, variant, size, iconOnly, className, ref, ...rest }: ToggleGroupProps<ReactNode> & Omit<Native<'div', ToggleGroupProps>, 'children'>) {
  const look = { label, ...(variant && { variant }), ...(size && { size }), ...(gap && { gap }), iconOnly: iconOnly === true };
  const cls = toggleGroupClass(look);
  return (
    <ToggleGroupRoot
      {...(rest as object)}
      {...toggleGroupAttrs(look)}
      {...({ value, defaultValue } as object)}
      multiple={multiple === true}
      deselectable={emptiable !== false}
      orientation={orientation ?? 'horizontal'}
      className={className ? `${cls} ${className}` : cls}
      onValueChange={(next: string[]) => onChange?.(next)}
      ref={useAdopt(TOGGLE_STYLE, ref as never, true)}
    >
      {items.map((item) => (
        <ToggleRoot key={item.value} value={item.value} disabled={item.disabled ?? false} className={toggleItemClass(look)} {...toggleItemAttrs(look, item)}>
          {variant === 'segmented' && <span className="fs-seg-check" ref={mountCheck} />}
          <ItemIcon icon={item.icon} />
          {!(iconOnly && item.icon !== undefined) && item.label}
        </ToggleRoot>
      ))}
    </ToggleGroupRoot>
  );
});
