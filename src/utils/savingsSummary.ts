export interface SavingsComparison {
  paidPriceEur?: unknown;
  referencePriceEur?: unknown;
}

export interface SavingsSummary {
  totalSavedEur: number;
  comparisonsWithSavings: number;
  comparableEntries: number;
}

function toCents(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  const cents = Math.round(value * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function summarizeComparisonSavings(records: readonly SavingsComparison[]): SavingsSummary {
  let totalSavedCents = 0;
  let comparisonsWithSavings = 0;
  let comparableEntries = 0;

  for (const record of records) {
    const paidCents = toCents(record.paidPriceEur);
    const referenceCents = toCents(record.referencePriceEur);
    if (paidCents === null || referenceCents === null) continue;

    comparableEntries += 1;
    const savingsCents = referenceCents - paidCents;
    if (savingsCents <= 0) continue;

    const nextTotal = totalSavedCents + savingsCents;
    if (!Number.isSafeInteger(nextTotal)) continue;
    totalSavedCents = nextTotal;
    comparisonsWithSavings += 1;
  }

  return {
    totalSavedEur: totalSavedCents / 100,
    comparisonsWithSavings,
    comparableEntries,
  };
}
