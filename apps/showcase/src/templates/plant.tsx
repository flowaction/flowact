/** A solar park watched live: what it makes this minute, every panel row as a cell, and what went wrong today. The values are made up and arrive once a second. */
import { gauge, heatmap, line, plotAnimation, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { Alert, AlertActions, AlertDescription, AlertTitle, Badge, Button, EventTimeline, EventTimelineContent, EventTimelineDescription, EventTimelineItem, EventTimelineMarker, EventTimelineTime, EventTimelineTitle, Heading, Stack, Stat, StatLabel, StatUnit, StatValue, Switch } from '@flowact/ui-react';
import { useEffect, useMemo, useState } from 'react';

interface Second { readonly at: number; readonly made: number; readonly used: number }
interface Row { readonly field: string; readonly row: string; readonly power: number }
const FIELDS = ['North', 'East', 'South', 'West', 'Hill', 'Lake'];
const ROWS = Array.from({ length: 24 }, (_, i) => String(i + 1));
const second = (at: number): Second => ({ at, made: Math.round((62 + 14 * Math.sin(at / 19) + 5 * Math.sin(at / 4.1) + ((at * 37) % 5)) * 10) / 10, used: Math.round((48 + 6 * Math.cos(at / 23) + ((at * 17) % 4)) * 10) / 10 });
const clock = (at: number) => new Date(Date.UTC(2027, 5, 21, 11, 40) + at * 1000).toISOString().slice(11, 19);

const LINES = [line<Second>({ value: 'used', label: 'Used here', area: true, marks: false, color: 'var(--fs-muted-fg)' }), line<Second>({ value: 'made', label: 'Made', marks: false, color: 'var(--fs-chart-1)' })];
const CELLS = [heatmap<Row>({ value: 'power', label: 'Power, %', colorMap: { type: 'piecewise', thresholds: [0, 50, 65, 75, 85, 100], colors: ['var(--fs-danger)', 'var(--fs-seq-3)', 'var(--fs-seq-5)', 'var(--fs-seq-7)', 'var(--fs-seq-9)'] } })];
const X = [{ scale: 'linear' as const, field: 'at' as const, domainLimit: 'strict' as const, format: (at: unknown) => clock(Number(at)), tickCount: 5 }];
const Y = [{ min: 0, max: 90, label: 'MW' }];
const ROW_X = [{ field: 'row' as const }];
const FIELD_Y = [{ field: 'field' as const, scale: 'band' as const, reverse: true, size: 52 }];
const TIP = { tooltip: plotTooltip({ trigger: 'axis' }) };
const PLAY = { animation: plotAnimation() };
const SEEN = [
  { at: '11:32', tone: 'danger', title: 'Row 7, Hill, dropped to 12%', text: 'The inverter restarted twice.' },
  { at: '10:15', tone: 'warning', title: 'Dust on the Lake field', text: 'Cleaning is booked for Thursday.' },
  { at: '08:02', tone: 'success', title: 'All rows are awake', text: '144 of 144 rows report.' },
  { at: '05:14', tone: 'success', title: 'First light', text: 'Seven minutes before the forecast.' },
] as const;

export function Plant() {
  const [now, setNow] = useState(120);
  const [live, setLive] = useState(true);
  const [fixed, setFixed] = useState(false);
  useEffect(() => {
    if (!live) return;
    const tick = setInterval(() => document.hidden || setNow((at) => at + 1), 1000);
    return () => clearInterval(tick);
  }, [live]);
  const past = useMemo(() => Array.from({ length: 120 }, (_, i) => second(now - 119 + i)), [now]);
  const beat = Math.floor(now / 5);
  const cells = useMemo(() => FIELDS.flatMap((field, f) => ROWS.map((row, r) => ({ field, row, power: field === 'Hill' && row === '7' && !fixed ? 12 : Math.round(74 + 14 * Math.sin((r + beat) / 5 + f) + ((r * 7 + f * 3 + beat) % 6)) }))), [beat, fixed]);
  const last = past.at(-1)!;
  const dial = [gauge({ value: Math.round((last.made / 90) * 100), min: 0, max: 100, startAngle: -110, endAngle: 110, innerRadius: '76%', cornerRadius: '50%', label: 'Of the most it can make', format: (share) => `${share}%` })];
  return (
    <>
      <Stack direction="row" justify="between" align="center" gap={4} wrap>
        <Stack direction="row" gap={3} align="center"><Heading as="h1" size={1}>Solar park</Heading><Badge {...(live && { tone: 'success' as const })}>{live ? `Live, ${clock(now)}` : `Held at ${clock(now)}`}</Badge></Stack>
        <Switch label="Live" checked={live} onChange={setLive} />
      </Stack>
      {!fixed && (
        <Alert tone="danger">
          <AlertTitle>Row 7 on the Hill field makes almost nothing</AlertTitle>
          <AlertDescription>It has been at 12% for eight minutes. The rows beside it are fine.</AlertDescription>
          <AlertActions><Button size="sm" onPress={() => setFixed(true)}>Restart row 7</Button></AlertActions>
        </Alert>
      )}
      <div className="plant">
        <section aria-label="Now" className="plant-now">
          <Plot label="Share of the most it can make" series={dial} {...PLAY} />
          <Stack direction="row" gap={6} justify="center">
            <Stat><StatLabel>Made now</StatLabel><StatValue>{last.made.toFixed(1)}<StatUnit>MW</StatUnit></StatValue></Stat>
            <Stat><StatLabel>Sent to the grid</StatLabel><StatValue>{(last.made - last.used).toFixed(1)}<StatUnit>MW</StatUnit></StatValue></Stat>
          </Stack>
        </section>
        <section className="plant-line"><Heading as="h2" size={4}>The last two minutes</Heading><Plot<Second> dataset={past} label="Power made and used in the last two minutes" x={X} y={Y} series={LINES} {...TIP} /></section>
        <section className="plant-cells"><Heading as="h2" size={4}>Every row of panels</Heading><Plot<Row> dataset={cells} label="Power of each row" x={ROW_X} y={FIELD_Y} series={CELLS} tooltip={ROW_TIP} /></section>
        <section className="plant-seen">
          <Heading as="h2" size={4}>Today</Heading>
          <EventTimeline aria-label="What happened today">
            {[...(fixed ? [{ at: clock(now).slice(0, 5), tone: 'success' as const, title: 'Row 7 is back', text: 'You restarted it.' }] : []), ...SEEN].map((one) => (
              <EventTimelineItem key={one.title} tone={one.tone}>
                <EventTimelineMarker />
                <EventTimelineContent><EventTimelineTitle>{one.title}</EventTimelineTitle><EventTimelineTime dateTime={`2027-06-21T${one.at}`}>{one.at}</EventTimelineTime><EventTimelineDescription>{one.text}</EventTimelineDescription></EventTimelineContent>
              </EventTimelineItem>
            ))}
          </EventTimeline>
        </section>
      </div>
    </>
  );
}
const ROW_TIP = plotTooltip();
