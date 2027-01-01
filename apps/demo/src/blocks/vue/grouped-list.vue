<!-- A long list under headings that stay in sight, with a way to jump to a letter. -->
<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import {
  Avatar,
  Button,
  Heading,
  Item,
  ItemContent,
  ItemMedia,
  ItemTitle,
  Stack,
} from '@flowact/ui-vue';

const NAMES = [
  'Amara Diallo',
  'Clara Mendes',
  'Hana Seo',
  'Ines Moreau',
  'Kenji Arai',
  'Lena Voss',
  'Leo Fischer',
  'Mei Tanaka',
  'Ola Berg',
  'Oscar Lind',
  'Priya Nair',
  'Ruth Okafor',
  'Sara Costa',
  'Tomas Berg',
];
const GROUPS = [...new Set(NAMES.map((name) => name[0]!))].map(
  (letter) => [letter, NAMES.filter((name) => name.startsWith(letter))] as const
);

const box = useTemplateRef<HTMLDivElement>('box');
const at = ref('A');
const jump = (letter: string) => {
  const head = box.value!.querySelector<HTMLElement>(`[data-letter="${letter}"]`)!;
  box.value!.scrollTo({ top: head.offsetTop });
  at.value = letter;
};
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 420px; margin-inline: auto">
    <Stack direction="row" :gap="1" wrap role="group" aria-label="Jump to a letter">
      <Button
        v-for="[letter] in GROUPS"
        :key="letter"
        size="xs"
        :variant="letter === at ? 'secondary' : 'ghost'"
        :aria-pressed="letter === at"
        @press="jump(letter)"
      >
        {{ letter }}
      </Button>
    </Stack>
    <div
      ref="box"
      role="region"
      aria-label="People"
      :tabindex="0"
      @scroll="
        (event) => {
          const { scrollTop, children } = event.currentTarget as HTMLDivElement;
          const heads = [...children] as HTMLElement[];
          at =
            heads.filter((one) => one.offsetTop <= scrollTop + 2).at(-1)?.dataset[
              'letter'
            ] ?? 'A';
        }
      "
      style="
        position: relative;
        block-size: 320px;
        overflow-y: auto;
        border: 1px solid var(--fs-border);
        border-radius: 8px;
      "
    >
      <section v-for="[letter, names] in GROUPS" :key="letter" :data-letter="letter">
        <Heading
          as="h3"
          :size="4"
          style="
            position: sticky;
            inset-block-start: 0;
            z-index: 1;
            padding: 6px 12px;
            background: var(--fs-bg);
            border-block-end: 1px solid var(--fs-border);
          "
        >
          {{ letter }}
        </Heading>
        <ul style="margin: 0; padding: 0; list-style: none">
          <li v-for="name in names" :key="name">
            <Item size="sm">
              <ItemMedia><Avatar :name="name" size="sm" decorative /></ItemMedia>
              <ItemContent>
                <ItemTitle>{{ name }}</ItemTitle>
              </ItemContent>
            </Item>
          </li>
        </ul>
      </section>
    </div>
  </Stack>
</template>
