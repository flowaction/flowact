/** Calls of the day beside the people who can go. Give each one to somebody near. */
import { Avatar, Badge, Button, Column, Columns, Heading, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemMedia, ItemTitle, Stack } from '@flowact/ui-react';
import { useState } from 'react';

const JOBS = [{ id: 1, name: 'Leak in the cellar', place: 'Alfama', hours: 2, hurry: true }, { id: 2, name: 'Window does not close', place: 'Belem', hours: 1, hurry: false }, { id: 3, name: 'No light in the hall', place: 'Alfama', hours: 1, hurry: false }, { id: 4, name: 'Door is stuck', place: 'Graca', hours: 1, hurry: true }];
const PEOPLE = [{ name: 'Ruth Okafor', place: 'Alfama', free: 3 }, { name: 'Ines Moreau', place: 'Graca', free: 2 }, { name: 'Kenji Arai', place: 'Belem', free: 1 }];

export default function DispatchDesk() {
  const [given, setGiven] = useState<Readonly<Record<number, string>>>({});
  const [at, setAt] = useState(1);
  const job = JOBS.find(({ id }) => id === at)!;
  const left = (who: string) => PEOPLE.find(({ name }) => name === who)!.free - JOBS.reduce((sum, one) => sum + (given[one.id] === who ? one.hours : 0), 0);
  const waiting = JOBS.filter(({ id }) => !given[id]);
  const give = (who: string) => {
    const next = { ...given, [at]: who };
    setGiven(next);
    setAt(JOBS.find(({ id }) => !next[id])?.id ?? at);
  };
  const people = [...PEOPLE].sort((a, b) => Number(b.place === job.place) - Number(a.place === job.place));
  return (
    <Columns columns={{ base: 1, sm: 2 }} gap={4}>
      <Column><Stack gap={2}><Heading as="h3" size={4}>{waiting.length ? `${waiting.length} calls wait` : 'Every call has somebody'}</Heading><ItemList>{JOBS.map(({ id, name, place, hours, hurry }) => <li key={id}><Item as="button" type="button" size="sm" aria-current={id === at} onClick={() => setAt(id)} style={{ inlineSize: '100%', background: id === at ? 'var(--fs-item-active-bg)' : 'transparent' }}><ItemContent><ItemTitle>{name}</ItemTitle><ItemDescription>{place}, {hours} {hours === 1 ? 'hour' : 'hours'}</ItemDescription></ItemContent><ItemActions>{given[id] ? <Badge size="sm" tone="success">{given[id]}</Badge> : hurry && <Badge size="sm" tone="danger">Now</Badge>}</ItemActions></Item></li>)}</ItemList></Stack></Column>
      <Column><Stack gap={2}><Heading as="h3" size={4}>Who can go to {job.place}?</Heading><ItemList>{people.map(({ name, place }) => <li key={name}><Item size="sm"><ItemMedia><Avatar name={name} size="sm" decorative /></ItemMedia><ItemContent><ItemTitle>{name}</ItemTitle><ItemDescription>{place === job.place ? 'There already' : `In ${place}`}, {left(name)} {left(name) === 1 ? 'hour' : 'hours'} free</ItemDescription></ItemContent><ItemActions>{given[at] === name ? <Button size="sm" aria-label={`Take it back from ${name}`} onPress={() => { const { [at]: _, ...rest } = given; setGiven(rest); }}>Take it back</Button> : <Button size="sm" variant={place === job.place ? 'primary' : 'outline'} disabled={!!given[at] || left(name) < job.hours} aria-label={`Send ${name}`} onPress={() => give(name)}>Send</Button>}</ItemActions></Item></li>)}</ItemList></Stack></Column>
    </Columns>
  );
}
