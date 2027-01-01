<!-- A name in a text that shows who it is: the role, the time there, and how to reach them. -->
<script setup lang="ts">
import { Heading, Stack, Text } from '@flowact/ui-vue';
import Person from './person-hover-person.vue';
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 560px; margin-inline: auto">
    <Heading as="h3" :size="4">Minutes of Monday</Heading>
    <Text as="div">
      <Person id="hana" />
      opens the site at eight. The glass goes in from the west side, and
      <Person id="kenji" />
      checks each bay before the next one starts.
    </Text>
    <Text size="sm" tone="muted">Rest on a name, or move to it with the Tab key.</Text>
  </Stack>
</template>
