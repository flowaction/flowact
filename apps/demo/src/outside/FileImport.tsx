import { Grid } from '@flowact/react';
import { Alert, AlertDescription, AlertTitle, Button, Checkbox, FileUpload, Progress, RadioGroup, Select, Stack, Stepper, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text } from '@flowact/ui-react';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { ALL_ROWS, answers, asks, columnItems, counted, type DraftRow, type FileImport as Flow, found, ready, rowHeights, ROWS_WITH_PROBLEMS, samples, STEPS, titleOf } from './import-file.ts';
import './import-file.css';

/** `flow` comes from `createFileImport`. Make it once. */
export function FileImport({ flow }: { flow: Flow }) {
  const now = useSyncExternalStore(flow.subscribe, () => flow.state, () => flow.state);
  const title = titleOf(now);
  const heading = useRef<HTMLHeadingElement>(null);
  const seen = useRef(title);
  useEffect(() => {
    if (seen.current !== title) heading.current!.focus();
    seen.current = title;
  }, [title]);
  const count = ready(now);
  return (
    <section className="import-file" aria-label="Import a file">
      {now.step !== 'done' && <Stepper label="Import" items={STEPS} value={now.step} clickable={false} size="sm" />}
      <h2 ref={heading} tabIndex={-1}>{title}</h2>
      {now.refused && <Alert tone="danger"><AlertTitle>{now.refused}</AlertTitle></Alert>}
      {now.step === 'file' && <FileUpload aria-label="File to import" accept=".xlsx,.csv,.tsv,.txt" list={false} description="Excel (.xlsx) or CSV, up to 32 MB. Nothing is saved yet." value={[]} onChange={([file]) => void flow.choose(file)} />}
      {now.step === 'columns' && (
        <>
          {now.table!.sheets.length > 1 && <Select aria-label="Sheet" items={now.table!.sheets.map((name) => ({ value: name, label: name }))} value={now.sheet || null} messages={{ placeholder: 'Another sheet' }} onChange={(name) => name && void flow.chooseSheet(name)} />}
          <TableScroll label="Fields and their columns">
            <Table size="sm">
              <TableHeader><TableRow><TableHead>Field</TableHead><TableHead>Column of the file</TableHead><TableHead>In the first rows</TableHead></TableRow></TableHeader>
              <TableBody>
                {flow.fields.map(({ key, label, required }) => (
                  <TableRow key={key}>
                    <TableCell><strong>{label}</strong>{required && ' (needed)'}</TableCell>
                    <TableCell><Select aria-label={`Column for ${label}`} size="sm" items={columnItems(now, key)} value={String(now.match[key] ?? '')} onChange={(at) => flow.setColumn(key, at ? Number(at) : null)} /></TableCell>
                    <TableCell>{samples(now, key)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableScroll>
          {now.questions.map((question) => <RadioGroup key={question.key} label={asks(flow, question)} description={`Row ${question.row} can be read in more than one way.`} items={answers(flow, question)} value={now.readings[question.key] ?? null} onChange={(reading) => flow.answer(question.key, reading as never)} />)}
          {now.table!.encoding?.startsWith('windows') && <Text tone="muted" size="sm">This file does not say how its letters are written. If some look wrong, save it as CSV UTF-8 and choose it again.</Text>}
          {now.missing.length > 0 && <Alert tone="warning"><AlertTitle>Before the rows can be checked</AlertTitle><AlertDescription>{now.missing.join('. ')}.</AlertDescription></Alert>}
        </>
      )}
      {now.step === 'rows' && (
        <>
          <div className="import-line">
            <Text role="status">{found(now)}</Text>
            <Switch label="Only rows with problems" checked={now.onlyWrong} onChange={flow.setOnlyWrong} />
          </div>
          <div className="import-rows"><Grid<DraftRow> source={now.rows!} columns={now.columns} query={now.onlyWrong ? ROWS_WITH_PROBLEMS : ALL_ROWS} rowHeights={rowHeights} cellSelection label="Rows of the file" /></div>
          {now.wrong > 0 && <Checkbox label={`Also import the ${counted(now.wrong, 'row')} with problems`} description="The cells with problems stay empty." checked={now.withWrong} onChange={flow.setWithWrong} />}
        </>
      )}
      {now.busy && <Progress label={now.busy.label} value={now.busy.done} />}
      {now.step !== 'file' && (
        <Stack direction="row" gap={2} justify="end" wrap>
          {now.step !== 'done' && <Button onPress={flow.back}>Back</Button>}
          {now.step === 'columns' && <Button variant="primary" disabled={now.missing.length > 0 || !!now.busy} onPress={() => void flow.check()}>Check the rows</Button>}
          {now.step === 'rows' && <Button variant="primary" disabled={!count} onPress={flow.save}>Import {counted(count, 'row')}</Button>}
          {now.step === 'done' && now.canUndo && <Button onPress={flow.undo}>Undo</Button>}
          {now.step === 'done' && <Button onPress={() => void flow.choose(undefined)}>Import another file</Button>}
        </Stack>
      )}
    </section>
  );
}
