export interface SearchableComparisonHistory {
  medicationName: string;
  activeIngredient?: string | null;
  strength?: string | null;
  pharmacy?: string | null;
  notes?: string | null;
}

export function filterComparisonHistory<T extends SearchableComparisonHistory>(
  records: T[],
  query: string,
): T[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return records;

  return records.filter((record) => [
    record.medicationName,
    record.activeIngredient,
    record.strength,
    record.pharmacy,
    record.notes,
  ].some((value) => value?.toLowerCase().includes(normalizedQuery)));
}
