import {
  BarcodeFormat,
  BinaryBitmap,
  ChecksumException,
  DecodeHintType,
  FormatException,
  HTMLCanvasElementLuminanceSource,
  HybridBinarizer,
  MultiFormatReader,
  NotFoundException,
} from '@zxing/library';

export const MEDICATION_BARCODE_FORMATS = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
] as const;

export function createBarcodeDecodeHints(): Map<DecodeHintType, boolean | BarcodeFormat[]> {
  return new Map<DecodeHintType, boolean | BarcodeFormat[]>([
    [DecodeHintType.POSSIBLE_FORMATS, [...MEDICATION_BARCODE_FORMATS]],
    [DecodeHintType.TRY_HARDER, true],
  ]);
}

export function decodeBarcodeWithFallback<T>(
  variants: Iterable<T>,
  decode: (variant: T) => string | null,
): string | null {
  for (const variant of variants) {
    const decoded = decode(variant);
    if (decoded) return decoded;
  }
  return null;
}

export function decodeBarcodeCanvases(canvases: Iterable<HTMLCanvasElement>): string | null {
  const reader = new MultiFormatReader();
  reader.setHints(createBarcodeDecodeHints());

  try {
    return decodeBarcodeWithFallback(canvases, (canvas) => {
      try {
        const source = new HTMLCanvasElementLuminanceSource(canvas);
        const bitmap = new BinaryBitmap(new HybridBinarizer(source));
        return reader.decodeWithState(bitmap).getText();
      } catch (cause) {
        if (
          cause instanceof NotFoundException
          || cause instanceof ChecksumException
          || cause instanceof FormatException
        ) {
          return null;
        }
        throw cause;
      }
    });
  } finally {
    reader.reset();
  }
}
