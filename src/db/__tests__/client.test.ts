import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SQLiteDatabase } from 'expo-sqlite';

const { openDatabaseAsyncMock } = vi.hoisted(() => ({
  openDatabaseAsyncMock: vi.fn(),
}));

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: openDatabaseAsyncMock,
}));

const LEGACY_COMPARISON_COLUMNS = [
  'id',
  'medication_id',
  'medication_name',
  'active_ingredient',
  'strength',
  'pack_size',
  'paid_price_eur',
  'reference_price_eur',
  'verdict',
  'delta_eur',
  'percentage_delta',
  'generic_savings_eur',
  'scheme',
  'monthly_items',
  'monthly_out_of_pocket_eur',
  'created_at',
];

function createDatabase(initialVersion: number, initialColumns?: string[]) {
  let version = initialVersion;
  let inTransaction = false;
  let schemaWasCreatedInTransaction = false;
  let seedWasRunInTransaction = false;
  let versionWasUpdatedInTransaction = false;
  let columnInspectionWasInTransaction = false;
  const comparisonColumns = new Set(
    initialColumns ?? (initialVersion === 0
      ? []
      : [...LEGACY_COMPARISON_COLUMNS, ...(initialVersion >= 3 ? ['pharmacy', 'notes'] : [])]),
  );
  const comparisonRows = new Map([['existing-comparison', { id: 'existing-comparison', medication_name: 'Nurofen' }]]);

  const db = {
    execAsync: vi.fn(async (sql: string) => {
      if (sql.includes('CREATE TABLE IF NOT EXISTS records')) {
        schemaWasCreatedInTransaction = inTransaction;
      }
      if (sql.includes('CREATE TABLE IF NOT EXISTS medication_comparisons')) {
        schemaWasCreatedInTransaction = inTransaction;
        if (comparisonColumns.size === 0) {
          [
            ...LEGACY_COMPARISON_COLUMNS.slice(0, -1),
            'pharmacy',
            'notes',
            'created_at',
          ].forEach((column) => comparisonColumns.add(column));
        }
      }
      const addColumn = sql.match(/ALTER TABLE medication_comparisons ADD COLUMN (pharmacy|notes) TEXT;/);
      if (addColumn) {
        comparisonColumns.add(addColumn[1]!);
      }
      const versionMatch = sql.match(/PRAGMA user_version = (\d+)/);
      if (versionMatch) {
        versionWasUpdatedInTransaction = inTransaction;
        version = Number(versionMatch[1]);
      }
    }),
    getFirstAsync: vi.fn(async <T,>() => ({ user_version: version }) as T),
    getAllAsync: vi.fn(async <T,>() => {
      columnInspectionWasInTransaction = inTransaction;
      return [...comparisonColumns].map((name) => ({ name })) as T[];
    }),
    runAsync: vi.fn(async () => {
      seedWasRunInTransaction = inTransaction;
      return { changes: 1, lastInsertRowId: 1 };
    }),
    withTransactionAsync: vi.fn(async (task: () => Promise<void>) => {
      inTransaction = true;
      try {
        await task();
      } finally {
        inTransaction = false;
      }
    }),
  } as unknown as SQLiteDatabase;

  return {
    db,
    wasTransactional: () =>
      schemaWasCreatedInTransaction &&
      seedWasRunInTransaction &&
      versionWasUpdatedInTransaction &&
      columnInspectionWasInTransaction,
    comparisonColumns,
    comparisonRows,
  };
}

describe('initializeDatabase', () => {
  beforeEach(() => {
    vi.resetModules();
    openDatabaseAsyncMock.mockReset();
  });

  it('creates the schema and seeds records in one transaction for an older database', async () => {
    const mock = createDatabase(0);
    openDatabaseAsyncMock.mockResolvedValue(mock.db);
    const { initializeDatabase } = await import('../client');

    const firstInitialization = initializeDatabase();
    const secondInitialization = initializeDatabase();

    expect(secondInitialization).toBe(firstInitialization);
    await expect(firstInitialization).resolves.toBe(mock.db);
    expect(mock.db.withTransactionAsync).toHaveBeenCalledTimes(1);
    expect(mock.wasTransactional()).toBe(true);
    expect(mock.db.execAsync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON;');
    expect(mock.db.execAsync).toHaveBeenCalledWith(expect.stringContaining(
      'CREATE TABLE IF NOT EXISTS records',
    ));
    expect(mock.db.execAsync).toHaveBeenCalledWith('PRAGMA user_version = 3;');
    expect(mock.db.runAsync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT OR IGNORE INTO records'),
      'starter-welcome-record',
      'Welcome to your app',
      expect.any(String),
      expect.any(String),
      expect.any(String),
    );
    expect(openDatabaseAsyncMock).toHaveBeenCalledTimes(1);
  });

  it('adds optional comparison columns transactionally when upgrading version 2 without dropping saved rows', async () => {
    const mock = createDatabase(2);
    mock.comparisonRows.set('legacy-row', { id: 'legacy-row', medication_name: 'Saved Nurofen' });
    openDatabaseAsyncMock.mockResolvedValue(mock.db);
    const { initializeDatabase } = await import('../client');

    await expect(initializeDatabase()).resolves.toBe(mock.db);

    expect(mock.db.withTransactionAsync).toHaveBeenCalledTimes(1);
    expect(mock.wasTransactional()).toBe(true);
    expect(mock.db.execAsync).toHaveBeenCalledWith(
      'ALTER TABLE medication_comparisons ADD COLUMN pharmacy TEXT;',
    );
    expect(mock.db.execAsync).toHaveBeenCalledWith(
      'ALTER TABLE medication_comparisons ADD COLUMN notes TEXT;',
    );
    expect(mock.comparisonColumns.has('pharmacy')).toBe(true);
    expect(mock.comparisonColumns.has('notes')).toBe(true);
    expect(mock.comparisonRows.get('legacy-row')).toEqual({
      id: 'legacy-row',
      medication_name: 'Saved Nurofen',
    });
    expect(mock.db.execAsync).toHaveBeenCalledWith('PRAGMA user_version = 3;');
  });

  it('adds only a missing column when a version 2 database is partially migrated', async () => {
    const mock = createDatabase(2, [...LEGACY_COMPARISON_COLUMNS, 'pharmacy']);
    openDatabaseAsyncMock.mockResolvedValue(mock.db);
    const { initializeDatabase } = await import('../client');

    await expect(initializeDatabase()).resolves.toBe(mock.db);

    expect(mock.db.execAsync).not.toHaveBeenCalledWith(
      'ALTER TABLE medication_comparisons ADD COLUMN pharmacy TEXT;',
    );
    expect(mock.db.execAsync).toHaveBeenCalledWith(
      'ALTER TABLE medication_comparisons ADD COLUMN notes TEXT;',
    );
  });

  it('skips the migration transaction when the database is already current', async () => {
    const mock = createDatabase(3);
    openDatabaseAsyncMock.mockResolvedValue(mock.db);
    const { initializeDatabase } = await import('../client');

    await expect(initializeDatabase()).resolves.toBe(mock.db);

    expect(mock.db.withTransactionAsync).not.toHaveBeenCalled();
    expect(mock.db.runAsync).not.toHaveBeenCalled();
    expect(mock.db.execAsync).toHaveBeenCalledTimes(1);
    expect(mock.db.execAsync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON;');
  });
});
