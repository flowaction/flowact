<!-- A page before its first record: what will be here, and two ways to start. -->
<script lang="ts">
  import { line } from '@flowact/theme/icons/line';
  import {
    Button,
    Empty,
    EmptyActions,
    EmptyDescription,
    EmptyIcon,
    EmptyTitle,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
    toast,
  } from '@flowact/ui-svelte';

  const SAMPLE = [
    ['Site survey', 'January 11 to 13'],
    ['Order the glass', 'January 14 to 15'],
    ['Install the glass', 'January 21 to 28'],
  ];

  let tasks = $state.raw<readonly string[][]>([]);
</script>

{#if tasks.length}
  <Stack gap={3}>
    <ItemList divided>
      {#each tasks as [name, days] (name)}
        <li>
          <Item size="sm">
            <ItemContent>
              <ItemTitle>{name}</ItemTitle>
              <ItemDescription>{days}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button
                size="sm"
                variant="ghost"
                onPress={() => {
                  tasks = tasks.filter((one) => one[0] !== name);
                }}
                aria-label={`Delete ${name}`}
              >
                Delete
              </Button>
            </ItemActions>
          </Item>
        </li>
      {/each}
    </ItemList>
  </Stack>
{:else}
  <Empty style="margin-inline: auto">
    <EmptyIcon>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d={line.icons.calendar!} />
      </svg>
    </EmptyIcon>
    <EmptyTitle>No tasks yet</EmptyTitle>
    <EmptyDescription>
      Add the first one, or look around in a plan we made up.
    </EmptyDescription>
    <EmptyActions>
      <Button
        variant="primary"
        onPress={() => {
          tasks = [['New task', 'No date yet']];
          toast.success('New task added');
        }}
      >
        Add a task
      </Button>
      <Button
        onPress={() => {
          tasks = SAMPLE;
        }}
      >
        Use the example
      </Button>
    </EmptyActions>
  </Empty>
{/if}
