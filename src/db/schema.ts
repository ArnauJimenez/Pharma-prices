import type { SQLiteDatabase } from 'expo-sqlite';

export const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS records (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_records_updated_at ON records(updated_at DESC);

  CREATE TABLE IF NOT EXISTS medication_comparisons (
    id TEXT PRIMARY KEY NOT NULL,
    medication_id TEXT NOT NULL,
    medication_name TEXT NOT NULL,
    active_ingredient TEXT NOT NULL,
    strength TEXT NOT NULL,
    pack_size TEXT NOT NULL,
    paid_price_eur REAL NOT NULL,
    reference_price_eur REAL NOT NULL,
    verdict TEXT NOT NULL,
    delta_eur REAL NOT NULL,
    percentage_delta REAL NOT NULL,
    generic_savings_eur REAL,
    scheme TEXT NOT NULL,
    monthly_items REAL NOT NULL,
    monthly_out_of_pocket_eur REAL NOT NULL,
    pharmacy TEXT,
    notes TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_medication_comparisons_created_at
    ON medication_comparisons(created_at DESC);
`;

export async function migrateMedicationComparisonDetails(db: SQLiteDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(
    'PRAGMA table_info(medication_comparisons)',
  );
  const existingColumns = new Set(columns.map(({ name }) => name));

  if (!existingColumns.has('pharmacy')) {
    await db.execAsync('ALTER TABLE medication_comparisons ADD COLUMN pharmacy TEXT;');
  }
  if (!existingColumns.has('notes')) {
    await db.execAsync('ALTER TABLE medication_comparisons ADD COLUMN notes TEXT;');
  }
}

export async function seedInitialRecords(db: SQLiteDatabase): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT OR IGNORE INTO records (id, title, content, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    'starter-welcome-record',
    'Welcome to your app',
    'This example record is stored locally in SQLite. Customize the schema, screens, and seed data for your project.',
    now,
    now,
  );
}
