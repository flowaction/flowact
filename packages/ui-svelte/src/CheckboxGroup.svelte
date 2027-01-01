<script lang="ts">
  import type { Attrs, CheckboxGroupProps } from '@flowact/ui';
  import { adoptWith, CHECKBOX_GROUP_MESSAGES, CHOICE_STYLE, choicesClass, groupAttrs } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { CheckboxGroup } from '@ui-sdk/svelte/checkbox';
  import type { HTMLAttributes } from 'svelte/elements';
  import Checkbox from './Checkbox.svelte';
  import GroupText from './GroupText.svelte';

  let { items, value = $bindable(), defaultValue, onChange, label, description, size, variant, selectAll, messages: said, class: extra, ...rest }: CheckboxGroupProps & { class?: string } & Omit<HTMLAttributes<HTMLDivElement>, keyof CheckboxGroupProps | 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('checkboxGroup', () => said));
  const id = $props.id();
  const look = $derived({ ...(size && { size }), ...(variant && { variant }) });
</script>

<CheckboxGroup
  {...rest as object}
  {...groupAttrs(id, { ...(label && { label }), ...(description && { description }) }, rest as Attrs)}
  {...{ defaultValue } as object}
  allValues={items.map((item) => item.value)}
  class={extra ? `${choicesClass()} ${extra}` : choicesClass()}
  bind:value={() => value as string[], (next: string[] | undefined) => {
    value = next ?? [];
    onChange?.(next ?? []);
  }}
  {@attach adoptWith(...CHOICE_STYLE)}
>
  <GroupText {id} {label} {description} />
  {#if selectAll}<Checkbox parent label={messages?.selectAll ?? CHECKBOX_GROUP_MESSAGES.selectAll} {...look} />{/if}
  {#each items as item (item.value)}
    <Checkbox value={item.value} label={item.label} {...item.description ? { description: item.description } : {}} disabled={item.disabled ?? false} {...look} {...selectAll ? { class: 'fs-choices-nested' } : {}} />
  {/each}
</CheckboxGroup>
