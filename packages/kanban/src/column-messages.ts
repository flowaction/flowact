/** The texts of moving and renaming columns (`KanbanOptions.columnEdit`), part of `KanbanOptions.messages`. Columns come by their labels. */
export interface KanbanColumnMessages {
  /** Description of a column's collapse button, which takes the keys. */
  readonly columnKeys: string;
  /** Name of the field a column is renamed in. */
  columnName(label: string): string;
  columnMoved(label: string, position: number, count: number): string;
  columnNotMoved(label: string, position: number, count: number): string;
  columnRenamed(from: string, to: string): string;
  /** `canChangeColumn` refused; `reason` is the text it gave, '' when it gave none. */
  columnRefused(label: string, reason: string): string;
}

export const DEFAULT_COLUMN_MESSAGES: KanbanColumnMessages = {
  columnKeys: 'Control Shift ArrowLeft and Control Shift ArrowRight move the column, F2 renames it.',
  columnName: (label) => `Name of column ${label}`,
  columnMoved: (label, position, count) => `Moved column ${label}, ${position} of ${count}`,
  columnNotMoved: (label, position, count) => `Column ${label} did not move, ${position} of ${count}`,
  columnRenamed: (from, to) => `Renamed column ${from} to ${to}`,
  columnRefused: (label, reason) => reason || `Column ${label} cannot change that way`,
};
