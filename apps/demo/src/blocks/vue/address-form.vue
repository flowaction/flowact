<!-- An address whose fields follow the country. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Button,
  Column,
  Columns,
  Field,
  Form,
  Input,
  NativeSelect,
  Select,
  Stack,
  toast,
} from '@flowact/ui-vue';

const COUNTRIES = [
  { value: 'PT', label: 'Portugal' },
  { value: 'US', label: 'United States' },
  { value: 'JP', label: 'Japan' },
];
const STATES = ['California', 'New York', 'Oregon', 'Texas'].map((value) => ({
  value,
  label: value,
}));
/** What each country calls the code, and how it looks. */
const CODES = {
  PT: { label: 'Postal code', form: /^\d{4}-\d{3}$/, like: '1200-012' },
  US: { label: 'ZIP code', form: /^\d{5}(-\d{4})?$/, like: '94110' },
  JP: { label: 'Postal code', form: /^\d{3}-\d{4}$/, like: '150-0001' },
} as const;

const country = ref<keyof typeof CODES>('PT');
const status = ref<string | null>(null);
const code = ref('');
const wrong = ref(false);
const label = computed(() => CODES[country.value].label);
const form = computed(() => CODES[country.value].form);
const like = computed(() => CODES[country.value].like);
const change = (next: string) => {
  country.value = next as keyof typeof CODES;
  code.value = '';
  wrong.value = false;
};
</script>

<template>
  <Form
    style="max-inline-size: 520px; margin-inline: auto"
    @submit="
      ({ street, city }) =>
        void (form.test(code)
          ? toast.success(`Saved: ${street}, ${code} ${city}`)
          : (wrong = true))
    "
  >
    <Stack :gap="4">
      <Field label="Country">
        <NativeSelect
          :items="COUNTRIES"
          :model-value="country"
          @update:model-value="change"
          autocomplete="country"
        />
      </Field>
      <Field label="Street and number" name="street" required>
        <Input autocomplete="address-line1" />
      </Field>
      <Columns :columns="{ base: 1, sm: 2 }" :gap="4">
        <Column>
          <Field
            :label="label"
            required
            :description="`Like ${like}`"
            :error="wrong ? `Write it like ${like}` : undefined"
          >
            <Input
              autocomplete="postal-code"
              :model-value="code"
              @update:model-value="
                (next) => {
                  code = next;
                  wrong = false;
                }
              "
            />
          </Field>
        </Column>
        <Column>
          <Field label="City" name="city" required>
            <Input autocomplete="address-level2" />
          </Field>
        </Column>
      </Columns>
      <Field v-if="country === 'US'" label="State" required>
        <Select :items="STATES" placeholder="Choose one" v-model="status" />
      </Field>
      <Stack direction="row" justify="end">
        <Button type="submit" variant="primary">Save the address</Button>
      </Stack>
    </Stack>
  </Form>
</template>
