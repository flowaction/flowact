'use client';

import { mountChevron, type AccordionItemProps, type AccordionProps, type CollapsibleProps } from '@flowact/ui';
import { ACCORDION_CSS, accordionClass, mountMinus, mountPlus, triggerIcons } from '@flowact/ui/internal';
import { Accordion as AccordionRoot, AccordionHeader, AccordionItem as ItemRoot, AccordionPanel, AccordionTrigger } from '@ui-sdk/react/accordion';
import { Collapsible as CollapsibleRoot, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { type ComponentPropsWithRef, createContext, useContext } from 'react';
import { createElement, takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native<P> = Omit<ComponentPropsWithRef<'div'>, keyof P | 'defaultValue'> & { [data: `data-${string}`]: unknown };
type Marks = Pick<AccordionProps, 'icon' | 'iconPosition'>;

const CSS = [ACCORDION_CSS];
const MOUNT = { chevron: mountChevron, plus: mountPlus, minus: mountMinus };
const Look = createContext<Marks & { level: number }>({ level: 3 });

const inside = (label: string, look: Marks) => (
  <>
    <span className="fs-acc-title">{label}</span>
    {triggerIcons(look.icon, look.iconPosition).map((one) => (
      <span key={one.name} className={one.class} ref={MOUNT[one.name]} />
    ))}
  </>
);

export const Accordion = /* @__PURE__ */ takesRef(function Accordion({ value, defaultValue, onChange, multiple, collapsible, disabled, variant, headingLevel, icon, iconPosition, keepMounted, hiddenUntilFound, className, ref, children, ...rest }: AccordionProps & Native<AccordionProps>) {
  const cls = accordionClass(variant) + (disabled ? ' is-disabled' : '');
  return (
    <Look value={{ level: headingLevel ?? 3, ...(icon && { icon }), ...(iconPosition && { iconPosition }) }}>
      <AccordionRoot
        {...(rest as object)}
        {...({ value, defaultValue } as object)}
        multiple={multiple === true}
        collapsible={collapsible !== false}
        disabled={disabled === true}
        keepMounted={keepMounted === true}
        hiddenUntilFound={hiddenUntilFound === true}
        className={className ? `${cls} ${className}` : cls}
        onValueChange={(next: string[]) => onChange?.(next)}
        ref={useAdopt(CSS, ref as never)}
      >
        {children}
      </AccordionRoot>
    </Look>
  );
});

export const AccordionItem = /* @__PURE__ */ takesRef(function AccordionItem({ value, label, disabled, className, children, ...rest }: AccordionItemProps & Native<AccordionItemProps>) {
  const look = useContext(Look);
  const cls = disabled ? 'fs-acc-item is-disabled' : 'fs-acc-item';
  return (
    <ItemRoot {...(rest as object)} value={value} disabled={disabled === true} className={className ? `${cls} ${className}` : cls}>
      <AccordionHeader className="fs-acc-head" render={createElement(`h${look.level}`)}>
        <AccordionTrigger className="fs-acc-trigger">{inside(label, look)}</AccordionTrigger>
      </AccordionHeader>
      <AccordionPanel className="fs-acc-panel">
        <div className="fs-acc-body">{children}</div>
      </AccordionPanel>
    </ItemRoot>
  );
});

export const Collapsible = /* @__PURE__ */ takesRef(function Collapsible({ label, open, defaultOpen, onOpenChange, disabled, icon, iconPosition, keepMounted, hiddenUntilFound, className, ref, children, ...rest }: CollapsibleProps & Native<CollapsibleProps>) {
  const cls = disabled ? 'fs-collapsible is-disabled' : 'fs-collapsible';
  return (
    <CollapsibleRoot {...(rest as object)} {...({ open, defaultOpen } as object)} disabled={disabled === true} className={className ? `${cls} ${className}` : cls} onOpenChange={(next) => onOpenChange?.(next)} ref={useAdopt(CSS, ref as never)}>
      <CollapsibleTrigger className="fs-acc-trigger">{inside(label, { ...(icon && { icon }), ...(iconPosition && { iconPosition }) })}</CollapsibleTrigger>
      <CollapsiblePanel className="fs-acc-panel is-single" keepMounted={keepMounted === true} hiddenUntilFound={hiddenUntilFound === true}>
        <div className="fs-acc-body">{children}</div>
      </CollapsiblePanel>
    </CollapsibleRoot>
  );
});
