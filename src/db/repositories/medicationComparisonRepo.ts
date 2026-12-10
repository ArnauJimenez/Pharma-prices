import { getDatabase } from '@/src/db/client';
import type { MedicationComparison, MedicationComparisonInput } from '@/src/types/medicationComparison';
import { createId } from '@/src/utils/id';

interface MedicationComparisonRow {
  id: string;
  medication_id: string;
  medication_name: string;
  active_ingredient: string;
  strength: string;
  pack_size: string;
  paid_price_eur: number;
  reference_price_eur: number;
  verdict: MedicationComparison['verdict'];
  delta_eur: number;
  percentage_delta: number;
  generic_savings_eur: number | null;
  scheme: MedicationComparison['scheme'];
  monthly_items: number;
  monthly_out_of_pocket_eur: number;
  pharmacy: string | null;
  notes: string | null;
  created_at: string;
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  const normalized = value?.trim();
  return normalized || null;
}

function mapComparison(row: MedicationComparisonRow): MedicationComparison {
  return {
    id: row.id,
    medicationId: row.medication_id,
    medicationName: row.medication_name,
    activeIngredient: row.active_ingredient,
    strength: row.strength,
    packSize: row.pack_size,
    paidPriceEur: row.paid_price_eur,
    referencePriceEur: row.reference_price_eur,
    verdict: row.verdict,
    deltaEur: row.delta_eur,
    percentageDelta: row.percentage_delta,
    genericSavingsEur: row.generic_savings_eur,
    scheme: row.scheme,
    monthlyItems: row.monthly_items,
    monthlyOutOfPocketEur: row.monthly_out_of_pocket_eur,
    pharmacy: row.pharmacy,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

export async function listMedicationComparisons(): Promise<MedicationComparison[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<MedicationComparisonRow>(
    'SELECT * FROM medication_comparisons ORDER BY created_at DESC',
  );
  return rows.map(mapComparison);
}

export async function createMedicationComparison(
  input: MedicationComparisonInput,
): Promise<MedicationComparison> {
  const db = await getDatabase();
  const id = createId();
  const createdAt = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO medication_comparisons (
      id, medication_id, medication_name, active_ingredient, strength, pack_size,
      paid_price_eur, reference_price_eur, verdict, delta_eur, percentage_delta,
      generic_savings_eur, scheme, monthly_items, monthly_out_of_pocket_eur,
      pharmacy, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.medicationId,
    input.medicationName,
    input.activeIngredient,
    input.strength,
    input.packSize,
    input.paidPriceEur,
    input.referencePriceEur,
    input.verdict,
    input.deltaEur,
    input.percentageDelta,
    input.genericSavingsEur,
    input.scheme,
    input.monthlyItems,
    input.monthlyOutOfPocketEur,
    normalizeOptionalText(input.pharmacy),
    normalizeOptionalText(input.notes),
    createdAt,
  );
  const row = await db.getFirstAsync<MedicationComparisonRow>(
    'SELECT * FROM medication_comparisons WHERE id = ?',
    id,
  );
  if (!row) throw new Error('The comparison was saved but could not be loaded.');
  return mapComparison(row);
}

export async function deleteMedicationComparison(id: string): Promise<void> {
  const db = await getDatabase();
  const result = await db.runAsync('DELETE FROM medication_comparisons WHERE id = ?', id);
  if (result.changes === 0) throw new Error(`Comparison "${id}" does not exist.`);
}
