/** The files of a project: folders on one side, a list that sorts, and what is known about the one you picked. */
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, Button, DataList, DataListItem, DataListLabel, DataListValue, Empty, EmptyDescription, EmptyTitle, FileUpload, Heading, SearchInput, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, toast, TreeView } from '@flowact/ui-react';
import { useState } from 'react';

interface Paper { readonly name: string; readonly folder: string; readonly size: number; readonly day: string; readonly who: string }
const FIRST: readonly Paper[] = [
  { name: 'Roof.pdf', folder: 'plans', size: 2400, day: '2027-01-19', who: 'Hana Seo' }, { name: 'Floor.pdf', folder: 'plans', size: 1800, day: '2027-01-12', who: 'Hana Seo' }, { name: 'Heating.pdf', folder: 'plans', size: 960, day: '2027-01-15', who: 'Ruth Okafor' }, { name: 'West side.dwg', folder: 'plans', size: 5200, day: '2027-01-20', who: 'Kenji Arai' },
  { name: 'Old frames.jpg', folder: 'photos', size: 3100, day: '2027-01-11', who: 'Ola Berg' }, { name: 'Glass on site.jpg', folder: 'photos', size: 4050, day: '2027-01-19', who: 'Ola Berg' }, { name: 'Offer Porto.pdf', folder: 'offers', size: 240, day: '2027-01-18', who: 'Hana Seo' },
];
const FOLDERS = [{ value: 'all', label: 'Greenhouse retrofit', children: [{ value: 'plans', label: 'Plans' }, { value: 'photos', label: 'Photos' }, { value: 'offers', label: 'Offers' }] }];
const LABEL: Readonly<Record<string, string>> = { all: 'All files', plans: 'Plans', photos: 'Photos', offers: 'Offers' };
const sizeOf = (kb: number) => (kb >= 1000 ? `${(kb / 1000).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`);
const dayOf = (day: string) => new Date(`${day}T00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function Files() {
  const [papers, setPapers] = useState(FIRST);
  const [folder, setFolder] = useState('all');
  const [word, setWord] = useState('');
  const [by, setBy] = useState<{ key: 'name' | 'size' | 'day'; up: boolean }>({ key: 'day', up: false });
  const [picked, setPicked] = useState('Roof.pdf');
  const shown = papers.filter((one) => (folder === 'all' || one.folder === folder) && one.name.toLowerCase().includes(word.trim().toLowerCase()))
    .sort((a, b) => (a[by.key] < b[by.key] ? -1 : a[by.key] > b[by.key] ? 1 : 0) * (by.up ? 1 : -1));
  const paper = papers.find((one) => one.name === picked);
  const Sorted = ({ of, end, children }: { of: typeof by.key; end?: boolean; children: string }) => (
    <TableHead {...(end && { align: 'end' as const })} sort={by.key === of ? (by.up ? 'ascending' : 'descending') : 'none'}><Button size="sm" variant="ghost" onPress={() => setBy({ key: of, up: by.key === of ? !by.up : true })}>{children}</Button></TableHead>
  );
  return (
    <div className="room files">
      <nav aria-label="Folders"><Heading as="h1" size={2}>Files</Heading><TreeView label="Folders" items={FOLDERS} defaultExpanded={['all']} value={[folder]} onChange={([next]) => next && setFolder(next)} /></nav>
      <section aria-label={LABEL[folder]}>
        <Stack direction="row" justify="between" align="center" gap={3} wrap><Breadcrumb><BreadcrumbList><BreadcrumbItem>Greenhouse retrofit</BreadcrumbItem><BreadcrumbItem><span aria-current="page">{LABEL[folder]}</span></BreadcrumbItem></BreadcrumbList></Breadcrumb><SearchInput aria-label="Search files" placeholder="Search" size="sm" value={word} onChange={setWord} /></Stack>
        {shown.length ? (
          <TableScroll label="Files"><Table>
            <TableHeader><TableRow><Sorted of="name">Name</Sorted><TableHead>From</TableHead><Sorted of="day">Changed</Sorted><Sorted of="size" end>Size</Sorted></TableRow></TableHeader>
            <TableBody>{shown.map((one) => <TableRow key={one.name} selected={one.name === picked}><TableCell><button type="button" className="as-text" aria-pressed={one.name === picked} onClick={() => setPicked(one.name)}>{one.name}</button></TableCell><TableCell>{one.who}</TableCell><TableCell>{dayOf(one.day)}</TableCell><TableCell align="end">{sizeOf(one.size)}</TableCell></TableRow>)}</TableBody>
          </Table></TableScroll>
        ) : <Empty><EmptyTitle>No file here</EmptyTitle><EmptyDescription>Try another folder or a shorter word.</EmptyDescription></Empty>}
        <FileUpload aria-label="Add files" multiple list={false} description="They stay in your browser" value={[]} onChange={(files) => setPapers([...files.map((file) => ({ name: file.name, folder: folder === 'all' ? 'plans' : folder, size: file.size / 1000, day: '2027-01-21', who: 'You' })), ...papers.filter((one) => !files.some((file) => file.name === one.name))])} />
      </section>
      <aside aria-label="File">
        {paper ? <>
          <div className="files-sheet" aria-hidden="true">{paper.name.split('.').at(-1)}</div>
          <Heading as="h2" size={3}>{paper.name}</Heading>
          <DataList divided>{[['Folder', LABEL[paper.folder]!], ['From', paper.who], ['Changed', dayOf(paper.day)], ['Size', sizeOf(paper.size)]].map(([label, value]) => <DataListItem key={label}><DataListLabel>{label}</DataListLabel><DataListValue>{value}</DataListValue></DataListItem>)}</DataList>
          <Button tone="danger" onPress={() => (setPapers(papers.filter((one) => one !== paper)), toast(`${paper.name} is gone`, { action: { label: 'Undo', onPress: () => setPapers(papers) } }))}>Delete</Button>
        </> : <Text tone="muted">Pick a file to read about it.</Text>}
      </aside>
    </div>
  );
}
