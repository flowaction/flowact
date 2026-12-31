<!-- A path where every step opens its neighbors, so you change the project without going back. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  Button,
  DropdownMenu,
  Heading,
  Item,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
} from '@flowact/ui-vue';
import { line } from '@flowact/theme/icons/line';

const SITES: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  Lisbon: {
    'Greenhouse retrofit': ['Plan', 'Files', 'Costs'],
    'West side': ['Plan', 'Files'],
  },
  Porto: { 'Pier 3': ['Plan', 'Costs'], 'Old market': ['Plan'] },
};
const asItems = (
  list: readonly string[],
  now: string,
  onChange: (to: string) => void
) => [
  {
    type: 'radio' as const,
    value: now,
    onChange,
    options: list.map((value) => ({ value, label: value })),
  },
];

const path = shallowRef(['Lisbon', 'Greenhouse retrofit', 'Plan']);
const site = computed(() => path.value[0]);
const project = computed(() => path.value[1]);
const page = computed(() => path.value[2]);
const goSite = (to: string) => {
  const first = Object.keys(SITES[to]!)[0]!;
  path.value = [to, first, SITES[to]![first]![0]!];
};
const goProject = (to: string) => {
  path.value = [
    site.value!,
    to,
    SITES[site.value!]![to]!.includes(page.value!) ? page.value! : 'Plan',
  ];
};
const steps = computed(() => [
  { now: site.value!, all: Object.keys(SITES), go: goSite, what: 'site' },
  {
    now: project.value!,
    all: Object.keys(SITES[site.value!]!),
    go: goProject,
    what: 'project',
  },
  {
    now: page.value!,
    all: SITES[site.value!]![project.value!]!,
    go: (to: string) => {
      path.value = [site.value!, project.value!, to];
    },
    what: 'page',
  },
]);
</script>

<template>
  <Stack :gap="5">
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem v-for="({ now, all, go, what }, i) in steps" :key="what">
          <DropdownMenu v-if="all.length > 1" :items="asItems(all, now, go)">
            <template #trigger="props">
              <Button
                size="sm"
                variant="ghost"
                :aria-label="`${now}, change the ${what}`"
                :aria-current="i === 2 ? ('page' as const) : undefined"
                v-bind="props"
              >
                {{ now }}
                <svg
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                >
                  <path :d="line.icons['chevron-down']!" />
                </svg>
              </Button>
            </template>
          </DropdownMenu>
          <span v-else :aria-current="i === 2 ? ('page' as const) : undefined">
            {{ now }}
          </span>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
    <Stack :gap="3">
      <Heading as="h3" :size="2">{{ project }}, {{ page }}</Heading>
      <ItemList divided>
        <li v-for="[name, pages] in Object.entries(SITES[site!]!)" :key="name">
          <Item size="sm">
            <ItemContent>
              <ItemTitle>{{ name }}</ItemTitle>
              <ItemDescription>{{ pages.join(', ') }}</ItemDescription>
            </ItemContent>
          </Item>
        </li>
      </ItemList>
    </Stack>
  </Stack>
</template>
