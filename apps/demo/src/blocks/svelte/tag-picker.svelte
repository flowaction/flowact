<!-- Choose the labels of a task, or write a new one and it is made. -->
<script lang="ts">
  import {
    Button,
    Combobox,
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemTitle,
    Stack,
    Tag,
    Text,
  } from '@flowact/ui-svelte';

  const TONES = ['success', 'warning', 'info', 'danger'] as const;
  const TASKS = ['Install the glass', 'Connect the heating', 'Hang the lights'];

  let tags = $state.raw<readonly string[]>([
    'Outside',
    'Needs a crane',
    'Paid',
    'Waits for parts',
  ]);
  let on = $state.raw<Readonly<Record<string, readonly string[]>>>({
    [TASKS[0]!]: ['Outside', 'Needs a crane'],
    [TASKS[1]!]: ['Waits for parts'],
    [TASKS[2]!]: [],
  });
  let task = $state.raw(TASKS[0]!);
  const toneOf = (tag: string) => TONES[tags.indexOf(tag) % TONES.length]!;
  const put = (next: readonly string[]) => {
    on = { ...on, [task]: next };
  };
  const mine = $derived(on[task]!);
</script>

<Stack gap={3} style="max-inline-size: 620px; margin-inline: auto">
  {#each TASKS as name (name)}
    <Item variant="outline" size="sm" style="flex-wrap: wrap">
      <ItemContent style="flex: 1 1 170px">
        <ItemTitle>{name}</ItemTitle>
        <ItemDescription as="div">
          <Stack direction="row" gap={1} wrap>
            {#if on[name]!.length}{#each on[name]! as tag (tag)}{#if name === task}
                  <Tag
                    label={tag}
                    size="sm"
                    tone={toneOf(tag)}
                    removable
                    onRemove={() => put(mine.filter((one) => one !== tag))}
                  />
                {:else}
                  <Tag label={tag} size="sm" tone={toneOf(tag)} />
                {/if}
              {/each}
            {:else}No label yet{/if}
          </Stack>
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {#if name === task}
          <div style="inline-size: 200px">
            <Combobox
              aria-label={`Labels of ${name}`}
              size="sm"
              placeholder="Find or make a label"
              items={tags
                .filter((tag) => !mine.includes(tag))
                .map((tag) => ({ value: tag, label: tag }))}
              value={null}
              onChange={(tag) => tag && put([...mine, tag])}
              onCreate={(tag) => {
                const mineBefore = mine;
                tags = [...tags, tag];
                put([...mineBefore, tag]);
              }}
            />
          </div>
        {:else}
          <Button
            size="sm"
            variant="ghost"
            onPress={() => {
              task = name;
            }}
            aria-label={`Change the labels of ${name}`}
          >
            Change
          </Button>
        {/if}
      </ItemActions>
    </Item>
  {/each}
  <Text tone="muted" size="sm">{tags.length} labels in this project.</Text>
</Stack>
