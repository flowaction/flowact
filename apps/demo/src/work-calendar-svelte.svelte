<!-- The work calendar editor pages' value bound to the Svelte editor with `bind:value`, counting each `onChange`. -->
<script lang="ts">
  import type { CalendarSpec } from '@flowact/scheduling';
  import { WorkCalendarEditor } from '@flowact/svelte';
  import { changed, options, value, type Options } from './work-calendar-setup.ts';

  let v = $state.raw<CalendarSpec>(value());
  let o = $state.raw<Options>(options);

  export const bound = (): CalendarSpec => v;
  export const set = (next: CalendarSpec): void => void (v = next);
  export const tune = (next: Options): void => void (o = next);
</script>

<WorkCalendarEditor {...o} bind:value={v} onChange={changed} />
