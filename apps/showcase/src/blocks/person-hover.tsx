/** A name in a text that shows who it is: the role, the time there, and how to reach them. */
import { Avatar, Button, DataList, DataListItem, DataListLabel, DataListValue, Heading, HoverCard, Link, Stack, Text, toast } from '@flowact/ui-react';

const PEOPLE = { hana: { name: 'Hana Seo', role: 'Site lead', place: 'Lisbon', time: '10:40', state: 'Here' }, kenji: { name: 'Kenji Arai', role: 'Glazier', place: 'Osaka', time: '19:40', state: 'Away until Monday' } } as const;

function Person({ id }: { id: keyof typeof PEOPLE }) {
  const { name, role, place, time, state } = PEOPLE[id];
  return (
    <HoverCard trigger={<Link href={`#${id}`} onClick={(event) => event.preventDefault()}>{name}</Link>}>
      <Stack gap={3} style={{ minInlineSize: 240 }}>
        <Stack direction="row" gap={3} align="center"><Avatar name={name} decorative /><Stack gap={0}><Text weight="medium">{name}</Text><Text size="sm" tone="muted">{role}</Text></Stack></Stack>
        <DataList size="sm"><DataListItem><DataListLabel>In {place}</DataListLabel><DataListValue>{time}</DataListValue></DataListItem><DataListItem><DataListLabel>State</DataListLabel><DataListValue>{state}</DataListValue></DataListItem></DataList>
        <Button size="sm" onPress={() => void toast(`A message to ${name}`)}>Write to {name.split(' ')[0]}</Button>
      </Stack>
    </HoverCard>
  );
}

export default function PersonHover() {
  return (
    <Stack gap={3} style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <Heading as="h3" size={4}>Minutes of Monday</Heading>
      <Text as="div"><Person id="hana" /> opens the site at eight. The glass goes in from the west side, and <Person id="kenji" /> checks each bay before the next one starts.</Text>
      <Text size="sm" tone="muted">Rest on a name, or move to it with the Tab key.</Text>
    </Stack>
  );
}
