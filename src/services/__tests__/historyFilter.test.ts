import { describe, expect, it } from 'vitest';

import { filterComparisonHistory } from '@/src/services/historyFilter';

const comparisons = [
  {
    id: 'one',
    medicationName: 'Nurofen',
    activeIngredient: 'Ibuprofen',
    strength: '200 mg',
    pharmacy: 'Harbour Pharmacy',
    notes: 'Weekend discount',
  },
  {
    id: 'two',
    medicationName: 'Panadol',
    activeIngredient: 'Paracetamol',
    strength: '500 mg',
    pharmacy: null,
    notes: null,
  },
  {
    id: 'three',
    medicationName: 'Cetirizine',
  },
];

describe('filterComparisonHistory', () => {
  it('returns the original records unchanged for an empty or whitespace-only query', () => {
    expect(filterComparisonHistory(comparisons, '')).toBe(comparisons);
    expect(filterComparisonHistory(comparisons, '   ')).toBe(comparisons);
  });

  it('matches medication fields case-insensitively after trimming the query', () => {
    expect(filterComparisonHistory(comparisons, '  nUrOfEn  ').map((item) => item.id)).toEqual(['one']);
    expect(filterComparisonHistory(comparisons, 'IBUPROFEN').map((item) => item.id)).toEqual(['one']);
    expect(filterComparisonHistory(comparisons, '500 MG').map((item) => item.id)).toEqual(['two']);
  });

  it('matches pharmacy and notes case-insensitively', () => {
    expect(filterComparisonHistory(comparisons, 'harbour').map((item) => item.id)).toEqual(['one']);
    expect(filterComparisonHistory(comparisons, 'WEEKEND DISCOUNT').map((item) => item.id)).toEqual(['one']);
  });

  it('handles null and missing optional fields and returns no results for unmatched queries', () => {
    expect(filterComparisonHistory(comparisons, 'unlisted pharmacy')).toEqual([]);
    expect(filterComparisonHistory(comparisons, 'no matching note')).toEqual([]);
  });
});
