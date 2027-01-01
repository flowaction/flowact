'use client';

import { useMessages } from '@flowact/react/language';
import { ariaLabel, CLASS, type Item, mountCheck, mountChevron, mountSelect, SELECT_MESSAGES, type SelectManyProps, type SelectProps } from '@flowact/ui';
import { adoptWith, chosenIcon, controlAttrs, given, labelOf, listRows, mountSvg, mountClose, SELECT_CSS } from '@flowact/ui/internal';
import { Select as SelectRoot, SelectClear, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectItemIndicator, SelectSeparator, SelectTrigger, SelectValue } from '@ui-sdk/react/select';
import { type ComponentPropsWithRef, Fragment, useEffect, useRef } from 'react';
import { takesRef } from './compat.ts';

/** Attributes of the control. `className` and `style` go to the box around it. */
type Native = Omit<ComponentPropsWithRef<'button'>, keyof SelectManyProps | 'type' | 'children'>;

const adopt = adoptWith(SELECT_CSS);

function Option({ item }: { item: Item }) {
  return (
    <SelectItem className={CLASS.option} value={item.value} label={item.label} disabled={item.disabled ?? false}>
      {item.icon && <span className="fs-item-icon" ref={mountSvg(item.icon)} />}
      <span className={CLASS.optionLabel}>
        {item.label}
        {item.description && <span className="fs-item-desc">{item.description}</span>}
      </span>
      <span className={CLASS.optionEnd}>
        <SelectItemIndicator ref={mountCheck} />
      </span>
    </SelectItem>
  );
}

export const Select = /* @__PURE__ */ takesRef(function Select(props: SelectProps & Native) {
  const {
    items, aria, placeholder, size, disabled, readOnly, required, invalid, clearable, name, form, labelFor, open, defaultOpen, onOpenChange,
    multiple, value, defaultValue, onChange, autoComplete, alignItemWithTrigger, messages: said, maxLabels, className, style, ...rest
  } = props as SelectManyProps & Native;
  const messages = useMessages('select', said);
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    adopt(root.current);
    return mountSelect(root.current as HTMLElement);
  }, []);
  const words = { ...SELECT_MESSAGES, ...messages };
  return (
    <span className={className ? `${CLASS.selectRoot} ${className}` : CLASS.selectRoot} data-multiple={multiple ? '' : undefined} style={style} ref={root}>
      <SelectRoot
        {...(given({ items, multiple, value, defaultValue, onValueChange: onChange, itemToLabel: labelOf({ items, labelFor }), disabled, readOnly, required, name, form, autoComplete, open, defaultOpen }) as object)}
        onOpenChange={(next, details) => (next && readOnly ? details.cancel() : onOpenChange?.(next))}
        virtualFocus
        loop={false}
      >
        <SelectTrigger {...rest} {...controlAttrs({ aria, invalid, size })} className={CLASS.select}>
          <SelectValue className="fs-select-value" {...given({ maxLabels })} getMoreLabel={words.more}>
            {(state) => {
              const icon = chosenIcon(items, state.value);
              return (
                <>
                  {icon && <span className="fs-item-icon" ref={mountSvg(icon)} />}
                  <span className={state.placeholder ? 'fs-select-text is-placeholder' : 'fs-select-text'}>{state.placeholder ? (placeholder ?? words.placeholder) : state.label}</span>
                </>
              );
            }}
          </SelectValue>
          <span className={CLASS.chevron} ref={mountChevron} />
        </SelectTrigger>
        {clearable && <SelectClear className="fs-btn fs-select-clear" data-variant="ghost" data-size="xs" data-icon="" aria-label={words.clear} ref={mountClose} />}
        <SelectContent className={CLASS.list} sideOffset={4} align="start" alignItemWithTrigger={alignItemWithTrigger ?? false} aria-label={ariaLabel(aria) ?? rest['aria-label']}>
          {listRows(items).map((row) =>
            row.type === 'separator' ? (
              <SelectSeparator key={row.key} className="fs-sep" />
            ) : row.type === 'group' ? (
              <SelectGroup key={row.key} className="fs-item-group">
                <SelectGroupLabel className="fs-menu-label">{row.label}</SelectGroupLabel>
                {row.items.map((item) => (
                  <Option key={item.value} item={item} />
                ))}
              </SelectGroup>
            ) : (
              <Fragment key={row.key}>
                {row.items.map((item) => (
                  <Option key={item.value} item={item} />
                ))}
              </Fragment>
            ),
          )}
        </SelectContent>
      </SelectRoot>
    </span>
  );
});
