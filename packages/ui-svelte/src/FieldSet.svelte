<script lang="ts">
  import type { FieldSetProps } from '@flowact/ui';
  import { adoptWith, FIELD_CLASS, FORM_FIELD_CSS } from '@flowact/ui/internal';
  import { FieldDescription, FieldLegend, FieldSet } from '@ui-sdk/svelte/field';
  import type { Snippet } from 'svelte';
  import type { HTMLFieldsetAttributes } from 'svelte/elements';

  const { legend, description, disabled, children, class: extra, ...rest }: FieldSetProps & { children: Snippet } & Omit<HTMLFieldsetAttributes, 'children' | 'disabled'> = $props();
</script>

<FieldSet {...rest as object} disabled={disabled === true} class={[FIELD_CLASS.set, extra]} {@attach adoptWith(FORM_FIELD_CSS)}>
  <FieldLegend class={FIELD_CLASS.legend}>{legend}</FieldLegend>
  {#if description !== undefined}<FieldDescription class={FIELD_CLASS.help}>{description}</FieldDescription>{/if}
  {@render children()}
</FieldSet>
