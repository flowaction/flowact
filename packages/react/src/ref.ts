/** What React 18 does in another way than React 19. On React 19 both exports are what the component was written with. */
import * as React from 'react';

const OLD = Number.parseInt(React.version, 10) < 19;

/** A component an app gives a `ref`. React 18 hands that over only through `forwardRef`. */
export function takesRef<C>(component: C): C {
  if (!OLD) return component;
  const draw = component as ((props: object) => React.ReactElement) & { displayName?: string };
  const taking = React.forwardRef<unknown, object>((props, ref) => draw(ref ? { ...props, ref } : props));
  taking.displayName = draw.displayName ?? draw.name;
  return taking as unknown as C;
}

/** React 18 writes an error for a layout effect in a server render, where no effect runs. */
export const useLayoutEffect: typeof React.useLayoutEffect = OLD && typeof document === 'undefined' ? React.useEffect : React.useLayoutEffect;
