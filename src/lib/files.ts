import type { FileValue } from 'emdash';

// Helpers for EmDash file fields (a document's PDF). Kept apart from content.ts,
// which imports the EmDash runtime, so plain Node can test them (tools/test-files.ts).

/** Where a file field's upload is served from (R2 via EmDash's media route). */
export function fileUrl(file: FileValue | null | undefined): string | null {
  if (!file) return null;
  if (file.url) return file.url;
  if (file.src) return file.src;
  const key = file.meta?.storageKey;
  return typeof key === 'string' ? `/_emdash/api/media/file/${key}` : null;
}

/** "1.2 MB" for a byte count, or null when unknown. */
export function fileSize(bytes: number | undefined): string | null {
  if (!bytes) return null;
  const units = ['bytes', 'KB', 'MB', 'GB'];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${i === 0 ? n : n.toFixed(1)} ${units[i]}`;
}
