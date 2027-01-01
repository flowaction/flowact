// zoneName on a runtime that resolves aliases (node, as Chrome) and on one that keeps them as given (WebKit), which
// this file models by patching Intl.DateTimeFormat before it loads a fresh copy of the module.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zoneName } from '@flowact/time';
import { MERGED, RENAMED } from '../src/tz-aliases.ts';

const linked = [...new Set(`${RENAMED}\n${MERGED}`.split(/\s/))];
const resolved = (name: string) => new Intl.DateTimeFormat('en-US', { timeZone: name }).resolvedOptions().timeZone;

async function keepingAliases(): Promise<typeof zoneName>;
async function keepingAliases<T>(read: (zone: typeof import('../src/zone.ts')) => T): Promise<T>;
async function keepingAliases(read?: (zone: typeof import('../src/zone.ts')) => unknown): Promise<unknown> {
  const Real = Intl.DateTimeFormat;
  class KeepsAliases extends Real {
    readonly #given: string | undefined;
    constructor(locales?: string | string[], options?: Intl.DateTimeFormatOptions) {
      super(locales, options);
      this.#given = options?.timeZone;
    }
    override resolvedOptions() {
      return { ...super.resolvedOptions(), ...(this.#given && { timeZone: this.#given }) };
    }
  }
  const supported = Intl.supportedValuesOf;
  Intl.DateTimeFormat = KeepsAliases as unknown as typeof Intl.DateTimeFormat;
  // WebKit and Firefox list UTC among their primary names; Chrome, whose list node shares, does not.
  Intl.supportedValuesOf = (key) => [...supported(key), ...(key === 'timeZone' ? ['UTC'] : [])];
  try {
    const fresh = (await import(new URL(`../src/zone.ts?keeps-aliases${read ? '-unnamed' : ''}`, import.meta.url).href)) as typeof import('../src/zone.ts');
    if (read) return read(fresh);
    for (const name of linked) fresh.zoneName(name);
    return fresh.zoneName;
  } finally {
    Intl.DateTimeFormat = Real;
    Intl.supportedValuesOf = supported;
  }
}

test('a runtime that resolves aliases keeps its own name for every zone', () => {
  for (const name of [...Intl.supportedValuesOf('timeZone'), ...linked, 'UTC', 'us/eastern']) assert.equal(zoneName(name), resolved(name), name);
  assert.equal(zoneName('Mars/Olympus'), undefined);
});

test('a runtime that keeps aliases gives the primary name of the location, as one that resolves them does', async () => {
  const keeping = await keepingAliases();
  assert.equal(keeping('US/Eastern'), 'America/New_York');
  assert.equal(keeping('Asia/Kolkata'), 'Asia/Calcutta', 'across to the name the runtime lists');
  assert.equal(keeping('Asia/Yangon'), 'Asia/Rangoon', 'another name of the place, not Indian/Cocos merged into it');
  assert.equal(keeping('Iceland'), 'Atlantic/Reykjavik', 'the name its link keeps, not Africa/Abidjan');
  assert.equal(keeping('Europe/Amsterdam'), 'Europe/Amsterdam', 'a listed name stays though tzdb merged it into Brussels');
  assert.equal(keeping('Etc/GMT0'), 'Etc/GMT0', 'stays when no name of the location is listed');
  assert.equal(keeping('Mars/Olympus'), undefined);
  // Where ICU names a location by another location tzdb merged into the same zone, the tzdb name stays or is given.
  const residual = new Map([
    ['Africa/Timbuktu', 'Africa/Abidjan'],
    ['America/Atikokan', 'America/Panama'],
    ['Antarctica/South_Pole', 'Pacific/Auckland'],
    ['Atlantic/Jan_Mayen', 'Europe/Berlin'],
    ['Pacific/Kanton', 'Pacific/Kanton'],
    ['Pacific/Yap', 'Pacific/Port_Moresby'],
  ]);
  const differ = linked.filter((name) => !/^(Etc\/)?(GMT|Greenwich)/.test(name) && keeping(name) !== resolved(name));
  assert.deepEqual(new Map(differ.map((name) => [name, keeping(name)])), residual);
});

test('two names of one location compare equal on a runtime that keeps aliases; two zones with one offset do not', async () => {
  const keeping = await keepingAliases();
  assert.equal(keeping('US/Eastern'), keeping('America/New_York'));
  assert.equal(keeping('Australia/ACT'), keeping('Australia/Sydney'));
  assert.equal(keeping('Etc/UTC'), keeping('UTC'));
  assert.notEqual(keeping('UTC'), keeping('Atlantic/Reykjavik'));
});

test('zones differ with the table of links and without it', async () => {
  const pairs = [['US/Eastern', 'America/New_York', false], ['Asia/Kolkata', 'Asia/Calcutta', false], ['Europe/Paris', 'Europe/Berlin', true], ['UTC', 'Africa/Abidjan', true], ['US/Eastern', 'Asia/Seoul', true], ['Mars/Olympus', 'UTC', false]] as const;
  const answers = (zone: typeof import('../src/zone.ts')) => pairs.map(([a, b]) => zone.zonesDiffer(a, b));
  const want = pairs.map(([, , differ]) => differ);
  assert.deepEqual(answers({ ...(await import('../src/zone.ts')) }), want);
  assert.deepEqual(await keepingAliases((zone) => {
    const before = answers(zone);
    zone.zoneName('UTC');
    return [before, answers(zone)];
  }), [want, want]);
});
