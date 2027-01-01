/**
 * What React 18 does in another way than React 19, whose way the components are written in. On React 19 every export is
 * React's own function, or gives back what it got. The JSX of this package and of the behavior library is sent here by
 * `react18` of tools/react18.mjs, when the package is put together and when the tests run on React 18.
 *
 * In React 18 a component gets no `ref` among its props, a ref returns nothing and is called with null instead, a
 * context is no component, `inert` is no known attribute, a layout effect on a server is an error in the console, and
 * StrictMode runs the effects twice but not the refs.
 */
import * as React from 'react';
import { Fragment, jsx as reactJsx, jsxs as reactJsxs } from 'react/jsx-runtime';

type Leave = void | (() => void);
type AnyRef = ((el: unknown) => Leave) | { current: unknown };
type AnyProps = Record<string, unknown> & { ref?: AnyRef | null };
type Element = React.ReactElement & { ref?: AnyRef | null };
type Make = (type: unknown, props: object, ...rest: unknown[]) => React.ReactElement;

const OLD = Number.parseInt(React.version, 10) < 19;

/** A component an app gives a `ref`. React 18 hands that over only through `forwardRef`. */
export function takesRef<C>(component: C): C {
  if (!OLD) return component;
  const draw = component as ((props: object) => React.ReactElement) & { displayName?: string };
  const taking = React.forwardRef<unknown, object>((props, ref) => draw(ref ? { ...props, ref } : props));
  taking.displayName = draw.displayName ?? draw.name;
  return taking as unknown as C;
}

const set = (ref: AnyRef, el: unknown): Leave => {
  if (typeof ref === 'function') return ref(el);
  ref.current = el;
};
/** Ends what `set` began. */
const unset = (ref: AnyRef, leave: Leave): void => void (typeof leave === 'function' ? leave() : set(ref, null));

const plain = new WeakMap<AnyRef, AnyRef>();
/**
 * The ref as React 18 calls one: it returns nothing and runs its own cleanup when it gets null. Always the same one for
 * a ref, so a rerender does not call it again.
 * ponytail: one cleanup per ref, as every ref here that returns one belongs to one element. A ref for many elements
 * that returns cleanups needs one per element.
 */
export function plainRef<R>(ref: R): R {
  if (!OLD || typeof ref !== 'function') return ref;
  const own = ref as unknown as AnyRef;
  let made = plain.get(own);
  if (!made) {
    let leave: Leave;
    made = (el) => {
      if (el) return void (leave = set(own, el));
      const last = leave;
      leave = undefined;
      unset(own, last);
    };
    plain.set(own, made);
    // A ref that went through here once comes back from `cloneElement`.
    plain.set(made, made);
  }
  return made as unknown as R;
}

const joined = new WeakMap<AnyRef, WeakMap<AnyRef, AnyRef>>();
function join(a: AnyRef, b: AnyRef): AnyRef {
  const withA = joined.get(a) ?? new WeakMap<AnyRef, AnyRef>();
  joined.set(a, withA);
  const made = withA.get(b) ?? ((el) => {
    const leave = [set(a, el), set(b, el)];
    return () => {
      unset(a, leave[0]);
      unset(b, leave[1]);
    };
  });
  withA.set(b, made);
  return made;
}

const isFunction = (type: unknown): boolean => typeof type === 'function' && !(type.prototype as { isReactComponent?: unknown } | undefined)?.isReactComponent;

/** The element with its ref where React 19 reads it: a prop of a function component, and the ref of anything else. */
function withRef(el: Element, ref: AnyRef | null | undefined): Element {
  if (!ref) return el;
  const own = isFunction(el.type) ? { ref: null, props: { ...(el.props as object), ref } } : { ref: plainRef(ref) };
  return Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(el), ...Object.getOwnPropertyDescriptors(own) }) as Element;
}

const CONTEXT = Symbol.for('react.context');
const typeOf = (type: unknown): unknown => ((type as { $$typeof?: symbol } | null)?.$$typeof === CONTEXT ? (type as React.Context<unknown>).Provider : type);

/** The props without the ref, for an element of `type`. */
function propsFor(type: unknown, given: object | null | undefined): AnyProps {
  const { ref: _ref, ...props } = (given ?? {}) as AnyProps;
  if (typeof type === 'string' && 'inert' in props) props['inert'] = props['inert'] ? '' : undefined;
  return props;
}

const old = (make: Make): Make => (type, props, ...rest) => withRef(make(typeOf(type), propsFor(type, props), ...rest), (props as AnyProps | null)?.ref);

const adapt = <F,>(make: F): F => (OLD ? (old(make as Make) as F) : make);

export { Fragment };
export const jsx: typeof reactJsx = /* @__PURE__ */ adapt(reactJsx);
export const jsxs: typeof reactJsxs = /* @__PURE__ */ adapt(reactJsxs);
export const createElement: typeof React.createElement = /* @__PURE__ */ adapt(React.createElement);

/**
 * Where React 19 reads the ref of the element from its props, React 18 keeps it beside them, where the caller that
 * merges the props does not see it. So the two refs are joined here.
 */
export const cloneElement: typeof React.cloneElement = OLD
  ? ((el: Element, config: AnyProps | null | undefined, ...children: React.ReactNode[]) => {
      const ref = config?.ref;
      const made = React.cloneElement(el, propsFor(el.type, config), ...children);
      return withRef(made, ref && el.ref && !isFunction(el.type) ? join(ref, el.ref) : ref);
    }) as typeof React.cloneElement
  : React.cloneElement;

export const useLayoutEffect: typeof React.useLayoutEffect = OLD && typeof document === 'undefined' ? React.useEffect : React.useLayoutEffect;

type Part = { el?: globalThis.Element | null };
const left = new WeakMap<Part, globalThis.Element>();
/**
 * The layout effect with which a part of the behavior library lets go of its element. In the StrictMode of React 18 the
 * element stays and no ref gives it back, so the second run of the effect does.
 */
export function whileShown(part: Part, hold: (el: globalThis.Element) => void, drop: (el: null) => void): () => void {
  const el = left.get(part);
  if (el?.isConnected && !part.el) hold(el);
  left.delete(part);
  return () => {
    if (!part.el) return;
    if (OLD) left.set(part, part.el);
    drop(null);
  };
}
