'use client';
import Link from 'next/link';
import { HOUSE_CODE } from '../house.ts';
import { setLook, useLook } from '../look.ts';

/** Five looks that differ in shape as well as in color. */
const LOOKS = [[HOUSE_CODE, 'flowact'], ['ocean', 'Ocean'], ['soft', 'Soft'], ['classic', 'Classic'], ['retro', 'Retro']] as const;

export function LookTabs() {
  const { preset } = useLook();
  return (
    <div className="looks" role="group" aria-label="Look of this site">
      {LOOKS.map(([code, name]) => <button key={code} type="button" aria-pressed={preset === code} onClick={() => setLook({ preset: code })}>{name}</button>)}
      <Link href="/create">Make your own</Link>
    </div>
  );
}
