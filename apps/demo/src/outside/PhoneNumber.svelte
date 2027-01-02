<script lang="ts">
  import { Combobox, Field, FieldSet, Input } from '@flowact/ui-svelte';
  import { onMount, untrack } from 'svelte';
  import { countries, type CountryCode, leavePhone, movePhone, type Phone, startPhone, typePhone } from './phone.ts';
  import './phone.css';

  interface Props {
    label: string;
    /** The form sends the E.164 number under it. */
    name: string;
    /** The country of a number without `+`. */
    country: CountryCode;
    /** An E.164 number. */
    value?: string;
    preferred?: readonly CountryCode[];
    required?: boolean;
    disabled?: boolean;
    onchange?: (number: string) => void;
  }
  const { label, name, country, value = '', preferred, required = false, disabled = false, onchange }: Props = $props();
  let box: HTMLElement;
  const first = untrack(() => startPhone(value, country));
  let phone = $state.raw(first);
  const items = $derived(countries(preferred ? { preferred } : {}));
  const input = () => box.querySelector<HTMLInputElement>('input[type=tel]')!;
  const take = (next: Phone) => {
    const changed = next.value !== phone.value;
    phone = next;
    if (changed) onchange?.(next.value);
  };
  onMount(() => {
    const form = box.closest('form');
    const reset = () => void (phone = first);
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  });
</script>

<FieldSet legend={label} {disabled}>
  <div class="phone" bind:this={box}>
    <Field label="Country"><Combobox {items} value={phone.country} onChange={(next: string | null) => take(movePhone(input(), phone, next))} /></Field>
    <Field label="Number" {required}><Input type="tel" autocomplete="tel" dir="ltr" value={phone.text} onChange={() => take(typePhone(input(), phone))} onblur={() => take(leavePhone(input(), phone))} /></Field>
    <input type="hidden" {name} value={phone.value} {disabled} />
  </div>
</FieldSet>
