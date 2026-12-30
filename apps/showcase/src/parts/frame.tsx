'use client';
/** A page of this site in a frame, in the look of the site or in `own`. A new look goes in as a message, so the frame keeps its state. */
import { useEffect, useRef, useState } from 'react';
import type { Look } from '../house.ts';
import { useLook } from '../look.ts';

export function Frame({ page, title, width, own }: { page: string; title: string; width?: number | undefined; own?: Look | undefined }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const site = useLook();
  const { preset, display } = own ?? site;
  const [asked, setAsked] = useState(0); // how often the page has asked for a look: once for each time it loads
  useEffect(() => {
    const hear = (event: MessageEvent) => event.source === frame.current?.contentWindow && event.data?.type === 'ready' && setAsked((times) => times + 1);
    addEventListener('message', hear);
    return () => removeEventListener('message', hear);
  }, []);
  useEffect(() => {
    // Sent before the page asks too: it may have asked before this script ran.
    frame.current?.contentWindow?.postMessage({ type: 'look', preset, display }, location.origin);
  }, [asked, preset, display, page]);
  return <iframe ref={frame} className="frame" src={page} title={title} loading="lazy" style={width ? { maxWidth: width } : undefined} />;
}
