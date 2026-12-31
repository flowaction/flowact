<!-- The address decides how somebody signs in: by the door of the company, a link, or a password. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  Form,
  Input,
  Stack,
  Text,
} from '@flowact/ui-vue';

/** Your server knows which company has a door of its own. */
const DOORS: Readonly<Record<string, string>> = {
  'portoglass.example': 'Porto Glass',
  'city.example': 'City of Lisbon',
};

const email = ref('kenji@portoglass.example');
const asked = ref(false);
const way = ref<string>();
const door = computed(() => DOORS[email.value.split('@')[1]?.toLowerCase() ?? '']);
const back = () => {
  asked.value = false;
  way.value = undefined;
};
</script>

<template>
  <Card style="max-inline-size: 400px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">Sign in</CardTitle>
      <CardDescription>
        {{ asked ? email : 'Start with your address at work.' }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <Form
        v-if="!asked"
        @submit="
          () => {
            asked = true;
          }
        "
      >
        <Stack :gap="4">
          <Field label="Email" required>
            <Input type="email" autocomplete="email" v-model="email" />
          </Field>
          <Button type="submit" variant="primary">Next</Button>
        </Stack>
      </Form>
      <Stack v-else :gap="3">
        <Text v-if="way" role="status">{{ way }}</Text>
        <template v-else-if="door">
          <Text>{{ door }} signs its people in by itself.</Text>
          <Button variant="primary" @press="way = `On to the door of ${door}`">
            Go on with {{ door }}
          </Button>
        </template>
        <template v-else>
          <Button variant="primary" @press="way = 'Look at your mail'">
            Send me a link
          </Button>
          <Button @press="way = 'Now your password'">Use my password</Button>
        </template>
        <Button variant="ghost" @press="back">Another address</Button>
      </Stack>
    </CardContent>
  </Card>
</template>
