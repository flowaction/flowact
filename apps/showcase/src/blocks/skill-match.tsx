/** Who can do this job: the people in order of what they know and when they are free. */
import { Avatar, Badge, Button, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemMedia, ItemTitle, Stack, Tag, Text } from '@flowact/ui-react';
import { useState } from 'react';

const NEEDS = ['Glass', 'Heights', 'Crane'];
const PEOPLE = [{ name: 'Kenji Arai', knows: ['Glass', 'Heights', 'Crane'], free: 24 }, { name: 'Ola Berg', knows: ['Heights', 'Crane', 'Wood'], free: 40 }, { name: 'Lena Voss', knows: ['Glass', 'Heights'], free: 32 }, { name: 'Ines Moreau', knows: ['Heights', 'Cables'], free: 40 }];
const HOURS = 24;

export default function SkillMatch() {
  const [needs, setNeeds] = useState<readonly string[]>(NEEDS);
  const [chosen, setChosen] = useState<string>();
  const fit = (one: (typeof PEOPLE)[number]) => needs.filter((need) => one.knows.includes(need)).length * 2 + Math.min(one.free / HOURS, 1);
  const order = [...PEOPLE].sort((a, b) => fit(b) - fit(a));
  return (
    <Stack gap={4} style={{ maxInlineSize: 640, marginInline: 'auto' }}>
      <Stack direction="row" gap={2} align="center" wrap><Text weight="medium">Set the roof glass, {HOURS} hours. Needs</Text>{NEEDS.map((need) => <Tag key={need} label={need} selectable selected={needs.includes(need)} onChange={(on) => setNeeds(on ? [...needs, need] : needs.filter((one) => one !== need))} />)}</Stack>
      <ItemList divided>{order.map((one, i) => {
        const missing = needs.filter((need) => !one.knows.includes(need));
        return (
          <li key={one.name}><Item style={{ flexWrap: 'wrap' }}><ItemMedia><Avatar name={one.name} decorative /></ItemMedia>
            <ItemContent style={{ flex: '1 1 200px' }}><ItemTitle>{one.name}{i === 0 && <Badge size="sm" tone="success">Best fit</Badge>}</ItemTitle><ItemDescription>{missing.length ? `Does not know ${missing.join(' or ').toLowerCase()}` : 'Knows all of it'}, {one.free < HOURS ? `only ${one.free} hours free` : `${one.free} hours free`}</ItemDescription></ItemContent>
            <ItemActions><Button size="sm" variant={chosen === one.name ? 'primary' : 'outline'} aria-pressed={chosen === one.name} aria-label={`${chosen === one.name ? 'Chosen' : 'Choose'}: ${one.name}`} onPress={() => setChosen(chosen === one.name ? undefined : one.name)}>{chosen === one.name ? 'Chosen' : 'Choose'}</Button></ItemActions></Item></li>
        );
      })}</ItemList>
    </Stack>
  );
}
