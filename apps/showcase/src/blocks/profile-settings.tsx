/** Your picture, your name, and what the others see, with a card that shows it. */
import { Avatar, Button, Card, CardContent, Column, Columns, Field, FileUpload, Form, Input, Stack, Switch, Text, Textarea } from '@flowact/ui-react';
import { useState } from 'react';

const FIRST = { name: 'Hana Seo', role: 'Site lead', about: 'I open the site at eight.', mail: true };

export default function ProfileSettings() {
  const [saved, setSaved] = useState(FIRST);
  const [me, setMe] = useState(FIRST);
  const [src, setSrc] = useState<string>();
  const changed = JSON.stringify(me) !== JSON.stringify(saved);
  const pick = (file?: File) => {
    if (src) URL.revokeObjectURL(src);
    setSrc(file && URL.createObjectURL(file));
  };
  return (
    <Columns columns={{ base: 1, md: 5 }} gap={5}>
      <Column span={{ base: 1, md: 3 }}><Form onSubmit={() => setSaved(me)}><Stack gap={4}>
        <FileUpload aria-label="Your picture" accept="image/*" maxSize={2_000_000} variant="button" list={false} description="Up to 2 MB" onChange={(files) => pick(files.at(-1))} />
        <Field label="Name" required><Input autoComplete="name" value={me.name} onChange={(name) => setMe({ ...me, name })} /></Field>
        <Field label="What you do"><Input value={me.role} onChange={(role) => setMe({ ...me, role })} /></Field>
        <Field label="A few words"><Textarea rows={2} maxLength={80} value={me.about} onChange={(about) => setMe({ ...me, about })} /></Field>
        <Switch label="Show my address to the others" checked={me.mail} onChange={(mail) => setMe({ ...me, mail })} />
        <Stack direction="row" gap={2} align="center" justify="end"><Text role="status" size="sm" tone="muted" style={{ marginInlineEnd: 'auto' }}>{changed ? 'Not saved' : 'Saved'}</Text><Button variant="ghost" disabled={!changed} onPress={() => setMe(saved)}>Undo</Button><Button type="submit" variant="primary" disabled={!changed}>Save</Button></Stack>
      </Stack></Form></Column>
      <Column span={{ base: 1, md: 2 }}><Stack gap={2}><Text size="sm" tone="muted">What the others see</Text><Card><CardContent><Stack gap={3} align="center"><Avatar name={me.name || '?'} size="lg" decorative {...(src && { src: src })} /><Stack gap={0} align="center"><Text weight="medium">{me.name}</Text><Text size="sm" tone="muted">{me.role}</Text></Stack><Text style={{ textAlign: 'center', overflowWrap: 'anywhere' }}>{me.about}</Text>{me.mail && <Text size="sm" tone="muted">hana@example.com</Text>}</Stack></CardContent></Card></Stack></Column>
    </Columns>
  );
}
