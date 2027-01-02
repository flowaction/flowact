'use client';

import { useMessages } from '@flowact/react/language';
import { ariaLabel, CLASS, type ComboboxManyProps, type ComboboxProps, type Item, type ListEntry, mountCheck, mountChevron } from '@flowact/ui';
import { adoptWith, boxAnchor, chosenIcon, COMBOBOX_CSS, COMBOBOX_MESSAGES, comboboxAnnouncement, comboboxClass, comboboxHighlight, comboboxStatus, controlAttrs, given, labelOf, listRows, mountCombobox, mountSvg, mountPlus, mountClose, searchReporter } from '@flowact/ui/internal';
import {
  Combobox as ComboboxRoot, ComboboxChip, ComboboxChipRemove, ComboboxChips, ComboboxClear, ComboboxContent, ComboboxCreate, ComboboxGroup, ComboboxGroupLabel, ComboboxInput, ComboboxItem,
  ComboboxItemIndicator, ComboboxItemText, ComboboxList, ComboboxSeparator, ComboboxStatus, ComboboxTrigger, ComboboxValue,
} from '@ui-sdk/react/combobox';
import { type ComponentPropsWithRef, Fragment, useEffect, useRef, useState } from 'react';
import { takesRef } from './compat.ts';

/** Attributes of the input. `className` and `style` go to the box around it. */
type Native = Omit<ComponentPropsWithRef<'input'>, keyof ComboboxManyProps | 'type' | 'children'>;

const adopt = adoptWith(...COMBOBOX_CSS);
const GHOST = { 'data-variant': 'ghost', 'data-size': 'xs', 'data-icon': '' };

function Option({ item }: { item: Item }) {
  return (
    <ComboboxItem className={CLASS.option} value={item.value} label={item.label} {...(item.keywords && { keywords: [...item.keywords] })} disabled={item.disabled ?? false}>
      {item.icon && <span className="fs-item-icon" ref={mountSvg(item.icon)} />}
      <span className={CLASS.optionLabel}>
        <ComboboxItemText>{item.label}</ComboboxItemText>
        {item.description && <span className="fs-item-desc">{item.description}</span>}
      </span>
      <span className={CLASS.optionEnd}>
        <ComboboxItemIndicator ref={mountCheck} />
      </span>
    </ComboboxItem>
  );
}

export const Combobox = /* @__PURE__ */ takesRef(function Combobox(props: ComboboxProps & Native) {
  const {
    items, aria, placeholder, size, disabled, readOnly, required, invalid, clearable, name, form, labelFor, open, defaultOpen, onOpenChange,
    multiple, value, defaultValue, onChange, query, onQueryChange, onSearch, filter, status, onLoadMore, onCreate, freeText, messages: said, maxSelected, keepQuery, className, style, ...rest
  } = props as ComboboxManyProps & Native;
  const messages = useMessages('combobox', said);
  const root = useRef<HTMLSpanElement>(null);
  const latest = useRef(onSearch);
  latest.current = onSearch;
  const [search] = useState(() => searchReporter((text) => latest.current?.(text)));
  const [anchor] = useState(() => boxAnchor(() => root.current?.firstElementChild));
  useEffect(() => {
    adopt(root.current);
    return mountCombobox(root.current as HTMLElement);
  }, []);
  // The input takes the chosen label at once. Showing the choice for one render and then what the app holds puts the old
  // label back when the app kept the old value.
  const [picked, setPicked] = useState<{ value: unknown } | null>(null);
  useEffect(() => setPicked(null), [picked]);
  const held = picked && value !== undefined && !multiple ? picked.value : value;
  const change = (next: unknown) => {
    setPicked({ value: next });
    (onChange as ((next: unknown) => void) | undefined)?.(next);
  };
  const words = { ...COMBOBOX_MESSAGES, ...messages };
  const listName = ariaLabel(aria) ?? rest['aria-label'];
  const input = <ComboboxInput {...rest} {...controlAttrs({ aria, invalid })} placeholder={placeholder} />;
  return (
    <span className={className ? `${comboboxClass.root} ${className}` : comboboxClass.root} style={style} ref={root}>
      <ComboboxRoot
        {...(given({ items, multiple, value: held, defaultValue, onValueChange: change, itemToLabel: labelOf({ items, labelFor }), disabled, readOnly, required, name, form, open, defaultOpen, query, filter, status, onLoadMore, maxSelected, keepQuery }) as object)}
        onOpenChange={(next) => {
          onOpenChange?.(next);
          if (next) search.opened();
        }}
        onQueryChange={(next, details) => {
          onQueryChange?.(next);
          search.changed(next, details);
        }}
        autoHighlight={comboboxHighlight(freeText, multiple)}
        allowCustomValue={freeText === true}
        announcement={comboboxAnnouncement(messages) as never}
        pendingAnnouncement={words.creating}
        loop={false}
      >
        <span className={comboboxClass.box} data-size={size}>
          {multiple ? (
            <ComboboxChips className={comboboxClass.chips}>
              <ComboboxValue>
                {(state) =>
                  (state.value as string[]).map((one, index) => (
                    <ComboboxChip key={one} value={one} className={comboboxClass.chip}>
                      <span>{state.labels[index]}</span>
                      <ComboboxChipRemove className="fs-btn" {...GHOST} aria-label={words.remove(state.labels[index] as string)}>
                        <span className="fs-glyph" ref={mountClose} />
                      </ComboboxChipRemove>
                    </ComboboxChip>
                  ))
                }
              </ComboboxValue>
              {input}
            </ComboboxChips>
          ) : (
            <>
              <ComboboxValue>
                {(state) => {
                  const icon = chosenIcon(items, state.value);
                  return icon && <span className="fs-item-icon" ref={mountSvg(icon)} />;
                }}
              </ComboboxValue>
              {input}
            </>
          )}
          {clearable && (
            <ComboboxClear className="fs-btn" {...GHOST} aria-label={words.clear}>
              <span className="fs-glyph" ref={mountClose} />
            </ComboboxClear>
          )}
          <ComboboxTrigger className="fs-btn" {...GHOST} aria-label={words.open}>
            <span className="fs-glyph" ref={mountChevron} />
          </ComboboxTrigger>
        </span>
        <ComboboxContent className={comboboxClass.list} sideOffset={4} align="start" anchor={anchor}>
          <ComboboxStatus className="fs-combo-status">
            {(state) => {
              const line = comboboxStatus(state, freeText, messages);
              return (
                <>
                  {line.loading && <span className="fs-spinner" data-size="sm" aria-hidden="true" />}
                  {line.text && <span className={line.quiet ? 'is-quiet' : undefined}>{line.text}</span>}
                </>
              );
            }}
          </ComboboxStatus>
          <ComboboxList className="fs-menu" aria-label={listName}>
            {(state) => (
              <>
                {listRows(state.items as readonly ListEntry[]).map((row) =>
                  row.type === 'separator' ? (
                    <ComboboxSeparator key={row.key} className="fs-sep" />
                  ) : row.type === 'group' ? (
                    <ComboboxGroup key={row.key} className="fs-item-group">
                      <ComboboxGroupLabel className="fs-menu-label">{row.label}</ComboboxGroupLabel>
                      {row.items.map((item) => (
                        <Option key={item.value} item={item} />
                      ))}
                    </ComboboxGroup>
                  ) : (
                    <Fragment key={row.key}>
                      {row.items.map((item) => (
                        <Option key={item.value} item={item} />
                      ))}
                    </Fragment>
                  ),
                )}
                {onCreate && (
                  <ComboboxCreate className={CLASS.option} onCreate={onCreate}>
                    {(row) => (
                      <>
                        <span className="fs-item-icon" ref={mountPlus} />
                        <span className={CLASS.optionLabel}>{row.error ? words.createError(row.query) : words.create(row.query)}</span>
                      </>
                    )}
                  </ComboboxCreate>
                )}
              </>
            )}
          </ComboboxList>
        </ComboboxContent>
      </ComboboxRoot>
    </span>
  );
});
