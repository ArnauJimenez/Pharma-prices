import { describe, expect, it } from 'vitest';

import { MEDICATIONS } from '../../data/medications';
import {
  comparePrice,
  DEFAULT_MONTHLY_SPEND_RULES,
  estimateGenericSavings,
  estimateMonthlySpend,
  searchMedications,
} from '../pricing';
import type { Medication } from '../../data/medications';

describe('searchMedications', () => {
  it('searches brand, ingredient, strength, and pack size', () => {
    expect(searchMedications(MEDICATIONS, 'nurofen')[0]?.id).toBe('nurofen-ibuprofen-200-24');
    expect(searchMedications(MEDICATIONS, 'atorvastatin 20 mg')[0]?.id).toBe('lipitor-atorvastatin-20-28');
    expect(searchMedications(MEDICATIONS, '56 tablets')[0]?.id).toBe('glucophage-metformin-500-56');
    expect(searchMedications(MEDICATIONS, '  ').length).toBe(MEDICATIONS.length);
  });

  it('returns no matches for unknown queries', () => {
    expect(searchMedications(MEDICATIONS, 'not-a-medicine')).toEqual([]);
  });
});

describe('comparePrice', () => {
  it('classifies prices below, around, and above the reference', () => {
    expect(comparePrice(8, 10).verdict).toBe('below_reference');
    expect(comparePrice(10.5, 10).verdict).toBe('around_reference');
    expect(comparePrice(11, 10).verdict).toBe('above_reference');
  });

  it('returns signed euro and percentage deltas and accepts a zero paid price', () => {
    expect(comparePrice(0, 10)).toEqual({
      verdict: 'below_reference',
      deltaEur: -10,
      percentageDelta: -100,
    });
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])('rejects invalid paid price %s', (price) => {
    expect(() => comparePrice(price, 10)).toThrow(RangeError);
  });

  it.each([0, -1, Number.NaN])('rejects invalid reference price %s', (price) => {
    expect(() => comparePrice(10, price)).toThrow(RangeError);
  });
});

describe('estimateGenericSavings', () => {
  it('estimates the price gap for an available generic', () => {
    expect(estimateGenericSavings(MEDICATIONS[0]!)).toBe(2);
    expect(estimateGenericSavings(MEDICATIONS[0]!, 2)).toBe(0);
  });

  it('returns null when the medication has no generic alternative', () => {
    const medication: Medication = {
      ...MEDICATIONS[0]!,
      genericAlternative: undefined,
    };
    expect(estimateGenericSavings(medication)).toBeNull();
  });

  it('rejects invalid paid or generic prices', () => {
    expect(() => estimateGenericSavings(MEDICATIONS[0]!, Number.NaN)).toThrow(RangeError);
    const invalidGeneric: Medication = {
      ...MEDICATIONS[0]!,
      genericAlternative: { name: 'Generic', referencePriceEur: -1 },
    };
    expect(() => estimateGenericSavings(invalidGeneric)).toThrow(RangeError);
  });
});

describe('estimateMonthlySpend', () => {
  it('applies standard costs and the DPS monthly threshold', () => {
    expect(estimateMonthlySpend({
      monthlyMedicationCostEur: 100,
      prescriptionItems: 2,
      scheme: 'standard',
    }).outOfPocketEur).toBe(100);
    expect(estimateMonthlySpend({
      monthlyMedicationCostEur: 100,
      prescriptionItems: 2,
      scheme: 'dps',
    })).toMatchObject({ outOfPocketEur: 80, savingsEur: 20 });
    expect(DEFAULT_MONTHLY_SPEND_RULES.dpsMonthlyThresholdEur).toBe(80);
  });

  it('applies Medical Card levies, age bands, and monthly caps', () => {
    expect(estimateMonthlySpend({
      monthlyMedicationCostEur: 80,
      prescriptionItems: 2,
      scheme: 'medical_card',
    }).outOfPocketEur).toBe(3);
    expect(estimateMonthlySpend({
      monthlyMedicationCostEur: 80,
      prescriptionItems: 20,
      scheme: 'medical_card',
      ageOver70: true,
    }).outOfPocketEur).toBe(10);
  });

  it('supports configurable DPS and Medical Card rules', () => {
    expect(estimateMonthlySpend(
      { monthlyMedicationCostEur: 90, prescriptionItems: 10, scheme: 'dps' },
      { ...DEFAULT_MONTHLY_SPEND_RULES, dpsMonthlyThresholdEur: 50 },
    ).outOfPocketEur).toBe(50);
  });

  it.each([-1, Number.NaN])('rejects invalid monthly costs %s', (cost) => {
    expect(() => estimateMonthlySpend({
      monthlyMedicationCostEur: cost,
      prescriptionItems: 1,
      scheme: 'standard',
    })).toThrow(RangeError);
  });

  it('rejects fractional or negative prescription item counts', () => {
    expect(() => estimateMonthlySpend({
      monthlyMedicationCostEur: 5,
      prescriptionItems: 1.5,
      scheme: 'medical_card',
    })).toThrow(RangeError);
    expect(() => estimateMonthlySpend({
      monthlyMedicationCostEur: 5,
      prescriptionItems: -1,
      scheme: 'medical_card',
    })).toThrow(RangeError);
  });

  it('returns zero for zero spend and zero items', () => {
    expect(estimateMonthlySpend({
      monthlyMedicationCostEur: 0,
      prescriptionItems: 0,
      scheme: 'medical_card',
    }).outOfPocketEur).toBe(0);
  });
});
