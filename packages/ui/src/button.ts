// One source for what a button is, so the four framework packages differ only
// in how they put these attributes on the element.
import { activeIn } from '@flowact/dom/internal';
import { SPINNER_CSS, buttonLook } from './parts.ts';
import { adoptWith } from './style.ts';
import type { Attrs, ButtonProps, IconButtonProps } from './types.ts';

/** `tone="danger"` on the quieter variants, and the spinner over a busy button, which keeps its width. */
export const BUTTON_CSS =
  '.fs-btn[data-tone="danger"]:not([data-variant="destructive"]){--_fg:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}a.fs-btn{text-decoration:none}' +
  '.fs-btn > .fs-spinner{position:absolute}.fs-btn:has(> .fs-spinner){color:transparent}.fs-btn:has(> .fs-spinner) > .fs-icon{opacity:0}.fs-btn > .fs-spinner{color:var(--_fg)}' +
  '.fs-btn[aria-disabled="true"]:not([aria-busy]){opacity:.5;cursor:not-allowed}' +
  // An svg of the app has no size of its own.
  '.fs-btn[data-icon] > svg:not([class]):not([width]){width:16px;height:16px}' +
  SPINNER_CSS;

/** Props of a button the kit reads. Everything else goes to the element. */
export const BUTTON_PROPS = ['variant', 'size', 'tone', 'type', 'disabled', 'loading', 'label'] as const;

/**
 * A loading button keeps its place and its focus, so it says so through ARIA rather than the disabled attribute.
 * The class is `CLASS.button`, which each framework package puts on the element in its own way.
 */
export function buttonAttrs(props: ButtonProps & Partial<Pick<IconButtonProps, 'label'>>): Attrs {
  return {
    ...buttonLook(props),
    type: props.type ?? 'button',
    disabled: props.disabled === true || undefined,
    'aria-busy': props.loading === true ? 'true' : undefined,
    // Only when loading, so an `aria-disabled` the app sets, on a button whose tooltip says why, is not taken off.
    ...(props.loading === true && { 'aria-disabled': 'true' }),
    ...(props.label !== undefined && { 'aria-label': props.label, 'data-icon': true as const }),
  };
}

const adopt = adoptWith(BUTTON_CSS);
/** Goes before the handlers of the app and of the overlay the button opens, which cannot tell that it is off. */
const holdBack = (event: Event) => {
  const button = event.currentTarget as HTMLElement;
  if (button.getAttribute('aria-disabled') !== 'true') {
    // WebKit does not focus a button that was clicked, and what it opens gives focus back to whatever had it.
    // A menu opened as the pointer went down, and has the focus by now.
    if (event.type === 'click' && !button.matches('[aria-haspopup="menu"][aria-expanded="true"]') && activeIn(button) !== button) button.focus();
    return;
  }
  if (event.type === 'click') {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  // A menu opens as the pointer goes down, and on the arrow keys.
  if (button.getAttribute('aria-haspopup') === 'menu' && (event.type === 'pointerdown' || /^Arrow(Up|Down)$/.test((event as KeyboardEvent).key))) event.preventDefault();
};
/** Brings the rules, focuses the button on a click, and keeps a loading or `aria-disabled` one from doing anything. Goes on the button itself. */
export function mountButton(el: Element | null | undefined): void {
  adopt(el);
  // The same function each time, so putting it on again changes nothing.
  for (const type of ['click', 'pointerdown', 'keydown']) el?.addEventListener(type, holdBack, true);
}

/** A busy submit button also has to stop the form itself. */
export function pressButton(event: Pick<Event, 'currentTarget' | 'preventDefault'>, props: ButtonProps, onPress: (() => void) | undefined): void {
  const element = event.currentTarget as HTMLElement;
  if (props.disabled === true || props.loading === true || element.getAttribute('aria-disabled') === 'true') return event.preventDefault();
  onPress?.();
}
