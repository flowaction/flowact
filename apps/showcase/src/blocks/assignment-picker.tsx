/** Gives a task to people, with the share of the day each of them has for it. */
import { Avatar, Badge, Button, Combobox, IconButton, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemMedia, ItemTitle, NumberInput, Popover, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';
import { nameOf, PEOPLE } from './plan.ts';

const BUSY: Readonly<Record<string, number>> = { hana: 40, ola: 100, kenji: 20, ruth: 60, ines: 0 };

export default function AssignmentPicker() {
  const [given, setGiven] = useState([{ who: 'kenji', share: 50 }]);
  const free = PEOPLE.filter((one) => !given.some(({ who }) => who === one.id)).map((one) => ({ value: one.id, label: one.name, description: `${one.role}, ${100 - BUSY[one.id]!}% free` }));
  const total = given.reduce((sum, one) => sum + one.share, 0);
  return (
    <Item variant="outline">
      <ItemContent><ItemTitle>Install the glass</ItemTitle><ItemDescription>Jan 21 to Jan 28, 6 days</ItemDescription></ItemContent>
      <ItemActions>
        <Popover title="Who does it" align="end" trigger={<Button>{given.length ? `${given.length === 1 ? nameOf(given[0]!.who) : `${given.length} people`}, ${total}%` : 'Assign'}</Button>}>
          {(close) => (
            <Stack gap={3} style={{ inlineSize: 'min(340px, 78vw)' }}>
              <Combobox aria-label="Add a person" placeholder="Add a person" items={free} value={null} onChange={(who) => who && setGiven([...given, { who, share: Math.min(50, 100 - BUSY[who]!) }])} />
              {given.length ? (
                <ItemList divided>
                  {given.map(({ who, share }) => {
                    const over = share + BUSY[who]! > 100;
                    return (
                      <li key={who}><Item size="xs">
                        <ItemMedia><Avatar name={nameOf(who)} size="sm" decorative /></ItemMedia>
                        <ItemContent><ItemTitle>{nameOf(who)}</ItemTitle>{over ? <Badge size="sm" tone="warning">{share + BUSY[who]! - 100}% too much</Badge> : <ItemDescription>{100 - BUSY[who]! - share}% left</ItemDescription>}</ItemContent>
                        <ItemActions>
                          <div style={{ inlineSize: 92 }}><NumberInput aria-label={`Share of ${nameOf(who)}`} size="sm" min={10} max={100} step={10} suffix="%" value={share} onChange={(next) => setGiven(given.map((one) => (one.who === who ? { who, share: next ?? 10 } : one)))} /></div>
                          <IconButton size="sm" variant="ghost" label={`Take ${nameOf(who)} off`} onPress={() => setGiven(given.filter((one) => one.who !== who))}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18" /></svg></IconButton>
                        </ItemActions>
                      </Item></li>
                    );
                  })}
                </ItemList>
              ) : <Text tone="muted" size="sm">Nobody has this task yet.</Text>}
              <Button variant="primary" onPress={() => (close(), toast.success('Install the glass is assigned'))}>Done</Button>
            </Stack>
          )}
        </Popover>
      </ItemActions>
    </Item>
  );
}
