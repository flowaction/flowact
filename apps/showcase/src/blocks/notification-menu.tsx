/** The bell of an app: how much is new, the news itself, and one press to have read it all. */
import { Avatar, Button, IconButton, Indicator, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemMedia, ItemTitle, Popover, Stack, Switch, Text } from '@flowact/ui-react';
import { useState } from 'react';

const NEWS = [{ id: 1, who: 'Hana Seo', text: 'gave you Install the glass', when: '5 minutes ago' }, { id: 2, who: 'Ola Berg', text: 'wrote in Delivery of the glass', when: 'An hour ago' }, { id: 3, who: 'Ruth Okafor', text: 'moved Connect the heating to Thursday', when: 'Yesterday' }, { id: 4, who: 'Ines Moreau', text: 'joined the project', when: 'Monday' }];

export default function NotificationMenu() {
  const [fresh, setFresh] = useState<readonly number[]>([1, 2, 3]);
  const [only, setOnly] = useState(false);
  const shown = NEWS.filter(({ id }) => !only || fresh.includes(id));
  return (
    <Stack direction="row" gap={3} align="center" justify="between">
      <Text weight="medium">Greenhouse retrofit</Text>
      <Indicator count={fresh.length} label={`${fresh.length} new`}><Popover title="News" align="end" trigger={
        <IconButton label="News"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9M10 20a2 2 0 0 0 4 0" /></svg></IconButton>
      }>
        <Stack gap={3} style={{ inlineSize: 'min(360px, 80vw)' }}>
          <Stack direction="row" gap={3} align="center" justify="between"><Switch label="Only new" size="sm" checked={only} onChange={setOnly} /><Button size="sm" variant="ghost" disabled={!fresh.length} onPress={() => setFresh([])}>I read them all</Button></Stack>
          {shown.length ? <ItemList divided>{shown.map(({ id, who, text, when }) => <li key={id}><Item size="sm"><ItemMedia><Avatar name={who} size="sm" decorative /></ItemMedia><ItemContent><ItemTitle style={{ whiteSpace: 'normal' }}>{who} {text}</ItemTitle><ItemDescription>{when}</ItemDescription></ItemContent>{fresh.includes(id) && <ItemActions><Button size="xs" onPress={() => setFresh(fresh.filter((one) => one !== id))} aria-label={`I read: ${who} ${text}`}>Read</Button></ItemActions>}</Item></li>)}</ItemList> : <Text tone="muted">Nothing new.</Text>}
        </Stack>
      </Popover></Indicator>
    </Stack>
  );
}
