'use client';
import { useEffect, useRef, useState } from 'react';

export interface Stop { readonly id: string; readonly title: string; readonly blocks: readonly { readonly id: string; readonly title: string }[] }

/** The contents of a group at its side. It marks the block in sight. */
export function GroupRail({ stops }: { stops: readonly Stop[] }) {
  const rail = useRef<HTMLElement>(null);
  const [at, setAt] = useState('');
  useEffect(() => {
    // The block that crosses a line a third down the screen.
    const watch = new IntersectionObserver((seen) => { for (const one of seen) if (one.isIntersecting) setAt(one.target.id); }, { rootMargin: '-33% 0px -66% 0px' });
    for (const one of document.querySelectorAll('.block')) watch.observe(one);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const link = rail.current?.querySelector<HTMLElement>('[aria-current]');
    if (link) rail.current!.scrollTop = link.offsetTop - rail.current!.clientHeight / 2;
  }, [at]);
  return (
    <nav ref={rail} className="rail" aria-label="On this page">
      {stops.map(({ id, title, blocks }) => (
        <div key={id}>
          <a href={`#${id}`}>{title}</a>
          <ul>{blocks.map((one) => <li key={one.id}><a href={`#${one.id}`} aria-current={one.id === at || undefined}>{one.title}</a></li>)}</ul>
        </div>
      ))}
    </nav>
  );
}
