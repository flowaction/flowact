<script lang="ts">
  import { ariaLabel, CLASS, type Item, mountCheck, mountChevron, mountSelect, SELECT_MESSAGES, type SelectManyProps } from '@flowact/ui';
  import { adoptWith, chosenIcon, controlAttrs, given, labelOf, listRows, mountSvg, mountClose, SELECT_CSS } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Select, SelectClear, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectItemIndicator, SelectSeparator, SelectTrigger, SelectValue } from '@ui-sdk/svelte/select';
  import { onMount } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  // The union of index.ts, read as its widest member: the value goes through untouched.
  let {
    items, aria, placeholder, size, disabled, readOnly, required, invalid, clearable, name, form, labelFor, open = $bindable(), defaultOpen, onOpenChange,
    multiple, value = $bindable(), defaultValue, onChange, autoComplete, alignItemWithTrigger, messages: said, maxLabels, class: extra, style, ...rest
  }: SelectManyProps & Omit<HTMLButtonAttributes, keyof SelectManyProps> = $props();
  const messages = $derived.by(useMessages('select', () => said));
  const words = $derived({ ...SELECT_MESSAGES, ...messages });
  let root: HTMLElement;
  onMount(() => {
    adoptWith(SELECT_CSS)(root);
    return mountSelect(root);
  });
</script>

{#snippet option(item: Item)}
  <SelectItem class={CLASS.option} value={item.value} label={item.label} disabled={item.disabled ?? false}>
    {#if item.icon}<span class="fs-item-icon" {@attach mountSvg(item.icon)}></span>{/if}
    <span class={CLASS.optionLabel}>{item.label}{#if item.description}<span class="fs-item-desc">{item.description}</span>{/if}</span>
    <span class={CLASS.optionEnd}><SelectItemIndicator><span {@attach mountCheck}></span></SelectItemIndicator></span>
  </SelectItem>
{/snippet}

<span class={[CLASS.selectRoot, extra]} data-multiple={multiple ? '' : undefined} {style} bind:this={root}>
  <Select
    {...given({ items, multiple, defaultValue, itemToLabel: labelOf({ items, labelFor }), disabled, readOnly, required, name, form, autoComplete, defaultOpen }) as object}
    bind:value={() => value as never, (next: unknown) => {
      value = next as string[];
      onChange?.(next as string[]);
    }}
    bind:open={() => open as boolean, () => {}}
    onOpenChange={(next: boolean, details: { cancel: () => void }) => {
      if (next && readOnly) return details.cancel();
      open = next;
      onOpenChange?.(next);
    }}
    virtualFocus
    loop={false}
  >
    <SelectTrigger {...rest} {...controlAttrs({ aria, invalid, size })} class={CLASS.select}>
      <SelectValue class="fs-select-value" {...given({ maxLabels })} getMoreLabel={words.more}>
        {#snippet children(state)}
          {@const icon = chosenIcon(items, state.value)}
          {#if icon}<span class="fs-item-icon" {@attach mountSvg(icon)}></span>{/if}
          <span class={['fs-select-text', state.placeholder && 'is-placeholder']}>{state.placeholder ? (placeholder ?? words.placeholder) : state.label}</span>
        {/snippet}
      </SelectValue>
      <span class={CLASS.chevron} {@attach mountChevron}></span>
    </SelectTrigger>
    {#if clearable}
      <SelectClear class="fs-btn fs-select-clear" data-variant="ghost" data-size="xs" data-icon="" aria-label={words.clear}><span class="fs-glyph" {@attach mountClose}></span></SelectClear>
    {/if}
    <SelectContent class={CLASS.list} sideOffset={4} align="start" alignItemWithTrigger={alignItemWithTrigger ?? false} aria-label={ariaLabel(aria) ?? rest['aria-label']}>
      {#each listRows(items) as row (row.key)}
        {#if row.type === 'separator'}
          <SelectSeparator class="fs-sep" />
        {:else if row.type === 'group'}
          <SelectGroup class="fs-item-group">
            <SelectGroupLabel class="fs-menu-label">{row.label}</SelectGroupLabel>
            {#each row.items as item (item.value)}{@render option(item)}{/each}
          </SelectGroup>
        {:else}
          {#each row.items as item (item.value)}{@render option(item)}{/each}
        {/if}
      {/each}
    </SelectContent>
  </Select>
</span>
