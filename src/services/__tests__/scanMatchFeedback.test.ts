import { describe, expect, it } from 'vitest';

import { MEDICATIONS } from '@/src/data/medications';
import {
  createBarcodeCaptureFeedback,
  createMatchedBarcodeFeedback,
  createScanMatchNotice,
  createUnmatchedBarcodeFeedback,
  resolveBarcodeCaptureResult,
  shouldReportUnmatchedBarcode,
} from '@/src/services/scanMatchFeedback';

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

  it('confirms a matched barcode by medication name', () => {
    expect(createMatchedBarcodeFeedback('Nurofen')).toBe('Barcode matched Nurofen.');
  });

  it('emits distinct feedback for matched and unmatched decoded barcodes', () => {
    expect(createBarcodeCaptureFeedback('Nurofen', '5000167056549', 'EAN-13')).toBe(
      'Barcode matched Nurofen.',
    );
    expect(createBarcodeCaptureFeedback(null, '4006381333931', 'EAN-13')).toContain(
      'Barcode detected: 4006381333931 (EAN-13)',
    );
  });

  it('resolves decoded catalogue and unknown barcodes directly into visible feedback', () => {
    expect(resolveBarcodeCaptureResult(MEDICATIONS, '5000167056549', 'EAN-13')).toMatchObject({
      decodedBarcode: '5000167056549',
      medication: MEDICATIONS[0],
      format: 'EAN-13',
      feedback: 'Barcode matched Nurofen.',
    });
    expect(resolveBarcodeCaptureResult(MEDICATIONS, '4006381333931', 'EAN-13')).toMatchObject({
      decodedBarcode: '4006381333931',
      medication: null,
      format: 'EAN-13',
      feedback: 'Barcode detected: 4006381333931 (EAN-13) — Not in Irish reference catalogue yet (search by name below)',
    });
  });

  it('clearly reports a decoded barcode that is not in the reference catalogue', () => {
    expect(createUnmatchedBarcodeFeedback('4006381333931', 'EAN-13')).toBe(
      'Barcode detected: 4006381333931 (EAN-13) — Not in Irish reference catalogue yet (search by name below)',
    );
  });
});

describe('shouldReportUnmatchedBarcode', () => {
  it('suppresses repeat feedback during the cooldown and allows the code again afterward', () => {
    const recentScans = new Map<string, number>();

    expect(shouldReportUnmatchedBarcode(' 4006381333931 ', recentScans, 1000, 5000)).toBe(true);
    expect(shouldReportUnmatchedBarcode('4006381333931', recentScans, 5999, 5000)).toBe(false);
    expect(shouldReportUnmatchedBarcode('4006381333931', recentScans, 6000, 5000)).toBe(true);
  });

  it('allows different barcodes and ignores empty values', () => {
    const recentScans = new Map<string, number>();

    expect(shouldReportUnmatchedBarcode('4006381333931', recentScans, 1000)).toBe(true);
    expect(shouldReportUnmatchedBarcode('5012345678900', recentScans, 1001)).toBe(true);
    expect(shouldReportUnmatchedBarcode('  ', recentScans, 1002)).toBe(false);
  });
});
