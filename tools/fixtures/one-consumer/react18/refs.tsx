// The refs of a component, a view and an element, with the types of React 18.
import type { Gantt as GanttEngine } from 'flowact/gantt';
import { Button, Card, DatePicker, Gantt, type GanttProps, Input, useElementSize } from 'flowact/react';
import { type ReactElement, useEffect, useRef } from 'react';

export interface Task { readonly id: string }

export function Refs({ report }: { report: (missing: string[]) => void }): ReactElement {
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const date = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const given = useRef<HTMLElement | null>(null);
  const { ref } = useElementSize();
  useEffect(() => {
    const all = { button: button.current, input: input.current, date: date.current, card: card.current, given: given.current };
    report(Object.entries(all).flatMap(([name, el]) => (el instanceof HTMLElement ? [] : [name])));
  }, [report]);
  return (
    <div ref={ref}>
      <Button ref={button}>Save</Button>
      <Input ref={input} aria-label="Name" />
      <DatePicker ref={date} aria-label="Day" />
      <Card ref={card}>Card</Card>
      <Card as="section" ref={(el: HTMLElement | null) => { given.current = el; }}>Section</Card>
    </div>
  );
}

/** Type-checked alone. */
export function Plan(props: GanttProps<Task>): ReactElement {
  const gantt = useRef<GanttEngine<Task>>(null);
  return <Gantt<Task> {...props} ref={gantt} />;
}
