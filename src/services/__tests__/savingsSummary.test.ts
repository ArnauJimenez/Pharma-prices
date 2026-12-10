import { describe, expect, it } from 'vitest';

import { summarizeComparisonSavings } from '@/src/utils/savingsSummary';

describe('summarizeComparisonSavings', () => {
  it('sums savings below reference and counts only contributing comparisons', () => {
    expect(summarizeComparisonSavings([
      { paidPriceEur: 4.5, referencePriceEur: 5 },
      { paidPriceEur: 7, referencePriceEur: 10 },
      { paidPriceEur: 2, referencePriceEur: 2 },
    ])).toEqual({
      totalSavedEur: 3.5,
      comparisonsWithSavings: 2,
      comparableEntries: 3,
    });
  });

  it('does not subtract above-reference or equal prices, or count missing references', () => {
    expect(summarizeComparisonSavings([
      { paidPriceEur: 12, referencePriceEur: 10 },
      { paidPriceEur: 10, referencePriceEur: 10 },
      { paidPriceEur: 4, referencePriceEur: null },
      { paidPriceEur: 3 },
    ])).toEqual({
      totalSavedEur: 0,
      comparisonsWithSavings: 0,
      comparableEntries: 2,
    });
  });

  it('returns a clean zero summary for an empty list', () => {
    expect(summarizeComparisonSavings([])).toEqual({
      totalSavedEur: 0,
      comparisonsWithSavings: 0,
      comparableEntries: 0,
    });
  });

  it('ignores malformed, negative, and non-finite prices while accepting a zero paid price', () => {
    expect(summarizeComparisonSavings([
      { paidPriceEur: 0, referencePriceEur: 2.5 },
      { paidPriceEur: -1, referencePriceEur: 3 },
      { paidPriceEur: 1, referencePriceEur: -2 },
      { paidPriceEur: Number.NaN, referencePriceEur: 4 },
      { paidPriceEur: 2, referencePriceEur: Number.POSITIVE_INFINITY },
      { paidPriceEur: '3', referencePriceEur: 4 },
      { paidPriceEur: null, referencePriceEur: 1 },
    ])).toEqual({
      totalSavedEur: 2.5,
      comparisonsWithSavings: 1,
      comparableEntries: 1,
    });
  });

  it('rounds each comparison to cents and never returns a non-finite total', () => {
    const summary = summarizeComparisonSavings([
      { paidPriceEur: 0.1, referencePriceEur: 0.2 },
      { paidPriceEur: 0.1, referencePriceEur: 0.3 },
      { paidPriceEur: 0, referencePriceEur: Number.MAX_VALUE },
    ]);

    expect(summary.totalSavedEur).toBe(0.3);
    expect(Number.isFinite(summary.totalSavedEur)).toBe(true);
    expect(summary.comparisonsWithSavings).toBe(2);
    expect(summary.comparableEntries).toBe(2);
  });
});
