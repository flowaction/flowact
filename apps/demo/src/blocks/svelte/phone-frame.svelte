<!-- The frame of an app on a phone: a title on top, the pages at the thumb, one main action. -->
<script lang="ts">
  import {
    Avatar,
    Button,
    Drawer,
    Field,
    Form,
    Heading,
    IconButton,
    Input,
    Item,
    ItemContent,
    ItemList,
    ItemTitle,
    ScrollArea,
    Stack,
  } from '@flowact/ui-svelte';

  const PAGES = [
    {
      id: 'today',
      name: 'Today',
      icon: 'M5 7h14v12H5zM5 11h14M9 4v4M15 4v4',
      rows: [
        'Glass arrives, 08:30',
        'Look at the pump, 10:00',
        'Show Clara the door, 14:30',
      ],
    },
    {
      id: 'tasks',
      name: 'Tasks',
      icon: 'M5 12l4 4 10-10',
      rows: ['Install the glass', 'Connect the heating'],
    },
    {
      id: 'people',
      name: 'People',
      icon: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
      rows: ['Hana Seo', 'Kenji Arai', 'Ola Berg'],
    },
  ];

  let at = $state('today');
  let more = $state.raw<readonly string[]>([]);
  const { name, rows } = $derived(PAGES.find(({ id }) => id === at)!);
</script>

<div
  style="display: grid; grid-template-rows: auto 1fr auto; block-size: 520px; max-inline-size: 340px; margin-inline: auto; border: 1px solid var(--fs-border); border-radius: 24px; overflow: hidden"
>
  <Stack
    as="header"
    direction="row"
    gap={2}
    align="center"
    justify="between"
    style="padding: 16px 18px 10px"
  >
    <Heading as="h3" size={3}>{name}</Heading>
    <Avatar name="Hana Seo" size="sm" />
  </Stack>
  <div style="position: relative; min-block-size: 0">
    <ScrollArea label={name} style="block-size: 100%">
      <ItemList divided style="margin-inline: 12px">
        {#each [...(at === 'tasks' ? more : []), ...rows] as row, i (`${row} ${i}`)}
          <li>
            <Item size="sm">
              <ItemContent><ItemTitle>{row}</ItemTitle></ItemContent>
            </Item>
          </li>
        {/each}
      </ItemList>
    </ScrollArea>
    <Drawer title="New task">
      {#snippet trigger(props)}
        <IconButton
          label="New task"
          variant="primary"
          size="lg"
          style="position: absolute; inset-inline-end: 16px; inset-block-end: 16px; border-radius: 999px"
          {...props}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </IconButton>
      {/snippet}
      {#snippet children(close)}
        <Form
          onSubmit={({ task }) => {
            more = [String(task), ...more];
            at = 'tasks';
            close();
          }}
        >
          <Stack gap={4}>
            <Field label="What has to be done?" name="task" required>
              <Input autocomplete="off" />
            </Field>
            <Button type="submit" variant="primary">Add it</Button>
          </Stack>
        </Form>
      {/snippet}
    </Drawer>
  </div>
  <nav
    aria-label="Pages"
    style="display: grid; grid-template-columns: repeat(3, 1fr); border-block-start: 1px solid var(--fs-border)"
  >
    {#each PAGES as page (page.id)}
      <button
        type="button"
        aria-current={page.id === at ? 'page' : undefined}
        onclick={() => {
          at = page.id;
        }}
        style="display: grid; justify-items: center; gap: 4px; padding: 10px 0 14px; border: 0; background: transparent; color: {page.id ===
        at
          ? 'var(--fs-primary)'
          : 'var(--fs-muted-fg)'}; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d={page.icon} />
        </svg>
        {page.name}
      </button>
    {/each}
  </nav>
</div>
