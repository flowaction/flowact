<!-- Actions that wait at the lower edge while the page scrolls, and say what they count. -->
<script lang="ts">
  import {
    Button,
    Checkbox,
    Heading,
    Progress,
    ScrollArea,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  const ROOMS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    name: `Room ${i + 1}`,
    panes: 2 + ((i * 5) % 4),
  }));

  let done = $state.raw<readonly number[]>([1, 2]);
  const panes = $derived(
    ROOMS.filter(({ id }) => done.includes(id)).reduce((sum, one) => sum + one.panes, 0)
  );
</script>

<div
  style="display: grid; grid-template-rows: minmax(0, 1fr) auto; block-size: 380px; max-inline-size: 520px; margin-inline: auto; border: 1px solid var(--fs-border); border-radius: 10px; overflow: hidden"
>
  <ScrollArea label="Rooms">
    <Stack gap={3} style="padding: 16px">
      <Heading as="h3" size={4}>Which rooms are measured?</Heading>
      {#each ROOMS as { id, name, panes: n } (id)}
        <Checkbox
          label={`${name}, ${n} panes`}
          checked={done.includes(id)}
          onChange={(on) => {
            done = on ? [...done, id] : done.filter((one) => one !== id);
          }}
        />
      {/each}
    </Stack>
  </ScrollArea>
  <Stack gap={2} style="padding: 12px; border-block-start: 1px solid var(--fs-border)">
    <Progress
      label="Rooms measured"
      hideLabel
      size="sm"
      value={done.length}
      max={ROOMS.length}
    />
    <Stack direction="row" gap={2} align="center" wrap>
      <Text role="status" size="sm" style="margin-inline-end: auto">
        {done.length} of {ROOMS.length} rooms, {panes} panes
      </Text>
      <Button
        size="sm"
        onPress={() => {
          done = done.length === ROOMS.length ? [] : ROOMS.map(({ id }) => id);
        }}
      >
        {done.length === ROOMS.length ? 'None' : 'All'}
      </Button>
      <Button
        size="sm"
        variant="primary"
        disabled={!done.length}
        onPress={() => void toast.success(`${panes} panes are ordered`)}
      >
        Order the glass
      </Button>
    </Stack>
  </Stack>
</div>
