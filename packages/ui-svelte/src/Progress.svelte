<script lang="ts">
  import { adoptWith, PROGRESS_CSS, progressView, splitControl, type ProgressProps } from '@flowact/ui';

  const { label, value, max, tone, size, hideLabel, showValue, formatValue, class: extra, ...native }: ProgressProps & { class?: string } & Record<string, unknown> = $props();
  const view = $derived(progressView({ label, value, max, tone, size, hideLabel, showValue, formatValue } as ProgressProps));
  const parts = $derived(splitControl(native));
</script>

<div {...parts.root} class={['fs-progress', extra]} {@attach adoptWith(PROGRESS_CSS)}>
  {#if view.head}
    <div class="fs-progress-head" aria-hidden="true">
      {#if !hideLabel}<span>{label}</span>{/if}
      {#if showValue}<span class="fs-progress-value">{view.text}</span>{/if}
    </div>
  {/if}
  <progress {...view.bar} {...parts.control} class="fs-progress-bar"></progress>
</div>
