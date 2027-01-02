<script lang="ts">
  import { ariaLabel, CLASS, type ComboboxManyProps, type Item, type ListEntry, mountCheck, mountChevron } from '@flowact/ui';
  import { adoptWith, boxAnchor, chosenIcon, COMBOBOX_CSS, COMBOBOX_MESSAGES, comboboxAnnouncement, comboboxClass, comboboxHighlight, comboboxStatus, controlAttrs, given, labelOf, listRows, mountCombobox, mountSvg, mountPlus, mountClose, searchReporter } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import {
    Combobox, ComboboxChip, ComboboxChipRemove, ComboboxChips, ComboboxClear, ComboboxContent, ComboboxCreate, ComboboxGroup, ComboboxGroupLabel, ComboboxInput, ComboboxItem,
    ComboboxItemIndicator, ComboboxItemText, ComboboxList, ComboboxSeparator, ComboboxStatus, ComboboxTrigger, ComboboxValue,
  } from '@ui-sdk/svelte/combobox';
  import { onMount, tick } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';

  // The union of index.ts, read as its widest member: the value goes through untouched.
  let {
    items, aria, placeholder, size, disabled, readOnly, required, invalid, clearable, name, form, labelFor, open = $bindable(), defaultOpen, onOpenChange,
    multiple, value = $bindable(), defaultValue, onChange, query = $bindable(), onQueryChange, onSearch, filter, status, onLoadMore, onCreate, freeText, messages: said, maxSelected, keepQuery, class: extra, style, ...rest
  }: ComboboxManyProps & Omit<HTMLInputAttributes, keyof ComboboxManyProps> = $props();
  const messages = $derived.by(useMessages('combobox', () => said));
  const words = $derived({ ...COMBOBOX_MESSAGES, ...messages });
  const search = searchReporter((text) => onSearch?.(text));
  const ghost = { class: 'fs-btn', 'data-variant': 'ghost', 'data-size': 'xs', 'data-icon': '' };
  let root: HTMLElement;
  const anchor = boxAnchor(() => root?.firstElementChild);
  onMount(() => {
    adoptWith(...COMBOBOX_CSS)(root);
    return mountCombobox(root);
  });

  // The input takes the chosen label at once. Showing the choice for one render and then what the app holds puts the old
  // label back when the app kept the old value.
  let picked = $state.raw<{ value: unknown } | null>(null);
  const change = (next: unknown) => {
    if (value !== undefined && !multiple) {
      picked = { value: next };
      void tick().then(() => (picked = null));
    }
    value = next as string[];
    onChange?.(next as string[]);
  };
</script>

{#snippet option(item: Item)}
  <ComboboxItem class={CLASS.option} value={item.value} label={item.label} {...item.keywords ? { keywords: [...item.keywords] } : {}} disabled={item.disabled ?? false}>
    {#if item.icon}<span class="fs-item-icon" {@attach mountSvg(item.icon)}></span>{/if}
    <span class={CLASS.optionLabel}><ComboboxItemText />{#if item.description}<span class="fs-item-desc">{item.description}</span>{/if}</span>
    <span class={CLASS.optionEnd}><ComboboxItemIndicator><span {@attach mountCheck}></span></ComboboxItemIndicator></span>
  </ComboboxItem>
{/snippet}

{#snippet input()}
  <ComboboxInput {...rest} {...controlAttrs({ aria, invalid })} {...given({ placeholder })} />
{/snippet}

<span class={[comboboxClass.root, extra]} {style} bind:this={root}>
  <Combobox
    {...given({ items, multiple, defaultValue, itemToLabel: labelOf({ items, labelFor }), disabled, readOnly, required, name, form, defaultOpen, filter, status, onLoadMore, maxSelected, keepQuery }) as object}
    bind:value={() => (picked ? picked.value : value) as never, change}
    bind:open={() => open as boolean, () => {}}
    bind:query={() => query as string, () => {}}
    onOpenChange={(next: boolean) => {
      open = next;
      onOpenChange?.(next);
      if (next) search.opened();
    }}
    onQueryChange={(next: string, details: { reason: string; composing: boolean }) => {
      query = next;
      onQueryChange?.(next);
      search.changed(next, details);
    }}
    autoHighlight={comboboxHighlight(freeText, multiple)}
    allowCustomValue={freeText === true}
    announcement={comboboxAnnouncement(messages) as never}
    pendingAnnouncement={words.creating}
    loop={false}
  >
    <span class={comboboxClass.box} data-size={size}>
      {#if multiple}
        <ComboboxChips class={comboboxClass.chips}>
          <ComboboxValue>
            {#snippet children(state)}
              {#each state.value as string[] as one, index (one)}
                <ComboboxChip value={one} class={comboboxClass.chip}>
                  <span>{state.labels[index]}</span>
                  <ComboboxChipRemove {...ghost} aria-label={words.remove(state.labels[index] as string)}><span class="fs-glyph" {@attach mountClose}></span></ComboboxChipRemove>
                </ComboboxChip>
              {/each}
            {/snippet}
          </ComboboxValue>
          {@render input()}
        </ComboboxChips>
      {:else}
        <ComboboxValue>
          {#snippet children(state)}
            {@const icon = chosenIcon(items, state.value)}
            {#if icon}<span class="fs-item-icon" {@attach mountSvg(icon)}></span>{/if}
          {/snippet}
        </ComboboxValue>
        {@render input()}
      {/if}
      {#if clearable}<ComboboxClear {...ghost} aria-label={words.clear}><span class="fs-glyph" {@attach mountClose}></span></ComboboxClear>{/if}
      <ComboboxTrigger {...ghost} aria-label={words.open}><span class="fs-glyph" {@attach mountChevron}></span></ComboboxTrigger>
    </span>
    <ComboboxContent class={comboboxClass.list} sideOffset={4} align="start" {anchor}>
      <ComboboxStatus class="fs-combo-status">
        {#snippet children(state)}
          {@const line = comboboxStatus(state, freeText, messages)}
          {#if line.loading}<span class="fs-spinner" data-size="sm" aria-hidden="true"></span>{/if}
          {#if line.text}<span class={line.quiet ? 'is-quiet' : undefined}>{line.text}</span>{/if}
        {/snippet}
      </ComboboxStatus>
      <ComboboxList class="fs-menu" aria-label={ariaLabel(aria) ?? rest['aria-label']}>
        {#snippet children(state)}
          {#each listRows(state.items as readonly ListEntry[]) as row (row.key)}
            {#if row.type === 'separator'}
              <ComboboxSeparator class="fs-sep" />
            {:else if row.type === 'group'}
              <ComboboxGroup class="fs-item-group">
                <ComboboxGroupLabel class="fs-menu-label">{row.label}</ComboboxGroupLabel>
                {#each row.items as item (item.value)}{@render option(item)}{/each}
              </ComboboxGroup>
            {:else}
              {#each row.items as item (item.value)}{@render option(item)}{/each}
            {/if}
          {/each}
          {#if onCreate}
            <ComboboxCreate class={CLASS.option} {onCreate}>
              {#snippet children(made)}
                <span class="fs-item-icon" {@attach mountPlus}></span>
                <span class={CLASS.optionLabel}>{made.error ? words.createError(made.query) : words.create(made.query)}</span>
              {/snippet}
            </ComboboxCreate>
          {/if}
        {/snippet}
      </ComboboxList>
    </ComboboxContent>
  </Combobox>
</span>
