/** The dates that matter, how far they are, and whether the work before them is on time. */
import { Badge, EventTimeline, EventTimelineContent, EventTimelineDescription, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle, Progress, Stack, Switch } from '@flowact/ui-react';
import { useState } from 'react';

const TODAY = Date.UTC(2027, 0, 19);
const DATES = [{ name: 'Survey signed', day: '2027-01-13', done: 100 }, { name: 'Old frames out', day: '2027-01-20', done: 60 }, { name: 'Roof is closed', day: '2027-01-28', done: 10 }, { name: 'Hand over', day: '2027-02-05', done: 0 }];
const text = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

export default function MilestoneList() {
  const [all, setAll] = useState(true);
  return (
    <Stack gap={4} style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <Switch label="Show the ones we reached" checked={all} onChange={setAll} />
      <EventTimeline aria-label="Milestones">
        {DATES.filter(({ done }) => all || done < 100).map(({ name, day, done }) => {
          const days = Math.round((Date.parse(day) - TODAY) / 86_400_000);
          const tone = done === 100 ? 'success' : days < 3 ? 'warning' : 'info';
          return (
            <EventTimelineItem key={name} tone={tone}><EventTimelineMarker /><EventTimelineContent>
              <EventTimelineTitle><Stack direction="row" gap={2} align="center" wrap>{name}<Badge size="sm" tone={tone}>{done === 100 ? 'Reached' : days === 1 ? 'Tomorrow' : `In ${days} days`}</Badge></Stack></EventTimelineTitle>
              <EventTimelineTime dateTime={day}>{text.format(Date.parse(day))}</EventTimelineTime>
              {done < 100 && <EventTimelineDescription as="div"><Progress label={`Work before ${name}`} hideLabel value={done} size="sm" /></EventTimelineDescription>}
            </EventTimelineContent></EventTimelineItem>
          );
        })}
      </EventTimeline>
    </Stack>
  );
}
