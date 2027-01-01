<script lang="ts">
  import type { AccordionProps } from '@flowact/ui';
  import { accordionClass, ACCORDION_CSS, adoptWith } from '@flowact/ui/internal';
  import { Accordion } from '@ui-sdk/svelte/accordion';
  import { setContext, type Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  let { value = $bindable(), defaultValue, onChange, multiple, collapsible, disabled, variant, headingLevel, icon, iconPosition, keepMounted, hiddenUntilFound, class: extra, children, ...rest }: AccordionProps & { children?: Snippet; class?: string } & Omit<HTMLAttributes<HTMLDivElement>, keyof AccordionProps | 'class' | 'children'> = $props();
  setContext('fs-accordion', () => ({ level: headingLevel ?? 3, icon, iconPosition }));
</script>

<Accordion
  {...rest as object}
  {...{ defaultValue } as object}
  multiple={multiple === true}
  collapsible={collapsible !== false}
  disabled={disabled === true}
  keepMounted={keepMounted === true}
  hiddenUntilFound={hiddenUntilFound === true}
  class={[accordionClass(variant), disabled && 'is-disabled', extra].filter(Boolean).join(' ')}
  bind:value={() => value as string[], (next: string[] | undefined) => {
    value = next ?? [];
    onChange?.(next ?? []);
  }}
  {@attach adoptWith(ACCORDION_CSS)}
>
  {@render children?.()}
</Accordion>
