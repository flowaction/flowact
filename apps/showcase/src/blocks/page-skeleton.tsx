/** The shape of a page while its data is on the way, in the places the data will take. */
import { Avatar, Button, Columns, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemMedia, ItemTitle, Skeleton, Stack, Stat, StatLabel, StatValue } from '@flowact/ui-react';
import { useEffect, useState } from 'react';

const NUMBERS = [['Tasks', '42'], ['Late', '3'], ['People', '5']];
const TASKS = [['Install the glass', 'Kenji Arai', 'Jan 28'], ['Connect the heating', 'Ruth Okafor', 'Jan 26'], ['Hang the lights', 'Ines Moreau', 'Feb 2']] as const;

export default function PageSkeleton() {
  const [here, setHere] = useState(false);
  useEffect(() => {
    if (here) return;
    const timer = setTimeout(() => setHere(true), 2500);
    return () => clearTimeout(timer);
  }, [here]);
  return (
    <Stack gap={5} role="region" aria-label="Project" aria-busy={!here}>
      <Columns columns={3} gap={4}>{NUMBERS.map(([label, value]) => <Stat key={label}><StatLabel>{label}</StatLabel><StatValue>{here ? value : <Skeleton style={{ inlineSize: 56 }} />}</StatValue></Stat>)}</Columns>
      <ItemList divided>{TASKS.map(([name, who, end]) => (
        <li key={name}><Item size="sm">
          <ItemMedia>{here ? <Avatar name={who} size="md" decorative /> : <Skeleton shape="circle" />}</ItemMedia>
          <ItemContent>{here ? <><ItemTitle>{name}</ItemTitle><ItemDescription>{who}</ItemDescription></> : <Stack gap={2}><Skeleton style={{ inlineSize: '55%' }} /><Skeleton style={{ inlineSize: '30%' }} /></Stack>}</ItemContent>
          <ItemActions>{here ? end : <Skeleton style={{ inlineSize: 44 }} />}</ItemActions>
        </Item></li>
      ))}</ItemList>
      <Stack direction="row"><Button disabled={!here} onPress={() => setHere(false)}>Load it again</Button></Stack>
    </Stack>
  );
}
