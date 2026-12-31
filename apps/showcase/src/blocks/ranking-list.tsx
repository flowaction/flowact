/** Who or what is ahead, with a bar for each and how the place changed. */
import { Badge, Card, CardContent, CardHeader, CardTitle, Stack, Tabs, Text } from '@flowact/ui-react';
import { useState } from 'react';

const LISTS = {
  Pages: [{ name: '/plans', now: 4210, before: 2 }, { name: '/', now: 3980, before: 1 }, { name: '/docs/start', now: 2140, before: 3 }, { name: '/contact', now: 960, before: 5 }, { name: '/news', now: 610, before: 4 }],
  Countries: [{ name: 'Portugal', now: 5120, before: 1 }, { name: 'Germany', now: 2890, before: 3 }, { name: 'France', now: 2410, before: 2 }, { name: 'Japan', now: 1130, before: 4 }, { name: 'Norway', now: 350, before: 5 }],
} as const;
const number = new Intl.NumberFormat('en-US');

export default function RankingList() {
  const [name, setName] = useState<keyof typeof LISTS>('Pages');
  const list = LISTS[name];
  return (
    <Card style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Visits this week</CardTitle></CardHeader>
      <CardContent><Stack gap={4}>
        <Tabs label="By" items={Object.keys(LISTS).map((value) => ({ value, label: value }))} value={name} onChange={(next) => setName(next as keyof typeof LISTS)} />
        <ol style={{ display: 'grid', gap: 6, margin: 0, padding: 0, listStyle: 'none' }}>{list.map((one, i) => {
          const up = one.before - i - 1;
          return (
            <li key={one.name} style={{ position: 'relative', display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px' }}>
              <div style={{ position: 'absolute', insetBlock: 0, insetInlineStart: 0, inlineSize: `${(one.now / list[0].now) * 100}%`, borderRadius: 4, background: 'color-mix(in oklab, var(--fs-primary) 14%, transparent)' }} />
              <Text style={{ position: 'relative', flex: 1 }}>{one.name}</Text>
              {up !== 0 && <Badge size="sm" tone={up > 0 ? 'success' : 'danger'} style={{ position: 'relative' }}>{up > 0 ? `Up ${up}` : `Down ${-up}`}</Badge>}
              <Text weight="medium" style={{ position: 'relative' }}>{number.format(one.now)}</Text>
            </li>
          );
        })}</ol>
      </Stack></CardContent>
    </Card>
  );
}
