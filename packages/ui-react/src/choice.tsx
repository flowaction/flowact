'use client';

import { useMessages } from '@flowact/react/language';
import { mountCheck, type Attrs, type CheckboxGroupProps, type CheckboxProps, type ChoiceGroupProps, type ChoiceProps, type RadioGroupProps, type SwitchProps } from '@flowact/ui';
import { CHECKBOX_GROUP_MESSAGES, CHOICE_STYLE, choiceClass, choicesClass, groupAttrs, idList, ownName, mountClose, mountMinus, mountSvg } from '@flowact/ui/internal';
import { Checkbox as CheckboxRoot, CheckboxGroup as CheckboxGroupRoot } from '@ui-sdk/react/checkbox';
import { Radio, RadioGroup as RadioGroupRoot } from '@ui-sdk/react/radio';
import { Switch as SwitchRoot } from '@ui-sdk/react/switch';
import { type ComponentPropsWithRef, type ReactNode, useId, useState } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native<Tag extends 'button' | 'div', P> = Omit<ComponentPropsWithRef<Tag>, keyof P | 'type' | 'children' | 'defaultValue' | 'defaultChecked'> & { [data: `data-${string}`]: unknown };

/** The label and the description beside a control. A control without either stands alone and takes the class itself. */
function Row({ id, label, description, variant, className, children }: Pick<ChoiceProps, 'description' | 'variant'> & { id: string; label: ReactNode; className?: string | undefined; children: ReactNode }) {
  const cls = choiceClass(variant);
  return (
    <span className={className ? `${cls} ${className}` : cls}>
      {children}
      <span className="fs-choice-text">
        <label className="fs-choice-label" htmlFor={id} id={`${id}-label`}>
          {label}
        </label>
        {description && (
          <span className="fs-choice-desc" id={`${id}-desc`}>
            {description}
          </span>
        )}
      </span>
    </span>
  );
}

/** What the control of a row carries, and what the row does. */
function useRow({ id, className, description, label }: { id?: string | undefined; className?: string | undefined; description?: string | undefined; label: ReactNode }, control: string, aria: Attrs) {
  const made = useId();
  const row = label !== undefined && label !== null;
  const own = id ?? made;
  return {
    id: own,
    row,
    // Without a row the id stays the app's, so a field around the control can give it one.
    control: {
      className: row || !className ? control : `${control} ${className}`,
      ...((row || id) && { id: own }),
      ...(row && ownName(own, aria)),
      ...(row && description && { 'aria-describedby': idList(aria['aria-describedby'] as string | undefined, `${own}-desc`) }),
    },
  };
}

type CheckboxAll = CheckboxProps & { /** A label with a link in it. */ children?: ReactNode } & Native<'button', CheckboxProps>;

function Box({ checked, defaultChecked, indeterminate, onChange, label, description, size, variant, children, className, id, ref, parent, ...rest }: CheckboxAll & { parent?: boolean }) {
  const text = children ?? label;
  const row = useRow({ id, className, description, label: text }, 'fs-check', rest as Attrs);
  // The library keeps the last value it was given, so a checkbox that starts mixed and holds its own value would stay mixed.
  const holds = checked === undefined && indeterminate !== undefined;
  const [own, setOwn] = useState(defaultChecked === true);
  const control = (
    <CheckboxRoot
      {...(rest as object)}
      {...row.control}
      {...({ checked: indeterminate ? 'indeterminate' : holds ? own : checked, defaultChecked: holds ? defaultChecked === true : defaultChecked, parent } as object)}
      data-size={size}
      onCheckedChange={(next) => {
        if (holds) setOwn(next === true);
        onChange?.(next === true);
      }}
      ref={useAdopt(CHOICE_STYLE, ref as never)}
    >
      <span className="fs-check-on" ref={mountCheck} />
      <span className="fs-check-mixed" ref={mountMinus} />
    </CheckboxRoot>
  );
  if (!row.row) return control;
  return (
    <Row id={row.id} label={text} {...(description && { description })} {...(variant && { variant })} className={className}>
      {control}
    </Row>
  );
}

export const Checkbox = /* @__PURE__ */ takesRef(Box) as (props: CheckboxAll) => React.JSX.Element;

type SwitchAll = SwitchProps & { children?: ReactNode } & Native<'button', SwitchProps>;

export const Switch = /* @__PURE__ */ takesRef(function Switch({ checked, defaultChecked, onChange, icons, loading, readOnly, label, description, size, variant, children, className, id, ref, ...rest }: SwitchAll) {
  const text = children ?? label;
  const row = useRow({ id, className, description, label: text }, 'fs-switch', rest as Attrs);
  const drawn = typeof icons === 'object' ? { on: mountSvg(icons.on), off: mountSvg(icons.off) } : { on: mountCheck, off: mountClose };
  const control = (
    <SwitchRoot
      {...(rest as object)}
      {...row.control}
      {...({ checked, defaultChecked } as object)}
      readOnly={readOnly === true || loading === true}
      data-size={size}
      aria-busy={loading || undefined}
      onCheckedChange={(next) => onChange?.(next)}
      ref={useAdopt(CHOICE_STYLE, ref as never)}
    >
      <i>
        {loading ? (
          <span className="fs-spinner" aria-hidden="true" />
        ) : (
          icons && (
            <>
              <span className="fs-switch-on" ref={drawn.on} />
              <span className="fs-switch-off" ref={drawn.off} />
            </>
          )
        )}
      </i>
    </SwitchRoot>
  );
  if (!row.row) return control;
  return (
    <Row id={row.id} label={text} {...(description && { description })} {...(variant && { variant })} className={className}>
      {control}
    </Row>
  );
});

/** The name and the help text a group shows above its items. */
function GroupText({ id, label, description }: Pick<ChoiceGroupProps, 'label' | 'description'> & { id: string }) {
  return (
    <>
      {label && (
        <span className="fs-label" id={`${id}-label`}>
          {label}
        </span>
      )}
      {description && (
        <span className="fs-help" id={`${id}-desc`}>
          {description}
        </span>
      )}
    </>
  );
}

const join = (cls: string, extra: string | undefined) => (extra ? `${cls} ${extra}` : cls);

export const RadioGroup = /* @__PURE__ */ takesRef(function RadioGroup({ items, value, defaultValue, onChange, label, description, orientation, size, variant, className, ref, ...rest }: RadioGroupProps & Native<'div', RadioGroupProps>) {
  const id = useId();
  return (
    <RadioGroupRoot
      {...(rest as object)}
      {...groupAttrs(id, { ...(label && { label }), ...(description && { description }) }, rest as Attrs)}
      {...({ value, defaultValue } as object)}
      className={join(choicesClass(orientation), className)}
      onValueChange={(next: string | null) => next !== null && onChange?.(next)}
      ref={useAdopt(CHOICE_STYLE, ref as never, true)}
    >
      <GroupText id={id} {...(label && { label })} {...(description && { description })} />
      {items.map((item, index) => (
        <Row key={item.value} id={`${id}-${index}`} label={item.label} {...(item.description && { description: item.description })} {...(variant && { variant })}>
          <Radio className="fs-radio" id={`${id}-${index}`} value={item.value} disabled={item.disabled ?? false} data-size={size} aria-describedby={item.description && `${id}-${index}-desc`} />
        </Row>
      ))}
    </RadioGroupRoot>
  );
});

export const CheckboxGroup = /* @__PURE__ */ takesRef(function CheckboxGroup({ items, value, defaultValue, onChange, label, description, size, variant, selectAll, messages: said, className, ref, ...rest }: CheckboxGroupProps & Native<'div', CheckboxGroupProps>) {
  const messages = useMessages('checkboxGroup', said);
  const id = useId();
  const look = { ...(size && { size }), ...(variant && { variant }) };
  return (
    <CheckboxGroupRoot
      {...(rest as object)}
      {...groupAttrs(id, { ...(label && { label }), ...(description && { description }) }, rest as Attrs)}
      {...({ value, defaultValue } as object)}
      allValues={items.map((item) => item.value)}
      className={join(choicesClass(), className)}
      onValueChange={(next: string[]) => onChange?.(next)}
      ref={useAdopt(CHOICE_STYLE, ref as never, true)}
    >
      <GroupText id={id} {...(label && { label })} {...(description && { description })} />
      {selectAll && <Box parent label={messages?.selectAll ?? CHECKBOX_GROUP_MESSAGES.selectAll} {...look} />}
      {items.map((item) => (
        <Box key={item.value} value={item.value} label={item.label} {...(item.description && { description: item.description })} disabled={item.disabled ?? false} {...look} {...(selectAll && { className: 'fs-choices-nested' })} />
      ))}
    </CheckboxGroupRoot>
  );
});
