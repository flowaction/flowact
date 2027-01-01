'use client';

import { useMessages } from '@flowact/react/language';
import { buttonAttrs, type CommandDialogProps, type CommandEntry, type CommandItem as Item, type CommandProps } from '@flowact/ui';
import { COMMAND_CLASS as CLASS, COMMAND_MESSAGES, commandRows, commandStatus, listenShortcut, MENU_CLASS, mountCommand, mountNext, mountPrevious, mountSearch, mountSvg, runCommand, safeHref } from '@flowact/ui/internal';
import { matchesShortcut } from '@ui-sdk/core';
import {
  Command as Root,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemText,
  CommandList,
  CommandSeparator,
  CommandShortcut,
  CommandStatus,
  createCommandController,
} from '@ui-sdk/react/command';
import { type ComponentPropsWithRef, type ElementType, type ReactElement, type ReactNode, useEffect, useRef, useState } from 'react';
import { createElement, takesRef } from './compat.ts';
import { classes, Dialog } from './dialog.tsx';

interface Slots {
  /** A line under the list. */
  footer?: ReactNode;
  /** Draws the label of a row in the app's own way. `label` stays what a search finds. */
  renderItem?: (item: Item) => ReactNode;
  /** A router's link, for the rows with an `href`. */
  linkAs?: ElementType;
}
type Native = Omit<ComponentPropsWithRef<'div'>, keyof CommandProps | 'children'> & { [data: `data-${string}`]: unknown };

const Rows = ({ items, ...slots }: { items: readonly CommandEntry[] } & Slots) =>
  items.map((entry, index) =>
    entry.type === 'separator' ? (
      <CommandSeparator key={index} className={MENU_CLASS.separator} />
    ) : entry.type === 'group' ? (
      <CommandGroup key={index} className={MENU_CLASS.group}>
        <CommandGroupLabel className={MENU_CLASS.groupLabel}>{entry.label}</CommandGroupLabel>
        <Rows items={entry.items} {...slots} />
      </CommandGroup>
    ) : (
      <Row key={entry.value} item={entry} {...slots} />
    ),
  );

function Row({ item, renderItem, linkAs }: { item: Item } & Slots) {
  const props = { value: item.value, label: item.label, disabled: item.disabled, shortcut: item.shortcut, keywords: item.keywords && [...item.keywords] };
  return (
    <CommandItem {...(props as object)} className={CLASS.item} {...(item.href !== undefined && !item.disabled && { render: createElement(linkAs ?? 'a', { href: safeHref(item.href), target: item.target }) })}>
      {item.icon !== undefined && <span className={MENU_CLASS.icon} ref={mountSvg(item.icon)} />}
      <span className={MENU_CLASS.label}>
        {renderItem ? renderItem(item) : <CommandItemText />}
        {item.description !== undefined && <span className="fs-item-desc">{item.description}</span>}
      </span>
      {item.shortcut !== undefined && <CommandShortcut className={MENU_CLASS.shortcut} aria-hidden="true" />}
      {item.items && <span className={MENU_CLASS.end} ref={mountNext} />}
    </CommandItem>
  );
}

/** A search field over a list of actions and pages that stays open. In a window of its own it is `CommandDialog`. */
export const Command = /* @__PURE__ */ takesRef(function Command({ items, emptyItems, label, onSelect, query, defaultQuery, onQueryChange, pages, defaultPages, onPagesChange, filter, status, onLoadMore, loop, messages: said, footer, className, ...rest }: CommandProps & Slots & Native) {
  const messages = useMessages('command', said);
  const { renderItem, linkAs, ...native } = rest;
  const [controller] = useState(createCommandController);
  const words = { ...COMMAND_MESSAGES, ...messages };
  const root = { items, emptyItems, query, defaultQuery, pages, defaultPages, filter, status, onLoadMore, loop: loop !== false, controller };
  const back = (
    <button {...buttonAttrs({ variant: 'ghost', size: 'xs', label: words.back })} type="button" className="fs-btn" onClick={() => (controller.pop(), controller.focus())}>
      <span className="fs-icon fs-icon-slot" ref={mountPrevious} />
    </button>
  );
  return (
    <Root
      {...(native as object)}
      {...(root as object)}
      className={classes(CLASS.root, className)}
      onQueryChange={(next) => onQueryChange?.(next)}
      onPagesChange={(next) => onPagesChange?.(next)}
      onAction={(value) => runCommand({ items, ...(emptyItems && { emptyItems }) }, value, onSelect)}
    >
      {(state) => (
        <>
          <div className={CLASS.head} ref={mountCommand}>
            {state.page === null ? <span className="fs-icon fs-icon-slot" ref={mountSearch} /> : back}
            <CommandInput className={CLASS.input} aria-label={label} placeholder={words.placeholder} />
          </div>
          <CommandStatus className={CLASS.status}>
            {status === 'loading' && <span className="fs-spinner" data-size="sm" aria-hidden="true" />}
            {commandStatus(status, messages)}
          </CommandStatus>
          {status !== 'error' && status !== 'loading' && <CommandEmpty className={CLASS.status}>{words.empty}</CommandEmpty>}
          <CommandList className={CLASS.list}>{(list) => <Rows items={commandRows(list.items)} {...(renderItem && { renderItem })} {...(linkAs && { linkAs })} />}</CommandList>
          <div className={CLASS.foot}>{footer}</div>
        </>
      )}
    </Root>
  );
});

/** A Command in a window, from a shortcut or a button. */
export const CommandDialog = /* @__PURE__ */ takesRef(function CommandDialog({ trigger, shortcut, closeOnSelect, open, defaultOpen, onOpenChange, onSelect, ...rest }: CommandDialogProps & Slots & Native & { trigger?: ReactElement }) {
  const [own, setOwn] = useState(defaultOpen === true);
  const shows = open ?? own;
  const change = (next: boolean) => {
    if (open === undefined) setOwn(next);
    onOpenChange?.(next);
  };
  const now = useRef({ shortcut, toggle: () => {} });
  useEffect(() => {
    now.current = { shortcut, toggle: () => change(!shows) };
  });
  useEffect(() => listenShortcut(() => now.current.shortcut ?? 'mod+k', matchesShortcut, () => now.current.toggle()), []);
  const run = (value: string, item: Item, own?: unknown) => {
    const result = onSelect?.(value, item);
    if (closeOnSelect !== false) void Promise.all([own, result]).then(() => change(false), () => {});
    return result;
  };
  return (
    <Dialog open={shows} onOpenChange={change} title={rest.label} hideTitle closeButton={false} initialFocus="[role=combobox]" {...(trigger && { trigger })}>
      <Command {...rest} onSelect={run} />
    </Dialog>
  );
});
