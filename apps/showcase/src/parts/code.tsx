'use client';
import { CopyButton } from '@flowact/ui-react';
import { useEffect, useState } from 'react';

/** The source at `from`, asked for when it is shown. */
export function Code({ from, label, tall = false }: { from: string; label: string; tall?: boolean }) {
  const [text, setText] = useState<string>();
  useEffect(() => {
    let gone = false;
    fetch(from).then((answer) => (answer.ok ? answer.text() : Promise.reject())).catch(() => 'The code did not load. Close it and open it again to retry.').then((found) => gone || setText(found));
    return () => {
      gone = true;
    };
  }, [from]);
  return (
    <div className={tall ? 'take is-tall' : 'take'} aria-busy={text === undefined}>
      {text && <CopyButton value={text} showLabel />}
      <pre tabIndex={0} aria-label={label}><code>{text ?? 'Loading'}</code></pre>
    </div>
  );
}
