<!-- Files as tiles, to choose several and do one thing with them. -->
<script lang="ts">
  import {
    Badge,
    Button,
    Card,
    CardContent,
    Checkbox,
    Empty,
    EmptyActions,
    EmptyTitle,
    NativeSelect,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const FILES = [
    { name: 'Roof, east side.pdf', size: 2.4, kind: 'PDF' },
    { name: 'West bay.jpg', size: 4.1, kind: 'JPG' },
    { name: 'Costs.xlsx', size: 0.3, kind: 'XLSX' },
    { name: 'Permit 4410.pdf', size: 0.8, kind: 'PDF' },
    { name: 'Pump.jpg', size: 3.2, kind: 'JPG' },
    { name: 'Offer, glass.pdf', size: 0.5, kind: 'PDF' },
  ];
  const TONE = { PDF: 'danger', JPG: 'info', XLSX: 'success' } as Readonly<
    Record<string, 'danger' | 'info' | 'success'>
  >;
  const SORTS = [
    { value: 'name', label: 'By name' },
    { value: 'size', label: 'Largest first' },
  ];

  let files = $state.raw(FILES);
  let chosen = $state.raw<readonly string[]>(['West bay.jpg']);
  let sort = $state('name');
  const shown = $derived(
    [...files].sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name) : b.size - a.size
    )
  );
  const size = $derived(
    files
      .filter(({ name }) => chosen.includes(name))
      .reduce((sum, one) => sum + one.size, 0)
  );
  const remove = () => {
    const chosenBefore = chosen;
    const filesBefore = files;
    files = filesBefore.filter(({ name }) => !chosenBefore.includes(name));
    chosen = [];
    toast(`${chosenBefore.length} removed`, {
      action: {
        label: 'Undo',
        onPress: () => {
          files = filesBefore;
        },
      },
    });
  };
</script>

<Stack gap={4}>
  <Stack direction="row" gap={2} align="center" wrap>
    <Text role="status" size="sm" tone="muted" style="margin-inline-end: auto">
      {chosen.length
        ? `${chosen.length} chosen, ${size.toFixed(1)} MB`
        : `${files.length} files`}
    </Text>
    <Button
      size="sm"
      disabled={!chosen.length}
      onPress={() => void toast(`${chosen.length} files on their way`)}
    >
      Download
    </Button>
    <Button size="sm" disabled={!chosen.length} onPress={remove}>Remove</Button>
    <div style="inline-size: 140px">
      <NativeSelect
        size="sm"
        aria-label="Order of the files"
        items={SORTS}
        value={sort}
        onChange={(next: string) => {
          sort = next;
        }}
      />
    </div>
  </Stack>
  <ul
    style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none"
  >
    {#each shown as { name, size: mb, kind } (name)}
      {@const on = chosen.includes(name)}
      <li>
        <Card style="outline: {on ? '2px solid var(--fs-primary)' : ''}">
          <CardContent>
            <Stack gap={3}>
              <div
                style="display: grid; place-items: center; block-size: 72px; border-radius: 6px; background: var(--fs-item-active-bg)"
              >
                <Badge tone={TONE[kind]!}>{kind}</Badge>
              </div>
              <Checkbox
                label={name}
                checked={on}
                onChange={(next) => {
                  chosen = next
                    ? [...chosen, name]
                    : chosen.filter((one) => one !== name);
                }}
              />
              <Text size="sm" tone="muted">{mb} MB</Text>
            </Stack>
          </CardContent>
        </Card>
      </li>
    {/each}
  </ul>
  {#if !files.length}
    <Empty style="margin-inline: auto">
      <EmptyTitle>No files left</EmptyTitle>
      <EmptyActions>
        <Button
          onPress={() => {
            files = FILES;
          }}
        >
          Bring them back
        </Button>
      </EmptyActions>
    </Empty>
  {/if}
</Stack>
