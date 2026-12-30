<script lang="ts">
  import { mountCalendar, type DateValue } from '@flowact/ui';
  import DateField from './DateField.svelte';

  let { value = $bindable(), ...props }: { value?: DateValue } & Record<string, unknown> = $props();
</script>

<DateField bind:value {props} mount={mountCalendar} cls="fs-calendar" />
