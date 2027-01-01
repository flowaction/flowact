'use client';

import type { ToolbarButtonProps, ToolbarGroupProps, ToolbarProps } from '@flowact/ui';
import { TOOLBAR_CLASS as CLASS, TOOLBAR_STYLE, toolbarAttrs, toolLinkAttrs, toolLook } from '@flowact/ui/internal';
import { Toolbar as Root, ToolbarButton as Item, ToolbarGroup as Group, ToolbarInput as Field, ToolbarLink as Anchor, ToolbarSeparator as Line } from '@ui-sdk/react/toolbar';
import { type ComponentPropsWithRef, createElement, type ElementType } from 'react';
import { Button } from './button.tsx';
import { classes } from './dialog.tsx';
import { useAdopt } from './part.tsx';

type Native<Tag extends 'div' | 'button' | 'a' | 'input', P> = Omit<ComponentPropsWithRef<Tag>, keyof P> & { [data: `data-${string}`]: unknown };

/** Buttons, toggles, menus and fields with one tab stop. `Toggle` and `ToggleGroup` join by themselves. */
export function Toolbar({ label, variant, orientation, loop, disabled, className, ref, ...rest }: ToolbarProps & Native<'div', ToolbarProps>) {
  return <Root {...(rest as object)} {...toolbarAttrs({ label, ...(variant && { variant }) })} {...({ orientation, loop, disabled } as object)} className={classes(CLASS.root, className)} ref={useAdopt(TOOLBAR_STYLE, ref as never)} />;
}

/** A Button of the toolbar, and the `trigger` of a menu or a popover in it. */
export function ToolbarButton({ disabled, variant, size, tone, loading, label, onPress, children, ...rest }: ToolbarButtonProps & { onPress?: () => void } & Native<'button', ToolbarButtonProps>) {
  const look = toolLook({ ...(variant && { variant }), ...(size && { size }), ...(tone && { tone }), ...(loading && { loading }), ...(label !== undefined && { label }), ...(onPress && { onPress }) });
  return (
    <Item {...(rest as object)} {...(disabled && { disabled })} render={<Button {...look}>{children}</Button>}>
      {children}
    </Item>
  );
}

export function ToolbarLink({ variant, size, as, className, children, ...rest }: Pick<ToolbarButtonProps, 'variant' | 'size'> & { as?: ElementType } & Native<'a', object>) {
  return (
    <Anchor {...(rest as object)} {...toolLinkAttrs({ ...(variant && { variant }), ...(size && { size }) })} className={classes(CLASS.link, className)} {...(as && { render: createElement(as) })}>
      {children}
    </Anchor>
  );
}

/** A text field. The arrow keys leave it only from its ends. */
export const ToolbarInput = ({ label, className, ...rest }: { label: string } & Native<'input', { label: string }>) => <Field {...(rest as object)} aria-label={label} className={classes(CLASS.input, className)} />;

export const ToolbarGroup = ({ label, className, ...rest }: ToolbarGroupProps & Native<'div', ToolbarGroupProps>) => <Group {...(rest as object)} aria-label={label} className={classes(CLASS.group, className)} />;

export const ToolbarSeparator = ({ className, ...rest }: Native<'div', object>) => <Line {...(rest as object)} className={classes(CLASS.separator, className)} />;
