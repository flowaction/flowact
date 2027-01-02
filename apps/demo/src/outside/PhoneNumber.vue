<script setup lang="ts">
import { Combobox, Field, FieldSet, Input } from '@flowact/ui-vue';
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue';
import { countries, type CountryCode, leavePhone, movePhone, type Phone, startPhone, typePhone } from './phone.ts';
import './phone.css';

const props = defineProps<{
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
}>();
const emit = defineEmits<{ change: [number: string] }>();

const box = useTemplateRef<HTMLElement>('box');
const first = startPhone(props.value ?? '', props.country);
const phone = shallowRef(first);
const items = countries(props.preferred ? { preferred: props.preferred } : {});
const input = () => box.value!.querySelector<HTMLInputElement>('input[type=tel]')!;
const take = (next: Phone) => {
  const changed = next.value !== phone.value.value;
  phone.value = next;
  if (changed) emit('change', next.value);
};
const reset = () => void (phone.value = first);
let form: HTMLFormElement | null = null;
onMounted(() => {
  form = box.value!.closest('form');
  form?.addEventListener('reset', reset);
});
onBeforeUnmount(() => form?.removeEventListener('reset', reset));
</script>

<template>
  <FieldSet :legend="label" :disabled="disabled">
    <div ref="box" class="phone">
      <Field label="Country"><Combobox :items="items" :model-value="phone.country" @update:model-value="take(movePhone(input(), phone, $event as string | null))" /></Field>
      <Field label="Number" :required="required"><Input type="tel" autocomplete="tel" dir="ltr" :model-value="phone.text" @update:model-value="take(typePhone(input(), phone))" @blur="take(leavePhone(input(), phone))" /></Field>
      <input type="hidden" :name="name" :value="phone.value" :disabled="disabled">
    </div>
  </FieldSet>
</template>
