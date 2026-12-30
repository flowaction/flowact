import { applyPreset, type Display } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { useEffect } from 'react';
import { HOUSE_CODE, modeOf, presetOf } from '../../house.ts';

function dress(code: string, display: Partial<Display>): void {
  try {
    applyPreset(document.documentElement, presetOf(code), { mode: modeOf(code), ...display });
  } catch {
    applyPreset(document.documentElement, PRESETS[0]!, display); // a code that no longer reads
  }
}

/**
 * The look of a page in a frame. It comes from the address (`?preset=<name or preset code>&mode=dark`), and the parent
 * page of this site may send another one while the page runs, which keeps what the visitor did in it.
 */
export function useSentLook(): void {
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    dress(query.get('preset') ?? HOUSE_CODE, { ...(query.get('mode') && { mode: query.get('mode') as Display['mode'] }) });
    const hear = (event: MessageEvent) => {
      if (event.origin === location.origin && event.data?.type === 'look') dress(event.data.preset, event.data.display);
    };
    addEventListener('message', hear);
    parent.postMessage({ type: 'ready' }, location.origin);
    return () => removeEventListener('message', hear);
  }, []);
}
