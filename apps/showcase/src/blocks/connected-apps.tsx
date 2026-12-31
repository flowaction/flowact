/** Other apps that work with this one: what each may do, and how to cut it off. */
import { AlertDialog, Badge, Button, Dialog, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

interface App { readonly id: string; readonly name: string; readonly text: string; readonly may: readonly string[]; readonly on: boolean; readonly broken?: boolean }
const FIRST: readonly App[] = [{ id: 'mail', name: 'Mail', text: 'Letters become tasks', may: ['Read letters you mark', 'Write drafts'], on: true }, { id: 'books', name: 'Bookkeeping', text: 'Invoices go over by themselves', may: ['Read invoices'], on: true, broken: true }, { id: 'calendar', name: 'Calendar', text: 'Meetings on both sides', may: ['Read your calendar', 'Add meetings'], on: false }];

export default function ConnectedApps() {
  const [apps, setApps] = useState(FIRST);
  const [asking, setAsking] = useState<App>();
  const put = (id: string, next: Partial<App>) => setApps(apps.map((one) => (one.id === id ? { ...one, ...next } : one)));
  return (
    <Stack gap={3} style={{ maxInlineSize: 640, marginInline: 'auto' }}>
      <ItemList divided>{apps.map((app) => (
        <li key={app.id}><Item style={{ flexWrap: 'wrap' }}><ItemContent style={{ flex: '1 1 200px' }}><ItemTitle>{app.name}{app.on && <Badge size="sm" tone={app.broken ? 'danger' : 'success'}>{app.broken ? 'Has to sign in again' : 'Connected'}</Badge>}</ItemTitle><ItemDescription>{app.text}</ItemDescription></ItemContent>
          <ItemActions>{app.on ? <>{app.broken && <Button size="sm" variant="primary" aria-label={`Sign in again: ${app.name}`} onPress={() => put(app.id, { broken: false })}>Sign in again</Button>}<AlertDialog title={`Cut off ${app.name}?`} description="What it brought so far stays." tone="danger" messages={{ confirm: 'Cut it off' }} onConfirm={() => put(app.id, { on: false, broken: false })} trigger={<Button size="sm" aria-label={`Cut off ${app.name}`}>Cut off</Button>} /></> : <Button size="sm" aria-label={`Connect ${app.name}`} onPress={() => setAsking(app)}>Connect</Button>}</ItemActions></Item></li>
      ))}</ItemList>
      <Dialog title={`Connect ${asking?.name ?? ''}`} size="sm" open={!!asking} onOpenChange={(open) => !open && setAsking(undefined)}><Stack gap={4}><Text>It will be able to:</Text><ul style={{ margin: 0, paddingInlineStart: 20 }}>{asking?.may.map((one) => <li key={one}>{one}</li>)}</ul><Stack direction="row" gap={2} justify="end"><Button variant="ghost" onPress={() => setAsking(undefined)}>Not now</Button><Button variant="primary" onPress={() => (put(asking!.id, { on: true }), setAsking(undefined))}>Allow it</Button></Stack></Stack></Dialog>
    </Stack>
  );
}
