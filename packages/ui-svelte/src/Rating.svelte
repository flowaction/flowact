<script lang="ts">
  import type { RatingProps } from '@flowact/ui';
  import { adoptWith, inputAttrs, RATING_CSS, ratingNames, STAR } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { Rating, RatingItem } from '@ui-sdk/svelte/rating';
  import type { Component } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { given } from './given.ts';
  import ItemIcon from './ItemIcon.svelte';

  let { value = $bindable(), defaultValue, onChange, icon = STAR, max, step, clearable, size, name, form, required, disabled, readOnly, messages: said, class: extra, ...rest }: RatingProps & { onChange?: (value: number | null) => void; icon?: string | Component } & Omit<HTMLAttributes<HTMLDivElement>, keyof RatingProps | 'children'> = $props();
  const messages = $derived.by(useMessages('rating', () => said));
  const names = $derived(ratingNames({ messages, readOnly }, rest));
</script>

<Rating
  {...names.rest as object}
  {...inputAttrs({ size })}
  {...given({ defaultValue, max, step, name, form, required, disabled, readOnly, deselectable: clearable })}
  bind:value={() => value as number | null, () => {}}
  getValueLabel={names.score}
  onValueChange={(next: number | null) => {
    value = next;
    onChange?.(next);
  }}
  class={['fs-rating', extra]}
  {@attach adoptWith(RATING_CSS)}
>
  <RatingItem class="fs-rating-star"><span class="fs-icon fs-rating-off"><ItemIcon {icon} /></span><span class="fs-icon fs-rating-on"><ItemIcon {icon} /></span></RatingItem>
</Rating>
