<!-- Earlier versions of a text: read what changed in each, and bring one back. -->
<script lang="ts">
  import {
    Avatar,
    Badge,
    Button,
    Card,
    CardContent,
    Column,
    Columns,
    Item,
    ItemContent,
    ItemDescription,
    ItemList,
    ItemMedia,
    ItemTitle,
    Stack,
    Text,
    toast,
  } from '@flowact/ui-svelte';

  interface Version {
    readonly id: number;
    readonly who: string;
    readonly when: string;
    readonly text: string;
  }
  const FIRST: readonly Version[] = [
    {
      id: 1,
      who: 'Hana Seo',
      when: 'January 12',
      text: 'We replace the glass of the roof. The work takes three weeks.',
    },
    {
      id: 2,
      who: 'Kenji Arai',
      when: 'January 14',
      text: 'We replace the glass of the roof and the east wall. The work takes three weeks.',
    },
    {
      id: 3,
      who: 'Hana Seo',
      when: 'January 18',
      text: 'We replace the glass of the roof and the east wall. The work takes four weeks and ends on February 5.',
    },
  ];
  /** The words of two texts in order, each kept, taken out, or put in. */
  function changes(before: string, after: string) {
    const a = before.split(' '),
      b = after.split(' ');
    const best = Array.from({ length: a.length + 1 }, () =>
      new Array<number>(b.length + 1).fill(0)
    );
    for (let i = a.length - 1; i >= 0; i--)
      for (let j = b.length - 1; j >= 0; j--)
        best[i]![j] =
          a[i] === b[j]
            ? best[i + 1]![j + 1]! + 1
            : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
    const out: { word: string; as: 'same' | 'out' | 'in' }[] = [];
    for (let i = 0, j = 0; i < a.length || j < b.length;) {
      if (i < a.length && j < b.length && a[i] === b[j])
        (out.push({ word: a[i++]!, as: 'same' }), j++);
      else if (i < a.length && (j === b.length || best[i + 1]![j]! >= best[i]![j + 1]!))
        out.push({ word: a[i++]!, as: 'out' });
      else out.push({ word: b[j++]!, as: 'in' });
    }
    return out;
  }

  let all = $state.raw(FIRST);
  let id = $state(3);
  const at = $derived(all.findIndex((one) => one.id === id));
  const shown = $derived(all[at]!);
  const now = $derived(all.at(-1)!);
  const back = () => {
    const shownBefore = shown;
    const next = { id: now.id + 1, who: 'You', when: 'Now', text: shownBefore.text };
    all = [...all, next];
    id = next.id;
    toast.success(`The text of ${shownBefore.when} is back`);
  };
</script>

<Columns columns={{ base: 1, md: 5 }} gap={5}>
  <Column span={{ base: 1, md: 2 }}>
    <ItemList>
      {#each [...all].reverse() as one (one.id)}
        <li>
          <Item
            as="button"
            type="button"
            size="sm"
            aria-current={one.id === id}
            onclick={() => {
              id = one.id;
            }}
            style="inline-size: 100%; background: {one.id === id
              ? 'var(--fs-item-active-bg)'
              : 'transparent'}"
          >
            <ItemMedia><Avatar name={one.who} size="sm" decorative /></ItemMedia>
            <ItemContent>
              <ItemTitle>
                {one.when}
                {#if one === now}
                  <Badge size="sm">Now</Badge>
                {/if}
              </ItemTitle>
              <ItemDescription>{one.who}</ItemDescription>
            </ItemContent>
          </Item>
        </li>
      {/each}
    </ItemList>
  </Column>
  <Column span={{ base: 1, md: 3 }}>
    <Card>
      <CardContent>
        <Stack gap={4}>
          <Text style="line-height: 1.7">
            {#each at ? changes(all[at - 1]!.text, shown.text) : shown.text
                  .split(' ')
                  .map( (word) => ({ word, as: 'same' as const }) ) as { word, as }, i (i)}
              <span>
                {#if as === 'out'}
                  <del style="color: var(--fs-muted-fg)">{word}</del>
                {:else if as === 'in'}
                  <ins style="font-weight: 600">{word}</ins>
                {:else}{word}{/if}{' '}
              </span>
            {/each}
          </Text>
          <Text tone="muted" size="sm">
            {at
              ? 'Underlined words are new, struck ones are gone.'
              : 'The first version.'}
          </Text>
          <Stack direction="row">
            <Button disabled={shown === now} onPress={back}>Bring this one back</Button>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  </Column>
</Columns>
