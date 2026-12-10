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

export const LIVE_BARCODE_FORMATS = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
] as const;

export type BarcodeDecodeProfile = 'live' | 'full';

export interface DecodedBarcode {
  text: string;
  format: BarcodeFormat;
}

export interface VideoFrameState {
  readyState: number;
  videoWidth: number;
  videoHeight: number;
}

export interface BarcodeCanvasSize {
  width: number;
  height: number;
}

export function hasUsableVideoFrame(frame: VideoFrameState, minimumReadyState: number): boolean {
  return frame.readyState >= minimumReadyState && frame.videoWidth > 0 && frame.videoHeight > 0;
}

export function calculateBarcodeCanvasSize(
  sourceWidth: number,
  sourceHeight: number,
  maximumWidth: number,
): BarcodeCanvasSize | null {
  if (
    !Number.isFinite(sourceWidth)
    || !Number.isFinite(sourceHeight)
    || !Number.isFinite(maximumWidth)
    || sourceWidth <= 0
    || sourceHeight <= 0
    || maximumWidth <= 0
  ) {
    return null;
  }

  const scale = Math.min(1, maximumWidth / sourceWidth);
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

export async function runWithBarcodeDetectionTimeout<T>(
  detect: () => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Native barcode detection timed out.')), timeoutMs);
    });
    return await Promise.race([detect(), timeoutPromise]);
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}

export function createBarcodeDecodeHints(
  profile: BarcodeDecodeProfile = 'full',
): Map<DecodeHintType, boolean | BarcodeFormat[]> {
  const formats = profile === 'live' ? LIVE_BARCODE_FORMATS : MEDICATION_BARCODE_FORMATS;
  const hints = new Map<DecodeHintType, boolean | BarcodeFormat[]>([
    [DecodeHintType.POSSIBLE_FORMATS, [...formats]],
  ]);
  if (profile === 'full') hints.set(DecodeHintType.TRY_HARDER, true);
  return hints;
}

export function decodeBarcodeWithFallback<T>(
  variants: Iterable<T>,
  decode: (variant: T) => DecodedBarcode | null,
): DecodedBarcode | null {
  for (const variant of variants) {
    const decoded = decode(variant);
    if (decoded) return decoded;
  }
  return null;
}

export function formatBarcodeLabel(format: BarcodeFormat | string): string {
  const name = typeof format === 'number' ? BarcodeFormat[format] : format;
  switch (name.toLowerCase().replace(/[_\s]/g, '')) {
    case 'ean13': return 'EAN-13';
    case 'ean8': return 'EAN-8';
    case 'upca': return 'UPC-A';
    case 'upce': return 'UPC-E';
    case 'code128': return 'CODE 128';
    default: return name || 'Unknown format';
  }
}

export function createBarcodeDecoder(profile: BarcodeDecodeProfile = 'full') {
  const reader = new MultiFormatReader();
  reader.setHints(createBarcodeDecodeHints(profile));

  return {
    decode(canvases: Iterable<HTMLCanvasElement>): DecodedBarcode | null {
      return decodeBarcodeWithFallback(canvases, (canvas) => {
        try {
          const source = new HTMLCanvasElementLuminanceSource(canvas);
          const bitmap = new BinaryBitmap(new HybridBinarizer(source));
          const result = reader.decodeWithState(bitmap);
          return { text: result.getText(), format: result.getBarcodeFormat() };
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
    },
    reset() {
      reader.reset();
    },
  };
}

export function decodeBarcodeCanvases(
  canvases: Iterable<HTMLCanvasElement>,
  profile: BarcodeDecodeProfile = 'full',
): DecodedBarcode | null {
  const decoder = createBarcodeDecoder(profile);
  try {
    return decoder.decode(canvases);
  } finally {
    decoder.reset();
  }
}
