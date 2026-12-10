import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { MedicationComparisonInput } from '@/src/types/medicationComparison';

const { getDatabaseMock } = vi.hoisted(() => ({
  getDatabaseMock: vi.fn(),
}));

vi.mock('../client', () => ({
  getDatabase: getDatabaseMock,
}));

interface ComparisonRow {
  id: string;
  medication_id: string;
  medication_name: string;
  active_ingredient: string;
  strength: string;
  pack_size: string;
  paid_price_eur: number;
  reference_price_eur: number;
  verdict: string;
  delta_eur: number;
  percentage_delta: number;
  generic_savings_eur: number | null;
  scheme: string;
  monthly_items: number;
  monthly_out_of_pocket_eur: number;
  pharmacy: string | null;
  notes: string | null;
  created_at: string;
}

interface RecordRow {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

function createDatabase() {
  const comparisons = new Map<string, ComparisonRow>();
  const records = new Map<string, RecordRow>();

  const db = {
    runAsync: vi.fn(async (sql: string, ...values: unknown[]) => {
      if (sql.startsWith('INSERT INTO medication_comparisons')) {
        const [
          id, medicationId, medicationName, activeIngredient, strength, packSize,
          paidPriceEur, referencePriceEur, verdict, deltaEur, percentageDelta,
          genericSavingsEur, scheme, monthlyItems, monthlyOutOfPocketEur, pharmacy, notes, createdAt,
        ] = values;
        comparisons.set(String(id), {
          id: String(id),
          medication_id: String(medicationId),
          medication_name: String(medicationName),
          active_ingredient: String(activeIngredient),
          strength: String(strength),
          pack_size: String(packSize),
          paid_price_eur: Number(paidPriceEur),
          reference_price_eur: Number(referencePriceEur),
          verdict: String(verdict),
          delta_eur: Number(deltaEur),
          percentage_delta: Number(percentageDelta),
          generic_savings_eur: genericSavingsEur as number | null,
          scheme: String(scheme),
          monthly_items: Number(monthlyItems),
          monthly_out_of_pocket_eur: Number(monthlyOutOfPocketEur),
          pharmacy: pharmacy as string | null,
          notes: notes as string | null,
          created_at: String(createdAt),
        });
        return { changes: 1, lastInsertRowId: 1 };
      }
      if (sql.startsWith('DELETE FROM medication_comparisons')) {
        return { changes: Number(comparisons.delete(String(values[0]))), lastInsertRowId: 0 };
      }
      if (sql.startsWith('INSERT INTO records')) {
        const [id, title, content, createdAt, updatedAt] = values;
        records.set(String(id), {
          id: String(id),
          title: String(title),
          content: String(content),
          created_at: String(createdAt),
          updated_at: String(updatedAt),
        });
        return { changes: 1, lastInsertRowId: 1 };
      }
      if (sql.startsWith('UPDATE records')) {
        const [title, content, updatedAt, id] = values;
        const record = records.get(String(id));
        if (!record) return { changes: 0, lastInsertRowId: 0 };
        records.set(String(id), {
          ...record,
          title: String(title),
          content: String(content),
          updated_at: String(updatedAt),
        });
        return { changes: 1, lastInsertRowId: 0 };
      }
      if (sql.startsWith('DELETE FROM records')) {
        return { changes: Number(records.delete(String(values[0]))), lastInsertRowId: 0 };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    }),
    getFirstAsync: vi.fn(async <T,>(sql: string, ...values: unknown[]) => {
      const id = String(values[0]);
      const row = sql.includes('FROM medication_comparisons')
        ? comparisons.get(id)
        : records.get(id);
      return (row ?? null) as T | null;
    }),
    getAllAsync: vi.fn(async <T,>(sql: string) => {
      const rows = sql.includes('FROM medication_comparisons')
        ? [...comparisons.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
        : [...records.values()].sort((a, b) =>
          b.updated_at.localeCompare(a.updated_at) || a.title.localeCompare(b.title));
      return rows as T[];
    }),
  } as unknown as SQLiteDatabase;

  return { db, comparisons, records };
}

const comparisonInput: MedicationComparisonInput = {
  medicationId: 'nurofen-ibuprofen-200-24',
  medicationName: 'Nurofen',
  activeIngredient: 'Ibuprofen',
  strength: '200 mg',
  packSize: '24 tablets',
  paidPriceEur: 5.5,
  referencePriceEur: 4,
  verdict: 'above_reference',
  deltaEur: 1.5,
  percentageDelta: 37.5,
  genericSavingsEur: 2,
  scheme: 'standard',
  monthlyItems: 1,
  monthlyOutOfPocketEur: 5.5,
};

describe('medicationComparisonRepo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('persists comparison snapshots, orders newest first, and deletes them', async () => {
    const { db, comparisons } = createDatabase();
    getDatabaseMock.mockResolvedValue(db);
    const {
      createMedicationComparison,
      deleteMedicationComparison,
      listMedicationComparisons,
    } = await import('../repositories/medicationComparisonRepo');

    vi.setSystemTime(new Date('2025-01-01T10:00:00.000Z'));
    const older = await createMedicationComparison(comparisonInput);
    vi.setSystemTime(new Date('2025-01-02T10:00:00.000Z'));
    const newer = await createMedicationComparison({
      ...comparisonInput,
      medicationName: 'Saved snapshot',
    });

    expect(comparisons.size).toBe(2);
    expect(older).toMatchObject({
      ...comparisonInput,
      id: older.id,
      createdAt: '2025-01-01T10:00:00.000Z',
    });
    expect(newer.medicationName).toBe('Saved snapshot');
    expect(await listMedicationComparisons()).toEqual([newer, older]);

    await deleteMedicationComparison(older.id);
    expect(await listMedicationComparisons()).toEqual([newer]);
    await expect(deleteMedicationComparison(older.id)).rejects.toThrow(
      `Comparison "${older.id}" does not exist.`,
    );
  });

  it('round-trips optional pharmacy and notes while normalizing blanks to null', async () => {
    const { db } = createDatabase();
    getDatabaseMock.mockResolvedValue(db);
    const { createMedicationComparison, listMedicationComparisons } = await import('../repositories/medicationComparisonRepo');

    const populated = await createMedicationComparison({
      ...comparisonInput,
      pharmacy: '  Boots Pharmacy  ',
      notes: '  Weekend offer  ',
    });
    const whitespaceOnly = await createMedicationComparison({
      ...comparisonInput,
      pharmacy: ' \t ',
      notes: '\n ',
    });
    const omitted = await createMedicationComparison(comparisonInput);

    expect(populated).toMatchObject({
      pharmacy: 'Boots Pharmacy',
      notes: 'Weekend offer',
    });
    expect(whitespaceOnly).toMatchObject({ pharmacy: null, notes: null });
    expect(omitted).toMatchObject({ pharmacy: null, notes: null });
    expect(await listMedicationComparisons()).toEqual(
      expect.arrayContaining([populated, whitespaceOnly, omitted]),
    );
  });
});

describe('recordRepo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates, reads, updates, orders, and deletes records', async () => {
    const { db, records } = createDatabase();
    getDatabaseMock.mockResolvedValue(db);
    const {
      createRecord,
      deleteRecord,
      getRecordById,
      listRecords,
      updateRecord,
    } = await import('../repositories/recordRepo');

    vi.setSystemTime(new Date('2025-01-01T10:00:00.000Z'));
    const bravo = await createRecord({ title: ' Bravo ', content: 'first content' });
    const alpha = await createRecord({ title: 'Alpha', content: 'second content' });

    expect(bravo.title).toBe('Bravo');
    expect(await getRecordById(bravo.id)).toEqual(bravo);
    expect(await listRecords()).toEqual([alpha, bravo]);

    vi.setSystemTime(new Date('2025-01-02T10:00:00.000Z'));
    const updated = await updateRecord(bravo.id, { title: ' Updated ', content: 'revised' });
    expect(updated).toMatchObject({
      id: bravo.id,
      title: 'Updated',
      content: 'revised',
      createdAt: bravo.createdAt,
      updatedAt: '2025-01-02T10:00:00.000Z',
    });
    expect(await listRecords()).toEqual([updated, alpha]);
    expect(records.size).toBe(2);

    await deleteRecord(alpha.id);
    expect(await getRecordById(alpha.id)).toBeNull();
    expect(await listRecords()).toEqual([updated]);
    await expect(deleteRecord(alpha.id)).rejects.toThrow(`Record "${alpha.id}" does not exist.`);
    await expect(updateRecord(alpha.id, { title: 'Missing', content: '' })).rejects.toThrow(
      `Record "${alpha.id}" does not exist.`,
    );
  });
});
