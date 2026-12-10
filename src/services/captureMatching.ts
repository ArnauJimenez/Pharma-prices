import type { Medication } from '@/src/data/medications';

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/(\d)(mg|mcg|μg|µg|g)\b/g, '$1 $2')
    .replace(/[μµ]g\b/g, 'micrograms')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function containsPhrase(text: string, phrase: string): boolean {
  return Boolean(phrase) && ` ${text} `.includes(` ${phrase} `);
}

function normalizeBarcode(value: string): string {
  return value.trim().replace(/\D/g, '');
}

export function findMedicationByBarcode(
  medications: readonly Medication[],
  decodedBarcode: string,
): Medication | null {
  const barcode = normalizeBarcode(decodedBarcode);
  if (![8, 12, 13, 14].includes(barcode.length)) return null;

  return medications.find((medication) => medication.barcode && normalizeBarcode(medication.barcode) === barcode) ?? null;
}

export interface BarcodeScanMatch {
  decodedBarcode: string;
  medication: Medication | null;
}

export function matchBarcodeScan(
  medications: readonly Medication[],
  decodedBarcode: string,
): BarcodeScanMatch {
  return {
    decodedBarcode,
    medication: findMedicationByBarcode(medications, decodedBarcode),
  };
}

export function matchMedicationFromOcr(
  medications: readonly Medication[],
  recognizedText: string,
): Medication | null {
  const text = normalizeText(recognizedText);
  if (!text) return null;

  const matches = medications
    .map((medication) => {
      const brand = normalizeText(medication.brandName);
      const ingredient = normalizeText(medication.activeIngredient);
      const hasIdentity = containsPhrase(text, brand) || containsPhrase(text, ingredient);
      if (!hasIdentity) return null;

      const strength = normalizeText(medication.strength);
      const pack = normalizeText(medication.packSize);
      const score =
        (containsPhrase(text, brand) ? 5 : 0)
        + (containsPhrase(text, ingredient) ? 6 : 0)
        + (containsPhrase(text, strength) ? 2 : 0)
        + (containsPhrase(text, pack) ? 2 : 0);

      return { medication, score };
    })
    .filter((match): match is { medication: Medication; score: number } => match !== null)
    .sort((left, right) => right.score - left.score);

  if (!matches[0] || matches[0].score === matches[1]?.score) return null;
  return matches[0].medication;
}
