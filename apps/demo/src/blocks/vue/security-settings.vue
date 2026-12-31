<!-- How the account is kept safe: a second step, and every device that is signed in. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CopyButton,
  Dialog,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  OtpInput,
  Stack,
  Text,
} from '@flowact/ui-vue';

const DEVICES = [
  { id: 1, name: 'Laptop, Lisbon', when: 'This device', here: true },
  { id: 2, name: 'Phone, Lisbon', when: 'An hour ago', here: false },
  { id: 3, name: 'Tablet, Porto', when: '12 days ago', here: false },
];

const second = ref(false);
const asking = ref(false);
const devices = shallowRef(DEVICES);
const wrong = ref(false);
</script>

<template>
  <Stack :gap="5" style="max-inline-size: 640px; margin-inline: auto">
    <Card>
      <CardHeader>
        <CardTitle as="h3">A second step</CardTitle>
        <CardDescription>A code from your phone, besides the password.</CardDescription>
      </CardHeader>
      <CardContent>
        <Stack direction="row" :gap="3" align="center" justify="between" wrap>
          <Badge role="status" :tone="second ? 'success' : 'warning'">
            {{ second ? 'On' : 'Off' }}
          </Badge>
          <Dialog
            title="Turn on the second step"
            size="sm"
            :open="asking"
            @update:open="
              (open) => {
                asking = open;
                wrong = false;
              }
            "
          >
            <template #trigger="props">
              <Button
                :variant="second ? 'outline' : 'primary'"
                @press="
                  () => {
                    if (second) second = false;
                  }
                "
                v-bind="props"
              >
                {{ second ? 'Turn it off' : 'Turn it on' }}
              </Button>
            </template>
            <template #default>
              <Stack :gap="4">
                <Text>
                  Write this key in the app on your phone, then the six digits it shows.
                </Text>
                <Stack direction="row" :gap="2" align="center">
                  <Text weight="medium">K7QP 2M4X 9TBD</Text>
                  <CopyButton value="K7QP2M4X9TBD" size="sm" />
                </Stack>
                <OtpInput
                  aria-label="Six digits"
                  :length="6"
                  :invalid="wrong"
                  @complete="
                    (code) =>
                      code === '123456'
                        ? ((second = true), (asking = false))
                        : (wrong = true)
                  "
                />
                <Text size="sm" role="status" :tone="wrong ? 'danger' : 'muted'">
                  {{
                    wrong
                      ? 'That is not the code. Look at the app again.'
                      : 'Here, 123456 works.'
                  }}
                </Text>
              </Stack>
            </template>
          </Dialog>
        </Stack>
      </CardContent>
    </Card>
    <Card>
      <CardHeader><CardTitle as="h3">Where you are signed in</CardTitle></CardHeader>
      <CardContent>
        <Stack :gap="3">
          <ItemList divided>
            <li v-for="{ id, name, when, here } in devices" :key="id">
              <Item size="sm">
                <ItemContent>
                  <ItemTitle>{{ name }}</ItemTitle>
                  <ItemDescription>{{ when }}</ItemDescription>
                </ItemContent>
                <ItemActions v-if="!here">
                  <Button
                    size="sm"
                    :aria-label="`Sign out: ${name}`"
                    @press="devices = devices.filter((one) => one.id !== id)"
                  >
                    Sign out
                  </Button>
                </ItemActions>
              </Item>
            </li>
          </ItemList>
          <Button
            :disabled="devices.length < 2"
            @press="devices = devices.filter(({ here }) => here)"
          >
            Sign out everywhere else
          </Button>
        </Stack>
      </CardContent>
    </Card>
  </Stack>
</template>
