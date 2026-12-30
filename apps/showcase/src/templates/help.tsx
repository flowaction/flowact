/** The desk of a support team: the questions that wait, the talk with one customer, and what is known about them. */
import { Avatar, Badge, Bubble, Button, DataList, DataListItem, DataListLabel, DataListValue, EventTimeline, EventTimelineContent, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle, Heading, Item, ItemContent, ItemDescription, ItemMedia, ItemTitle, Marker, Message, MessageAvatar, MessageContent, MessageScroller, PromptInput, Rating, SearchInput, Select, Stack, TagsInput, Text, toast, ToggleGroup, TypingIndicator } from '@flowact/ui-react';
import { useRef, useState } from 'react';

interface Line { readonly mine: boolean; readonly text: string }
interface Talk { readonly id: string; readonly who: string; readonly city: string; readonly about: string; readonly wait: string; readonly state: 'open' | 'done'; readonly hurry: boolean; readonly orders: number; readonly stars: number; readonly labels: readonly string[]; readonly lines: readonly Line[]; readonly then: string }
const TALKS: readonly Talk[] = [
  { id: 't1', who: 'Priya Nair', city: 'Lyon', about: 'The lamp came without a plug', wait: '4 min', state: 'open', hurry: true, orders: 12, stars: 5, labels: ['delivery', 'lamp'], lines: [{ mine: false, text: 'Hello. The desk lamp arrived today, but there is no plug in the box.' }, { mine: true, text: 'That should not happen. Is it the black one, order A-2187?' }, { mine: false, text: 'Yes, the black one. I need it for Monday.' }], then: 'Oh, that is quick. Thank you!' },
  { id: 't2', who: 'Jonas Weber', city: 'Bern', about: 'Change the address', wait: '11 min', state: 'open', hurry: false, orders: 3, stars: 4, labels: ['address'], lines: [{ mine: false, text: 'I moved last week. Can the chairs go to the new address?' }], then: 'Harbor Street 12, second floor.' },
  { id: 't3', who: 'Mei Tanaka', city: 'Porto', about: 'Is the oak table back?', wait: '26 min', state: 'open', hurry: false, orders: 1, stars: 4, labels: ['stock'], lines: [{ mine: false, text: 'When will you have the oak table again?' }, { mine: false, text: 'The small one, for two people.' }], then: 'Please write to me when it is there.' },
  { id: 't4', who: 'Oscar Lind', city: 'Malmo', about: 'Two invoices for one order', wait: '1 h', state: 'open', hurry: true, orders: 28, stars: 3, labels: ['invoice'], lines: [{ mine: false, text: 'I was charged twice for A-2099.' }], then: 'I see it on my account. All good now.' },
  { id: 't5', who: 'Sara Costa', city: 'Seville', about: 'Thank you', wait: 'closed', state: 'done', hurry: false, orders: 7, stars: 5, labels: ['praise'], lines: [{ mine: false, text: 'The sofa is lovely, and the two who carried it were kind.' }, { mine: true, text: 'I will tell them. Enjoy it, Sara.' }], then: 'I will!' },
];
const PARTS = [{ value: 'open', label: 'Open' }, { value: 'done', label: 'Closed' }];
const TEAM = [{ value: 'me', label: 'Me' }, { value: 'leo', label: 'Leo Fischer' }, { value: 'amara', label: 'Amara Diallo' }];
const QUICK = ['A plug leaves today and is with you tomorrow.', 'I have changed it for you.', 'I will write to you the day it is back.'];

export function Help() {
  const [talks, setTalks] = useState(TALKS);
  const [part, setPart] = useState('open');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState('t1');
  const [types, setTypes] = useState<string | null>(null);
  const answered = useRef(new Set<string>());
  const talk = talks.find((one) => one.id === open)!;
  const shown = talks.filter((one) => one.state === part && `${one.who} ${one.about}`.toLowerCase().includes(search.trim().toLowerCase()));
  const change = (id: string, to: (one: Talk) => Talk) => setTalks((all) => all.map((one) => (one.id === id ? to(one) : one)));
  const say = (text: string) => {
    const { id, then } = talk;
    change(id, (one) => ({ ...one, lines: [...one.lines, { mine: true, text }] }));
    if (answered.current.has(id)) return;
    answered.current.add(id);
    setTimeout(() => setTypes(id), 700);
    setTimeout(() => (setTypes(null), change(id, (one) => ({ ...one, lines: [...one.lines, { mine: false, text: then }] }))), 2400);
  };
  const close = () => {
    change(open, (one) => ({ ...one, state: 'done' }));
    const next = shown.find((one) => one.id !== open);
    if (next) setOpen(next.id);
    toast.success(`Closed the talk with ${talk.who}`, { action: { label: 'Undo', onPress: () => (change(talk.id, (one) => ({ ...one, state: 'open' })), setOpen(talk.id)) } });
  };
  return (
    <div className="help">
      <nav aria-label="Talks">
        <Stack direction="row" justify="between" align="center"><Heading as="h1" size={2}>Questions</Heading><Badge>{talks.filter((one) => one.state === 'open').length}</Badge></Stack>
        <SearchInput aria-label="Search talks" placeholder="Search" value={search} onChange={setSearch} />
        <ToggleGroup label="Which talks" items={PARTS} value={[part]} onChange={([next]) => next && setPart(next)} variant="segmented" emptiable={false} size="sm" />
        <div className="help-list">
          {shown.map((one) => (
            <button key={one.id} type="button" aria-pressed={one.id === open} onClick={() => setOpen(one.id)}>
              <Item>
                <ItemMedia><Avatar name={one.who} size="sm" decorative /></ItemMedia>
                <ItemContent><ItemTitle>{one.who}</ItemTitle><ItemDescription>{one.about}</ItemDescription></ItemContent>
                <Stack gap={1} align="end"><Text as="span" size="xs" tone="muted">{one.wait}</Text>{one.hurry && <Badge size="sm" tone="danger">Hurry</Badge>}</Stack>
              </Item>
            </button>
          ))}
          {!shown.length && <Text tone="muted">Nothing waits here.</Text>}
        </div>
      </nav>
      <section aria-label={`Talk with ${talk.who}`} className="help-talk">
        <Stack direction="row" justify="between" align="center" gap={3}><Heading as="h2" size={3}>{talk.about}</Heading><Button size="sm" disabled={talk.state === 'done'} onPress={close}>Close it</Button></Stack>
        <MessageScroller key={talk.id} messages={{ label: 'Messages' }} className="help-lines">
          <Marker>Today</Marker>
          {talk.lines.map((line, i) => (
            <Message key={i} side={line.mine ? 'end' : 'start'}>
              {!line.mine && <MessageAvatar><Avatar name={talk.who} size="sm" /></MessageAvatar>}
              <MessageContent><Bubble>{line.text}</Bubble></MessageContent>
            </Message>
          ))}
          {types === talk.id && <TypingIndicator label={`${talk.who} is writing`} />}
        </MessageScroller>
        <Stack direction="row" gap={2} wrap>{QUICK.map((text) => <Button key={text} size="sm" onPress={() => say(text)}>{text}</Button>)}</Stack>
        <PromptInput key={`to-${talk.id}`} label="Your answer" placeholder={`Write to ${talk.who}`} attach onSubmit={({ text }) => say(text)} />
      </section>
      <aside aria-label="Customer" className="help-who">
        <Stack direction="row" gap={3} align="center"><Avatar name={talk.who} size="lg" decorative /><Stack gap={1}><Heading as="h2" size={3}>{talk.who}</Heading><Text size="sm" tone="muted">{talk.city}</Text></Stack></Stack>
        <Rating aria-label="How they rate the shop" value={talk.stars} readOnly />
        <DataList divided>
          <DataListItem><DataListLabel>Orders</DataListLabel><DataListValue>{talk.orders}</DataListValue></DataListItem>
          <DataListItem><DataListLabel>Writes in</DataListLabel><DataListValue>English</DataListValue></DataListItem>
        </DataList>
        <Select key={`who-${talk.id}`} aria-label="Who answers" items={TEAM} defaultValue="me" />
        <TagsInput key={talk.id} aria-label="Labels" defaultValue={[...talk.labels]} />
        <Heading as="h3" size={4}>Before</Heading>
        <EventTimeline aria-label="Before this talk">
          {['Ordered the desk lamp', 'Asked about colors', 'Opened an account'].map((what, i) => (
            <EventTimelineItem key={what}><EventTimelineMarker /><EventTimelineContent><EventTimelineTitle>{what}</EventTimelineTitle><EventTimelineTime dateTime={`2027-0${2 - Math.min(i, 1)}-0${8 - i}`}>{['Feb 8', 'Jan 7', 'Jan 6'][i]}</EventTimelineTime></EventTimelineContent></EventTimelineItem>
          ))}
        </EventTimeline>
      </aside>
    </div>
  );
}
