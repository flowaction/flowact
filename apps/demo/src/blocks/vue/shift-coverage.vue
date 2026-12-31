<!-- How many people each day needs, how many it has, and who could fill the gap. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { bar, line, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/vue';
import {
  Avatar,
  Badge,
  Button,
  Column,
  Columns,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
  Text,
} from '@flowact/ui-vue';

const NEED = { Mon: 4, Tue: 4, Wed: 5, Thu: 5, Fri: 6, Sat: 7, Sun: 5 };
type Day = keyof typeof NEED;
const DAYS = Object.keys(NEED) as Day[];
const FIRST: Readonly<Record<Day, readonly string[]>> = {
  Mon: ['Ana', 'Ben', 'Chloe', 'Dai'],
  Tue: ['Ana', 'Ben', 'Eva', 'Finn'],
  Wed: ['Ben', 'Chloe', 'Dai', 'Eva', 'Finn'],
  Thu: ['Ana', 'Chloe', 'Dai', 'Gus'],
  Fri: ['Ana', 'Ben', 'Dai', 'Eva', 'Finn', 'Gus'],
  Sat: ['Ben', 'Chloe', 'Eva', 'Finn', 'Gus'],
  Sun: ['Ana', 'Chloe', 'Dai', 'Gus'],
};
const ALL = ['Ana', 'Ben', 'Chloe', 'Dai', 'Eva', 'Finn', 'Gus', 'Hugo'];
interface Row {
  readonly day: string;
  readonly have: number;
  readonly need: number;
}
const series = [
  bar<Row>({ value: 'have', label: 'Planned', radius: 3 }),
  line<Row>({
    value: 'need',
    label: 'Needed',
    curve: 'step',
    color: 'var(--fs-danger)',
  }),
];
const X = [{ field: 'day' as const }];
const Y = [{ min: 0, label: 'People' }];
const tooltip = plotTooltip({ trigger: 'axis' });

const plan = shallowRef(FIRST);
const rows = computed(() =>
  DAYS.map((day): Row => ({ day, have: plan.value[day].length, need: NEED[day] }))
);
const gaps = computed(() => DAYS.filter((day) => plan.value[day].length < NEED[day]));
const shifts = (who: string) =>
  DAYS.filter((day) => plan.value[day].includes(who)).length;
</script>

<template>
  <Columns :columns="{ base: 1, md: 5 }" :gap="5">
    <Column :span="{ base: 1, md: 3 }">
      <Plot
        :dataset="rows"
        label="People planned and needed"
        :x="X"
        :y="Y"
        :series="series"
        :tooltip="tooltip"
      />
    </Column>
    <Column :span="{ base: 1, md: 2 }">
      <Stack :gap="3">
        <Stack direction="row" :gap="2" align="center">
          <Heading as="h3" :size="4">Gaps</Heading>
          <Badge :tone="gaps.length ? 'danger' : 'success'" role="status">
            {{
              gaps.length
                ? `${gaps.reduce((sum, day) => sum + NEED[day] - plan[day].length, 0)} shifts are open`
                : 'Every day is full'
            }}
          </Badge>
        </Stack>
        <ItemList v-if="gaps.length" divided>
          <li v-for="day in gaps" :key="day">
            <Item size="sm">
              <ItemMedia>
                <Avatar
                  :name="
                    ALL.filter((one) => !plan[day].includes(one)).sort(
                      (a, b) => shifts(a) - shifts(b)
                    )[0]!
                  "
                  size="sm"
                  decorative
                />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>
                  {{ day }},
                  {{
                    ALL.filter((one) => !plan[day].includes(one)).sort(
                      (a, b) => shifts(a) - shifts(b)
                    )[0]!
                  }}
                </ItemTitle>
                <ItemDescription>
                  {{
                    shifts(
                      ALL.filter((one) => !plan[day].includes(one)).sort(
                        (a, b) => shifts(a) - shifts(b)
                      )[0]!
                    )
                  }}
                  shifts so far
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  size="sm"
                  @press="
                    plan = {
                      ...plan,
                      [day]: [
                        ...plan[day],
                        ALL.filter((one) => !plan[day].includes(one)).sort(
                          (a, b) => shifts(a) - shifts(b)
                        )[0]!,
                      ],
                    }
                  "
                  :aria-label="`Plan ${ALL.filter((one) => !plan[day].includes(one)).sort((a, b) => shifts(a) - shifts(b))[0]!} on ${day}`"
                >
                  Plan
                </Button>
              </ItemActions>
            </Item>
          </li>
        </ItemList>
        <Text v-else tone="muted">Nobody has to be asked.</Text>
        <Stack v-if="plan !== FIRST" direction="row">
          <Button variant="ghost" @press="plan = FIRST">Start again</Button>
        </Stack>
      </Stack>
    </Column>
  </Columns>
</template>
