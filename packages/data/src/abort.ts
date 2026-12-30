declare global {
  interface AbortSignal {
    readonly aborted: boolean;
  }
  interface AbortController {
    readonly signal: AbortSignal;
    abort(): void;
  }
}

export const abortable = (): AbortController => new (globalThis as unknown as { AbortController: new () => AbortController }).AbortController();
