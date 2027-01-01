<!-- What belongs to a record, by kind, with a way to add a link or cut it. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Combobox,
    Link,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const ALL = [
    { id: 'A-2044', name: 'Order A-2044', kind: 'Order' },
    { id: 'offer', name: 'Offer, glass', kind: 'File' },
    { id: 'permit', name: 'Permit 4410', kind: 'File' },
    { id: 'heating', name: 'Connect the heating', kind: 'Task' },
    { id: 'lights', name: 'Hang the lights', kind: 'Task' },
    { id: 'porto', name: 'Porto Glass', kind: 'Company' },
  ];

  let linked = $state.raw<readonly string[]>(['A-2044', 'offer', 'lights']);
  const rest = $derived(ALL.filter(({ id }) => !linked.includes(id)));
  const groups = $derived(
    [...new Set(ALL.map(({ kind }) => kind))]
      .map(
        (kind) =>
          [
            kind,
            ALL.filter((one) => one.kind === kind && linked.includes(one.id)),
          ] as const
      )
      .filter(([, list]) => list.length)
  );
  const cut = (id: string, name: string) => {
    const linkedBefore = linked;
    linked = linkedBefore.filter((one) => one !== id);
    toast(`${name} is no longer linked`, {
      action: {
        label: 'Undo',
        onPress: () => {
          linked = linkedBefore;
        },
      },
    });
  };
</script>

<Card style="max-inline-size: 520px; margin-inline: auto">
  <CardHeader><CardTitle as="h3">Belongs to Install the glass</CardTitle></CardHeader>
  <CardContent>
    <Stack gap={4}>
      {#each groups as [kind, list] (kind)}
        <Stack gap={1}>
          <Text size="sm" tone="muted">
            {kind}{list.length > 1 ? `, ${list.length}` : ''}
          </Text>
          {#each list as { id, name } (id)}
            <Stack direction="row" gap={2} align="center" justify="between">
              <Link href={`#${id}`} onclick={(event) => event.preventDefault()}>
                {name}
              </Link>
              <Button
                size="xs"
                variant="ghost"
                aria-label={`Cut the link to ${name}`}
                onPress={() => cut(id, name)}
              >
                Cut
              </Button>
            </Stack>
          {/each}
        </Stack>
      {/each}
      {#if !linked.length}
        <Text tone="muted">Nothing is linked yet.</Text>
      {/if}
      {#key linked.length}
        <Combobox
          aria-label="Link something"
          placeholder="Link something"
          items={rest.map(({ id, name, kind }) => ({
            value: id,
            label: name,
            description: kind,
          }))}
          value={null}
          onChange={(id) => {
            if (id) linked = [...linked, id];
          }}
        />
      {/key}
    </Stack>
  </CardContent>
</Card>
