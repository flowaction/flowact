'use client';
import { useEffect, useState } from 'react';

/** Which of two ways an index shows. The address keeps it, so the way back from a page finds it again. */
export function useShow(second: string): readonly [string, (next: string) => void] {
  const [show, setShow] = useState('');
  useEffect(() => { if (new URLSearchParams(location.search).get('show') === second) setShow(second); }, [second]);
  return [show, (next) => {
    setShow(next);
    history.replaceState(history.state, '', next ? `?show=${next}` : location.pathname);
  }];
}
