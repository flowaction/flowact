<!-- Each file with how far it is, and a second try for the one that failed. -->
<script lang="ts">
  import { Button, type FileStatus, FileUpload, Stack, Text } from '@flowact/ui-svelte';

  const SAMPLE = [
    ['offer.pdf', 240_000],
    ['west-side.jpg', 1_900_000],
    ['dates.csv', 12_000],
  ] as const;

  let files = $state.raw<readonly File[]>([]);
  let sent = $state.raw<Readonly<Record<string, number>>>({});
  let failed = $state.raw<readonly string[]>(['west-side.jpg']);
  const waiting = $derived(
    files.some((file) => !failed.includes(file.name) && (sent[file.name] ?? 0) < 100)
  );
  // Stands in for the requests of your app: each file moves on a little.
  $effect(() => {
    (void files, failed);
    if (!waiting) return;
    const timer = setInterval(() => {
      sent = Object.fromEntries(
        files.map(({ name }) => [
          name,
          failed.includes(name) ? 0 : Math.min(100, (sent[name] ?? 0) + 14),
        ])
      );
    }, 250);
    return () => clearInterval(timer);
  });
  const fileStatus = $derived.by(() => {
    const lost = new Set(failed);
    const parts = new Map(Object.entries(sent));
    return ({ name }: File): FileStatus =>
      lost.has(name)
        ? { state: 'error', detail: 'The connection was lost' }
        : (parts.get(name) ?? 0) < 100
          ? { progress: parts.get(name) ?? 0 }
          : { state: 'done' };
  });
  const broken = $derived(files.filter(({ name }) => failed.includes(name)));
</script>

<Stack gap={3}>
  <FileUpload
    aria-label="Papers"
    multiple
    maxSize={5_000_000}
    description="Up to 5 MB each"
    value={files}
    onChange={(next) => {
      files = next;
    }}
    {fileStatus}
  />
  <Stack direction="row" gap={2} align="center" wrap>
    {#if files.length}
      <Text tone="muted" size="sm" role="status">
        {files.filter(({ name }) => sent[name] === 100).length} of {files.length} sent
      </Text>
    {:else}
      <Button
        onPress={() => {
          files = SAMPLE.map(([name, size]) => new File([new Uint8Array(size)], name));
        }}
      >
        Try it with three files
      </Button>
    {/if}
    {#if broken.length > 0}
      <Button
        size="sm"
        onPress={() => {
          failed = [];
        }}
      >
        Try {broken.length} again
      </Button>
    {/if}
  </Stack>
</Stack>
