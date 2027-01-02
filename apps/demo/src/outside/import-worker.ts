/** Reads a file beside the page, so the page stays in use however large the file is. */
import { ImportError, readTable, type ReadTableOptions } from '@flowact/export';

onmessage = async ({ data }: MessageEvent<{ file: File; options: ReadTableOptions }>) => {
  try {
    postMessage({ table: await readTable(data.file, data.options) });
  } catch (error) {
    // The class of an error does not cross over.
    postMessage({ code: error instanceof ImportError ? error.code : undefined, message: String(error) });
  }
};
