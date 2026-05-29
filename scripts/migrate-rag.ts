import Database from 'better-sqlite3';
import path from 'path';

export function runRagMigrations(db: Database.Database) {
  console.log('[Migration] Checking RAG columns for llm_analyses...');

  // 1. Check for quality_rating column
  const tableInfo = db.prepare("PRAGMA table_info(llm_analyses)").all() as any[];
  const hasQualityRating = tableInfo.some(col => col.name === 'quality_rating');
  const hasRagContextUsed = tableInfo.some(col => col.name === 'rag_context_used');
  const hasFeedbackText = tableInfo.some(col => col.name === 'feedback_text');

  if (!hasQualityRating) {
    console.log('[Migration] Adding quality_rating column to llm_analyses...');
    db.prepare('ALTER TABLE llm_analyses ADD COLUMN quality_rating INTEGER DEFAULT NULL').run();
  } else {
    console.log('[Migration] quality_rating column already exists.');
  }

  // 2. Check for rag_context_used column
  if (!hasRagContextUsed) {
    console.log('[Migration] Adding rag_context_used column to llm_analyses...');
    db.prepare('ALTER TABLE llm_analyses ADD COLUMN rag_context_used TEXT DEFAULT NULL').run();
  } else {
    console.log('[Migration] rag_context_used column already exists.');
  }
  
  // 3. Check for feedback_text column
  if (!hasFeedbackText) {
    console.log('[Migration] Adding feedback_text column to llm_analyses...');
    db.prepare('ALTER TABLE llm_analyses ADD COLUMN feedback_text TEXT DEFAULT NULL').run();
  } else {
    console.log('[Migration] feedback_text column already exists.');
  }

  console.log('[Migration] RAG migrations complete.');
}

// Allow standalone execution
if (require.main === module) {
  const dbPath = path.join(process.cwd(), 'data', 'poles.db');
  const db = new Database(dbPath);
  runRagMigrations(db);
  db.close();
}
