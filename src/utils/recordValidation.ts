export function normalizeRecordTitle(title: string): string {
  const normalized = title.trim();
  if (!normalized) throw new Error('A title is required.');
  return normalized;
}
