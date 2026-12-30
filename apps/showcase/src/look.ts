'use client';
/** The look the visitor chose: one preset for the whole site and for every screen it shows. */
import { applyPreset } from '@flowact/theme';
import { useSyncExternalStore } from 'react';
import { FIRST, presetOf, type Look } from './house.ts';

const KEY = 'flowact-look';
let now: Look = FIRST;
const heard = new Set<() => void>();

const draw = (look: Look): void => void applyPreset(document.documentElement, presetOf(look.preset), look.display);

export function setLook(change: Partial<Look>): void {
  const next = { ...now, ...change };
  draw(next); // throws on a code that does not read, before anything is kept
  now = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(now));
  } catch {} // storage is off: the look lasts as long as the page
  for (const tell of heard) tell();
}

/** Brings back the look of the last page, or the one the address asks for with `?preset=`. */
export function restoreLook(): void {
  const asked = new URLSearchParams(location.search).get('preset');
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Look | null;
    setLook({ ...FIRST, ...kept, ...(asked && { preset: asked }) });
  } catch {
    setLook(FIRST);
  }
}

export const useLook = (): Look => useSyncExternalStore((tell) => (heard.add(tell), () => void heard.delete(tell)), () => now, () => FIRST);
