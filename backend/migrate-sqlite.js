import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sqlite3 from 'sqlite3';
import { closeDatabase, initDatabase, query, withTransaction } from './database.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(
  process.env.SQLITE_MIGRATION_PATH || path.join(__dirname, 'database.sqlite')
);
const tables = [
  'users',
  'phone_verifications',
  'categories',
  'listings',
  'favorites',
  'listing_views',
  'support_threads',
  'support_messages',
  'notifications',
  'messages',
];
const identityTables = new Set([
  'users',
  'categories',
  'listings',
  'listing_views',
  'support_threads',
  'support_messages',
  'notifications',
  'messages',
]);

function openSourceDatabase(filename) {
  return new Promise((resolve, reject) => {
    const database = new sqlite3.Database(filename, sqlite3.OPEN_READONLY, (error) => {
      if (error) reject(error);
      else resolve(database);
    });
  });
}

function readAll(database, sql, params = []) {
  return new Promise((resolve, reject) => {
    database.all(sql, params, (error, rows) => {
      if (error) reject(error);
      else resolve(rows);
    });
  });
}

async function importTable(table, source, targetColumns) {
  const rows = await readAll(source, `SELECT * FROM "${table}"`);
  if (table === 'categories') rows.sort((left, right) => left.id - right.id);
  const columns = rows.length
    ? Object.keys(rows[0]).filter((column) => targetColumns.has(column))
    : [];
  if (!columns.length) return 0;

  for (let offset = 0; offset < rows.length; offset += 300) {
    const batch = rows.slice(offset, offset + 300);
    const params = [];
    const values = batch.map((row) => {
      const placeholders = columns.map((column) => {
        params.push(row[column]);
        return '?';
      });
      return `(${placeholders.join(', ')})`;
    });
    const columnSql = columns.map((column) => `"${column}"`).join(', ');
    await query.run(
      `INSERT INTO "${table}" (${columnSql}) VALUES ${values.join(', ')} ON CONFLICT DO NOTHING`,
      params
    );
  }
  return rows.length;
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('Set DATABASE_URL to the destination PostgreSQL database before migrating.');
  }
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`SQLite source database does not exist: ${sourcePath}`);
  }

  const source = await openSourceDatabase(sourcePath);
  try {
    const sourceTables = new Set(
      (await readAll(source, "SELECT name FROM sqlite_master WHERE type = 'table'"))
        .map((row) => row.name)
    );
    const tablesToImport = tables.filter((table) => sourceTables.has(table));
    if (!tablesToImport.includes('users') || !tablesToImport.includes('categories')) {
      throw new Error('The SQLite source is missing required users or categories tables.');
    }

    await initDatabase({ syncTaxonomy: false });

    for (const table of tablesToImport) {
      const existing = await query.get(`SELECT COUNT(*) AS count FROM "${table}"`);
      if (Number(existing.count) > 0) {
        throw new Error(
          `PostgreSQL table "${table}" is not empty. Use a fresh PostgreSQL database for this import.`
        );
      }
    }

    const targetColumns = new Map();
    for (const table of tablesToImport) {
      const result = await query.all(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = current_schema() AND table_name = ?`,
        [table]
      );
      targetColumns.set(table, new Set(result.map((column) => column.column_name)));
    }

    const counts = await withTransaction(async () => {
      const imported = {};
      for (const table of tablesToImport) {
        imported[table] = await importTable(table, source, targetColumns.get(table));
      }

      for (const table of identityTables) {
        if (!tablesToImport.includes(table)) continue;
        await query.run(
          `SELECT setval(
             pg_get_serial_sequence(?, 'id'),
             COALESCE((SELECT MAX(id) FROM "${table}"), 1),
             EXISTS (SELECT 1 FROM "${table}")
           )`,
          [table]
        );
      }
      return imported;
    });

    await initDatabase();
    console.log('[Migration] SQLite data copied into PostgreSQL:');
    for (const [table, count] of Object.entries(counts)) {
      console.log(`[Migration] ${table}: ${count} rows`);
    }
    console.log('[Migration] SQLite source was left unchanged.');
  } finally {
    await new Promise((resolve, reject) => {
      source.close((error) => (error ? reject(error) : resolve()));
    });
    await closeDatabase();
  }
}

main().catch((error) => {
  console.error('[Migration] SQLite to PostgreSQL migration failed:', error);
  process.exitCode = 1;
});
