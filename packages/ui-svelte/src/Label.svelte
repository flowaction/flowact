<script lang="ts">
  import { adoptWith, LABEL_CSS } from '@flowact/ui/internal';
  import { Label } from '@ui-sdk/svelte/label';
  import type { Snippet } from 'svelte';
  import type { HTMLLabelAttributes } from 'svelte/elements';

  const { required, children, class: extra, ...rest }: { required?: boolean; children: Snippet } & Omit<HTMLLabelAttributes, 'children'> = $props();
</script>

<Label {...required ? { 'data-required': '' } : {}} {...rest as object} class={['fs-label', extra]} {@attach adoptWith(LABEL_CSS)}>{@render children()}</Label>
