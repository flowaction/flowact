<!-- Two tasks want the same person. The dialog says so before anything moves, and offers three ways out. -->
<script lang="ts">
  import {
    Alert,
    AlertDescription,
    AlertTitle,
    Badge,
    Button,
    Dialog,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    RadioGroup,
    Stack,
    toast,
  } from '@flowact/ui-svelte';

  const TASKS = [
    {
      id: 'glass',
      name: 'Install the glass',
      days: 'Jan 21 to Jan 28',
      who: 'Kenji Arai',
    },
    {
      id: 'repair',
      name: 'Repair at Pier 3',
      days: 'Jan 25 to Jan 26',
      who: 'Kenji Arai',
    },
  ];
  const WAYS = [
    {
      value: 'person',
      label: 'Give the repair to Ola',
      description: 'Ola is free on both days.',
    },
    {
      value: 'later',
      label: 'Move the repair to January 29',
      description: 'It is due on February 1.',
    },
    {
      value: 'both',
      label: 'Keep both',
      description: 'Kenji has 16 hours of work on two days.',
    },
  ];

  let way = $state('person');
  let done = $state<string>();
  let open = $state(false);
  const tasks = $derived(
    TASKS.map((one) =>
      one.id !== 'repair'
        ? one
        : done === 'person'
          ? { ...one, who: 'Ola Berg' }
          : done === 'later'
            ? { ...one, days: 'Jan 29 to Feb 1' }
            : one
    )
  );
  const clash = $derived(!done || done === 'both');
</script>

<Stack gap={3}>
  <ItemList divided>
    {#each tasks as one (one.id)}
      <li>
        <Item size="sm">
          <ItemContent>
            <ItemTitle>{one.name}</ItemTitle>
            <ItemDescription>{one.days}, {one.who}</ItemDescription>
          </ItemContent>
          {#if clash}
            <ItemActions>
              <Badge size="sm" tone="warning">Same person</Badge>
            </ItemActions>
          {/if}
        </Item>
      </li>
    {/each}
  </ItemList>
  <Stack direction="row" gap={2}>
    <Dialog
      title="Kenji is booked twice"
      size="sm"
      {open}
      onOpenChange={(next: boolean) => {
        open = next;
      }}
    >
      {#snippet trigger(props)}
        <Button variant="primary" disabled={!clash} {...props}>Solve it</Button>
      {/snippet}
      <Stack gap={4}>
        <Alert tone="warning">
          <AlertTitle>January 25 and 26</AlertTitle>
          <AlertDescription>
            Install the glass and Repair at Pier 3 are on the same days.
          </AlertDescription>
        </Alert>
        <RadioGroup
          label="What to do"
          items={WAYS}
          value={way}
          onChange={(next: string) => {
            way = next;
          }}
          variant="card"
        />
        <Stack direction="row" gap={2} justify="end">
          <Button
            variant="ghost"
            onPress={() => {
              open = false;
            }}
          >
            Not now
          </Button>
          <Button
            variant="primary"
            onPress={() => {
              done = way;
              open = false;
              toast.success(
                way === 'both' ? 'Both stay with Kenji' : 'Nobody is booked twice'
              );
            }}
          >
            Do it
          </Button>
        </Stack>
      </Stack>
    </Dialog>
    {#if done}
      <Button
        variant="ghost"
        onPress={() => {
          done = undefined;
        }}
      >
        Start again
      </Button>
    {/if}
  </Stack>
</Stack>
