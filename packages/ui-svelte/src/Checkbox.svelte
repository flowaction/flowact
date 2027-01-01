<script lang="ts">
  import { mountCheck, type CheckboxProps } from '@flowact/ui';
  import { adoptWith, CHOICE_STYLE, idList, ownName, mountMinus } from '@flowact/ui/internal';
  import { Checkbox } from '@ui-sdk/svelte/checkbox';
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import ChoiceRow from './ChoiceRow.svelte';

  // Children are a label with more than text, a link for instance. `parent` is the group's own first checkbox.
  let { checked = $bindable(), defaultChecked, indeterminate, onChange, label, description, size, variant, children, class: extra, id, parent, ...rest }: CheckboxProps & { children?: Snippet; class?: string; parent?: boolean } & Omit<HTMLButtonAttributes, keyof CheckboxProps | 'children' | 'class'> = $props();
  const made = $props.id();
  const text = $derived(children ?? label);
  const own = $derived(id ?? (text === undefined ? undefined : made));
  // The library keeps the last value it was given, so a checkbox that starts mixed and holds its own value would stay mixed.
  const now = $derived(checked ?? (indeterminate === undefined ? undefined : defaultChecked === true));
</script>

{#snippet control()}
  <Checkbox
    {...rest as object}
    {...own ? { id: own } : {}}
    {...text !== undefined ? ownName(own as string, rest) : {}}
    {...text !== undefined && description ? { 'aria-describedby': idList(rest['aria-describedby'], `${own}-desc`) } : {}}
    {...{ defaultChecked, parent } as object}
    class={text === undefined && extra ? `fs-check ${extra}` : 'fs-check'}
    data-size={size}
    bind:checked={() => (indeterminate ? 'indeterminate' : (now as boolean)), (next: boolean | 'indeterminate' | undefined) => {
      checked = next === true;
      onChange?.(checked);
    }}
    {@attach adoptWith(...CHOICE_STYLE)}
  >
    <span class="fs-check-on" {@attach mountCheck}></span><span class="fs-check-mixed" {@attach mountMinus}></span>
  </Checkbox>
{/snippet}

{#if text === undefined}
  {@render control()}
{:else}
  <ChoiceRow id={own as string} label={text} {description} {variant} class={extra} {control} />
{/if}
