import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { migrateMedicationComparisonDetails, SCHEMA_SQL, seedInitialRecords } from '@/src/db/schema';

const DATABASE_NAME = 'app-molde.db';
const DATABASE_VERSION = 3;

let databasePromise: Promise<SQLiteDatabase> | null = null;
let initializationPromise: Promise<SQLiteDatabase> | null = null;

function openDatabase(): Promise<SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = openDatabaseAsync(DATABASE_NAME).catch((error: unknown) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

export async function getDatabase(): Promise<SQLiteDatabase> {
  return openDatabase();
}

export function initializeDatabase(): Promise<SQLiteDatabase> {
  if (!initializationPromise) {
    initializationPromise = (async () => {
      const db = await openDatabase();
      await db.execAsync('PRAGMA foreign_keys = ON;');
      const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');

      if ((version?.user_version ?? 0) < DATABASE_VERSION) {
        await db.withTransactionAsync(async () => {
          await db.execAsync(SCHEMA_SQL);
          await migrateMedicationComparisonDetails(db);
          await seedInitialRecords(db);
          await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);
        });
      }

      return db;
    })().catch((error: unknown) => {
      initializationPromise = null;
      throw error;
    });
  }

  return initializationPromise;
}
