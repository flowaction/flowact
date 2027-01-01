'use client';

import { useMessages } from '@flowact/react/language';
import type { ButtonProps, SidebarAction, SidebarEntry as Entry, SidebarGroup as Group, SidebarItem as Item, SidebarProps, SidebarState } from '@flowact/ui';
import { entryKey, flyoutEntries, isCurrent, isExpanded, mountMore, mountNext, mountSidebar, mountSvg, pressSidebarItem, railAttrs, shellAttrs, SIDEBAR_CLASS as CLASS, SIDEBAR_ICON, SIDEBAR_MESSAGES, SIDEBAR_WIDTH, sidebarName, sidebarRowAttrs, sidebarState, SKELETON_ROWS, type SidebarHost } from '@flowact/ui/internal';
import { matchesShortcut } from '@ui-sdk/core';
import { type ComponentPropsWithRef, createContext, type CSSProperties, type ElementType, type ReactNode, useContext, useEffect, useId, useRef, useState } from 'react';
import { Button, IconButton } from './button.tsx';
import { createElement, takesRef } from './compat.ts';
import { classes, Sheet } from './dialog.tsx';
import { ItemIcon } from './item-icon.tsx';
import { DropdownMenu } from './menu.tsx';
import { Skeleton } from './parts.tsx';
import { Tooltip } from './popover.tsx';

/** `icon` is SVG path data or trusted markup as text, or an element such as an icon component. */
export type SidebarItem = Item<ReactNode>;
export type SidebarGroup = Group<ReactNode>;
export type SidebarEntry = Entry<ReactNode>;

type Slot = ReactNode | ((state: SidebarState) => ReactNode);
interface Slots {
  /** Above the rows, and staying there. A function hears whether there is room for more than an icon. */
  header?: Slot;
  /** Below them. */
  footer?: Slot;
  /** After the last row, scrolling with them. */
  extra?: Slot;
  /** A router's link, for every row with an `href`. */
  linkAs?: ElementType;
  /** What stands beside the sidebar. */
  children?: ReactNode;
}
type Native = Omit<ComponentPropsWithRef<'div'>, keyof SidebarProps | 'children'> & { [data: `data-${string}`]: unknown };

interface Around extends SidebarState {
  side: 'start' | 'end';
  toggle: () => void;
  controls: string;
  label: string;
  outer: Around | undefined;
}
const AroundContext = createContext<Around | undefined>(undefined);

const Action = ({ action }: { action: SidebarAction }) => {
  const press = action.onPress && { onPress: action.onPress };
  const button = (
    <IconButton label={action.label} variant="ghost" size="xs" {...press}>
      <span className="fs-icon fs-icon-slot" ref={action.icon === undefined ? mountMore : mountSvg(action.icon)} />
    </IconButton>
  );
  return <span className={action.quiet ? CLASS.quiet : CLASS.action}>{action.items ? <DropdownMenu items={action.items} trigger={button} /> : button}</span>;
};

export const Sidebar = /* @__PURE__ */ takesRef(function Sidebar({
  items,
  label,
  value,
  onNavigate,
  side = 'start',
  variant,
  collapse,
  open,
  defaultOpen,
  onOpenChange,
  expanded,
  defaultExpanded,
  onExpandedChange,
  resizable,
  width,
  defaultWidth,
  onWidthChange,
  minWidth,
  maxWidth,
  sheetBelow,
  shortcut,
  loading,
  messages: said,
  header,
  footer,
  extra,
  linkAs,
  className,
  style,
  children,
  ...rest
}: SidebarProps<ReactNode> & Slots & Native) {
  const messages = useMessages('sidebar', said);
  const words = { ...SIDEBAR_MESSAGES, ...messages };
  const id = useId();
  const [ownOpen, setOwnOpen] = useState(defaultOpen !== false);
  const [ownExpanded, setOwnExpanded] = useState(defaultExpanded);
  const [ownWidth, setOwnWidth] = useState(defaultWidth ?? SIDEBAR_WIDTH);
  const [narrow, setNarrow] = useState(false);
  const [sheet, setSheet] = useState(false);
  const isOpen = open ?? ownOpen;
  const chosen = expanded ?? ownExpanded;
  const size = { width: width ?? ownWidth, minWidth, maxWidth };

  const change = (next: boolean) => {
    if (open === undefined) setOwnOpen(next);
    onOpenChange?.(next);
  };
  const toggle = () => (narrow ? setSheet(!sheet) : collapse === 'none' ? undefined : change(!isOpen));
  const fold = (key: string, next: boolean) => {
    const all = { ...chosen, [key]: next };
    if (expanded === undefined) setOwnExpanded(all);
    onExpandedChange?.(all);
  };
  const go = (item: Item<unknown>, event: Event) => {
    if (pressSidebarItem(item, event, onNavigate)) setSheet(false);
  };

  const host: SidebarHost = {
    read: () => ({ ...size, side, collapse, open: isOpen, shortcut, sheetBelow }),
    narrow: (next) => (setNarrow(next), next || setSheet(false)),
    toggle,
    open: change,
    resize: (next) => {
      if (width === undefined) setOwnWidth(next);
      onWidthChange?.(next);
    },
  };
  const now = useRef(host);
  now.current = host;
  const shell = useRef<HTMLDivElement>(null);
  useEffect(
    () => mountSidebar(shell.current!, { read: () => now.current.read(), narrow: (next) => now.current.narrow(next), toggle: () => now.current.toggle(), open: (next) => now.current.open(next), resize: (next) => now.current.resize(next) }, matchesShortcut),
    [sheetBelow],
  );

  const outer = useContext(AroundContext);
  const around: Around = { side, narrow, open: narrow ? sheet : isOpen, toggle, controls: id, label: words.toggle, outer };
  const icons = !narrow && sidebarState({ open: isOpen, collapse }) === 'icon';
  const slot = (content: Slot) => (typeof content === 'function' ? content({ open: !icons, narrow }) : content);

  const row = (item: SidebarItem) => {
    const attrs = sidebarRowAttrs(item, isCurrent(item, value, icons));
    const folds = item.items !== undefined && !icons;
    const shows = folds && isExpanded(item, value, chosen);
    const linked = item.href !== undefined;
    const press = (event: { nativeEvent: Event; preventDefault: () => void }) => {
      if (item.disabled) return event.preventDefault();
      if (folds && !linked) fold(item.value, !shows);
      go(item, event.nativeEvent);
    };
    const chevron = <span className={CLASS.chevron} ref={mountNext} />;
    const inside = (
      <>
        {item.icon !== undefined ? <ItemIcon icon={item.icon} /> : icons && <span className={CLASS.letter} aria-hidden="true">{item.label.slice(0, 1)}</span>}
        {!icons && <span className={CLASS.text}>{item.label}</span>}
        {item.badge !== undefined && <span className={CLASS.badge}>{item.badge}</span>}
        {folds && !linked && chevron}
      </>
    );
    // Beside icons alone the rows below stand in a menu, so the row that has them is its button.
    if (icons && item.items && !item.disabled) return <Flyout item={item} current={isCurrent(item, value, true)} side={side} go={go} linkAs={linkAs} inside={inside} />;
    const own = { ...attrs, className: CLASS.row, onClick: press, ...(folds && !linked && { 'aria-expanded': shows }), ...(folds && !linked && shows && { 'aria-controls': `${id}-${item.value}` }) };
    const element = createElement(linked && !item.disabled ? (linkAs ?? 'a') : linked ? 'a' : 'button', own as object, inside);
    return (
      <>
        <div className="fs-side-line">
          {icons ? <Tooltip text={sidebarName(item)} purpose="name" side={side === 'end' ? 'start' : 'end'} delay={0} trigger={element} /> : element}
          {folds && linked && (
            <IconButton label={words.expand(item.label)} variant="ghost" size="xs" className={CLASS.fold} aria-expanded={shows} onPress={() => fold(item.value, !shows)}>
              {chevron}
            </IconButton>
          )}
          {!icons && item.action && <Action action={item.action} />}
        </div>
        {shows && list(item.items!, `${id}-${item.value}`)}
      </>
    );
  };
  const list = (rows: readonly SidebarItem[], listId?: string) => (
    <ul className={CLASS.list} id={listId}>
      {rows.map((item) => (
        <li key={item.value} className={CLASS.item}>
          {row(item)}
        </li>
      ))}
    </ul>
  );
  const group = (entry: SidebarGroup) => {
    const key = entry.value ?? entry.label;
    const shows = icons || isExpanded(entry, value, chosen);
    const name = `${id}-${key}-label`;
    return (
      <div className={CLASS.group} role="group" {...(icons ? { 'aria-label': entry.label } : { 'aria-labelledby': name })}>
        {!icons && (
          <div className={CLASS.groupHead}>
            {entry.collapsible ? (
              <button type="button" className={CLASS.groupLabel} id={name} aria-expanded={shows} onClick={() => fold(key, !shows)}>
                {entry.label}
                <span className={CLASS.chevron} ref={mountNext} />
              </button>
            ) : (
              <div className={CLASS.groupLabel} id={name}>
                {entry.label}
              </div>
            )}
            {entry.action && <Action action={entry.action} />}
          </div>
        )}
        {shows && list(entry.items)}
      </div>
    );
  };
  // Rows that follow each other outside a group are one list.
  const entries: ReactNode[] = [];
  items.forEach((entry, index) => {
    if (entry.type === 'separator') entries.push(<div key={entryKey(entry, index)} className={CLASS.separator} />);
    else if (entry.type === 'group') entries.push(<div key={entryKey(entry, index)}>{group(entry)}</div>);
    else if (index === 0 || isRowless(items[index - 1]!)) {
      const end = items.findIndex((one, at) => at > index && isRowless(one));
      entries.push(<div key={entry.value}>{list(items.slice(index, end < 0 ? undefined : end) as SidebarItem[])}</div>);
    }
  });

  const contents = (
    <>
      <div className={CLASS.head}>{slot(header)}</div>
      <div className={CLASS.body}>
        {loading ? (
          <div className={CLASS.loading} role="status" aria-label={words.loading}>
            {SKELETON_ROWS.map((one) => (
              <div key={one}>
                <Skeleton style={{ width: icons ? '100%' : `${one}%` }} />
              </div>
            ))}
          </div>
        ) : (
          entries
        )}
        {slot(extra)}
      </div>
      <div className={CLASS.foot}>{slot(footer)}</div>
    </>
  );

  return (
    <div {...rest} {...shellAttrs({ side, variant, collapse, sheetBelow, open: isOpen, narrow })} className={classes(CLASS.shell, className)} style={{ ...style, '--fs-side-width': `${size.width}px` } as CSSProperties} ref={shell}>
      <AroundContext value={around}>
        {!narrow && (
          <nav className={CLASS.side} id={id} aria-label={label}>
            {contents}
            {resizable && <div className={CLASS.rail} tabIndex={0} {...railAttrs({ ...size, messages, controls: id })} />}
          </nav>
        )}
        <div className={CLASS.main}>{children}</div>
        {narrow && (
          <Sheet open={sheet} onOpenChange={setSheet} title={label} hideTitle side={side} size="sm" messages={{ close: words.close }}>
            <nav className={CLASS.side} id={id} aria-label={label}>
              {contents}
            </nav>
          </Sheet>
        )}
      </AroundContext>
    </div>
  );
});
const isRowless = (entry: SidebarEntry): boolean => entry.type === 'separator' || entry.type === 'group';

function Flyout({ item, current, side, go, linkAs, inside }: { item: SidebarItem; current: boolean; side: 'start' | 'end'; go: (item: Item<unknown>, event: Event) => void; linkAs: ElementType | undefined; inside: ReactNode }) {
  const [open, setOpen] = useState(false);
  const away = side === 'end' ? 'start' : 'end';
  const button = (
    <button type="button" className={CLASS.row} {...(current && { 'aria-current': 'page' as const })}>
      {inside}
    </button>
  );
  return (
    <div className="fs-side-line">
      <DropdownMenu
        open={open}
        onOpenChange={setOpen}
        side={away}
        items={flyoutEntries(item, (one, event) => (go(one, event), setOpen(false)))}
        {...(linkAs && { linkAs })}
        trigger={<Tooltip text={sidebarName(item)} purpose="name" side={away} delay={0} trigger={button} />}
      />
    </div>
  );
}

/** Opens and closes the Sidebar it stands in, from anywhere in its content. With one inside another, `side` says which. */
export const SidebarTrigger = /* @__PURE__ */ takesRef(function SidebarTrigger({ side, label, onPress, children, ...rest }: Omit<ButtonProps, 'type'> & { side?: 'start' | 'end'; label?: string; onPress?: () => void } & Omit<ComponentPropsWithRef<'button'>, 'onClick' | 'type'>) {
  let around = useContext(AroundContext);
  while (side && around && around.side !== side) around = around.outer;
  if (!around) return null;
  const { toggle, open, controls } = around;
  return (
    <Button variant="ghost" {...rest} label={label ?? around.label} aria-expanded={open} aria-controls={controls} onPress={() => (toggle(), onPress?.())}>
      {children ?? <span className="fs-icon fs-icon-slot" ref={mountSvg(SIDEBAR_ICON)} />}
    </Button>
  );
});

/** Whether the Sidebar around this shows whole, and whether it opens over the page. */
export const useSidebar = (): SidebarState & { toggle: () => void } => useContext(AroundContext) ?? { open: true, narrow: false, toggle: () => {} };
