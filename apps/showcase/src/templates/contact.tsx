/** One customer: who they are, what was said, and what is open, on one page. */
import { Avatar, Badge, Button, Checkbox, DataList, DataListItem, DataListLabel, DataListValue, EventTimeline, EventTimelineContent, EventTimelineDescription, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle, Heading, Input, Rating, Stack, Stat, StatLabel, StatValue, Stepper, TabPanel, Tabs, TagsInput, Text, Textarea } from '@flowact/ui-react';
import { useState } from 'react';

const STAGES = [{ value: 'talk', label: 'First talk' }, { value: 'visit', label: 'Visit' }, { value: 'offer', label: 'Offer' }, { value: 'signed', label: 'Signed' }];
const PAST = [['Call about the roof', 'Jan 19', 'She wants the west side first.'], ['Visit on site', 'Jan 14', 'Two cracked frames, photos are in Files.'], ['First mail', 'Jan 6', 'Found us through the Garden Society.']] as const;
const TODO = ['Send the second offer', 'Ask for the ground plan', 'Book the crane'];

export function Contact() {
  const [stage, setStage] = useState('offer');
  const [note, setNote] = useState('');
  const [past, setPast] = useState<readonly (readonly [string, string, string])[]>(PAST);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set(['Ask for the ground plan']));
  const keep = () => {
    if (!note.trim()) return;
    setPast([['Note', 'Today', note.trim()], ...past]);
    setNote('');
  };
  return (
    <div className="room contact">
      <aside aria-label="Customer">
        <Stack gap={3} align="center"><Avatar name="Clara Mendes" size="lg" decorative /><Stack gap={1} align="center"><Heading as="h1" size={2}>Clara Mendes</Heading><Text tone="muted">Greenhouse Society, Lisbon</Text></Stack><Rating aria-label="How sure we are" defaultValue={4} /></Stack>
        <DataList divided>{[['Mail', 'clara@example.com'], ['Phone', '+351 555 0142'], ['Since', 'January 2027'], ['Lead', 'Hana Seo']].map(([label, value]) => <DataListItem key={label}><DataListLabel>{label}</DataListLabel><DataListValue>{value}</DataListValue></DataListItem>)}</DataList>
        <TagsInput aria-label="Labels" defaultValue={['glass', 'heating']} />
      </aside>
      <section aria-label="Work with Clara">
        <Stepper label="Stage" items={STAGES} value={stage} onChange={setStage} />
        <div className="contact-stats"><Stat><StatLabel>Worth</StatLabel><StatValue>€48,200</StatValue></Stat><Stat><StatLabel>Chance</StatLabel><StatValue>{{ talk: 20, visit: 40, offer: 65, signed: 100 }[stage]}%</StatValue></Stat><Stat><StatLabel>Open tasks</StatLabel><StatValue>{TODO.length - done.size}</StatValue></Stat></div>
        <Tabs label="Clara" variant="underline" defaultValue="past" items={[{ value: 'past', label: 'History', count: past.length }, { value: 'todo', label: 'To do', count: TODO.length - done.size }, { value: 'form', label: 'Details' }]}>
          <TabPanel value="past"><Stack gap={4}>
            <Stack gap={2}><Textarea aria-label="New note" rows={2} placeholder="What did she say?" value={note} onChange={setNote} /><Stack direction="row"><Button size="sm" variant="primary" disabled={!note.trim()} onPress={keep}>Keep the note</Button></Stack></Stack>
            <EventTimeline aria-label="History">{past.map(([title, when, text], i) => <EventTimelineItem key={past.length - i} {...(i === 0 && { tone: 'success' as const })}><EventTimelineMarker /><EventTimelineContent><EventTimelineTitle>{title}</EventTimelineTitle><EventTimelineTime>{when}</EventTimelineTime><EventTimelineDescription>{text}</EventTimelineDescription></EventTimelineContent></EventTimelineItem>)}</EventTimeline>
          </Stack></TabPanel>
          <TabPanel value="todo"><Stack gap={3}>{TODO.map((one) => <Checkbox key={one} label={one} checked={done.has(one)} onChange={(on) => { const next = new Set(done); if (on === true) next.add(one); else next.delete(one); setDone(next); }} />)}{done.size === TODO.length && <Badge tone="success">Nothing is open</Badge>}</Stack></TabPanel>
          <TabPanel value="form"><Stack gap={3}><Input aria-label="Street" defaultValue="4 Garden Road" /><Input aria-label="City" defaultValue="Lisbon" /></Stack></TabPanel>
        </Tabs>
      </section>
    </div>
  );
}
