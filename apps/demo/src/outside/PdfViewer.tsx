import { Toggle, Toolbar, ToolbarButton, ToolbarInput, ToolbarLink } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';
import { createPdf, ICONS, isWide, LOADING, type Pdf } from './pdf.ts';
import './pdf.css';

interface Props {
  /** Names the document to a screen reader. */
  label: string;
  /** An address, or the bytes of the file. */
  src: string | Uint8Array;
  /** The address of the library's worker on your server. */
  worker: string;
  files?: string;
  /** The page to open at. */
  page?: number;
  /** What a download is called. */
  fileName?: string;
}

const Icon = ({ name }: { name: keyof typeof ICONS }) => <svg className="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;

export function PdfViewer({ label, src, worker, files, page, fileName = 'document.pdf' }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const pdf = useRef<Pdf>(undefined);
  const first = useRef(page);
  const [state, setState] = useState(LOADING);
  const [pictures, setPictures] = useState(isWide);
  const [typed, setTyped] = useState<string>();
  useEffect(() => {
    const made = createPdf({ el: el.current!, view: view.current!, thumbs: thumbs.current!, src, worker, ...(files && { files }), ...(first.current && { page: first.current }), onState: setState });
    pdf.current = made;
    return made.destroy;
  }, [src, worker, files]);
  const button = (name: keyof typeof ICONS, text: string, run: () => void, off = false) => <ToolbarButton label={text} title={text} aria-disabled={off} onPress={run}><Icon name={name} /></ToolbarButton>;
  return (
    <div className="pdf" ref={el} role="group" aria-label={label}>
      <Toolbar label={`Tools for ${label}`} variant="plain" className="pdf-tools">
        <Toggle size="md" label="Pictures of the pages" title="Pictures of the pages" pressed={pictures} onChange={setPictures}><Icon name="thumbs" /></Toggle>
        {button('up', 'Previous page', () => pdf.current?.go(state.page - 1), state.page <= 1)}
        {button('down', 'Next page', () => pdf.current?.go(state.page + 1), state.page >= state.pages)}
        <ToolbarInput label="Page" inputMode="numeric" value={typed ?? String(state.page)} onChange={(event) => setTyped(event.target.value)} onBlur={() => setTyped(undefined)} onKeyDown={(event) => event.key === 'Enter' && (pdf.current?.go(Number(typed)), setTyped(undefined))} />
        <span>of {state.pages}</span>
        {button('out', 'Zoom out', () => pdf.current?.zoom('out'))}
        <span>{state.zoom}%</span>
        {button('in', 'Zoom in', () => pdf.current?.zoom('in'))}
        {button('width', 'Fit the width', () => pdf.current?.zoom('width'))}
        <ToolbarInput label="Find in the document" type="search" placeholder="Find" onChange={(event) => pdf.current?.find(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && pdf.current?.find(undefined, event.shiftKey)} />
        {button('back', 'Previous match', () => pdf.current?.find(undefined, true))}
        {button('next', 'Next match', () => pdf.current?.find())}
        <span role="status">{state.found}</span>
        <ToolbarLink href={state.href} download={fileName} aria-label="Download" title="Download"><Icon name="save" /></ToolbarLink>
      </Toolbar>
      <div className="pdf-problem" role="status">{state.problem}</div>
      <div className="pdf-body">
        <div className="pdf-thumbs" ref={thumbs} role="group" aria-label="Pages" hidden={!pictures} />
        <div className="pdf-frame"><div className="pdf-view" ref={view} role="region" aria-label={`Pages of ${label}`} tabIndex={0}><div className="pdfViewer" /></div></div>
      </div>
    </div>
  );
}
