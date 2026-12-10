import type { Medication } from '@/src/data/medications';
import { matchBarcodeScan } from '@/src/services/captureMatching';

export type ScanMatchMethod = 'barcode' | 'ocr';

export interface ScanMatchNotice {
  title: string;
  details: string;
}

export interface BarcodeCaptureResult {
  decodedBarcode: string;
  medication: Medication | null;
  format: string;
  feedback: string;
}

export const UNMATCHED_BARCODE_COOLDOWN_MS = 5000;

export function createMatchedBarcodeFeedback(medicationName: string): string {
  return `Barcode matched ${medicationName}.`;
}

export function createUnmatchedBarcodeFeedback(barcode: string, format: string): string {
  return `Barcode detected: ${barcode} (${format}) — Not in Irish reference catalogue yet (search by name below)`;
}

export function createBarcodeCaptureFeedback(
  medicationName: string | null,
  barcode: string,
  format: string,
): string {
  return medicationName
    ? createMatchedBarcodeFeedback(medicationName)
    : createUnmatchedBarcodeFeedback(barcode, format);
}

export function resolveBarcodeCaptureResult(
  medications: readonly Medication[],
  barcode: string,
  format: string,
): BarcodeCaptureResult {
  const scan = matchBarcodeScan(medications, barcode);
  return {
    ...scan,
    format,
    feedback: createBarcodeCaptureFeedback(scan.medication?.brandName ?? null, scan.decodedBarcode, format),
  };
}

export function shouldReportUnmatchedBarcode(
  barcode: string,
  recentScans: Map<string, number>,
  now: number,
  cooldownMs = UNMATCHED_BARCODE_COOLDOWN_MS,
): boolean {
  const key = barcode.trim().toUpperCase();
  if (!key) return false;

  for (const [recentBarcode, scannedAt] of recentScans) {
    if (now - scannedAt >= cooldownMs) recentScans.delete(recentBarcode);
  }

  const lastScannedAt = recentScans.get(key);
  if (lastScannedAt !== undefined && now - lastScannedAt < cooldownMs) return false;

  recentScans.set(key, now);
  return true;
}

export function createScanMatchNotice(
  medication: Pick<Medication, 'brandName' | 'activeIngredient' | 'strength'>,
  method: ScanMatchMethod,
): ScanMatchNotice {
  const matchedBy = method === 'barcode' ? 'barcode scan' : 'package text (OCR)';
  return {
    title: `${medication.brandName} matched by ${matchedBy}`,
    details: `${medication.activeIngredient} · ${medication.strength}`,
  };
}
