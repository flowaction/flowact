<script lang="ts" generics="Output">
  import type { FormProps } from '@flowact/ui';
  import { FORM_CLASS, FORM_START, mountForm, type Mounted } from '@flowact/ui/internal';
  import { onMount, type Snippet } from 'svelte';
  import type { HTMLFormAttributes } from 'svelte/elements';
  import { given } from './given.ts';

  const { schema, errors, validateOn, onSubmit, onBusyChange, form: link, children, class: extra, ...rest }: FormProps<Output> & { children: Snippet } & Omit<HTMLFormAttributes, 'children' | 'onsubmit'> = $props();
  let drawn = $state.raw(FORM_START);
  let form: HTMLFormElement;
  let mounted: Mounted | undefined;
  onMount(() => {
    mounted = mountForm<Output>(form, () => given({ schema, errors, validateOn, onSubmit, onBusyChange, form: link }) as FormProps<Output>, (next) => (drawn = next));
    return () => mounted?.stop();
  });
  $effect(() => {
    void errors;
    mounted?.update();
  });
</script>

<form {...rest} class={[FORM_CLASS.form, extra]} bind:this={form}>
  {#if drawn.rest.length > 0}
    <div class={FORM_CLASS.errors} role="alert" tabindex="-1">
      {#if drawn.rest.length === 1}
        {drawn.rest[0]}
      {:else}
        <ul>
          {#each drawn.rest as one (one)}<li>{one}</li>{/each}
        </ul>
      {/if}
    </div>
  {/if}
  {@render children()}
</form>
