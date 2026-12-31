/** What changes an open and closed state. */
export interface OpenActions {
  /** Takes what a component says about itself, so it can stand as its `onOpenChange`. */
  setOpen(open: boolean): void;
  show(): void;
  hide(): void;
  toggle(): void;
}

/** The same four for whatever holds the state. */
export const openActions = (read: () => boolean, setOpen: (open: boolean) => void): OpenActions => ({
  setOpen,
  show: () => setOpen(true),
  hide: () => setOpen(false),
  toggle: () => setOpen(!read()),
});
