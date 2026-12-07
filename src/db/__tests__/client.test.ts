import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SQLiteDatabase } from 'expo-sqlite';

const { openDatabaseAsyncMock } = vi.hoisted(() => ({
  openDatabaseAsyncMock: vi.fn(),
}));

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: openDatabaseAsyncMock,
}));

function createDatabase(initialVersion: number) {
  let version = initialVersion;
  let inTransaction = false;
  let schemaWasCreatedInTransaction = false;
  let seedWasRunInTransaction = false;
  let versionWasUpdatedInTransaction = false;

  const db = {
    execAsync: vi.fn(async (sql: string) => {
      if (sql.includes('CREATE TABLE IF NOT EXISTS records')) {
        schemaWasCreatedInTransaction = inTransaction;
      }
      const versionMatch = sql.match(/PRAGMA user_version = (\d+)/);
      if (versionMatch) {
        versionWasUpdatedInTransaction = inTransaction;
        version = Number(versionMatch[1]);
      }
    }),
    getFirstAsync: vi.fn(async <T,>() => ({ user_version: version }) as T),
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
      versionWasUpdatedInTransaction,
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
    expect(mock.db.execAsync).toHaveBeenCalledWith('PRAGMA user_version = 2;');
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

  it('skips the migration transaction when the database is already current', async () => {
    const mock = createDatabase(2);
    openDatabaseAsyncMock.mockResolvedValue(mock.db);
    const { initializeDatabase } = await import('../client');

    await expect(initializeDatabase()).resolves.toBe(mock.db);

    expect(mock.db.withTransactionAsync).not.toHaveBeenCalled();
    expect(mock.db.runAsync).not.toHaveBeenCalled();
    expect(mock.db.execAsync).toHaveBeenCalledTimes(1);
    expect(mock.db.execAsync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON;');
  });
});
