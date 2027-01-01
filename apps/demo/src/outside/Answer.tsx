import { Prose } from '@flowact/ui-react';
import { useLayoutEffect, useRef } from 'react';
import { drawAnswer } from './answer.ts';
import './answer.css';

export function Answer({ text, done }: { text: string; done: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => drawAnswer(el.current!, text, done), [text, done]);
  return <Prose ref={el} />;
}
