<!-- Write a task in one line. The day and the person are read out of it as you type. -->
<script lang="ts">
  import {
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
    Text,
  } from '@flowact/ui-svelte';

  const PEOPLE = ['Hana', 'Ola', 'Kenji', 'Ruth', 'Ines'];
  const DAYS = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'today',
    'tomorrow',
  ];
  interface Task {
    readonly name: string;
    readonly who?: string | undefined;
    readonly day?: string | undefined;
    readonly soon: boolean;
  }
  /** `Call Porto friday @kenji !` is a name, a day, a person, and a hurry. */
  function read(line: string): Task {
    const words = line.trim().split(/\s+/);
    const who = words
      .map((word) =>
        PEOPLE.find((name) => word.toLowerCase() === `@${name.toLowerCase()}`)
      )
      .find(Boolean);
    const day = words.find((word) => DAYS.includes(word.toLowerCase()));
    const name = words
      .filter(
        (word) =>
          word !== day &&
          word !== '!' &&
          word.toLowerCase() !== `@${who?.toLowerCase()}`
      )
      .join(' ');
    return {
      name,
      who,
      day: day && day[0]!.toUpperCase() + day.slice(1).toLowerCase(),
      soon: words.includes('!'),
    };
  }

  let line = $state('Call Porto Glass friday @kenji !');
  let tasks = $state.raw<readonly Task[]>([
    { name: 'Order the door', who: 'Ola', day: 'Monday', soon: false },
  ]);
  const task = $derived(read(line));
  const add = () => {
    if (!task.name) return;
    tasks = [task, ...tasks];
    line = '';
  };
</script>

<Stack gap={4} style="max-inline-size: 600px; margin-inline: auto">
  <Form onSubmit={add}>
    <Stack gap={2}>
      <Stack direction="row" gap={2} align="end">
        <div style="flex: 1">
          <Field label="New task" description="A day, @ and a name, ! when it is soon">
            <Input
              value={line}
              onChange={(next: string) => {
                line = next;
              }}
              autocomplete="off"
            />
          </Field>
        </div>
      </Stack>
      <Stack direction="row" gap={2} align="center" wrap style="min-block-size: 34px">
        <Text style="flex: 1" tone={!task.name ? ('muted' as const) : undefined}>
          {task.name || 'Write what has to be done'}
        </Text>
        {#if task.day}
          <Badge size="sm" tone="info">{task.day}</Badge>
        {/if}
        {#if task.who}
          <Badge size="sm" tone="primary">{task.who}</Badge>
        {/if}
        {#if task.soon}
          <Badge size="sm" tone="danger">Soon</Badge>
        {/if}
        <Button type="submit" size="sm" variant="primary" disabled={!task.name}>
          Add
        </Button>
      </Stack>
    </Stack>
  </Form>
  <ItemList divided aria-label="Tasks">
    {#each tasks as one, i (tasks.length - i)}
      <li>
        <Item size="sm">
          <ItemContent><ItemTitle>{one.name}</ItemTitle></ItemContent>
          <ItemActions>
            {#if one.day}
              <Badge size="sm" tone="info">{one.day}</Badge>
            {/if}
            {#if one.who}
              <Badge size="sm" tone="primary">{one.who}</Badge>
            {/if}
            {#if one.soon}
              <Badge size="sm" tone="danger">Soon</Badge>
            {/if}
          </ItemActions>
        </Item>
      </li>
    {/each}
  </ItemList>
</Stack>
