/** A PDF in the page, React. */
import { createRoot } from 'react-dom/client';
import { PdfViewer } from './outside/PdfViewer.tsx';
import { mountPage } from './ui-basics-setup.ts';
import { plan, worker } from './ui-pdf-setup.ts';

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<main className="ui-pdf"><PdfViewer label="Delivery plan" src={plan} worker={worker} fileName="delivery-plan.pdf" /></main>);
mountPage({ unmount: () => root.unmount() });
