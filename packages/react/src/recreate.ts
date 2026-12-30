'use client';

/** The dependency list the wrappers hand their creation effect, held across renders so content decides it, not identity. */
import { useRef } from 'react';
import { keep } from './options.ts';

/**
 * `values` with each one `same` finds unchanged replaced by the value from the render before. React compares a
 * dependency list by identity, so without this an option written inline in the caller's markup is a new value on
 * every render and makes the component again, losing its scroll, focus, selection and open editor.
 */
export function useRecreate(values: readonly unknown[]): readonly unknown[] {
  const kept = useRef(values);
  kept.current = keep(kept.current, values);
  return kept.current;
}
