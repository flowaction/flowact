<!-- A path where every step opens its neighbors, so you change the project without going back. -->
<script lang="ts">
  import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbList,
    Button,
    DropdownMenu,
    Heading,
    Item,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemTitle,
    Stack,
  } from '@flowact/ui-svelte';
  import { line } from '@flowact/theme/icons/line';

  const SITES: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
    Lisbon: {
      'Greenhouse retrofit': ['Plan', 'Files', 'Costs'],
      'West side': ['Plan', 'Files'],
    },
    Porto: { 'Pier 3': ['Plan', 'Costs'], 'Old market': ['Plan'] },
  };
  const asItems = (
    list: readonly string[],
    now: string,
    onChange: (to: string) => void
  ) => [
    {
      type: 'radio' as const,
      value: now,
      onChange,
      options: list.map((value) => ({ value, label: value })),
    },
  ];

  let path = $state.raw(['Lisbon', 'Greenhouse retrofit', 'Plan']);
  const [site, project, page] = $derived(path);
  const goSite = (to: string) => {
    const first = Object.keys(SITES[to]!)[0]!;
    path = [to, first, SITES[to]![first]![0]!];
  };
  const goProject = (to: string) => {
    path = [site!, to, SITES[site!]![to]!.includes(page!) ? page! : 'Plan'];
  };
  const steps = $derived([
    { now: site!, all: Object.keys(SITES), go: goSite, what: 'site' },
    { now: project!, all: Object.keys(SITES[site!]!), go: goProject, what: 'project' },
    {
      now: page!,
      all: SITES[site!]![project!]!,
      go: (to: string) => {
        path = [site!, project!, to];
      },
      what: 'page',
    },
  ]);
</script>

<Stack gap={5}>
  <Breadcrumb>
    <BreadcrumbList>
      {#each steps as { now, all, go, what }, i (what)}
        <BreadcrumbItem>
          {#if all.length > 1}
            <DropdownMenu items={asItems(all, now, go)}>
              {#snippet trigger(props)}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`${now}, change the ${what}`}
                  aria-current={i === 2 ? ('page' as const) : undefined}
                  {...props}
                >
                  {now}
                  <svg
                    viewBox="0 0 24 24"
                    width="14"
                    height="14"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  >
                    <path d={line.icons['chevron-down']!} />
                  </svg>
                </Button>
              {/snippet}
            </DropdownMenu>
          {:else}
            <span aria-current={i === 2 ? ('page' as const) : undefined}>{now}</span>
          {/if}
        </BreadcrumbItem>
      {/each}
    </BreadcrumbList>
  </Breadcrumb>
  <Stack gap={3}>
    <Heading as="h3" size={2}>{project}, {page}</Heading>
    <ItemList divided>
      {#each Object.entries(SITES[site!]!) as [name, pages] (name)}
        <li>
          <Item size="sm">
            <ItemContent>
              <ItemTitle>{name}</ItemTitle>
              <ItemDescription>{pages.join(', ')}</ItemDescription>
            </ItemContent>
          </Item>
        </li>
      {/each}
    </ItemList>
  </Stack>
</Stack>
