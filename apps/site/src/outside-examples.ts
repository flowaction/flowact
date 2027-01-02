/** The sources of the examples with other libraries or a model, as an app writes them. They run as pages of apps/demo, which tests them in the four frameworks. */
import answer from '../../demo/src/outside/answer.ts?raw';
import answerCss from '../../demo/src/outside/answer.css?raw';
import answerAngular from '../../demo/src/outside/answer-angular.ts?raw';
import answerReact from '../../demo/src/outside/Answer.tsx?raw';
import answerSvelte from '../../demo/src/outside/Answer.svelte?raw';
import answerVue from '../../demo/src/outside/Answer.vue?raw';
import box from '../../demo/src/outside/plain-box.ts?raw';
import richText from '../../demo/src/outside/rich-text.ts?raw';
import richTextCss from '../../demo/src/outside/rich-text.css?raw';
import richTextAngular from '../../demo/src/outside/rich-text-angular.ts?raw';
import richTextReact from '../../demo/src/outside/RichText.tsx?raw';
import richTextSvelte from '../../demo/src/outside/RichText.svelte?raw';
import richTextVue from '../../demo/src/outside/RichText.vue?raw';
import safeHtml from '../../demo/src/outside/safe-html.ts?raw';
import viewTalk from '../../demo/src/outside/view-talk.ts?raw';
import importFile from '../../demo/src/outside/import-file.ts?raw';
import importCss from '../../demo/src/outside/import-file.css?raw';
import importWorker from '../../demo/src/outside/import-worker.ts?raw';
import importReact from '../../demo/src/outside/FileImport.tsx?raw';
import importVue from '../../demo/src/outside/FileImport.vue?raw';
import importSvelte from '../../demo/src/outside/FileImport.svelte?raw';
import importAngular from '../../demo/src/outside/import-file-angular.ts?raw';
import qr from '../../demo/src/outside/qr.ts?raw';
import pdf from '../../demo/src/outside/pdf.ts?raw';
import pdfCss from '../../demo/src/outside/pdf.css?raw';
import pdfReact from '../../demo/src/outside/PdfViewer.tsx?raw';
import pdfVue from '../../demo/src/outside/PdfViewer.vue?raw';
import pdfSvelte from '../../demo/src/outside/PdfViewer.svelte?raw';
import pdfAngular from '../../demo/src/outside/pdf-angular.ts?raw';
import signature from '../../demo/src/outside/signature.ts?raw';
import signatureCss from '../../demo/src/outside/signature.css?raw';
import signatureReact from '../../demo/src/outside/SignatureBox.tsx?raw';
import signatureVue from '../../demo/src/outside/SignatureBox.vue?raw';
import signatureSvelte from '../../demo/src/outside/SignatureBox.svelte?raw';
import signatureAngular from '../../demo/src/outside/signature-angular.ts?raw';
import phone from '../../demo/src/outside/phone.ts?raw';
import phoneCss from '../../demo/src/outside/phone.css?raw';
import phoneReact from '../../demo/src/outside/PhoneNumber.tsx?raw';
import phoneVue from '../../demo/src/outside/PhoneNumber.vue?raw';
import phoneSvelte from '../../demo/src/outside/PhoneNumber.svelte?raw';
import phoneAngular from '../../demo/src/outside/phone-angular.ts?raw';

/** Inside the repository a part has a package of its own. An app has one. */
const app = (code: string) => code.replace(/@flowact\/(?:ui-)?/g, 'flowact/');

export const outside = {
  box: app(box),
  safeHtml: app(safeHtml),
  viewTalk: app(viewTalk),
  richText: { shared: app(richText), css: richTextCss, react: app(richTextReact), vue: app(richTextVue), svelte: app(richTextSvelte), angular: app(richTextAngular) },
  answer: { shared: app(answer), css: answerCss, react: app(answerReact), vue: app(answerVue), svelte: app(answerSvelte), angular: app(answerAngular) },
  importFile: { shared: app(importFile), worker: app(importWorker), css: importCss, react: app(importReact), vue: app(importVue), svelte: app(importSvelte), angular: app(importAngular) },
  qr: app(qr),
  pdf: { shared: app(pdf), css: pdfCss, react: app(pdfReact), vue: app(pdfVue), svelte: app(pdfSvelte), angular: app(pdfAngular) },
  signature: { shared: app(signature), css: signatureCss, react: app(signatureReact), vue: app(signatureVue), svelte: app(signatureSvelte), angular: app(signatureAngular) },
  phone: { shared: app(phone), css: phoneCss, react: app(phoneReact), vue: app(phoneVue), svelte: app(phoneSvelte), angular: app(phoneAngular) },
};
