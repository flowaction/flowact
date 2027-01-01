<script lang="ts">
  import type { ChoiceVariant } from '@flowact/ui';
  import { choiceClass } from '@flowact/ui/internal';
  import type { Snippet } from 'svelte';

  // The label and the description beside a control.
  const { id, label, description, variant, class: extra, control }: { id: string; label: string | Snippet; description?: string | undefined; variant?: ChoiceVariant | undefined; class?: string | undefined; control: Snippet } = $props();
</script>

<span class={[choiceClass(variant), extra]}
  >{@render control()}<span class="fs-choice-text"
    ><label class="fs-choice-label" for={id} id="{id}-label">{#if typeof label === 'string'}{label}{:else}{@render label()}{/if}</label>{#if description}<span class="fs-choice-desc" id="{id}-desc">{description}</span>{/if}</span
  ></span
>
