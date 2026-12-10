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
    expect(findMedicationByBarcode([medicationWithBarcode], '  4006381333931 \n')?.id)
      .toBe(medicationWithBarcode.id);
    expect(findMedicationByBarcode([{ ...medicationWithBarcode, barcode: ' 4006381333931 ' }], '4006381333931')?.id)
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
  it.each([
    ['Brupro Max', 'BRUPRO MAX Ibuprofen 400 mg 24 tablets', 'brupro-max-ibuprofen-400-24'],
    ['Cetrine', 'CETRINE cetirizine 10 mg 30 tablets', 'cetrine-cetirizine-10-30'],
    [
      'Gaviscon Extra',
      'GAVISCON EXTRA sodium alginate sodium hydrogen carbonate calcium carbonate 24 chewable tablets',
      'gaviscon-extra-alginate-chewable-24',
    ],
    ['Nexium Control', 'NEXIUM CONTROL esomeprazole 20 mg 14 tablets', 'nexium-control-esomeprazole-20-14'],
    ['Istin', 'ISTIN amlodipine 5 mg 28 tablets', 'istin-amlodipine-5-28'],
    ['Singulair', 'SINGULAIR montelukast 10 mg 28 tablets', 'singulair-montelukast-10-28'],
    ['Protium', 'PROTIUM pantoprazole 20 mg 28 tablets', 'protium-pantoprazole-20-28'],
  ])('matches expanded entry by brand and pack details: %s', (_brand, text, medicationId) => {
    expect(matchMedicationFromOcr(MEDICATIONS, text)?.id).toBe(medicationId);
  });

  it('uses strength and pack details to disambiguate shared ingredients', () => {
    expect(matchMedicationFromOcr(MEDICATIONS, 'cetirizine 10 mg 30 tablets')?.id)
      .toBe('cetrine-cetirizine-10-30');
    expect(matchMedicationFromOcr(MEDICATIONS, 'ibuprofen')).toBeNull();
  });

  it('keeps catalogue IDs and configured barcodes unique', () => {
    const ids = MEDICATIONS.map(({ id }) => id);
    const barcodes = MEDICATIONS.flatMap(({ barcode }) => (barcode ? [barcode] : []));

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(barcodes).size).toBe(barcodes.length);
  });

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
