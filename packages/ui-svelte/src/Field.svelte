<script lang="ts">
  import type { FieldProps } from '@flowact/ui';
  import { asList, FIELD_CLASS, FIELD_START, fieldError, mountAlert, mountField, type Mounted } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Field, FieldDescription, FieldError, FieldLabel } from '@ui-sdk/svelte/field';
  import { onMount, type Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { given } from './given.ts';

  const {
    label,
    description,
    error,
    name,
    required,
    disabled,
    invalid,
    orientation,
    count,
    messages: said,
    children,
    class: extra,
    ...rest
  }: Omit<FieldProps, 'label' | 'description'> & { label?: string | Snippet; description?: string | Snippet; children: Snippet } & Omit<HTMLAttributes<HTMLDivElement>, 'children'> = $props();
  const messages = $derived.by(useMessages('field', () => said));
  let found = $state.raw(FIELD_START);
  const at: { root?: HTMLElement } = {};
  let mounted: Mounted | undefined;
  const hold = (el: HTMLElement) => {
    at.root = el;
  };
  const read = () => given({ name, required, count, messages }) as Pick<FieldProps, 'name' | 'required' | 'count' | 'messages'>;
  onMount(() => {
    mounted = mountField(at.root as HTMLElement, read, (state) => (found = state));
    return () => mounted?.stop();
  });
  $effect(() => {
    read();
    mounted?.update();
  });
  const own = $derived(asList(error));
  const errors = $derived(own.length ? own : found.errors);
</script>

{#snippet text(value: string | Snippet)}{#if typeof value === 'string'}{value}{:else}{@render value()}{/if}{/snippet}
<!-- Named apart: inside the Field below, a snippet called `children` would hide the prop of that name on the server. -->
{#snippet native(state: { message: string })}
  <span {@attach mountAlert}></span>
  <span>{state.message && (fieldError(at.root, messages) ?? state.message)}</span>
{/snippet}

<Field
  {...rest as object}
  {...given({ name })}
  disabled={disabled === true}
  {...errors.length > 0 || invalid === true ? { invalid: true } : {}}
  data-orientation={orientation === 'vertical' ? undefined : orientation}
  class={[FIELD_CLASS.root, extra]}
  {@attach hold}
>
  {#if label !== undefined}<FieldLabel class={FIELD_CLASS.label}>{@render text(label)}</FieldLabel>{/if}
  {@render children()}
  {#if description !== undefined}<FieldDescription class={FIELD_CLASS.help}>{@render text(description)}</FieldDescription>{/if}
  {#if count}<FieldDescription class={FIELD_CLASS.count}>{found.count}</FieldDescription>{/if}
  {#if errors.length > 0}
    <FieldError match class={FIELD_CLASS.error}>
      <span {@attach mountAlert}></span>
      {#if errors.length === 1}
        <span>{errors[0]}</span>
      {:else}
        <ul>
          {#each errors as one (one)}<li>{one}</li>{/each}
        </ul>
      {/if}
    </FieldError>
  {:else if invalid !== true}
    <FieldError class={FIELD_CLASS.error} children={native} />
  {/if}
</Field>
