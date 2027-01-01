/** Each file with how far it is, and a second try for the one that failed. */
import { Button, FileUpload, type FileStatus, Stack, Text } from '@flowact/ui-react';
import { useEffect, useMemo, useState } from 'react';

const SAMPLE = [['offer.pdf', 240_000], ['west-side.jpg', 1_900_000], ['dates.csv', 12_000]] as const;

export default function UploadList() {
  const [files, setFiles] = useState<readonly File[]>([]);
  const [sent, setSent] = useState<Readonly<Record<string, number>>>({});
  const [failed, setFailed] = useState<readonly string[]>(['west-side.jpg']);
  const waiting = files.some((file) => !failed.includes(file.name) && (sent[file.name] ?? 0) < 100);
  // Stands in for the requests of your app: each file moves on a little.
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setSent((now) => Object.fromEntries(files.map(({ name }) => [name, failed.includes(name) ? 0 : Math.min(100, (now[name] ?? 0) + 14)]))), 250);
    return () => clearInterval(timer);
  }, [files, failed, waiting]);
  const fileStatus = useMemo(() => {
    const lost = new Set(failed);
    const parts = new Map(Object.entries(sent));
    return ({ name }: File): FileStatus => (lost.has(name) ? { state: 'error', detail: 'The connection was lost' } : (parts.get(name) ?? 0) < 100 ? { progress: parts.get(name) ?? 0 } : { state: 'done' });
  }, [failed, sent]);
  const broken = files.filter(({ name }) => failed.includes(name));
  return (
    <Stack gap={3}>
      <FileUpload aria-label="Papers" multiple maxSize={5_000_000} description="Up to 5 MB each" value={files} onChange={setFiles} fileStatus={fileStatus} />
      <Stack direction="row" gap={2} align="center" wrap>
        {files.length ? <Text tone="muted" size="sm" role="status">{files.filter(({ name }) => sent[name] === 100).length} of {files.length} sent</Text> : <Button onPress={() => setFiles(SAMPLE.map(([name, size]) => new File([new Uint8Array(size)], name)))}>Try it with three files</Button>}
        {broken.length > 0 && <Button size="sm" onPress={() => setFailed([])}>Try {broken.length} again</Button>}
      </Stack>
    </Stack>
  );
}
