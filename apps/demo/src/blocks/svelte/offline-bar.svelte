<!-- The connection is gone. Work goes on, and what waits is sent when it is back. -->
<script lang="ts">
  import {
    Alert,
    AlertDescription,
    AlertTitle,
    Badge,
    Button,
    Field,
    Form,
    Input,
    Item,
    ItemActions,
    ItemContent,
    ItemList,
    ItemTitle,
    Stack,
    Switch,
  } from '@flowact/ui-svelte';

  let online = $state(false);
  let notes = $state.raw<readonly { text: string; sent: boolean }[]>([
    { text: 'Three frames are out', sent: true },
    { text: 'The fourth is stuck', sent: false },
  ]);
  let text = $state('');
  const waiting = $derived(notes.filter(({ sent }) => !sent).length);
  // Stands in for your queue: with a connection, one note goes out after the other.
  $effect(() => {
    void notes;
    if (!online || !waiting) return;
    const timer = setTimeout(() => {
      notes = ((all) => {
        const at = all.findIndex(({ sent }) => !sent);
        return all.map((one, i) => (i === at ? { ...one, sent: true } : one));
      })(notes);
    }, 600);
    return () => clearTimeout(timer);
  });
</script>

<Stack gap={4} style="max-inline-size: 600px; margin-inline: auto">
  <Alert tone={!online ? 'warning' : waiting ? 'info' : 'success'} live="polite">
    <AlertTitle>
      {!online ? 'No connection' : waiting ? 'Sending' : 'Everything is sent'}
    </AlertTitle>
    <AlertDescription>
      {online
        ? `${waiting} still to go`
        : `Go on working. ${waiting} ${waiting === 1 ? 'note waits' : 'notes wait'} on this device.`}
    </AlertDescription>
  </Alert>
  <Switch
    label="Connected"
    checked={online}
    onChange={(next: boolean) => {
      online = next;
    }}
  />
  <Form
    onSubmit={() => {
      notes = [...notes, { text, sent: false }];
      text = '';
    }}
  >
    <Stack direction="row" gap={2} align="end">
      <div style="flex: 1">
        <Field label="Note" required>
          <Input
            autocomplete="off"
            value={text}
            onChange={(next: string) => {
              text = next;
            }}
          />
        </Field>
      </div>
      <Button type="submit">Add</Button>
    </Stack>
  </Form>
  <ItemList divided aria-label="Notes">
    {#each notes as { text, sent }, i (i)}
      <li>
        <Item size="sm">
          <ItemContent><ItemTitle>{text}</ItemTitle></ItemContent>
          <ItemActions>
            <Badge size="sm" tone={sent ? 'success' : 'warning'}>
              {sent ? 'Sent' : 'Waits'}
            </Badge>
          </ItemActions>
        </Item>
      </li>
    {/each}
  </ItemList>
</Stack>
