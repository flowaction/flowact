<!-- An assistant wants to do something. You see what changes, and it waits for your word. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Stack,
  Text,
  VisuallyHidden,
} from '@flowact/ui-vue';

const CHANGES = [
  ['Supplier', 'Lyon', 'Porto'],
  ['Delivery', 'January 22', 'January 18'],
  ['Price', '1,640 euros', '1,820 euros'],
] as const;

const said = ref<'yes' | 'no'>();
</script>

<template>
  <Card style="max-inline-size: 520px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">Order the glass from Porto?</CardTitle>
      <CardDescription>
        The assistant found an earlier delivery. Nothing is ordered yet.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <DataList divided>
        <DataListItem v-for="[label, from, to] in CHANGES" :key="label">
          <DataListLabel>{{ label }}</DataListLabel>
          <DataListValue>
            <Stack direction="row" :gap="2" wrap>
              <Text as="s" tone="muted">
                <VisuallyHidden>Was</VisuallyHidden>
                {{ from }}
              </Text>
              <Text weight="medium">
                <VisuallyHidden>Becomes</VisuallyHidden>
                {{ to }}
              </Text>
            </Stack>
          </DataListValue>
        </DataListItem>
      </DataList>
    </CardContent>
    <CardFooter role="status" style="gap: 8px">
      <template v-if="said">
        <Badge :tone="said === 'yes' ? 'success' : 'info'">
          {{ said === 'yes' ? 'Ordered' : 'Not ordered' }}
        </Badge>
        <Button variant="ghost" @press="said = undefined">Ask me again</Button>
      </template>
      <template v-else>
        <Button variant="primary" @press="said = 'yes'">Order it</Button>
        <Button @press="said = 'no'">Keep Lyon</Button>
      </template>
    </CardFooter>
  </Card>
</template>
