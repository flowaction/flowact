<!-- A chart in a card. -->
<script setup lang="ts">
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@flowact/ui-vue';

defineProps<{ id: string; title: string; note: string; loading: boolean }>();
</script>

<template>
  <Card :id="id" size="sm">
    <CardHeader><CardTitle as="h2">{{ title }}</CardTitle><CardDescription>{{ note }}</CardDescription></CardHeader>
    <CardContent class="analysis-chart">
      <Skeleton v-if="loading" style="height: 100%" />
      <slot v-else />
    </CardContent>
  </Card>
</template>
