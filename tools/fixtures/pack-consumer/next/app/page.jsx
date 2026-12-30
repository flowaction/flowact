// Next.js consumer for tools/check-pack.mjs: a Server Component that imports the React wrapper directly. The build
// fails unless the wrapper's modules are client modules ('use client'), and prerenders the page on the server.
import { TimeEditor } from '@flowact/react';

export default function Page() {
  return <TimeEditor className="fs-next-probe" label="Start" value={null} />;
}
