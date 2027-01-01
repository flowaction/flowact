<!-- A long list under headings that stay in sight, with a way to jump to a letter. -->
<script lang="ts">
  import {
    Avatar,
    Button,
    Heading,
    Item,
    ItemContent,
    ItemMedia,
    ItemTitle,
    Stack,
  } from '@flowact/ui-svelte';

  const NAMES = [
    'Amara Diallo',
    'Clara Mendes',
    'Hana Seo',
    'Ines Moreau',
    'Kenji Arai',
    'Lena Voss',
    'Leo Fischer',
    'Mei Tanaka',
    'Ola Berg',
    'Oscar Lind',
    'Priya Nair',
    'Ruth Okafor',
    'Sara Costa',
    'Tomas Berg',
  ];
  const GROUPS = [...new Set(NAMES.map((name) => name[0]!))].map(
    (letter) => [letter, NAMES.filter((name) => name.startsWith(letter))] as const
  );

  let box = $state<HTMLDivElement>();
  let at = $state('A');
  const jump = (letter: string) => {
    const head = box!.querySelector<HTMLElement>(`[data-letter="${letter}"]`)!;
    box!.scrollTo({ top: head.offsetTop });
    at = letter;
  };
</script>

<Stack gap={3} style="max-inline-size: 420px; margin-inline: auto">
  <Stack direction="row" gap={1} wrap role="group" aria-label="Jump to a letter">
    {#each GROUPS as [letter] (letter)}
      <Button
        size="xs"
        variant={letter === at ? 'secondary' : 'ghost'}
        aria-pressed={letter === at}
        onPress={() => jump(letter)}
      >
        {letter}
      </Button>
    {/each}
  </Stack>
  <div
    bind:this={box}
    role="region"
    aria-label="People"
    tabindex={0}
    onscroll={(event) => {
      const { scrollTop, children } = event.currentTarget;
      const heads = [...children] as HTMLElement[];
      at =
        heads.filter((one) => one.offsetTop <= scrollTop + 2).at(-1)?.dataset[
          'letter'
        ] ?? 'A';
    }}
    style="position: relative; block-size: 320px; overflow-y: auto; border: 1px solid var(--fs-border); border-radius: 8px"
  >
    {#each GROUPS as [letter, names] (letter)}
      <section data-letter={letter}>
        <Heading
          as="h3"
          size={4}
          style="position: sticky; inset-block-start: 0; z-index: 1; padding: 6px 12px; background: var(--fs-bg); border-block-end: 1px solid var(--fs-border)"
        >
          {letter}
        </Heading>
        <ul style="margin: 0; padding: 0; list-style: none">
          {#each names as name (name)}
            <li>
              <Item size="sm">
                <ItemMedia><Avatar {name} size="sm" decorative /></ItemMedia>
                <ItemContent><ItemTitle>{name}</ItemTitle></ItemContent>
              </Item>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
</Stack>
