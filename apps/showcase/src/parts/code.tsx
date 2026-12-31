'use client';
import { CodeBlock } from '@flowact/ui-react';
import { useEffect, useState } from 'react';
import type { Painted } from '../paint.ts';

const FAILED = { file: 'Not loaded', code: 'The code did not load. Close it and open it again to retry.', tokens: undefined };

/** The source at `from`, asked for when it is shown. */
export function Code({ from, label, tall = false }: { from: string; label: string; tall?: boolean }) {
  const [found, setFound] = useState<(Painted & { file: string }) | typeof FAILED>();
  useEffect(() => {
    let gone = false;
    fetch(from).then((answer) => (answer.ok ? answer.json() : Promise.reject())).catch(() => FAILED).then((next) => gone || setFound(next));
    return () => {
      gone = true;
    };
  }, [from]);
  return (
    <div className={tall ? 'take is-tall' : 'take'} role="region" aria-label={label} aria-busy={!found}>
      {found ? <CodeBlock title={found.file} code={found.code} {...(found.tokens && { tokens: found.tokens, lineNumbers: true })} /> : <p className="wait" role="status">Loading the code</p>}
    </div>
  );
}
