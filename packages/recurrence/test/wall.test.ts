import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toWall, type Instant } from '@flowact/recurrence';

// `toWall` must return what one Intl lookup per instant returns, for every instant and zone.
const formatters = new Map<string, Intl.DateTimeFormat>();
function intlWall(instant: number, zone: string): number {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', era: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    formatters.set(zone, f);
  }
  const p: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const part of f.formatToParts(instant)) p[part.type] = part.value;
  const year = p.era === 'BC' ? 1 - Number(p.year) : Number(p.year);
  const day = new Date(0).setUTCFullYear(year, Number(p.month) - 1, Number(p.day));
  return day + ((Number(p.hour) * 60 + Number(p.minute)) * 60 + Number(p.second)) * 1000 + (((instant % 1000) + 1000) % 1000);
}

const ZONES = ['UTC', 'America/New_York', 'Europe/Berlin', 'Asia/Kolkata', 'Australia/Lord_Howe', 'Pacific/Chatham', 'America/Sao_Paulo', 'Asia/Seoul'];
const Q = 15 * 60_000;
const iso = (t: number) => new Date(t).toISOString();

function same(t: number, zone: string) {
  let want: number | string, got: number | string;
  try { want = intlWall(t, zone); } catch (e) { want = (e as Error).name; }
  try { got = toWall(t as Instant, zone); } catch (e) { got = (e as Error).name; }
  if (!Object.is(got, want)) assert.fail(`${zone} ${Number.isFinite(t) && Math.abs(t) <= 8.64e15 ? iso(t) : t}: ${got} != ${want}`);
}

// 2018-2019: Sao Paulo's last DST seasons, Lord Howe's 30-minute and Chatham's 45-minute DST. 1987-1988: Seoul's DST.
test('every 15 minutes over 2018-2019 and 1987-1988, and 1 ms either side of each offset change, matches Intl', (ctx) => {
  let n = 0, changes = 0;
  for (const zone of ZONES) {
    for (const [from, to] of [[Date.UTC(2018, 0, 1), Date.UTC(2020, 0, 1)], [Date.UTC(1987, 0, 1), Date.UTC(1989, 0, 1)]] as const) {
      let prev = intlWall(from, zone) - from;
      for (let t = from; t < to; t += Q) {
        same(t, zone);
        n++;
        const offset = intlWall(t, zone) - t;
        if (offset !== prev) {
          changes++;
          for (const u of [t - Q - 1, t - Q + 1, t - 1, t + 1]) same(u, zone);
        }
        prev = offset;
      }
    }
  }
  ctx.diagnostic(`${n} grid instants, ${changes} offset changes`);
  assert.ok(n >= ZONES.length * 4 * 365 * 96, `${n} instants`);
  // 43 in tzdata 2026e.
  assert.ok(changes >= 40, `${changes} offset changes`);
});

test('random instants across the Date range, in random order, match Intl', () => {
  let seed = 20_261_125;
  const rand = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648);
  const spans = [[-8.64e15, 8.64e15], [Date.UTC(1000, 0, 1) - 2 * 86_400_000, Date.UTC(1000, 0, 3)], [Date.UTC(9999, 11, 29), 8.64e15], [Date.UTC(1800, 0, 1), Date.UTC(2100, 0, 1)], [-3 * 86_400_000, 3 * 86_400_000]];
  for (const zone of ZONES) {
    for (const [lo, hi] of spans) for (let i = 0; i < 4000; i++) same(Math.floor(lo! + rand() * (hi! - lo!)), zone);
    for (let i = 0; i < 1000; i++) same((rand() - 0.5) * 2e12, zone);
  }
  for (const zone of ZONES) for (const t of [NaN, Infinity, 8.64e15, 8.64e15 + 1, -8.64e15, -8.64e15 - 1, 0, -1, 1.5, -0.5, -1000.5]) same(t, zone);
});
