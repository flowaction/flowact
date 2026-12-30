import { type Change, type FullProvider, type Id, type SaveResult } from 'flowact/data';
import { isoDate, keyField, type TimeFormat } from 'flowact/time';

/** The record as the store holds it. Its id is the one the client made and never changes. */
export interface Job {
  readonly id: string;
  readonly name: string;
  /** A plain date, as the user picked it. */
  readonly due: string | null;
  readonly parent?: string;
}

/** The record as this service sends it: an id of its own, a token that changes on every write, and a date at midnight UTC. */
export interface Wire {
  readonly id: string;
  readonly etag: string;
  readonly name: string;
  readonly due: string | null;
  readonly parent?: string;
}

/** What the service refuses one record with. A service that hands back the record it holds lets the screen land on it. */
export interface Conflict {
  readonly status: number;
  readonly current?: Wire;
}

export type Body = Omit<Wire, 'id' | 'etag'>;

export interface Service {
  list(): Promise<readonly Wire[]>;
  create(body: Body): Promise<Wire>;
  update(id: string, etag: string, body: Body): Promise<Wire>;
  remove(id: string, etag: string): Promise<void>;
}

/**
 * A date the service writes as an instant at midnight UTC. Read as a timestamp it would show the day before
 * everywhere west of Greenwich, so this takes the date out of the text and writes it back the same way.
 */
export const midnightUtc: TimeFormat<string | null> = {
  dateOnly: true,
  parse: (raw, zone) => (typeof raw === 'string' ? isoDate.parse(raw.slice(0, 10), zone) : null),
  format: (value, zone, prev) => `${isoDate.format(value, zone, typeof prev === 'string' ? prev.slice(0, 10) : undefined)}T00:00:00.000Z`,
};

/** The field the views read `due` through. A view never sees the midnight text. */
export const dueField = keyField<Job>('due', midnightUtc);

/**
 * The adapter. Store ids stay the ones the client made; two maps kept here hold the service's id for a record and
 * the token of its last answer. Neither ever reaches a record, so an edit made before the answer arrives still goes
 * out with the right id and the right token, a child added under a new parent names a parent the service knows, and
 * undo takes a record back without having to rewrite an id. The service refuses a record on its own, so the edits
 * queued behind it for other records are still saved.
 */
export function jobProvider(service: Service): FullProvider<Job> {
  const serverId = new Map<Id, string>();
  const storeId = new Map<string, Id>();
  const token = new Map<Id, string>();

  const out = (job: Job): Body => ({
    name: job.name,
    due: job.due,
    ...(job.parent !== undefined && { parent: serverId.get(job.parent) ?? job.parent }),
  });
  /** Pairs the answer with the store id, keeps its token, and turns service ids back into store ids. */
  const read = (wire: Wire, id: Id): Job => {
    serverId.set(id, wire.id);
    storeId.set(wire.id, id);
    token.set(id, wire.etag);
    const parent = wire.parent === undefined ? undefined : String(storeId.get(wire.parent) ?? wire.parent);
    return { id: String(id), name: wire.name, due: wire.due, ...(parent !== undefined && { parent }) };
  };

  return {
    // A record this client made already has a store id; keep it, or a `refresh()` would rename it to the service's.
    load: async () => (await service.list()).map((wire) => read(wire, storeId.get(wire.id) ?? wire.id)),
    save: async (changes: readonly Change<Job>[]): Promise<SaveResult<Job>> => {
      const records: Job[] = [];
      const refused: { id: Id; error: unknown }[] = [];
      for (const change of changes) {
        try {
          if (change.after === undefined) {
            await service.remove(serverId.get(change.id)!, token.get(change.id)!);
            serverId.delete(change.id);
            token.delete(change.id);
          } else if (change.before === undefined) {
            records.push(read(await service.create(out(change.after)), change.id));
          } else {
            records.push(read(await service.update(serverId.get(change.id)!, token.get(change.id)!, out(change.after)), change.id));
          }
        } catch (error) {
          // This record only: the rest of the save stands, and so do the edits queued behind it for other records.
          const current = (error as Conflict).current;
          if (current) records.push(read(current, change.id));
          refused.push({ id: change.id, error });
        }
      }
      return { records, ...(refused.length > 0 && { refused }) };
    },
  };
}
