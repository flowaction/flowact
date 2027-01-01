/** Shows a PDF in a box of your page: the pages, a text a screen reader reads, find, zoom and small pictures of the pages. Nothing here knows a framework. */
import { AnnotationMode, getDocument, PDFWorker, type PDFDocumentProxy } from 'pdfjs-dist';
import { EventBus, LinkTarget, PDFFindController, PDFLinkService, PDFViewer } from 'pdfjs-dist/web/pdf_viewer.mjs';

export interface PdfState {
  readonly page: number;
  /** 0 while the document loads. */
  readonly pages: number;
  /** In percent. */
  readonly zoom: number;
  /** What the search found, in words. */
  readonly found: string;
  /** What the reader has to know: that the file did not open, or that a page has no text. */
  readonly problem: string;
  /** What a download link leads to. */
  readonly href: string;
}
export const LOADING: PdfState = { page: 1, pages: 0, zoom: 100, found: '', problem: '', href: '' };
export const NO_TEXT = 'This page is a picture without text. Find and screen readers cannot read it.';

// Source: lucide-static@1.94.0 icons/{panel-left,chevron-up,chevron-down,minus,plus,move-horizontal,arrow-up,arrow-down,download}.svg (ISC)
export const ICONS = {
  thumbs: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M9 3v18',
  up: 'm18 15-6-6-6 6',
  down: 'm6 9 6 6 6-6',
  out: 'M5 12h14',
  in: 'M5 12h14M12 5v14',
  width: 'm18 8 4 4-4 4M2 12h20M6 8l-4 4 4 4',
  back: 'm5 12 7-7 7 7M12 19V5',
  next: 'M12 5v14M19 12l-7 7-7-7',
  save: 'M12 15V3M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5',
} as const;

/** Whether the small pictures are open at first. They take 128 px. */
export const isWide = (): boolean => matchMedia('(min-width: 700px)').matches;

export interface PdfOptions {
  /** The whole viewer. Ctrl or Cmd with F in it goes to its own `input[type=search]`, because the browser's find sees only the pages that are drawn. */
  el: HTMLElement;
  /** What scrolls, with an empty `.pdfViewer` in it. */
  view: HTMLDivElement;
  /** Where the small pictures go. */
  thumbs: HTMLElement;
  /** An address, or the bytes of the file. */
  src: string | Uint8Array;
  /** The address of `pdfjs-dist/build/pdf.worker.min.mjs` on your own server. */
  worker: string;
  /** The address of a folder of yours, `/pdf/` say, with `cmaps`, `iccs`, `standard_fonts` and `wasm` of pdfjs-dist. Without it, files with East Asian text, or fonts or pictures of rare kinds, may show gaps. */
  files?: string;
  page?: number;
  onState(state: PdfState): void;
}

// A page that enforces Trusted Types starts a worker only from an address a policy vouches for. A `trusted-types` list needs the name `pdf-worker`.
type Policy = { createScriptURL(address: string): string };
const policy = (globalThis as { trustedTypes?: { createPolicy(name: string, rules: Policy): Policy } }).trustedTypes?.createPolicy('pdf-worker', { createScriptURL: (address) => address });

export function createPdf({ el, view, thumbs, src, worker: address, files, page: first = 1, onState }: PdfOptions) {
  const href = typeof src === 'string' ? src : URL.createObjectURL(new Blob([src as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }));
  let state: PdfState = { ...LOADING, href };
  const set = (change: Partial<PdfState>) => onState((state = { ...state, ...change }));
  const over = new AbortController();
  const { signal } = over;

  const eventBus = new EventBus();
  const linkService = new PDFLinkService({ eventBus, externalLinkTarget: LinkTarget.BLANK });
  const findController = new PDFFindController({ eventBus, linkService });
  // Forms in the file show what is in them and are not filled in here. No script of the file runs.
  const viewer = new PDFViewer({ container: view, eventBus, linkService, findController, annotationMode: AnnotationMode.ENABLE, abortSignal: signal } as never) as PDFViewer;
  linkService.setViewer(viewer);

  const thread = new Worker(policy?.createScriptURL(address) ?? address, { type: 'module' });
  const worker = PDFWorker.create({ port: thread } as never);
  const task = getDocument({
    // The worker takes the bytes away, so it gets a copy.
    ...(typeof src === 'string' ? { url: src } : { data: src.slice() }),
    ...(files && { cMapUrl: `${files}cmaps/`, iccUrl: `${files}iccs/`, standardFontDataUrl: `${files}standard_fonts/`, wasmUrl: `${files}wasm/` }),
    worker,
  });

  let pdf: PDFDocumentProxy | undefined;
  const go = (to: number) => {
    if (pdf && Number.isInteger(to)) viewer.currentPageNumber = Math.min(Math.max(to, 1), pdf.numPages);
  };
  /** Says so when the page in view holds no text. */
  const read = async (at: number) => {
    const { items } = await (await pdf!.getPage(at)).getTextContent();
    if (!signal.aborted && state.page === at) set({ problem: items.some((one) => 'str' in one && one.str.trim()) ? '' : NO_TEXT });
  };

  const buttons: HTMLButtonElement[] = [];
  const draw = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      draw.unobserve(target);
      void picture(target as HTMLButtonElement);
    }
  }, { root: thumbs, rootMargin: '200px' });
  async function picture(button: HTMLButtonElement) {
    const page = await pdf!.getPage(Number(button.value));
    const canvas = button.querySelector('canvas')!;
    const viewport = page.getViewport({ scale: (96 * devicePixelRatio) / page.getViewport({ scale: 1 }).width });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
  }
  const list = (pages: number) => {
    for (let at = 1; at <= pages; at += 1) {
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'fs-btn', value: String(at), tabIndex: -1 });
      button.dataset.variant = 'ghost';
      button.setAttribute('aria-label', `Page ${at}`);
      button.append(document.createElement('canvas'), String(at));
      buttons.push(button);
      draw.observe(button);
    }
    thumbs.replaceChildren(...buttons);
  };
  /** One of the pictures is in the tab order, the page in view. */
  const mark = (at: number) => {
    for (const button of buttons) {
      const here = button.value === String(at);
      button.tabIndex = here ? 0 : -1;
      if (here) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    // Only inside its own list: scrollIntoView would also move the page around the viewer.
    const button = buttons[at - 1];
    if (button && (button.offsetTop < thumbs.scrollTop || button.offsetTop + button.offsetHeight > thumbs.scrollTop + thumbs.clientHeight)) thumbs.scrollTop = button.offsetTop - 8;
  };
  thumbs.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button');
    if (button) go(Number(button.value));
  }, { signal });
  thumbs.addEventListener('keydown', (event) => {
    const at = Number((event.target as HTMLButtonElement).value);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 1, End: buttons.length }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    buttons[to - 1]?.focus();
  }, { signal });

  el.addEventListener('keydown', (event) => {
    const search = el.querySelector<HTMLInputElement>('input[type=search]');
    if (!search || event.key.toLowerCase() !== 'f' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
    event.preventDefault();
    search.focus();
    search.select();
  }, { signal });

  eventBus.on('pagesinit', () => {
    viewer.currentScaleValue = 'page-width';
    if (first > 1) go(first);
    else void read(1);
    mark(viewer.currentPageNumber);
  });
  eventBus.on('pagechanging', ({ pageNumber }: { pageNumber: number }) => {
    set({ page: pageNumber });
    mark(pageNumber);
    void read(pageNumber);
  });
  eventBus.on('scalechanging', ({ scale }: { scale: number }) => set({ zoom: Math.round(scale * 100) }));
  const found = ({ matchesCount: { current, total }, state: now }: { matchesCount: { current: number; total: number }; state?: number }) => {
    // 3: still looking.
    if (now !== 3) set({ found: !query ? '' : total ? `${current} of ${total}` : 'No match' });
  };
  eventBus.on('updatefindcontrolstate', found);
  eventBus.on('updatefindmatchescount', found);

  let query = '';
  const size = new ResizeObserver(() => {
    if (viewer.currentScaleValue === 'page-width') viewer.currentScaleValue = 'page-width';
    viewer.update();
  });

  task.promise.then((opened) => {
    if (signal.aborted) return;
    pdf = opened;
    set({ pages: pdf.numPages });
    list(pdf.numPages);
    viewer.setDocument(pdf);
    linkService.setDocument(pdf);
    size.observe(view);
  }, (error: Error) => {
    if (!signal.aborted) set({ problem: error.name === 'PasswordException' ? 'This file is locked with a password.' : 'This file did not open.' });
  });

  set({});
  return {
    go,
    zoom(to: 'in' | 'out' | 'width') {
      if (to === 'width') viewer.currentScaleValue = 'page-width';
      else if (to === 'in') viewer.increaseScale();
      else viewer.decreaseScale();
    },
    /** Marks every match and goes to the first. Without a text it goes on to the next one, or back. */
    find(text?: string, back = false) {
      const again = text === undefined;
      if (!again) query = text;
      if (query || !again) eventBus.dispatch('find', { source: view, type: again ? 'again' : '', query, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious: back, matchDiacritics: false });
    },
    destroy() {
      over.abort();
      if (typeof src !== 'string') URL.revokeObjectURL(href);
      size.disconnect();
      draw.disconnect();
      viewer.setDocument(null as never);
      linkService.setDocument(null);
      thumbs.replaceChildren();
      void task.destroy().finally(() => {
        worker.destroy();
        thread.terminate();
      });
    },
  };
}
export type Pdf = ReturnType<typeof createPdf>;
