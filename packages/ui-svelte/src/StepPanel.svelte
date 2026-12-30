<script lang="ts">
  import { StepperPanel } from '@ui-sdk/svelte/stepper';
  import { getContext, type Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  // The content of the step with the same `value`.
  const { value, class: extra, children, ...rest }: { value: string; children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'children'> = $props();
  const kept = getContext<(() => boolean) | undefined>('fs-stepper');
</script>

<StepperPanel {...rest as object} {value} keepMounted={kept?.() ?? false} class={extra ? `fs-step-panel ${extra}` : 'fs-step-panel'}>{@render children?.()}</StepperPanel>
