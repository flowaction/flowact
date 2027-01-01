/** A page of everything that happened: by kind, by day, read or kept for later. */
import { Avatar, Button, Empty, EmptyTitle, Heading, Item, ItemActions, ItemContent, ItemList, ItemMedia, ItemTitle, Stack, Switch, Tabs } from '@flowact/ui-react';
import { useState } from 'react';

const FIRST = [{ id: 1, kind: 'Tasks', who: 'Hana Seo', text: 'gave you Install the glass', day: 'Today', fresh: true, later: false }, { id: 2, kind: 'Talk', who: 'Ola Berg', text: 'asked you about the old frames', day: 'Today', fresh: true, later: false }, { id: 3, kind: 'Tasks', who: 'Ruth Okafor', text: 'moved Connect the heating', day: 'Yesterday', fresh: false, later: false }, { id: 4, kind: 'Bills', who: 'Clara Mendes', text: 'paid invoice 014', day: 'Yesterday', fresh: true, later: false }];
const KINDS = ['All', 'Tasks', 'Talk', 'Bills'];

export default function NotificationCenter() {
  const [news, setNews] = useState(FIRST);
  const [kind, setKind] = useState('All');
  const [later, setLater] = useState(false);
  const shown = news.filter((one) => one.later === later && (kind === 'All' || one.kind === kind));
  const put = (ids: readonly number[], next: Partial<(typeof FIRST)[number]>) => setNews(news.map((one) => (ids.includes(one.id) ? { ...one, ...next } : one)));
  const fresh = shown.filter((one) => one.fresh).map(({ id }) => id);
  return (
    <Stack gap={4} style={{ maxInlineSize: 680, marginInline: 'auto' }}>
      <Tabs label="Kinds" items={KINDS.map((value) => ({ value, label: value, count: news.filter((one) => one.fresh && !one.later && (value === 'All' || one.kind === value)).length }))} value={kind} onChange={setKind} />
      <Stack direction="row" gap={3} align="center" justify="between" wrap><Switch label="Kept for later" checked={later} onChange={setLater} /><Button size="sm" variant="ghost" disabled={!fresh.length} onPress={() => put(fresh, { fresh: false })}>I read these</Button></Stack>
      {shown.length ? [...new Set(shown.map((one) => one.day))].map((day) => <Stack key={day} gap={2}><Heading as="h3" size={4}>{day}</Heading><ItemList divided>{shown.filter((one) => one.day === day).map(({ id, who, text, fresh: isNew }) => <li key={id}><Item size="sm" style={{ flexWrap: 'wrap' }}><ItemMedia><Avatar name={who} size="sm" decorative /></ItemMedia><ItemContent style={{ flex: '1 1 180px' }}><ItemTitle style={{ whiteSpace: 'normal', fontWeight: isNew ? 700 : 400 }}>{who} {text}</ItemTitle></ItemContent><ItemActions><Button size="xs" variant="ghost" aria-label={`${isNew ? 'Read' : 'Not read'}: ${who} ${text}`} onPress={() => put([id], { fresh: !isNew })}>{isNew ? 'Read' : 'Not read'}</Button><Button size="xs" aria-label={`${later ? 'Back' : 'Later'}: ${who} ${text}`} onPress={() => put([id], { later: !later })}>{later ? 'Back' : 'Later'}</Button></ItemActions></Item></li>)}</ItemList></Stack>) : <Empty style={{ marginInline: 'auto' }}><EmptyTitle>{later ? 'Nothing is kept' : 'Nothing new here'}</EmptyTitle></Empty>}
    </Stack>
  );
}
