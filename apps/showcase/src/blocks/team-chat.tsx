/** Talk between people: channels with what is new, days between the messages, and where you stopped reading. */
import { Avatar, Badge, Bubble, Column, Columns, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Marker, Message, MessageAvatar, MessageContent, MessageHeader, MessageName, MessageScroller, MessageTime, PromptInput, Stack } from '@flowact/ui-react';
import { Fragment, useState } from 'react';

interface Said { readonly who: string; readonly at: string; readonly text: string; readonly day?: string; readonly fresh?: boolean }
const FIRST: Readonly<Record<string, readonly Said[]>> = {
  Glass: [{ who: 'Hana Seo', at: '09:12', day: 'Monday', text: 'Can the glass come a week earlier?' }, { who: 'You', at: '09:30', text: 'I will ask Porto.' }, { who: 'Kenji Arai', at: '08:05', day: 'Today', fresh: true, text: 'They can send it on Monday, for 180 euros more.' }, { who: 'Hana Seo', at: '08:20', text: 'That is fine. Who signs for it?' }],
  Heating: [{ who: 'Ruth Okafor', at: '16:40', day: 'Monday', text: 'The valve comes on Thursday.' }], Everyone: [{ who: 'Ines Moreau', at: '10:00', day: 'Today', text: 'Good morning. I start on the lights next week.' }],
};

export default function TeamChat() {
  const [said, setSaid] = useState(FIRST);
  const [room, setRoom] = useState('Glass');
  const [fresh, setFresh] = useState<Readonly<Record<string, number>>>({ Everyone: 1 });
  const open = (name: string) => (setRoom(name), setFresh({ ...fresh, [name]: 0 }));
  return (
    <Columns columns={{ base: 1, md: 3 }} gap={4}>
      <Column><ItemList>{Object.entries(said).map(([name, all]) => <li key={name}><Item as="button" type="button" size="sm" aria-current={name === room} onClick={() => open(name)} style={{ inlineSize: '100%', background: name === room ? 'var(--fs-item-active-bg)' : 'transparent' }}><ItemContent><ItemTitle>{name}</ItemTitle><ItemDescription style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{all.at(-1)!.text}</ItemDescription></ItemContent>{!!fresh[name] && <ItemActions><Badge size="sm" tone="primary">{fresh[name]} new</Badge></ItemActions>}</Item></li>)}</ItemList></Column>
      <Column span={{ base: 1, md: 2 }}>
        <Stack gap={3}>
          <div style={{ display: 'grid', blockSize: 320 }}>
            <MessageScroller key={room} messages={{ label: `Messages in ${room}` }}>
              {said[room]!.map(({ who, at, text, day, fresh: here }, i) => (
                <Fragment key={i}>
                  {day && <Marker>{day}</Marker>}{here && <Marker tone="danger">New since you were here</Marker>}
                  <Message side={who === 'You' ? 'end' : 'start'}>{who !== 'You' && <MessageAvatar><Avatar name={who} size="sm" decorative /></MessageAvatar>}<MessageContent><MessageHeader><MessageName>{who}</MessageName><MessageTime>{at}</MessageTime></MessageHeader><Bubble {...(who === 'You' && { variant: 'primary' as const })}>{text}</Bubble></MessageContent></Message>
                </Fragment>
              ))}
            </MessageScroller>
          </div>
          <PromptInput label={`Message to ${room}`} placeholder={`Write to ${room}`} onSubmit={({ text }) => setSaid({ ...said, [room]: [...said[room]!, { who: 'You', at: 'Now', text }] })} />
        </Stack>
      </Column>
    </Columns>
  );
}
