<!-- Say when you want to hear about a number. The chart shows how often that would have been. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { bar, plotTooltip, referenceLine } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  NumberInput,
  Select,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

interface Day {
  readonly day: string;
  readonly calls: number;
}
const DAYS = Array.from({ length: 21 }, (_, i): Day => ({
  day: `Jan ${i + 1}`,
  calls: 24 + ((i * 17) % 31) + (i === 12 ? 26 : 0),
}));
const WAYS = [
  { value: 'over', label: 'more than' },
  { value: 'under', label: 'fewer than' },
];
const TELL = [
  { value: 'mail', label: 'by email' },
  { value: 'phone', label: 'on my phone' },
];
const series = [bar<Day>({ value: 'calls', label: 'Open questions', radius: 3 })];
const X = [{ field: 'day' as const }];
const Y = [{ min: 0, max: 100 }];
const tooltip = plotTooltip({ trigger: 'axis' });

const way = ref('over');
const limit = ref(50);
const tell = ref('mail');
const line = computed(() => [
  referenceLine({
    y: limit.value,
    label: 'Your limit',
    labelAt: 'start',
    dash: [4, 3],
  }),
]);
const hits = computed(() =>
  DAYS.filter(({ calls }) =>
    way.value === 'over' ? calls > limit.value : calls < limit.value
  )
);
</script>

<template>
  <Card>
    <CardHeader><CardTitle as="h3">Open questions</CardTitle></CardHeader>
    <CardContent>
      <Stack :gap="4">
        <Stack direction="row" :gap="2" align="center" wrap>
          <Text>Tell me when there are</Text>
          <Select
            aria-label="Over or under"
            size="sm"
            :items="WAYS"
            :model-value="way"
            @update:model-value="
              (next: string | null) => {
                if (next) way = next;
              }
            "
          />
          <div style="inline-size: 96px">
            <NumberInput
              aria-label="Limit"
              size="sm"
              :min="0"
              :max="100"
              :step="5"
              :model-value="limit"
              @update:model-value="
                (next) => {
                  limit = next ?? 0;
                }
              "
            />
          </div>
          <Select
            aria-label="How"
            size="sm"
            :items="TELL"
            :model-value="tell"
            @update:model-value="
              (next: string | null) => {
                if (next) tell = next;
              }
            "
          />
          <Button
            size="sm"
            variant="primary"
            @press="toast.success('You will hear about it')"
          >
            Save
          </Button>
        </Stack>
        <Plot
          :dataset="DAYS"
          :references="line"
          label="Open questions by day, and your limit"
          :x="X"
          :y="Y"
          :series="series"
          :legend="false"
          :tooltip="tooltip"
        />
        <Alert :tone="hits.length > 7 ? 'warning' : 'info'">
          <AlertTitle>
            {{
              hits.length ? `${hits.length} of the last 21 days` : 'Not once in 21 days'
            }}
          </AlertTitle>
          <AlertDescription>
            {{
              hits.length > 7
                ? 'That is a lot of messages. Try another limit.'
                : hits.length
                  ? `You would have heard on ${hits
                      .slice(0, 4)
                      .map(({ day }) => day)
                      .join(', ')}${hits.length > 4 ? ' and more' : ''}.`
                  : 'Try another limit if you want to hear about it earlier.'
            }}
          </AlertDescription>
        </Alert>
      </Stack>
    </CardContent>
  </Card>
</template>
