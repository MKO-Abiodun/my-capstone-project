import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DATABASE_PATH = fileURLToPath(new URL('../../data/ticketing.sqlite', import.meta.url));
const SCHEMA_PATH = fileURLToPath(new URL('./schema.sql', import.meta.url));

export function createDatabase(databasePath = DEFAULT_DATABASE_PATH) {
  if (databasePath !== ':memory:') {
    mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
  }

  const database = new DatabaseSync(databasePath);
  database.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 10000;');
  database.exec(readFileSync(SCHEMA_PATH, 'utf8'));
  migrateUsersTable(database);
  return database;
}

function migrateUsersTable(database) {
  const columns = database.prepare('PRAGMA table_info(users)').all();
  const names = new Set(columns.map((column) => column.name));
  if (!names.has('email')) {
    database.exec('ALTER TABLE users ADD COLUMN email TEXT');
  }
  if (!names.has('password_hash')) {
    database.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
  }
  database.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email
    ON users(email)
    WHERE email IS NOT NULL;
  `);

  const userSchema = database.prepare(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'"
  ).get()?.sql ?? '';
  if (!userSchema.includes("'staff'")) {
    database.exec('PRAGMA foreign_keys = OFF');
    database.exec(`
      CREATE TABLE users_new (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0),
        email TEXT,
        password_hash TEXT,
        role TEXT NOT NULL CHECK (role IN ('organizer', 'attendee', 'staff', 'admin'))
      );
      INSERT INTO users_new (id, name, email, password_hash, role)
      SELECT id, name,
        CASE WHEN name LIKE '%@%' THEN lower(name) ELSE NULL END,
        NULL, role
      FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
    database.exec('PRAGMA foreign_keys = ON');
  }
}

export { DEFAULT_DATABASE_PATH };
