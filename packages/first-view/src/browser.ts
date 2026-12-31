/** What a browser bundle holds in place of `index.ts`: in a browser the view itself is drawn at once. */
const none = (): string => '';
export { none as gridFirstView, none as ganttFirstView, none as schedulerFirstView, none as timelineViewFirstView, none as kanbanFirstView };
