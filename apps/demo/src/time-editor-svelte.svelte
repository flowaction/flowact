<!-- The time value editor pages' values bound to the Svelte editors with `bind:value`, counting each `onChange`. -->
<script lang="ts">
  import { DurationEditor, RecurrenceEditor, TimeEditor, TimeRangeEditor } from '@flowact/svelte';
  import { changed, DURATION_KEYS, options, RANGE_KEYS, TIME_KEYS, values, type Options, type Values } from './time-editor-setup.ts';

  let v = $state(values());
  let o = $state.raw(options);

  export const bound = (): Values => $state.snapshot(v) as Values;
  export const set = (next: Values): void => void (v = next);
  export const tune = (next: Options): void => void (o = next);
</script>

{#each TIME_KEYS as k (k)}
  <p><span>{o.times[k].label}</span> <TimeEditor {...o.times[k]} bind:value={v.times[k]} onChange={changed} /></p>
{/each}
{#each RANGE_KEYS as k (k)}
  <p><span>{o.ranges[k].label}</span> <TimeRangeEditor {...o.ranges[k]} bind:value={v.ranges[k]} onChange={changed} /></p>
{/each}
{#each DURATION_KEYS as k (k)}
  <p><span>{o.durations[k].label}</span> <DurationEditor {...o.durations[k]} bind:value={v.durations[k]} onChange={changed} /></p>
{/each}
<RecurrenceEditor {...o.repeat} bind:value={v.repeat} onChange={changed} />
