<script setup lang="ts">
import { Alert, AlertDescription, AlertTitle, Button, Checkbox, FileUpload, Progress, RadioGroup, Select, Stack, Stepper, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text } from '@flowact/ui-vue';
import { Grid } from '@flowact/vue';
import { computed, nextTick, onBeforeUnmount, shallowRef, useTemplateRef } from 'vue';
import { ALL_ROWS, answers, asks, columnItems, counted, type FileImport, found, ready, rowHeights, ROWS_WITH_PROBLEMS, samples, STEPS, titleOf } from './import-file.ts';
import './import-file.css';

/** `flow` comes from `createFileImport`. Make it once. */
const { flow } = defineProps<{ flow: FileImport }>();
const now = shallowRef(flow.state);
const title = useTemplateRef<HTMLElement>('title');
onBeforeUnmount(flow.subscribe(() => {
  const moved = titleOf(now.value) !== titleOf(flow.state);
  now.value = flow.state;
  if (moved) void nextTick(() => title.value?.focus());
}));
const count = computed(() => ready(now.value));
</script>

<template>
  <section class="import-file" aria-label="Import a file">
    <Stepper v-if="now.step !== 'done'" label="Import" :items="STEPS" :model-value="now.step" :clickable="false" size="sm" />
    <h2 ref="title" tabindex="-1">{{ titleOf(now) }}</h2>
    <Alert v-if="now.refused" tone="danger"><AlertTitle>{{ now.refused }}</AlertTitle></Alert>
    <FileUpload v-if="now.step === 'file'" aria-label="File to import" accept=".xlsx,.csv,.tsv,.txt" :list="false" description="Excel (.xlsx) or CSV, up to 32 MB. Nothing is saved yet." :model-value="[]" @update:model-value="flow.choose($event[0])" />
    <template v-else-if="now.step === 'columns'">
      <Select v-if="now.table!.sheets.length > 1" aria-label="Sheet" :items="now.table!.sheets.map((name) => ({ value: name, label: name }))" :model-value="now.sheet || null" :messages="{ placeholder: 'Another sheet' }" @update:model-value="$event && flow.chooseSheet(String($event))" />
      <TableScroll label="Fields and their columns">
        <Table size="sm">
          <TableHeader><TableRow><TableHead>Field</TableHead><TableHead>Column of the file</TableHead><TableHead>In the first rows</TableHead></TableRow></TableHeader>
          <TableBody>
            <TableRow v-for="{ key, label, required } in flow.fields" :key="key">
              <TableCell><strong>{{ label }}</strong>{{ required ? ' (needed)' : '' }}</TableCell>
              <TableCell><Select :aria-label="`Column for ${label}`" size="sm" :items="columnItems(now, key)" :model-value="String(now.match[key] ?? '')" @update:model-value="flow.setColumn(key, $event ? Number($event) : null)" /></TableCell>
              <TableCell>{{ samples(now, key) }}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableScroll>
      <RadioGroup v-for="question in now.questions" :key="question.key" :label="asks(flow, question)" :description="`Row ${question.row} can be read in more than one way.`" :items="answers(flow, question)" :model-value="now.readings[question.key] ?? null" @update:model-value="flow.answer(question.key, $event as never)" />
      <Text v-if="now.table!.encoding?.startsWith('windows')" tone="muted" size="sm">This file does not say how its letters are written. If some look wrong, save it as CSV UTF-8 and choose it again.</Text>
      <Alert v-if="now.missing.length" tone="warning"><AlertTitle>Before the rows can be checked</AlertTitle><AlertDescription>{{ now.missing.join('. ') }}.</AlertDescription></Alert>
    </template>
    <template v-else-if="now.step === 'rows'">
      <div class="import-line">
        <Text role="status">{{ found(now) }}</Text>
        <Switch label="Only rows with problems" :model-value="now.onlyWrong" @update:model-value="flow.setOnlyWrong($event)" />
      </div>
      <div class="import-rows"><Grid :source="now.rows!" :columns="now.columns" :query="now.onlyWrong ? ROWS_WITH_PROBLEMS : ALL_ROWS" :row-heights="rowHeights" cell-selection label="Rows of the file" /></div>
      <Checkbox v-if="now.wrong" :label="`Also import the ${counted(now.wrong, 'row')} with problems`" description="The cells with problems stay empty." :model-value="now.withWrong" @update:model-value="flow.setWithWrong($event)" />
    </template>
    <Progress v-if="now.busy" :label="now.busy.label" :value="now.busy.done" />
    <Stack v-if="now.step !== 'file'" direction="row" :gap="2" justify="end" wrap>
      <Button v-if="now.step !== 'done'" @press="flow.back()">Back</Button>
      <Button v-if="now.step === 'columns'" variant="primary" :disabled="now.missing.length > 0 || !!now.busy" @press="flow.check()">Check the rows</Button>
      <Button v-if="now.step === 'rows'" variant="primary" :disabled="!count" @press="flow.save()">Import {{ counted(count, 'row') }}</Button>
      <Button v-if="now.canUndo" @press="flow.undo()">Undo</Button>
      <Button v-if="now.step === 'done'" @press="flow.choose(undefined)">Import another file</Button>
    </Stack>
  </section>
</template>
