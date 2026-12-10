import { describe, expect, it, vi } from 'vitest';

import { BarcodeFormat, DecodeHintType } from '@zxing/library';

import {
  calculateBarcodeCanvasSize,
  createBarcodeDecodeHints,
  decodeBarcodeWithFallback,
  formatBarcodeLabel,
  hasUsableVideoFrame,
  LIVE_BARCODE_FORMATS,
  MEDICATION_BARCODE_FORMATS,
  runWithBarcodeDetectionTimeout,
} from '../barcodeDecoding';

describe('barcode decoding configuration', () => {
  it('keeps live decoding fast and focused on retail product formats', () => {
    const hints = createBarcodeDecodeHints('live');

    expect(hints.has(DecodeHintType.TRY_HARDER)).toBe(false);
    expect(hints.get(DecodeHintType.POSSIBLE_FORMATS)).toEqual([
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
    ]);
    expect(LIVE_BARCODE_FORMATS).toHaveLength(4);
  });

  it('keeps TRY_HARDER and CODE 128 for the full still-image/fallback pass', () => {
    const hints = createBarcodeDecodeHints('full');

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
    const expected = { text: '5000167056549', format: BarcodeFormat.EAN_13 };

    const result = decodeBarcodeWithFallback(['full-frame', 'grayscale', 'rotated'], (variant) => {
      attempts.push(variant);
      return variant === 'grayscale' ? expected : null;
    });

    expect(result).toBe(expected);
    expect(attempts).toEqual(['full-frame', 'grayscale']);
  });

  it('returns null after every variant misses', () => {
    expect(decodeBarcodeWithFallback(['full-frame', 'grayscale', 'rotated'], () => null)).toBeNull();
  });

  it('labels native and ZXing format identifiers for user-facing feedback', () => {
    expect(formatBarcodeLabel('ean_13')).toBe('EAN-13');
    expect(formatBarcodeLabel(BarcodeFormat.UPC_A)).toBe('UPC-A');
  });

  it('rejects video frames before data is ready or when either dimension is zero', () => {
    expect(hasUsableVideoFrame({ readyState: 1, videoWidth: 1920, videoHeight: 1080 }, 2)).toBe(false);
    expect(hasUsableVideoFrame({ readyState: 2, videoWidth: 0, videoHeight: 1080 }, 2)).toBe(false);
    expect(hasUsableVideoFrame({ readyState: 2, videoWidth: 1920, videoHeight: 0 }, 2)).toBe(false);
    expect(hasUsableVideoFrame({ readyState: 2, videoWidth: 1920, videoHeight: 1080 }, 2)).toBe(true);
  });

  it('scales complete video frames without cropping barcode quiet zones', () => {
    expect(calculateBarcodeCanvasSize(1920, 1080, 1280)).toEqual({ width: 1280, height: 720 });
    expect(calculateBarcodeCanvasSize(640, 480, 1280)).toEqual({ width: 640, height: 480 });
    expect(calculateBarcodeCanvasSize(0, 1080, 1280)).toBeNull();
  });

  it('times out a stalled native detector so software decoding can continue', async () => {
    vi.useFakeTimers();
    try {
      const detect = vi.fn(() => new Promise<never>(() => undefined));
      const pending = runWithBarcodeDetectionTimeout(detect, 1000);
      const rejection = expect(pending).rejects.toThrow('Native barcode detection timed out.');
      await vi.advanceTimersByTimeAsync(1000);
      await rejection;
      expect(detect).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});
