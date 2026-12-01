import { getDatabase } from '@/src/db/client';
import type { AppRecord, AppRecordInput } from '@/src/types/record';
import { createId } from '@/src/utils/id';
import { normalizeRecordTitle } from '@/src/utils/recordValidation';

interface RecordRow {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

function mapRecord(row: RecordRow): AppRecord {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listRecords(): Promise<AppRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<RecordRow>(
    'SELECT id, title, content, created_at, updated_at FROM records ORDER BY updated_at DESC, title ASC',
  );
  return rows.map(mapRecord);
}

export async function getRecordById(id: string): Promise<AppRecord | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<RecordRow>(
    'SELECT id, title, content, created_at, updated_at FROM records WHERE id = ?',
    id,
  );
  return row ? mapRecord(row) : null;
}

export async function createRecord(input: AppRecordInput): Promise<AppRecord> {
  const db = await getDatabase();
  const id = createId();
  const now = new Date().toISOString();
  await db.runAsync(
    'INSERT INTO records (id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    id,
    normalizeRecordTitle(input.title),
    input.content,
    now,
    now,
  );
  const record = await getRecordById(id);
  if (!record) throw new Error('The record was created but could not be loaded.');
  return record;
}

export async function updateRecord(id: string, input: AppRecordInput): Promise<AppRecord> {
  const db = await getDatabase();
  const result = await db.runAsync(
    'UPDATE records SET title = ?, content = ?, updated_at = ? WHERE id = ?',
    normalizeRecordTitle(input.title),
    input.content,
    new Date().toISOString(),
    id,
  );
  if (result.changes === 0) throw new Error(`Record "${id}" does not exist.`);
  const record = await getRecordById(id);
  if (!record) throw new Error(`Record "${id}" could not be loaded after updating.`);
  return record;
}

export async function deleteRecord(id: string): Promise<void> {
  const db = await getDatabase();
  const result = await db.runAsync('DELETE FROM records WHERE id = ?', id);
  if (result.changes === 0) throw new Error(`Record "${id}" does not exist.`);
}
