'use client';

import { useMessages } from '@flowact/react/language';
import { mountCheck, type StepItem as Item, type StepperProps } from '@flowact/ui';
import { buttonLook, mountAlert, stepClass, stepNote, stepNumber, STEPPER_MESSAGES, STEPPER_STYLE, stepperAttrs, stepperClass } from '@flowact/ui/internal';
import { Stepper as Root, StepperDescription, StepperIndicator, StepperItem, StepperList, StepperNext, StepperPanel, StepperPrevious, StepperSeparator, StepperTitle, StepperTrigger } from '@ui-sdk/react/stepper';
import { type ComponentPropsWithRef, createContext, type ReactNode, useContext } from 'react';
import { takesRef } from './compat.ts';
import { ItemIcon } from './item-icon.tsx';
import { useAdopt } from './part.tsx';

/** `icon` is SVG path data or trusted markup as text, or an element such as an icon component. */
export type StepItem = Item<ReactNode>;

type Native<P> = Omit<ComponentPropsWithRef<'div'>, keyof P | 'defaultValue'> & { [data: `data-${string}`]: unknown };
const Kept = createContext(false);

/** The row of steps from `items`, and a `StepPanel` for each as its children. */
export const Stepper = /* @__PURE__ */ takesRef(function Stepper({ items, label, value, defaultValue, onChange, orientation, linear, clickable, loop, size, labelPlacement, controls, keepMounted, messages: said, className, ref, children, ...rest }: StepperProps<ReactNode> & Native<StepperProps>) {
  const messages = useMessages('stepper', said);
  const texts = { ...STEPPER_MESSAGES, ...messages };
  const cls = stepperClass({ ...(orientation && { orientation }), ...(labelPlacement && { labelPlacement }) });
  return (
    <Kept value={keepMounted === true}>
      <Root
        {...(rest as object)}
        {...({ value, defaultValue } as object)}
        {...stepperAttrs({ label, ...(size && { size }) })}
        orientation={orientation ?? 'horizontal'}
        linear={linear !== false}
        loop={loop !== false}
        className={className ? `${cls} ${className}` : cls}
        onValueChange={(next: string | null) => next !== null && onChange?.(next)}
        ref={useAdopt(STEPPER_STYLE, ref as never)}
      >
        <StepperList className="fs-steps">
          {items.map((item, index) => {
            const note = stepNote(item, messages);
            const number = stepNumber(item, index, clickable);
            const mark = (
              <StepperIndicator className="fs-step-mark">
                <span className="fs-step-number">{item.loading ? <span className="fs-spinner" /> : item.invalid ? <span ref={mountAlert} /> : item.icon !== undefined ? <ItemIcon icon={item.icon} /> : index + 1}</span>
                {!item.invalid && !item.loading && <span className="fs-step-done" ref={mountCheck} />}
              </StepperIndicator>
            );
            return (
              <StepperItem key={item.value} value={item.value} completed={item.completed ?? false} disabled={item.disabled ?? false} className={stepClass(item)}>
                {({ status }) => (
                  <>
                    <div className="fs-step-main">
                      {clickable === false ? (
                        <span className="fs-step-press" aria-current={status === 'current' ? 'step' : undefined}>
                          {mark}
                        </span>
                      ) : (
                        <StepperTrigger className="fs-step-press">{mark}</StepperTrigger>
                      )}
                      <div className="fs-step-text">
                        <StepperTitle className="fs-step-title">{number && <span className="fs-sr">{number}</span>}{item.label}</StepperTitle>
                        <StepperDescription className="fs-step-note">
                          {note.spoken ? <span className="fs-sr">{note.spoken}. </span> : <span className="fs-step-done fs-sr">{texts.completed}. </span>}
                          {note.text}
                        </StepperDescription>
                      </div>
                    </div>
                    {index < items.length - 1 && <StepperSeparator className="fs-step-line" />}
                  </>
                )}
              </StepperItem>
            );
          })}
        </StepperList>
        {children}
        {controls && (
          <div className="fs-step-foot">
            <StepperPrevious className="fs-btn" {...buttonLook({ variant: 'outline' })}>
              {texts.previous}
            </StepperPrevious>
            <StepperNext className="fs-btn" {...buttonLook({ variant: 'primary' })}>
              {texts.next}
            </StepperNext>
          </div>
        )}
      </Root>
    </Kept>
  );
});

/** The content of the step with the same `value`. */
export const StepPanel = /* @__PURE__ */ takesRef(function StepPanel({ value, className, ...rest }: { value: string } & Native<{ value: string }>) {
  return <StepperPanel {...(rest as object)} value={value} keepMounted={useContext(Kept)} className={className ? `fs-step-panel ${className}` : 'fs-step-panel'} />;
});
