<!-- Files one after another, large, with what is known about each. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { Badge, Button, Carousel, Heading, Stack, Text, toast } from '@flowact/ui-vue';

const FILES = [
  { name: 'Roof, east side', size: '2.4 MB', who: 'Hana Seo', hue: 210, pages: 3 },
  { name: 'West bay', size: '4.1 MB', who: 'Kenji Arai', hue: 150, pages: 1 },
  { name: 'Permit 4410', size: '0.8 MB', who: 'City of Lisbon', hue: 30, pages: 2 },
];

const at = ref(1);
const seen = shallowRef<readonly number[]>([]);
const name = computed(() => FILES[at.value - 1]!.name);
const size = computed(() => FILES[at.value - 1]!.size);
const who = computed(() => FILES[at.value - 1]!.who);
const pages = computed(() => FILES[at.value - 1]!.pages);
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 640px; margin-inline: auto">
    <Stack direction="row" :gap="2" align="center" wrap>
      <Stack :gap="0" style="margin-inline-end: auto">
        <Heading as="h3" :size="4">{{ name }}</Heading>
        <Text size="sm" tone="muted">{{ size }}, from {{ who }}</Text>
      </Stack>
      <Badge v-if="seen.includes(at)" tone="success">Checked</Badge>
      <Button size="sm" @press="toast(`${name} is on its way`)">Download</Button>
      <Button
        size="sm"
        variant="primary"
        @press="
          seen = seen.includes(at) ? seen.filter((one) => one !== at) : [...seen, at]
        "
      >
        {{ seen.includes(at) ? 'Look again' : 'It is right' }}
      </Button>
    </Stack>
    <Carousel
      label="Files"
      :items="FILES"
      :item-label="(one) => one.name"
      v-model:page="at"
      dots
    >
      <template #default="{ item: one }">
        <div
          role="img"
          :aria-label="`Picture of ${one.name}`"
          :style="{
            display: 'grid',
            placeItems: 'center',
            blockSize: '260px',
            borderRadius: '8px',
            background: `linear-gradient(160deg, hsl(${one.hue} 45% 78%), hsl(${one.hue} 40% 52%))`,
          }"
        >
          <svg
            width="120"
            height="120"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fff"
            stroke-width="0.8"
            aria-hidden="true"
          >
            <path d="M3 20h18M5 20V9l7-5 7 5v11M9 20v-6h6v6M5 9h14M12 4v10" />
          </svg>
        </div>
      </template>
    </Carousel>
    <Text role="status" size="sm" tone="muted">
      File {{ at }} of {{ FILES.length }}, {{ pages }}
      {{ pages === 1 ? 'page' : 'pages' }}, {{ seen.length }} checked
    </Text>
  </Stack>
</template>
