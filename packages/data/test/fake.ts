import type { Change, PeriodRequest, RangeProvider, RowPage, RowRequest, SaveResult } from '@flowact/data';
import type { WallRange, WallTime } from '@flowact/recurrence';

export interface Call<Q, A> {
  readonly request: Q;
  resolve(answer: A): void;
  reject(error: unknown): void;
}

export function fakeRange<R>() {
  const rows: Call<RowRequest, RowPage<R>>[] = [];
  const periods: Call<PeriodRequest, readonly R[]>[] = [];
  const saves: Call<readonly Change<R>[], SaveResult<R>>[] = [];
  let push: ((result: SaveResult<R>) => void) | undefined;
  const call = <Q, A>(list: Call<Q, A>[], request: Q) => new Promise<A>((resolve, reject) => list.push({ request, resolve, reject }));
  const provider: RangeProvider<R> = {
    loadRows: (request) => call(rows, request),
    loadPeriod: (request) => call(periods, request),
    save: (changes) => call(saves, changes),
    subscribe(fn) {
      push = fn;
      return () => (push = undefined);
    },
  };
  return { provider, rows, periods, saves, push: (result: SaveResult<R>) => push?.(result) };
}

const PAGE_ROWS = 100;
const SHORT_PAGE_ROWS = 37;
const EXPIRED_EVERY = 3;

export function paged<R>(server: readonly R[], style: 'page' | 'token' | 'expiring') {
  const requests: RowRequest[] = [];
  let issued = 0;
  let restarts = 0;
  const provider: RangeProvider<R> = {
    save: async () => ({}),
    async loadRows(request) {
      requests.push(request);
      const { start, count } = request;
      if (style === 'page') {
        const pageEnd = (Math.floor(start / PAGE_ROWS) + 1) * PAGE_ROWS;
        return { records: server.slice(start, Math.min(pageEnd, start + count)), end: pageEnd >= server.length };
      }
      const token = request.cursor as { at: number; n: number } | undefined;
      const expired = style === 'expiring' && token !== undefined && token.n % EXPIRED_EVERY === 0;
      if (start > 0 && (token?.at !== start || expired)) restarts++;
      const records = server.slice(start, start + (style === 'token' ? Math.min(count, SHORT_PAGE_ROWS) : count));
      const at = start + records.length;
      return { records, end: at >= server.length, cursor: { at, n: ++issued } };
    },
  };
  return {
    provider,
    requests,
    get restarts() {
      return restarts;
    },
  };
}

export const tick = () => new Promise((r) => setTimeout(r, 0));

export async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !done(); i++) await tick();
  if (!done()) throw new Error('timed out');
}

export const range = (from: number, to: number): WallRange => ({ from: from as WallTime, to: to as WallTime });
