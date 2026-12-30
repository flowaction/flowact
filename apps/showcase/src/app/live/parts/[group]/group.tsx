'use client';
import { GROUPS } from '../../../../../../demo/src/ui-gallery.tsx';
import { useSentLook } from '../../sent-look.ts';

export function Group({ name }: { name: string }) {
  useSentLook();
  const Shown = GROUPS[name]!;
  return <main className="uig" data-group={name}><Shown /></main>;
}
