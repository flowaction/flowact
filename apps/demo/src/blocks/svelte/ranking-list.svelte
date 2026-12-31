<!-- Who or what is ahead, with a bar for each and how the place changed. -->
<script lang="ts">
  import {
    Badge,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Stack,
    Tabs,
    Text,
  } from '@flowact/ui-svelte';

  const LISTS = {
    Pages: [
      { name: '/plans', now: 4210, before: 2 },
      { name: '/', now: 3980, before: 1 },
      { name: '/docs/start', now: 2140, before: 3 },
      { name: '/contact', now: 960, before: 5 },
      { name: '/news', now: 610, before: 4 },
    ],
    Countries: [
      { name: 'Portugal', now: 5120, before: 1 },
      { name: 'Germany', now: 2890, before: 3 },
      { name: 'France', now: 2410, before: 2 },
      { name: 'Japan', now: 1130, before: 4 },
      { name: 'Norway', now: 350, before: 5 },
    ],
  } as const;
  const number = new Intl.NumberFormat('en-US');

  let name = $state<keyof typeof LISTS>('Pages');
  const list = $derived(LISTS[name]);
</script>

<Card style="max-inline-size: 560px; margin-inline: auto">
  <CardHeader><CardTitle as="h3">Visits this week</CardTitle></CardHeader>
  <CardContent>
    <Stack gap={4}>
      <Tabs
        label="By"
        items={Object.keys(LISTS).map((value) => ({ value, label: value }))}
        value={name}
        onChange={(next) => {
          name = next as keyof typeof LISTS;
        }}
      />
      <ol style="display: grid; gap: 6px; margin: 0; padding: 0; list-style: none">
        {#each list as one, i (one.name)}
          {@const up = one.before - i - 1}
          <li
            style="position: relative; display: flex; gap: 10px; align-items: center; padding: 8px 10px"
          >
            <div
              style="position: absolute; inset-block: 0; inset-inline-start: 0; inline-size: {(one.now /
                list[0].now) *
                100}%; border-radius: 4px; background: color-mix(in oklab, var(--fs-primary) 14%, transparent)"
            ></div>
            <Text style="position: relative; flex: 1">{one.name}</Text>
            {#if up !== 0}
              <Badge
                size="sm"
                tone={up > 0 ? 'success' : 'danger'}
                style="position: relative"
              >
                {up > 0 ? `Up ${up}` : `Down ${-up}`}
              </Badge>
            {/if}
            <Text weight="medium" style="position: relative">
              {number.format(one.now)}
            </Text>
          </li>
        {/each}
      </ol>
    </Stack>
  </CardContent>
</Card>
