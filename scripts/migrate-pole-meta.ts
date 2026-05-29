import Database from 'better-sqlite3';
import path from 'path';

export function runPoleMetaMigrations(db: Database.Database) {
  console.log('[Migration] Checking pole_type column for poles...');

  const tableInfo = db.prepare("PRAGMA table_info(poles)").all() as any[];
  const hasPoleType = tableInfo.some(col => col.name === 'pole_type');

  if (!hasPoleType) {
    console.log('[Migration] Adding pole_type column to poles...');
    db.prepare('ALTER TABLE poles ADD COLUMN pole_type TEXT DEFAULT NULL').run();
  } else {
    console.log('[Migration] pole_type column already exists.');
  }

  console.log('[Migration] Pole metadata migrations complete.');
}

// Allow standalone execution
if (require.main === module) {
  const dbPath = path.join(process.cwd(), 'data', 'poles.db');
  const db = new Database(dbPath);
  runPoleMetaMigrations(db);
  db.close();
}
