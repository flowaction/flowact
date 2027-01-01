<script lang="ts">
  import { mountCheck, type TagProps } from '@flowact/ui';
  import { adoptWith, mountClose, removeName, removeTag, TAG_STYLE, tagAttrs, tagClass, tagKey } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Toggle } from '@ui-sdk/svelte/toggle';
  import type { Component } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import ItemIcon from './ItemIcon.svelte';

  let { label, icon, tone, variant, size, removable, onRemove, selectable, selected = $bindable(), defaultSelected, onChange, disabled, messages: said, class: extra, onkeydown, ...rest }: TagProps<string | Component> & { class?: string } & Omit<HTMLAttributes<HTMLSpanElement>, keyof TagProps | 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('tag', () => said));
  const remove = () => onRemove?.();
</script>

<!-- svelte-ignore a11y_no_static_element_interactions: the keys come from the buttons inside. -->
<span
  {...rest}
  {...tagAttrs({ ...(tone && { tone }), ...(variant && { variant }), ...(size && { size }) })}
  class={[tagClass(disabled), extra]}
  onkeydown={(event) => {
    onkeydown?.(event);
    tagKey(event, { removable: removable === true, disabled: disabled === true }, remove);
  }}
  {@attach adoptWith(...TAG_STYLE)}
>
  {#if selectable}
    <Toggle class="fs-tag-press" disabled={disabled === true} {...{ defaultPressed: defaultSelected } as object} bind:pressed={() => selected as boolean, (next: boolean | undefined) => {
    selected = next === true;
    onChange?.(next === true);
  }}>
      <span class="fs-tag-on" {@attach mountCheck}></span>
      {#if icon !== undefined}<span class="fs-tag-icon fs-icon"><ItemIcon {icon} /></span>{/if}
      <span class="fs-tag-text">{label}</span>
    </Toggle>
  {:else}
    <ItemIcon {icon} /><span class="fs-tag-text">{label}</span>
  {/if}
  {#if removable}
    <button type="button" class="fs-tag-x" aria-label={removeName(label, messages)} {disabled} onclick={(event) => removeTag(event.currentTarget, remove)}><span class="fs-icon fs-icon-slot" {@attach mountClose}></span></button>
  {/if}
</span>
