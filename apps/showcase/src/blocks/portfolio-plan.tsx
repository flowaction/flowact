/** All projects on one page: how each is doing, on one line of time. */
import { Badge, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, ToggleGroup } from '@flowact/ui-react';
import { useState } from 'react';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
const PROJECTS = [{ name: 'Greenhouse retrofit', lead: 'Hana Seo', from: 0.3, to: 1.9, done: 55, state: 'On time' }, { name: 'Pier 3 repair', lead: 'Ola Berg', from: 0.8, to: 2.4, done: 20, state: 'At risk' }, { name: 'West side doors', lead: 'Kenji Arai', from: 1.5, to: 3.8, done: 5, state: 'On time' }, { name: 'Old mill heating', lead: 'Ruth Okafor', from: 0, to: 3.1, done: 30, state: 'Late' }, { name: 'Harbor lights', lead: 'Ines Moreau', from: 3.2, to: 5.6, done: 0, state: 'On time' }] as const;
const TONE = { 'On time': 'success', 'At risk': 'warning', Late: 'danger' } as const;
const STATES = ['All', 'On time', 'At risk', 'Late'].map((value) => ({ value, label: value }));
const TODAY = 0.6;

export default function PortfolioPlan() {
  const [status, setStatus] = useState('All');
  const shown = PROJECTS.filter((one) => status === 'All' || one.state === status);
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={3} align="center" justify="between" wrap><Text size="sm" tone="muted" role="status">{shown.length} of {PROJECTS.length} projects</Text><ToggleGroup label="State" size="sm" items={STATES} value={[status]} onChange={([next]) => next && setStatus(next)} variant="segmented" emptiable={false} /></Stack>
      <TableScroll label="Projects"><Table style={{ minInlineSize: 680 }}>
        <TableHeader><TableRow><TableHead style={{ inlineSize: 170 }}>Project</TableHead><TableHead><div style={{ display: 'grid', gridTemplateColumns: `repeat(${MONTHS.length}, 1fr)` }}>{MONTHS.map((month) => <span key={month}>{month}</span>)}</div></TableHead><TableHead style={{ inlineSize: 90 }}>State</TableHead></TableRow></TableHeader>
        <TableBody>{shown.map(({ name, lead, from, to, done, state: how }) => (
          <TableRow key={name}><TableCell><Stack gap={0}><Text weight="medium">{name}</Text><Text size="sm" tone="muted">{lead}</Text></Stack></TableCell>
            <TableCell><div style={{ position: 'relative', blockSize: 22 }}>
              <div style={{ position: 'absolute', insetBlock: -8, insetInlineStart: `${(TODAY / MONTHS.length) * 100}%`, borderInlineStart: '1px solid var(--fs-danger)' }} />
              <div role="img" aria-label={`${done}% done`} style={{ position: 'absolute', insetBlock: 2, insetInlineStart: `${(from / MONTHS.length) * 100}%`, inlineSize: `${((to - from) / MONTHS.length) * 100}%`, borderRadius: 4, border: '1px solid var(--fs-primary)', background: `linear-gradient(90deg, color-mix(in oklab, var(--fs-primary) 55%, transparent) ${done}%, transparent ${done}%)` }} />
            </div></TableCell><TableCell><Badge size="sm" tone={TONE[how]}>{how}</Badge></TableCell></TableRow>
        ))}</TableBody>
      </Table></TableScroll>
    </Stack>
  );
}
