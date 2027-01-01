<script lang="ts">
  import type { Attrs, RadioGroupProps } from '@flowact/ui';
  import { adoptWith, CHOICE_STYLE, choicesClass, groupAttrs } from '@flowact/ui/internal';
  import { Radio, RadioGroup } from '@ui-sdk/svelte/radio';
  import type { HTMLAttributes } from 'svelte/elements';
  import ChoiceRow from './ChoiceRow.svelte';
  import GroupText from './GroupText.svelte';

  let { items, value = $bindable(), defaultValue, onChange, label, description, orientation, size, variant, class: extra, ...rest }: RadioGroupProps & { class?: string } & Omit<HTMLAttributes<HTMLDivElement>, keyof RadioGroupProps | 'class' | 'children'> = $props();
  const id = $props.id();
</script>

<RadioGroup
  {...rest as object}
  {...groupAttrs(id, { ...(label && { label }), ...(description && { description }) }, rest as Attrs)}
  {...{ defaultValue } as object}
  class={extra ? `${choicesClass(orientation)} ${extra}` : choicesClass(orientation)}
  bind:value={() => value as string | null, (next: string | null | undefined) => {
    // A form reset of a group without a default clears it.
    value = next ?? null;
    if (typeof next === 'string') onChange?.(next);
  }}
  {@attach adoptWith(...CHOICE_STYLE)}
>
  <GroupText {id} {label} {description} />
  {#each items as item, index (item.value)}
    <ChoiceRow id="{id}-{index}" label={item.label} description={item.description} {variant}>
      {#snippet control()}
        <Radio class="fs-radio" id="{id}-{index}" value={item.value} disabled={item.disabled ?? false} data-size={size} aria-describedby={item.description ? `${id}-${index}-desc` : undefined} />
      {/snippet}
    </ChoiceRow>
  {/each}
</RadioGroup>
