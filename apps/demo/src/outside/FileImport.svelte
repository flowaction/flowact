<script lang="ts">
  import { Grid } from '@flowact/svelte';
  import { Alert, AlertDescription, AlertTitle, Button, Checkbox, FileUpload, Progress, RadioGroup, Select, Stack, Stepper, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text } from '@flowact/ui-svelte';
  import { onMount, tick, untrack } from 'svelte';
  import { ALL_ROWS, answers, asks, columnItems, counted, type FileImport, found, ready, rowHeights, ROWS_WITH_PROBLEMS, samples, STEPS, titleOf } from './import-file.ts';
  import './import-file.css';

  /** `flow` comes from `createFileImport`. Make it once. */
  const { flow }: { flow: FileImport } = $props();
  let now = $state.raw(untrack(() => flow.state));
  let title: HTMLElement;
  onMount(() => flow.subscribe(() => {
    const moved = titleOf(now) !== titleOf(flow.state);
    now = flow.state;
    if (moved) void tick().then(() => title.focus());
  }));
  const count = $derived(ready(now));
  const sheets = $derived((now.table?.sheets ?? []).map((name) => ({ value: name, label: name })));
</script>

<section class="import-file" aria-label="Import a file">
  {#if now.step !== 'done'}<Stepper label="Import" items={STEPS} value={now.step} clickable={false} size="sm" />{/if}
  <h2 bind:this={title} tabindex="-1">{titleOf(now)}</h2>
  {#if now.refused}<Alert tone="danger"><AlertTitle>{now.refused}</AlertTitle></Alert>{/if}
  {#if now.step === 'file'}
    <FileUpload aria-label="File to import" accept=".xlsx,.csv,.tsv,.txt" list={false} description="Excel (.xlsx) or CSV, up to 32 MB. Nothing is saved yet." value={[]} onChange={([file]) => void flow.choose(file)} />
  {:else if now.step === 'columns'}
    {#if sheets.length > 1}<Select aria-label="Sheet" items={sheets} value={now.sheet || null} messages={{ placeholder: 'Another sheet' }} onChange={(name: string | null) => name && void flow.chooseSheet(name)} />{/if}
    <TableScroll label="Fields and their columns">
      <Table size="sm">
        <TableHeader><TableRow><TableHead>Field</TableHead><TableHead>Column of the file</TableHead><TableHead>In the first rows</TableHead></TableRow></TableHeader>
        <TableBody>
          {#each flow.fields as { key, label, required } (key)}
            <TableRow>
              <TableCell><strong>{label}</strong>{required ? ' (needed)' : ''}</TableCell>
              <TableCell><Select aria-label={`Column for ${label}`} size="sm" items={columnItems(now, key)} value={String(now.match[key] ?? '')} onChange={(at: string | null) => flow.setColumn(key, at ? Number(at) : null)} /></TableCell>
              <TableCell>{samples(now, key)}</TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </TableScroll>
    {#each now.questions as question (question.key)}
      <RadioGroup label={asks(flow, question)} description={`Row ${question.row} can be read in more than one way.`} items={answers(flow, question)} value={now.readings[question.key] ?? null} onChange={(reading) => flow.answer(question.key, reading as never)} />
    {/each}
    {#if now.table?.encoding?.startsWith('windows')}<Text tone="muted" size="sm">This file does not say how its letters are written. If some look wrong, save it as CSV UTF-8 and choose it again.</Text>{/if}
    {#if now.missing.length}<Alert tone="warning"><AlertTitle>Before the rows can be checked</AlertTitle><AlertDescription>{now.missing.join('. ')}.</AlertDescription></Alert>{/if}
  {:else if now.step === 'rows'}
    <div class="import-line">
      <Text role="status">{found(now)}</Text>
      <Switch label="Only rows with problems" checked={now.onlyWrong} onChange={flow.setOnlyWrong} />
    </div>
    <div class="import-rows"><Grid source={now.rows!} columns={now.columns} query={now.onlyWrong ? ROWS_WITH_PROBLEMS : ALL_ROWS} {rowHeights} cellSelection label="Rows of the file" /></div>
    {#if now.wrong}<Checkbox label={`Also import the ${counted(now.wrong, 'row')} with problems`} description="The cells with problems stay empty." checked={now.withWrong} onChange={flow.setWithWrong} />{/if}
  {/if}
  {#if now.busy}<Progress label={now.busy.label} value={now.busy.done} />{/if}
  {#if now.step !== 'file'}
    <Stack direction="row" gap={2} justify="end" wrap>
      {#if now.step !== 'done'}<Button onPress={flow.back}>Back</Button>{/if}
      {#if now.step === 'columns'}<Button variant="primary" disabled={now.missing.length > 0 || !!now.busy} onPress={() => void flow.check()}>Check the rows</Button>{/if}
      {#if now.step === 'rows'}<Button variant="primary" disabled={!count} onPress={flow.save}>Import {counted(count, 'row')}</Button>{/if}
      {#if now.step === 'done'}
        {#if now.canUndo}<Button onPress={flow.undo}>Undo</Button>{/if}
        <Button onPress={() => void flow.choose(undefined)}>Import another file</Button>
      {/if}
    </Stack>
  {/if}
</section>
