/** Who works for whom. Fold a team, or find a person in it. */
import { Avatar, Button, Card, CardContent, SearchInput, Stack, Text } from '@flowact/ui-react';
import { useState, type ReactNode } from 'react';

interface Person { readonly name: string; readonly role: string; readonly team?: readonly Person[] }
const TOP: Person = { name: 'Hana Seo', role: 'Site lead', team: [{ name: 'Ola Berg', role: 'Wood', team: [{ name: 'Lena Voss', role: 'Carpenter' }, { name: 'Tomas Berg', role: 'Learns' }] }, { name: 'Kenji Arai', role: 'Glass', team: [{ name: 'Mei Tanaka', role: 'Glazier' }] }, { name: 'Ruth Okafor', role: 'Heating' }] };
const count = (one: Person): number => (one.team ?? []).reduce((sum, each) => sum + 1 + count(each), 0);
const has = (one: Person, word: string): boolean => one.name.toLowerCase().includes(word) || !!one.team?.some((each) => has(each, word));

// Where the chart is wider than its room, it opens on the person at the top.
const middle = (box: HTMLDivElement | null) => { if (box) box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2; };

export default function OrgChart() {
  const [word, setWord] = useState('');
  const [shut, setShut] = useState<readonly string[]>([]);
  const look = word.trim().toLowerCase();
  const draw = (one: Person): ReactNode => {
    const open = look ? one.team?.some((each) => has(each, look)) : !shut.includes(one.name);
    const hit = !!look && one.name.toLowerCase().includes(look);
    return (
      <li key={one.name} style={{ display: 'grid', gap: 10, justifyItems: 'center', alignContent: 'start' }}>
        <Card style={{ inlineSize: 168, ...(hit && { outline: '2px solid var(--fs-primary)' }) }}><CardContent><Stack gap={2} align="center"><Avatar name={one.name} size="sm" decorative /><Stack gap={0} align="center"><Text weight="medium">{one.name}</Text><Text size="sm" tone="muted">{one.role}</Text></Stack>{one.team && <Button size="xs" variant="ghost" disabled={!!look} aria-expanded={!!open} aria-label={`${count(one)} ${count(one) === 1 ? 'person works' : 'people work'} for ${one.name}`} onPress={() => setShut(open ? [...shut, one.name] : shut.filter((name) => name !== one.name))}>{count(one)} {count(one) === 1 ? 'person' : 'people'}</Button>}</Stack></CardContent></Card>
        {one.team && open && <><div style={{ inlineSize: 1, blockSize: 12, background: 'var(--fs-border)' }} /><ul style={{ display: 'flex', gap: 16, margin: 0, padding: '14px 0 0', listStyle: 'none', borderBlockStart: '1px solid var(--fs-border)' }}>{one.team.map((each) => draw(each))}</ul></>}
      </li>
    );
  };
  return (
    <Stack gap={4}>
      <div style={{ inlineSize: 240, marginInline: 'auto' }}><SearchInput aria-label="Find a person" placeholder="Find a person" value={word} onChange={setWord} /></div>
      <div ref={middle} role="region" aria-label="People" tabIndex={0} style={{ overflowX: 'auto' }}><ul style={{ inlineSize: 'max-content', minInlineSize: '100%', margin: 0, padding: 4, listStyle: 'none' }}>{draw(TOP)}</ul></div>
    </Stack>
  );
}
