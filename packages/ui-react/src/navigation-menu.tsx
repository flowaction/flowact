'use client';

import { useMessages } from '@flowact/react/language';
import { mountChevron, type NavigationLink as Link, type NavigationMenuItem as Item, type NavigationMenuProps } from '@flowact/ui';
import { adoptWith, hasPanel, holdsPage, navigate, NAVIGATION_CLASS as CLASS, NAVIGATION_MESSAGES, NAVIGATION_STYLE, navigationKey, navigationTop as look, watchNarrow, safeHref } from '@flowact/ui/internal';
import {
  NavigationMenu as Root,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem as Entry,
  NavigationMenuLink as Anchor,
  NavigationMenuList,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from '@ui-sdk/react/navigation-menu';
import { type ComponentPropsWithRef, createContext, type ElementType, type ReactNode, useContext, useEffect, useState } from 'react';
import { createElement, takesRef } from './compat.ts';
import { classes } from './dialog.tsx';
import { ItemIcon } from './item-icon.tsx';
import { useAdopt } from './part.tsx';

/** `icon` is SVG path data or trusted markup as text, or an element such as an icon component. */
export type NavigationLink = Link<ReactNode>;
export type NavigationMenuItem = Item<ReactNode>;

const Around = createContext<{ value?: string | null | undefined; onNavigate?: NavigationMenuProps['onNavigate'] | undefined; linkAs?: ElementType | undefined }>({});
const adopt = adoptWith(...NAVIGATION_STYLE);

type LinkProps = { href: string; value?: string; label?: string; description?: string; icon?: ReactNode; /** A router's link. */ as?: ElementType } & Omit<ComponentPropsWithRef<'a'>, 'href' | 'value'> & { [data: `data-${string}`]: unknown };

/** A link of a panel the app draws. Following it closes the panel. Its children stand in for `label` and `description`. */
export const NavigationMenuLink = /* @__PURE__ */ takesRef(function NavigationMenuLink({ value, label, description, icon, as, className, onClick, children, ...rest }: LinkProps) {
  const around = useContext(Around);
  const key = value ?? rest.href;
  const element = as ?? around.linkAs;
  return (
    <Anchor
      {...(rest as object)}
      href={safeHref(rest.href)}
      current={key === around.value}
      className={className ?? CLASS.link}
      onClick={(event) => {
        onClick?.(event as never);
        if (!event.defaultPrevented) navigate(event.nativeEvent, key, around.onNavigate);
      }}
      {...(element && { render: createElement(element) })}
    >
      <ItemIcon icon={icon} />
      {children ?? (
        <span className={CLASS.text}>
          {label}
          {description !== undefined && <span className={CLASS.description}>{description}</span>}
        </span>
      )}
    </Anchor>
  );
});

interface Slots {
  /** What the panel of an item with `panel` shows. */
  renderPanel?: (item: NavigationMenuItem) => ReactNode;
  /** A router's link, for every address. */
  linkAs?: ElementType;
}

export const NavigationMenu = /* @__PURE__ */ takesRef(function NavigationMenu({
  items,
  label,
  value,
  onNavigate,
  orientation,
  collapseBelow,
  openOnHover,
  delay,
  closeDelay,
  align,
  indicator,
  messages: said,
  renderPanel,
  linkAs,
  className,
  ref,
  ...rest
}: NavigationMenuProps<ReactNode> & Slots & Omit<ComponentPropsWithRef<'nav'>, keyof NavigationMenuProps | 'children'> & { [data: `data-${string}`]: unknown }) {
  const messages = useMessages('navigationMenu', said);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => watchNarrow(collapseBelow ?? 640, setNarrow), [collapseBelow]);
  const more = messages?.more ?? NAVIGATION_MESSAGES.more;
  const chevron = <span className={CLASS.chevron} ref={mountChevron} />;

  const links = (item: NavigationMenuItem) => (
    <div className={CLASS.body}>
      {item.links && (
        <ul className={CLASS.links} data-columns={item.columns}>
          {item.links.map((link) => (
            <li key={navigationKey(link)}>
              <NavigationMenuLink {...(link as NavigationLink)} />
            </li>
          ))}
        </ul>
      )}
      {item.panel && renderPanel?.(item)}
    </div>
  );
  const top = (item: NavigationMenuItem) => (
    <NavigationMenuLink {...(look as object)} href={item.href ?? ''} value={navigationKey(item)} icon={item.icon} {...(item.target && { target: item.target })} className={CLASS.trigger}>
      {item.label}
    </NavigationMenuLink>
  );
  const entry = (item: NavigationMenuItem) => {
    if (!hasPanel(item))
      return item.href !== undefined && !item.disabled ? (
        top(item)
      ) : (
        <button type="button" {...look} className={CLASS.trigger} disabled>
          <ItemIcon icon={item.icon} />
          {item.label}
        </button>
      );
    const linked = item.href !== undefined;
    const name = { ...holdsPage(item, value), ...(linked && { 'aria-label': more(item.label), 'data-icon': '' }) };
    const inside = (
      <>
        {!linked && <ItemIcon icon={item.icon} />}
        {!linked && item.label}
        {chevron}
      </>
    );
    if (narrow)
      return (
        <>
          {linked && top(item)}
          <details className={CLASS.fold}>
            <summary {...look} {...name} className={CLASS.trigger}>
              {inside}
            </summary>
            {links(item)}
          </details>
        </>
      );
    return (
      <>
        {linked && top(item)}
        <NavigationMenuTrigger {...look} {...name} className={CLASS.trigger}>
          {inside}
        </NavigationMenuTrigger>
        <NavigationMenuContent className={CLASS.content}>{links(item)}</NavigationMenuContent>
      </>
    );
  };

  return (
    <Around value={{ value, onNavigate, linkAs }}>
      <Root
        {...(rest as object)}
        {...({ openOnHover, delay, closeDelay } as object)}
        orientation={narrow ? 'vertical' : (orientation ?? 'horizontal')}
        aria-label={label}
        className={classes(narrow ? `${CLASS.root} is-narrow` : CLASS.root, className)}
        ref={useAdopt(NAVIGATION_STYLE, ref as never)}
      >
        <NavigationMenuList className={CLASS.list}>
          {items.map((item) => (
            <Entry key={navigationKey(item)} value={navigationKey(item)} className={CLASS.item}>
              {entry(item)}
            </Entry>
          ))}
        </NavigationMenuList>
        {indicator && !narrow && <NavigationMenuIndicator className={CLASS.indicator} />}
        {!narrow && <NavigationMenuViewport className={CLASS.viewport} sideOffset={8} {...(align && { align })} ref={adopt} />}
      </Root>
    </Around>
  );
});
