/** What the four pages with a PDF share: a small file made in the page, so the example asks no server for one. */
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createPdf } from './outside/pdf.ts';

export { worker };

const LINES = [
  ['Delivery plan', 'This plan says what arrives when, and who signs for it.', 'Oak frames arrive on Monday.', 'Glass arrives on Wednesday.'],
  ['Oak frames', 'Twelve frames, two of them long.', 'Ask for dry wood. Measure each frame twice.', 'Ada Lane signs for the frames.'],
  ['Glass', 'Forty panes in four crates.', 'Keep the crates upright.', 'Grace Hall signs for the glass.'],
  ['Hinges and screws', 'Two boxes, by post.', 'Nobody has to sign.'],
  [],
  ['Who to call', 'Ada Lane is at the gate until noon.', 'Grace Hall is at the gate after noon.'],
];

/** Pages with the text above. The one without a line holds only drawn shapes, as a scan does. */
function samplePdf(): Uint8Array {
  const count = LINES.length;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${count} /Kids [${LINES.map((_, at) => `${4 + at * 2} 0 R`).join(' ')}] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  LINES.forEach((lines, at) => {
    const drawn = lines.length ? `BT /F 26 Tf 72 740 Td (${lines[0]}) Tj /F 14 Tf ${lines.slice(1).map((line) => `0 -32 Td (${line}) Tj`).join(' ')} ET` : '0.85 g 72 420 451 320 re f 0.4 g 110 480 120 200 re f 270 480 200 90 re f';
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 3 0 R >> >> /Contents ${5 + at * 2} 0 R >>`, `<< /Length ${drawn.length} >>\nstream\n${drawn}\nendstream`);
  });
  let file = '%PDF-1.7\n';
  const starts = objects.map((object, at) => {
    const start = file.length;
    file += `${at + 1} 0 obj\n${object}\nendobj\n`;
    return start;
  });
  const table = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((start) => `${String(start).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return new TextEncoder().encode(file);
}
export const plan = samplePdf();
Object.assign(window, { plan, worker, createPdf });
