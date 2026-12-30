/** A documented record: the comment must not reach the report. */
export interface Thing {
  readonly id: string;
  readonly size: number;
}

export function makeThing(id: string): Thing {
  const size = id.length * 2; // body must not reach the report
  return { id, size };
}

/** Exported from its module but not from the entry: not public. */
export function internalHelper(): number {
  return 42;
}

export const LIMIT = 10;
