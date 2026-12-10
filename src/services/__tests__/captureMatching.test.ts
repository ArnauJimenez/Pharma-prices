import { describe, expect, it } from 'vitest';

import { MEDICATIONS } from '../../data/medications';
import { findMedicationByBarcode, matchBarcodeScan, matchMedicationFromOcr } from '../captureMatching';

describe('findMedicationByBarcode', () => {
  const medicationWithBarcode = {
    ...MEDICATIONS[0]!,
    barcode: '4006381333931',
  };

  it('matches an exact EAN from the local dataset', () => {
    expect(findMedicationByBarcode(MEDICATIONS, '5000167056549')?.id)
      .toBe('nurofen-ibuprofen-200-24');
    expect(findMedicationByBarcode([medicationWithBarcode], '4006381333931')?.id)
      .toBe(medicationWithBarcode.id);
  });

  it('normalizes barcode separators and returns null for unknown or invalid values', () => {
    expect(findMedicationByBarcode([medicationWithBarcode], '4006-3813-3393-1')?.id)
      .toBe(medicationWithBarcode.id);
    expect(findMedicationByBarcode([medicationWithBarcode], '1234567890123')).toBeNull();
    expect(findMedicationByBarcode([medicationWithBarcode], 'not a barcode')).toBeNull();
  });

  it('returns no catalogue match for a decodable EAN-13 that is not configured', () => {
    expect(findMedicationByBarcode(MEDICATIONS, '4006381333931')).toBeNull();
  });

  it('keeps the decoded barcode visible in the scan result when the catalogue has no match', () => {
    expect(matchBarcodeScan(MEDICATIONS, '4006381333931')).toEqual({
      decodedBarcode: '4006381333931',
      medication: null,
    });
  });

  it('returns the matched medication with its original decoded barcode', () => {
    expect(matchBarcodeScan(MEDICATIONS, '5000167056549')).toEqual({
      decodedBarcode: '5000167056549',
      medication: MEDICATIONS[0],
    });
  });
});

describe('matchMedicationFromOcr', () => {
  it('matches brand, ingredient, strength, and pack size despite OCR punctuation and casing', () => {
    expect(matchMedicationFromOcr(
      MEDICATIONS,
      'NUROFEN®\nIbuprofen 200mg - 24 tablets',
    )?.id).toBe('nurofen-ibuprofen-200-24');
  });

  it('matches an ingredient even when the brand is absent', () => {
    expect(matchMedicationFromOcr(MEDICATIONS, 'paracetamol 500 mg, 24 tablets')?.id)
      .toBe('panadol-paracetamol-500-24');
  });

  it('returns null for unrelated or empty OCR text', () => {
    expect(matchMedicationFromOcr(MEDICATIONS, 'Take one tablet every morning')).toBeNull();
    expect(matchMedicationFromOcr(MEDICATIONS, ' \n ')).toBeNull();
  });

  it('returns null rather than guessing between equally matched medications', () => {
    const duplicateIngredient = {
      ...MEDICATIONS[0]!,
      id: 'alternate-ibuprofen',
      brandName: 'Alternate',
    };
    expect(matchMedicationFromOcr(
      [MEDICATIONS[0]!, duplicateIngredient],
      'ibuprofen 200 mg 24 tablets',
    )).toBeNull();
  });
});
