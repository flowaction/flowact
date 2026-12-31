<!-- Who works for whom. Fold a team, or find a person in it. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { SearchInput, Stack } from '@flowact/ui-svelte';
  import Member from './org-chart-member.svelte';

  interface Person {
    readonly name: string;
    readonly role: string;
    readonly team?: readonly Person[];
  }
  const TOP: Person = {
    name: 'Hana Seo',
    role: 'Site lead',
    team: [
      {
        name: 'Ola Berg',
        role: 'Wood',
        team: [
          { name: 'Lena Voss', role: 'Carpenter' },
          { name: 'Tomas Berg', role: 'Learns' },
        ],
      },
      {
        name: 'Kenji Arai',
        role: 'Glass',
        team: [{ name: 'Mei Tanaka', role: 'Glazier' }],
      },
      { name: 'Ruth Okafor', role: 'Heating' },
    ],
  };

  let word = $state('');
  let shut = $state.raw<readonly string[]>([]);
  let chart = $state<HTMLDivElement>();
  const look = $derived(word.trim().toLowerCase());
  // Where the chart is wider than its room, it opens on the person at the top.
  onMount(() => {
    const box = chart;
    if (box) box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
  });
</script>

<Stack gap={4}>
  <div style="inline-size: 240px; margin-inline: auto">
    <SearchInput
      aria-label="Find a person"
      placeholder="Find a person"
      value={word}
      onChange={(next: string) => {
        word = next;
      }}
    />
  </div>
  <div
    bind:this={chart}
    role="region"
    aria-label="People"
    tabindex={0}
    style="overflow-x: auto"
  >
    <ul
      style="inline-size: max-content; min-inline-size: 100%; margin: 0; padding: 4px; list-style: none"
    >
      <Member
        one={TOP}
        {look}
        {shut}
        onFold={(name) => {
          shut = shut.includes(name)
            ? shut.filter((one) => one !== name)
            : [...shut, name];
        }}
      />
    </ul>
  </div>
</Stack>
