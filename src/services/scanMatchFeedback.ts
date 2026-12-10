import type { Medication } from '@/src/data/medications';

export type ScanMatchMethod = 'barcode' | 'ocr';

export interface ScanMatchNotice {
  title: string;
  details: string;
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
