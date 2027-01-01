'use client';

import type { TabItem as Item, TabNavItem as NavItem, TabNavProps, TabsProps } from '@flowact/ui';
import { mountTabNav, pressTabLink, TABS_STYLE, tabLinkAttrs, tabsAttrs, tabsClass } from '@flowact/ui/internal';
import { Tabs as TabsRoot, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import { type ComponentPropsWithRef, createContext, type ReactNode, type Ref, useCallback, useContext } from 'react';
import { takesRef } from './compat.ts';
import { ItemIcon } from './item-icon.tsx';
import { useAdopt } from './part.tsx';

/** `icon` is SVG path data or trusted markup as text, or an element such as an icon component. */
export type TabItem = Item<ReactNode>;
export type TabNavItem = NavItem<ReactNode>;

type Native<Tag extends 'div' | 'nav', P> = Omit<ComponentPropsWithRef<Tag>, keyof P | 'defaultValue'> & { [data: `data-${string}`]: unknown };

/** What a ref returns runs when the element leaves. */
const useMount = (ref: Ref<HTMLElement> | undefined) =>
  useCallback(
    (nav: HTMLElement) => {
      const stop = mountTabNav(nav);
      const off = typeof ref === 'function' ? ref(nav) : undefined;
      if (ref && typeof ref === 'object') ref.current = nav;
      return () => {
        stop();
        if (typeof off === 'function') off();
        else if (typeof ref === 'function') ref(null);
        else if (ref) ref.current = null;
      };
    },
    [ref],
  );

const Kept = createContext(false);

const content = (item: TabItem) => (
  <>
    <ItemIcon icon={item.icon} />
    {item.label}
    {item.count !== undefined && <span className="fs-tab-count">{item.count}</span>}
  </>
);

/** The row of tabs from `items`, and a `TabPanel` for each as its children. */
export const Tabs = /* @__PURE__ */ takesRef(function Tabs({ items, label, value, defaultValue, onChange, orientation, activation, keepMounted, loop, variant, size, className, ref, children, ...rest }: TabsProps<ReactNode> & Native<'div', TabsProps>) {
  const cls = tabsClass(orientation);
  return (
    <Kept value={keepMounted === true}>
      <TabsRoot
        {...(rest as object)}
        {...({ value, defaultValue } as object)}
        orientation={orientation ?? 'horizontal'}
        activation={activation ?? 'automatic'}
        loop={loop !== false}
        className={className ? `${cls} ${className}` : cls}
        onValueChange={(next: string | null) => next !== null && onChange?.(next)}
        ref={useAdopt(TABS_STYLE, ref as never)}
      >
        <TabsList className="fs-tabs" {...tabsAttrs({ label, ...(variant && { variant }), ...(size && { size }) })}>
          {items.map((item) => (
            <TabsTab key={item.value} value={item.value} disabled={item.disabled ?? false} className="fs-tab">
              {content(item)}
            </TabsTab>
          ))}
        </TabsList>
        {children}
      </TabsRoot>
    </Kept>
  );
});

export const TabPanel = /* @__PURE__ */ takesRef(function TabPanel({ value, className, ...rest }: { value: string } & Native<'div', { value: string }>) {
  return <TabsPanel {...(rest as object)} value={value} keepMounted={useContext(Kept)} className={className ? `fs-tab-panel ${className}` : 'fs-tab-panel'} />;
});

export const TabNav = /* @__PURE__ */ takesRef(function TabNav({ items, label, value, onNavigate, variant, size, className, ref, ...rest }: TabNavProps<ReactNode> & Omit<Native<'nav', TabNavProps>, 'children'>) {
  return (
    <nav {...rest} {...tabsAttrs({ label, ...(variant && { variant }), ...(size && { size }) })} className={className ? `fs-tabs ${className}` : 'fs-tabs'} ref={useMount(ref)}>
      {items.map((item) => (
        <a key={item.value} className="fs-tab" {...tabLinkAttrs(item, value)} onClick={(event) => pressTabLink(event.nativeEvent, item, onNavigate)}>
          {content(item)}
        </a>
      ))}
    </nav>
  );
});
