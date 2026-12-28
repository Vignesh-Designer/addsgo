import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';
import { syncCategories } from './taxonomy.js';

const { Pool, types } = pg;
types.setTypeParser(1114, (value) => value);

const transactionStorage = new AsyncLocalStorage();
let pool;

function getPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL must be set to connect to PostgreSQL.');
  }
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    pool.on('error', (error) => {
      console.error('Unexpected PostgreSQL pool error:', error);
    });
  }
  return pool;
}

function normaliseSql(sql) {
  let result = sql
    .replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/gi, 'INSERT INTO')
    .replace(/\bdatetime\(\s*'now'\s*\)/gi, 'CURRENT_TIMESTAMP')
    .replace(/\bdatetime\(\s*'now'\s*,\s*'([+-]\d+\s+\w+)'\s*\)/gi, (_match, interval) => {
      const sign = interval.startsWith('-') ? '-' : '+';
      return `(CURRENT_TIMESTAMP ${sign} INTERVAL '${interval.slice(1)}')`;
    })
    .replace(/\bdatetime\(\s*([a-z_][a-z0-9_.]*)\s*,\s*'([+-]\d+\s+\w+)'\s*\)/gi, (_match, column, interval) => {
      const sign = interval.startsWith('-') ? '-' : '+';
      return `(${column} ${sign} INTERVAL '${interval.slice(1)}')`;
    });

  let quote = null;
  for (let index = 0; index < result.length; index += 1) {
    const character = result[index];
    if (quote) {
      if (character === quote) {
        if (result[index + 1] === quote) index += 1;
        else quote = null;
      }
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      continue;
    }
    if (result.slice(index, index + 4).toUpperCase() === 'LIKE') {
      const before = result[index - 1];
      const after = result[index + 4];
      if (
        (before === undefined || !/[a-z0-9_]/i.test(before)) &&
        (after === undefined || !/[a-z0-9_]/i.test(after))
      ) {
        result = `${result.slice(0, index)}ILIKE${result.slice(index + 4)}`;
        index += 4;
      }
    }
  }

  const ignoreConflict = /\bINSERT\s+OR\s+IGNORE\s+INTO\b/i.test(sql);
  if (ignoreConflict && !/\bON\s+CONFLICT\b/i.test(result)) {
    result = `${result.trim()} ON CONFLICT DO NOTHING`;
  }

  const placeholders = [];
  quote = null;
  for (let index = 0; index < result.length; index += 1) {
    const character = result[index];
    if (quote) {
      if (character === quote) {
        if (result[index + 1] === quote) index += 1;
        else quote = null;
      }
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      continue;
    }
    if (character === '?') placeholders.push(index);
  }
  for (let index = placeholders.length - 1; index >= 0; index -= 1) {
    const position = placeholders[index];
    result = `${result.slice(0, position)}$${index + 1}${result.slice(position + 1)}`;
  }
  return result;
}

function executor() {
  return transactionStorage.getStore() || getPool();
}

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

export const query = {
  async run(sql, params = []) {
    const insertTable = sql.match(/^\s*INSERT(?:\s+OR\s+IGNORE)?\s+INTO\s+([a-z_][a-z0-9_]*)/i)?.[1]?.toLowerCase();
    let statement = normaliseSql(sql);
    if (
      insertTable &&
      identityTables.has(insertTable) &&
      !/\bRETURNING\b/i.test(statement)
    ) {
      statement = `${statement.trim()} RETURNING id`;
    }

    const result = await executor().query(statement, params);
    return {
      id: result.rows?.[0]?.id,
      changes: result.rowCount || 0,
    };
  },

  async get(sql, params = []) {
    const result = await executor().query(normaliseSql(sql), params);
    return result.rows[0];
  },

  async all(sql, params = []) {
    const result = await executor().query(normaliseSql(sql), params);
    return result.rows;
  },
};

export async function withTransaction(callback) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await transactionStorage.run(client, callback);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function closeDatabase() {
  if (!pool) return;
  const currentPool = pool;
  pool = undefined;
  await currentPool.end();
}

export async function initDatabase({ syncTaxonomy: shouldSyncTaxonomy = true } = {}) {
  const database = getPool();
  await database.query('SELECT 1');
  const tableCheck = await query.get("SELECT to_regclass('users') AS name");
  const isFreshDatabase = !tableCheck?.name;
  console.log(
    isFreshDatabase
      ? 'First run detected. Creating PostgreSQL tables...'
      : 'Existing PostgreSQL database detected. Applying safe schema migrations...'
  );

  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT,
      whatsapp_phone TEXT,
      whatsapp_same_as_phone INTEGER NOT NULL DEFAULT 0,
      role TEXT DEFAULT 'user',
      approval_status TEXT NOT NULL DEFAULT 'approved',
      subscription_end_date TIMESTAMP,
      phone_verified_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS phone_verifications (
      phone TEXT PRIMARY KEY,
      verified_until TIMESTAMP NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS auth_otp_challenges (
      phone TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK (purpose IN ('signup', 'password_reset')),
      code_hash TEXT NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      sent_count INTEGER NOT NULL DEFAULT 1,
      window_started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      verified_at TIMESTAMP,
      PRIMARY KEY (phone, purpose)
    )`,
    `CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      parent_id INTEGER REFERENCES categories(id),
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      icon TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS listings (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      category_id INTEGER NOT NULL REFERENCES categories(id),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      price DOUBLE PRECISION NOT NULL,
      location TEXT NOT NULL,
      location_state TEXT,
      images_urls TEXT,
      phone_visible INTEGER DEFAULT 1,
      views INTEGER DEFAULT 0,
      status TEXT DEFAULT 'pending',
      rejection_reason TEXT,
      is_featured INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      expires_at TIMESTAMP,
      renewed_at TIMESTAMP,
      duration_days INTEGER NOT NULL DEFAULT 15,
      category_fields TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS favorites (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      saved_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, listing_id)
    )`,
    `CREATE TABLE IF NOT EXISTS listing_views (
      id SERIAL PRIMARY KEY,
      listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      viewed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS support_threads (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      listing_id INTEGER REFERENCES listings(id) ON DELETE SET NULL,
      topic TEXT NOT NULL CHECK(topic IN ('ad', 'general')),
      admin_requested INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'bot',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS support_messages (
      id SERIAL PRIMARY KEY,
      thread_id INTEGER NOT NULL REFERENCES support_threads(id) ON DELETE CASCADE,
      sender_type TEXT NOT NULL CHECK(sender_type IN ('user', 'assistant', 'admin')),
      sender_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      content TEXT NOT NULL,
      attachment_path TEXT,
      attachment_name TEXT,
      attachment_mime TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      user_read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      admin_read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      listing_id INTEGER REFERENCES listings(id) ON DELETE CASCADE,
      support_thread_id INTEGER REFERENCES support_threads(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      unique_key TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      read_at TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY,
      listing_id INTEGER NOT NULL REFERENCES listings(id),
      sender_id INTEGER NOT NULL REFERENCES users(id),
      receiver_id INTEGER NOT NULL REFERENCES users(id),
      content TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
  ];

  for (const statement of statements) await database.query(statement);

  const migrations = [
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp_phone TEXT',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp_same_as_phone INTEGER NOT NULL DEFAULT 0',
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'user'",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved'",
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_end_date TIMESTAMP',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMP',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
    'ALTER TABLE categories ADD COLUMN IF NOT EXISTS parent_id INTEGER',
    'ALTER TABLE categories ADD COLUMN IF NOT EXISTS icon TEXT',
    'ALTER TABLE categories ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE categories ADD COLUMN IF NOT EXISTS is_active INTEGER NOT NULL DEFAULT 1',
    'ALTER TABLE listings ADD COLUMN IF NOT EXISTS location_state TEXT',
    'ALTER TABLE listings ADD COLUMN IF NOT EXISTS images_urls TEXT',
    'ALTER TABLE listings ADD COLUMN IF NOT EXISTS phone_visible INTEGER DEFAULT 1',
    'ALTER TABLE listings ADD COLUMN IF NOT EXISTS views INTEGER DEFAULT 0',
    'ALTER TABLE listings ADD COLUMN IF NOT EXISTS rejection_reason TEXT',
    'ALTER TABLE listings ADD COLUMN IF NOT EXISTS is_featured INTEGER DEFAULT 0',
    'ALTER TABLE listings ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
    'ALTER TABLE listings ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP',
    'ALTER TABLE listings ADD COLUMN IF NOT EXISTS renewed_at TIMESTAMP',
    'ALTER TABLE listings ADD COLUMN IF NOT EXISTS duration_days INTEGER NOT NULL DEFAULT 15',
    'ALTER TABLE listings ADD COLUMN IF NOT EXISTS category_fields TEXT',
    'ALTER TABLE notifications ADD COLUMN IF NOT EXISTS support_thread_id INTEGER',
    'ALTER TABLE notifications ADD COLUMN IF NOT EXISTS unique_key TEXT',
    'ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
    'ALTER TABLE notifications ADD COLUMN IF NOT EXISTS read_at TIMESTAMP',
    'ALTER TABLE messages ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
    'ALTER TABLE messages ADD COLUMN IF NOT EXISTS read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
    'ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS user_read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
    'ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS admin_read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
    'ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS attachment_path TEXT',
    'ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS attachment_name TEXT',
    'ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS attachment_mime TEXT',
  ];
  for (const statement of migrations) await database.query(statement);

  await query.run(
    `UPDATE users SET approval_status = 'approved'
     WHERE role != 'admin' AND approval_status IN ('pending', 'declined')`
  );

  await query.run(`
    UPDATE listings
    SET renewed_at = (
      SELECT MAX(notifications.created_at)
      FROM notifications
      WHERE notifications.listing_id = listings.id
        AND notifications.type = 'listing_renewed'
    )
    WHERE renewed_at IS NULL
      AND EXISTS (
        SELECT 1
        FROM notifications
        WHERE notifications.listing_id = listings.id
          AND notifications.type = 'listing_renewed'
      )
  `);

  await database.query('ALTER TABLE listings ALTER COLUMN duration_days SET DEFAULT 15');
  await query.run(
    `UPDATE notifications SET unique_key = 'legacy-notification:' || id
     WHERE unique_key IS NULL OR unique_key = ''`
  );
  await database.query('CREATE UNIQUE INDEX IF NOT EXISTS notifications_unique_key_idx ON notifications(unique_key)');
  await database.query('CREATE INDEX IF NOT EXISTS users_phone_idx ON users(phone)');
  await database.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS users_verified_phone_unique
    ON users(phone)
    WHERE phone_verified_at IS NOT NULL AND phone IS NOT NULL AND phone <> ''
  `);
  await database.query('CREATE INDEX IF NOT EXISTS favorites_user_saved ON favorites(user_id, saved_at DESC)');
  await database.query('CREATE INDEX IF NOT EXISTS listing_views_listing_viewed ON listing_views(listing_id, viewed_at DESC)');
  await database.query('CREATE INDEX IF NOT EXISTS support_threads_user_updated ON support_threads(user_id, updated_at DESC)');
  await database.query('CREATE INDEX IF NOT EXISTS support_threads_escalation ON support_threads(admin_requested, updated_at DESC)');
  await database.query('CREATE INDEX IF NOT EXISTS support_messages_thread_created ON support_messages(thread_id, created_at, id)');
  await database.query('CREATE INDEX IF NOT EXISTS notifications_user_created ON notifications(user_id, created_at DESC)');

  await query.run(`
    UPDATE listings
    SET location_state = CASE
      WHEN lower(location) LIKE '%mumbai%' OR lower(location) LIKE '%pune%' THEN 'Maharashtra'
      WHEN lower(location) LIKE '%delhi%' THEN 'Delhi'
      WHEN lower(location) LIKE '%bangalore%' OR lower(location) LIKE '%bengaluru%' THEN 'Karnataka'
      WHEN lower(location) LIKE '%hyderabad%' THEN 'Telangana'
      WHEN lower(location) LIKE '%chennai%' THEN 'Tamil Nadu'
      ELSE location_state
    END
    WHERE location_state IS NULL OR location_state = ''
  `);
  await query.run("UPDATE listings SET created_at = COALESCE(created_at, CURRENT_TIMESTAMP)");
  await query.run("UPDATE listings SET status = 'approved' WHERE status IS NULL OR status = ''");
  const lifecycleMigration = await query.run(`
    UPDATE listings
    SET duration_days = 15,
        expires_at = CASE
          WHEN status IN ('approved', 'expired', 'deleting')
            THEN created_at + INTERVAL '15 days'
          ELSE expires_at
        END
    WHERE duration_days > 15
  `);
  if (lifecycleMigration.changes > 0) {
    console.log(`[Migration] Applied the 15-day lifecycle to ${lifecycleMigration.changes} existing ads.`);
  }

  if (shouldSyncTaxonomy) await syncCategories();
}
