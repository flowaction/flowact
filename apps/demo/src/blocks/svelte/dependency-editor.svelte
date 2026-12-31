<!-- What a task waits for, how long after, and the date that follows. The plan moves with it. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import {
    Button,
    Combobox,
    Heading,
    IconButton,
    NumberInput,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableScroll,
    Text,
    VisuallyHidden,
  } from '@flowact/ui-svelte';
  import type { Predecessor } from '@flowact/scheduling';
  import { DAY, dayText, isTask, makePlan } from './plan.ts';

  const KINDS = [
    { value: 'FS', label: 'starts after it ends' },
    { value: 'SS', label: 'starts with it' },
    { value: 'FF', label: 'ends with it' },
  ];
  const ID = 'lights';

  const { store } = makePlan();
  let version = $state(0);
  onMount(() =>
    store.subscribe(() => {
      version++;
    })
  );
  // The store as it is now: what reads it here is drawn again when it changes.
  const live = () => (void version, store);
  const task = $derived(live().get(ID)!);
  const links = $derived(task.preds ?? []);
  const free = $derived(
    live()
      .ids()
      .map((id) => live().get(id)!)
      .filter(
        (one) =>
          isTask(one) &&
          one.id !== ID &&
          one.id !== 'check' &&
          !links.some(({ source }) => source === one.id)
      )
      .map((one) => ({ value: one.id, label: one.name }))
  );
  const write = (preds: readonly Predecessor[]) => {
    store.transact((draft) => draft.update(ID, { preds }));
  };
  const change = (at: number, next: Partial<Predecessor>) =>
    write(links.map((one, i) => (i === at ? { ...one, ...next } : one)));
</script>

<Stack gap={4}>
  <Stack gap={1}>
    <Heading as="h3" size={3}>{task.name}</Heading>
    <Text tone="muted" role="status">{dayText(task.start)} to {dayText(task.end)}</Text>
  </Stack>
  {#if links.length}
    <TableScroll label="Waits for">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Waits for</TableHead>
            <TableHead>How</TableHead>
            <TableHead>Days between</TableHead>
            <TableHead><VisuallyHidden>Remove</VisuallyHidden></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each links as link, i (String(link.source))}
            {@const name = live().get(link.source)!.name}
            <TableRow>
              <TableCell>{name}</TableCell>
              <TableCell>
                <Select
                  aria-label={`How it waits for ${name}`}
                  size="sm"
                  items={KINDS}
                  value={link.type ?? 'FS'}
                  onChange={(type) =>
                    type &&
                    change(i, { type: type as NonNullable<Predecessor['type']> })}
                />
              </TableCell>
              <TableCell>
                <div style="inline-size: 96px">
                  <NumberInput
                    aria-label={`Days after ${name}`}
                    size="sm"
                    min={-5}
                    max={20}
                    value={(link.lag ?? 0) / DAY}
                    onChange={(days) => change(i, { lag: (days ?? 0) * DAY })}
                  />
                </div>
              </TableCell>
              <TableCell align="end">
                <IconButton
                  size="sm"
                  variant="ghost"
                  label={`Do not wait for ${name}`}
                  onPress={() => write(links.filter((one) => one !== link))}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </IconButton>
              </TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </TableScroll>
  {:else}
    <Text tone="muted">It waits for nothing and can start with the project.</Text>
  {/if}
  <Stack direction="row" gap={2} wrap>
    <Combobox
      aria-label="Wait for another task"
      placeholder="Wait for another task"
      items={free}
      value={null}
      onChange={(source) => source && write([...links, { source }])}
    />
    <Button disabled={!live().canUndo} onPress={() => void store.undo()}>Undo</Button>
  </Stack>
</Stack>
