import { describe, expect, it } from 'vitest';

import { MEDICATIONS } from '@/src/data/medications';
import { createScanMatchNotice, createUnmatchedBarcodeFeedback } from '@/src/services/scanMatchFeedback';

describe('createScanMatchNotice', () => {
  const medication = MEDICATIONS.find((item) => item.id === 'nurofen-ibuprofen-200-24');
  if (!medication) throw new Error('Expected Nurofen to be present in the medication catalogue.');

  it('describes a barcode match with the medication details', () => {
    expect(createScanMatchNotice(medication, 'barcode')).toEqual({
      title: 'Nurofen matched by barcode scan',
      details: 'ibuprofen · 200 mg',
    });
  });

  it('identifies package text OCR as the match source', () => {
    expect(createScanMatchNotice(medication, 'ocr').title).toBe('Nurofen matched by package text (OCR)');
  });

  it('clearly reports a decoded barcode that is not in the reference catalogue', () => {
    expect(createUnmatchedBarcodeFeedback('4006381333931')).toBe(
      'Barcode detected: 4006381333931 — Not in Irish reference catalogue yet (search by name below)',
    );
  });
});
