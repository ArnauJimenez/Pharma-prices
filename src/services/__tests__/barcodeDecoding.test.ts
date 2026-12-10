import { describe, expect, it } from 'vitest';

import { BarcodeFormat, DecodeHintType } from '@zxing/library';

import {
  createBarcodeDecodeHints,
  decodeBarcodeWithFallback,
  MEDICATION_BARCODE_FORMATS,
} from '../barcodeDecoding';

describe('barcode decoding configuration', () => {
  it('uses TRY_HARDER and only medication package formats', () => {
    const hints = createBarcodeDecodeHints();

    expect(hints.get(DecodeHintType.TRY_HARDER)).toBe(true);
    expect(hints.get(DecodeHintType.POSSIBLE_FORMATS)).toEqual([
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.CODE_128,
    ]);
    expect(MEDICATION_BARCODE_FORMATS).toHaveLength(5);
  });
});

describe('decodeBarcodeWithFallback', () => {
  it('returns the first decoded result and skips later variants', () => {
    const attempts: string[] = [];

    const result = decodeBarcodeWithFallback(['full-frame', 'grayscale', 'rotated'], (variant) => {
      attempts.push(variant);
      return variant === 'grayscale' ? '5000167056549' : null;
    });

    expect(result).toBe('5000167056549');
    expect(attempts).toEqual(['full-frame', 'grayscale']);
  });

  it('returns null after every variant misses', () => {
    expect(decodeBarcodeWithFallback(['full-frame', 'grayscale', 'rotated'], () => null)).toBeNull();
  });
});
