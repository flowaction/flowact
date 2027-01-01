/** A long list under headings that stay in sight, with a way to jump to a letter. */
import { Avatar, Button, Heading, Item, ItemContent, ItemMedia, ItemTitle, Stack } from '@flowact/ui-react';
import { useRef, useState } from 'react';

const NAMES = ['Amara Diallo', 'Clara Mendes', 'Hana Seo', 'Ines Moreau', 'Kenji Arai', 'Lena Voss', 'Leo Fischer', 'Mei Tanaka', 'Ola Berg', 'Oscar Lind', 'Priya Nair', 'Ruth Okafor', 'Sara Costa', 'Tomas Berg'];
const GROUPS = [...new Set(NAMES.map((name) => name[0]!))].map((letter) => [letter, NAMES.filter((name) => name.startsWith(letter))] as const);

export default function GroupedList() {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState('A');
  const jump = (letter: string) => {
    const head = box.current!.querySelector<HTMLElement>(`[data-letter="${letter}"]`)!;
    box.current!.scrollTo({ top: head.offsetTop });
    setAt(letter);
  };
  return (
    <Stack gap={3} style={{ maxInlineSize: 420, marginInline: 'auto' }}>
      <Stack direction="row" gap={1} wrap role="group" aria-label="Jump to a letter">{GROUPS.map(([letter]) => <Button key={letter} size="xs" variant={letter === at ? 'secondary' : 'ghost'} aria-pressed={letter === at} onPress={() => jump(letter)}>{letter}</Button>)}</Stack>
      <div ref={box} role="region" aria-label="People" tabIndex={0} onScroll={(event) => { const { scrollTop, children } = event.currentTarget; const heads = [...children] as HTMLElement[]; setAt(heads.filter((one) => one.offsetTop <= scrollTop + 2).at(-1)?.dataset['letter'] ?? 'A'); }} style={{ position: 'relative', blockSize: 320, overflowY: 'auto', border: '1px solid var(--fs-border)', borderRadius: 8 }}>
        {GROUPS.map(([letter, names]) => <section key={letter} data-letter={letter}><Heading as="h3" size={4} style={{ position: 'sticky', insetBlockStart: 0, zIndex: 1, padding: '6px 12px', background: 'var(--fs-bg)', borderBlockEnd: '1px solid var(--fs-border)' }}>{letter}</Heading><ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>{names.map((name) => <li key={name}><Item size="sm"><ItemMedia><Avatar name={name} size="sm" decorative /></ItemMedia><ItemContent><ItemTitle>{name}</ItemTitle></ItemContent></Item></li>)}</ul></section>)}
      </div>
    </Stack>
  );
}
