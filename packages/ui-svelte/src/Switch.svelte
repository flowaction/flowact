<script lang="ts">
  import { mountCheck, type SwitchProps } from '@flowact/ui';
  import { adoptWith, CHOICE_STYLE, idList, ownName, mountClose, mountSvg } from '@flowact/ui/internal';
  import { Switch } from '@ui-sdk/svelte/switch';
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import ChoiceRow from './ChoiceRow.svelte';

  let { checked = $bindable(), defaultChecked, onChange, icons, loading, readOnly, label, description, size, variant, children, class: extra, id, ...rest }: SwitchProps & { children?: Snippet; class?: string } & Omit<HTMLButtonAttributes, keyof SwitchProps | 'children' | 'class'> = $props();
  const made = $props.id();
  const text = $derived(children ?? label);
  const own = $derived(id ?? (text === undefined ? undefined : made));
  const drawn = $derived(typeof icons === 'object' ? { on: mountSvg(icons.on), off: mountSvg(icons.off) } : { on: mountCheck, off: mountClose });
</script>

{#snippet control()}
  <Switch
    {...rest as object}
    {...own ? { id: own } : {}}
    {...text !== undefined ? ownName(own as string, rest) : {}}
    {...text !== undefined && description ? { 'aria-describedby': idList(rest['aria-describedby'], `${own}-desc`) } : {}}
    {...{ defaultChecked } as object}
    readOnly={readOnly === true || loading === true}
    aria-busy={loading ? 'true' : undefined}
    class={text === undefined && extra ? `fs-switch ${extra}` : 'fs-switch'}
    data-size={size}
    bind:checked={() => checked as boolean, (next: boolean | undefined) => {
    checked = next === true;
    onChange?.(next === true);
  }}
    {@attach adoptWith(...CHOICE_STYLE)}
  >
    <i>{#if loading}<span class="fs-spinner" aria-hidden="true"></span>{:else if icons}<span class="fs-switch-on" {@attach drawn.on}></span><span class="fs-switch-off" {@attach drawn.off}></span>{/if}</i>
  </Switch>
{/snippet}

{#if text === undefined}
  {@render control()}
{:else}
  <ChoiceRow id={own as string} label={text} {description} {variant} class={extra} {control} />
{/if}
