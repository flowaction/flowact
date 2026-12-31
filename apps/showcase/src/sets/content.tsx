import { Accordion, AccordionItem, AvatarGroup, Badge, DataList, DataListItem, DataListLabel, DataListValue, EventTimeline, EventTimelineContent, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle, Stat, StatChange, StatLabel, StatUnit, StatValue, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll } from '@flowact/ui-react';
import { Cell } from './cell.tsx';

const NUMBERS = [['Tasks done', '128', '', 'up', '12%'], ['Days late', '3', 'days', 'down', '2'], ['Budget used', '64', '%', 'up', '4%'], ['Crew on site', '9', 'people', 'up', '1']] as const;
const TASKS = [['Order glass', 'Hana Seo', 'success', 'Done', '16'], ['Remove old frames', 'Ola Berg', 'success', 'Done', '24'], ['Install the glass', 'Kenji Arai', 'info', 'Now', '40'], ['Connect the heating', 'Ruth Okafor', 'warning', 'Late', '32'], ['Hand over', 'Hana Seo', undefined, 'Next', '8']] as const;
const PAST = [['Glass ordered', '2027-01-11', 'Jan 11'], ['Old frames out', '2027-01-15', 'Jan 15'], ['Glass on site', '2027-01-19', 'Jan 19']] as const;

export default function Content() {
  return (
    <>
      {NUMBERS.map(([label, value, unit, direction, change]) => (
        <Cell key={label} title={label} span={3}><Stat><StatLabel className="set-hidden">{label}</StatLabel><StatValue>{value}{unit && <StatUnit>{unit}</StatUnit>}</StatValue><StatChange direction={direction} tone="success">{change}</StatChange></Stat></Cell>
      ))}
      <Cell title="Tasks of the week" span={8}>
        <TableScroll label="Tasks of the week">
          <Table>
            <TableHeader><TableRow><TableHead>Task</TableHead><TableHead>Who</TableHead><TableHead>State</TableHead><TableHead align="end">Hours</TableHead></TableRow></TableHeader>
            <TableBody>{TASKS.map(([task, who, tone, state, hours]) => <TableRow key={task}><TableCell>{task}</TableCell><TableCell>{who}</TableCell><TableCell><Badge {...(tone && { tone })}>{state}</Badge></TableCell><TableCell align="end">{hours}</TableCell></TableRow>)}</TableBody>
          </Table>
        </TableScroll>
      </Cell>
      <Cell title="Greenhouse retrofit">
        <DataList divided>{[['Place', 'Lisbon'], ['Start', 'Jan 11, 2027'], ['Lead', 'Hana Seo']].map(([label, value]) => <DataListItem key={label}><DataListLabel>{label}</DataListLabel><DataListValue>{value}</DataListValue></DataListItem>)}</DataList>
        <AvatarGroup label="Crew" items={['Hana Seo', 'Ola Berg', 'Kenji Arai', 'Ruth Okafor'].map((name) => ({ name }))} />
      </Cell>
      <Cell title="Questions" span={8}>
        <Accordion defaultValue={['heat']}><AccordionItem value="heat" label="Does the heating stay on?">Yes. It is off for one night, when the pipes are joined.</AccordionItem><AccordionItem value="pay" label="Who pays for scaffolding?">The site owner.</AccordionItem><AccordionItem value="rain" label="What if it rains?">The glass waits a day. The plan has two spare days.</AccordionItem></Accordion>
      </Cell>
      <Cell title="What happened">
        <EventTimeline aria-label="What happened">{PAST.map(([title, day, text]) => <EventTimelineItem key={day} tone="success"><EventTimelineMarker /><EventTimelineContent><EventTimelineTitle>{title}</EventTimelineTitle><EventTimelineTime dateTime={day}>{text}</EventTimelineTime></EventTimelineContent></EventTimelineItem>)}</EventTimeline>
      </Cell>
    </>
  );
}
