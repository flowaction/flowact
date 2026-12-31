<!-- It worked: what was done, the number to keep, and the two things people do next. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CopyButton,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Heading,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const kept = ref(false);
</script>

<template>
  <Card style="max-inline-size: 480px; margin-inline: auto">
    <CardContent>
      <Stack :gap="5">
        <Stack :gap="3" align="center">
          <span
            aria-hidden="true"
            style="
              display: grid;
              place-items: center;
              inline-size: 52px;
              block-size: 52px;
              border-radius: 999px;
              background: color-mix(in oklab, var(--fs-success) 16%, transparent);
              color: var(--fs-success);
            "
          >
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M5 13l4 4L19 7" />
            </svg>
          </span>
          <Stack :gap="1" align="center">
            <Heading as="h3" :size="2">The glass is ordered</Heading>
            <Text tone="muted" style="text-align: center">
              A letter is on its way to hana@example.com.
            </Text>
          </Stack>
        </Stack>
        <DataList divided>
          <DataListItem>
            <DataListLabel>Number</DataListLabel>
            <DataListValue>
              <Stack direction="row" :gap="2" align="center">
                <span>A-2065</span>
                <CopyButton value="A-2065" size="xs" variant="ghost" />
              </Stack>
            </DataListValue>
          </DataListItem>
          <DataListItem>
            <DataListLabel>Arrives</DataListLabel>
            <DataListValue>Tuesday, January 26</DataListValue>
          </DataListItem>
          <DataListItem>
            <DataListLabel>Paid</DataListLabel>
            <DataListValue>€1,820</DataListValue>
          </DataListItem>
        </DataList>
        <Stack :gap="2">
          <Button variant="primary" @press="toast('The order opens')">
            See the order
          </Button>
          <Button :disabled="kept" @press="kept = true">
            {{ kept ? 'It is in the calendar' : 'Put the day in the calendar' }}
          </Button>
        </Stack>
      </Stack>
    </CardContent>
  </Card>
</template>
