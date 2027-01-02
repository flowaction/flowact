/** Gives the reader a file that was made in the page. */
export function saveFile(name: string, part: BlobPart) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([part])), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
