import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'

const DB_DIR = path.join(process.cwd(), 'data')
const DB_PATH = path.join(DB_DIR, 'poles.db')

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true })
}

const db = new Database(DB_PATH)

import { runRagMigrations } from '../scripts/migrate-rag'
import { runPoleMetaMigrations } from '../scripts/migrate-pole-meta'

// Ensure tables exist
function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS poles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pole_id TEXT UNIQUE NOT NULL,
      project TEXT,
      title TEXT,
      user_name TEXT,
      date TEXT,
      file_name TEXT,
      pole_length_ft REAL,
      tip_diameter_in REAL,
      taper_in_per_ft REAL,
      line_angle_deg REAL DEFAULT 0,
      pole_type TEXT,
      shape TEXT,
      
      -- Expanded properties
      base_diameter_in REAL,
      default_drag_coef REAL,
      tube_count INTEGER,
      
      -- Tube 1 additional fields
      tube1_length_ft REAL,
      tube1_thickness_in REAL,
      tube1_weight_lbs REAL,
      tube1_lap_length_ft REAL,
      tube1_yield_stress_ksi REAL,
      tube1_center_of_gravity_ft REAL,
      tube1_top_diameter_in REAL,
      tube1_bot_diameter_in REAL,
      
      -- Tube 2 additional fields
      tube2_length_ft REAL,
      tube2_thickness_in REAL,
      tube2_weight_lbs REAL,
      tube2_lap_length_ft REAL,
      tube2_yield_stress_ksi REAL,
      tube2_center_of_gravity_ft REAL,
      tube2_top_diameter_in REAL,
      tube2_bot_diameter_in REAL,
      
      -- Lap length additional fields
      tube1_1_5x_lap_ft REAL,
      tube1_actual_overlap_ft REAL,
      tube2_1_5x_lap_ft REAL,
      tube2_actual_overlap_ft REAL,
      
      -- Base plate additional fields
      base_plate_diameter_in REAL,
      base_plate_thickness_in REAL,
      bolt_count INTEGER,
      bolt_diameter_in REAL,
      plate_weight_lbs REAL,
      bolt_pattern_diam_in REAL,
      steel_yield_stress_ksi REAL,
      hole_diam_in REAL,
      
      -- W/T ratio fields
      tube1_max_wt REAL,
      tube1_max_wt_location_ft REAL,
      tube1_max_wt_outer_diam_in REAL,
      tube1_max_wt_moment_cap_ftk REAL,
      tube2_max_wt REAL,
      tube2_max_wt_location_ft REAL,
      tube2_max_wt_outer_diam_in REAL,
      tube2_max_wt_moment_cap_ftk REAL,
      
      -- Taper additional fields
      tube1_calculated_taper REAL DEFAULT 0,
      tube2_calculated_taper REAL DEFAULT 0,
      max_calculated_taper REAL DEFAULT 0,
      
      max_pole_usage REAL,
      max_base_plate_usage REAL,
      governing_load_case TEXT,
      design_status TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS load_cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pole_id TEXT NOT NULL,
      case_number INTEGER,
      description TEXT,
      FOREIGN KEY (pole_id) REFERENCES poles(pole_id)
    );

    CREATE TABLE IF NOT EXISTS usages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pole_id TEXT NOT NULL,
      load_case_description TEXT,
      maximum_usage REAL,
      pole_usage REAL,
      FOREIGN KEY (pole_id) REFERENCES poles(pole_id)
    );

    CREATE TABLE IF NOT EXISTS ssp_plant_compliance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pole_id TEXT NOT NULL,
      check_id TEXT NOT NULL,
      category TEXT NOT NULL,
      label TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PASS','WARN','FAIL')),
      detail TEXT NOT NULL,
      checked_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (pole_id) REFERENCES poles(pole_id)
    );

    CREATE TABLE IF NOT EXISTS load_case_parameters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pole_id TEXT NOT NULL,
      load_case_number INTEGER NOT NULL,
      load_case_description TEXT NOT NULL,
      dead_load_factor REAL,
      wind_area_factor REAL,
      sf_for_steel_poles REAL,
      trans_wind_pressure_psf REAL,
      longit_wind_pressure_psf REAL,
      ice_thick_in REAL,
      ice_density_lbs_ft3 REAL,
      temperature_f REAL,
      pole_deflection_check TEXT,
      has_joint_displacement INTEGER DEFAULT 0,
      joint_displacement_detail TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (pole_id) REFERENCES poles(pole_id)
    );

    CREATE TABLE IF NOT EXISTS segment_stresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pole_id TEXT NOT NULL,
      load_case_number INTEGER NOT NULL,
      load_case_description TEXT NOT NULL,
      segment_number INTEGER NOT NULL,
      joint_label TEXT,
      joint_position TEXT,
      rel_dist_ft REAL,
      trans_mom_ftk REAL,
      long_mom_ftk REAL,
      tors_mom_ftk REAL,
      axial_force_kips REAL,
      tran_shear_kips REAL,
      long_shear_kips REAL,
      p_a_ksi REAL,
      m_s_ksi REAL,
      v_q_ksi REAL,
      t_r_ksi REAL,
      res_ksi REAL,
      max_usage REAL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (pole_id) REFERENCES poles(pole_id)
    );

    CREATE TABLE IF NOT EXISTS llm_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pole_id TEXT NOT NULL,
      model_used TEXT NOT NULL,
      prompt_tokens INTEGER,
      analysis_text TEXT NOT NULL,
      governing_regime TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (pole_id) REFERENCES poles(pole_id)
    );
  `)

  // Run RAG-specific migrations
  runRagMigrations(db)
  runPoleMetaMigrations(db)

  // Manual migrations for existing databases
  try { db.exec(`ALTER TABLE poles ADD COLUMN tube1_calculated_taper REAL DEFAULT 0`) } catch(e) {}
  try { db.exec(`ALTER TABLE poles ADD COLUMN tube2_calculated_taper REAL DEFAULT 0`) } catch(e) {}
  try { db.exec(`ALTER TABLE poles ADD COLUMN max_calculated_taper REAL DEFAULT 0`) } catch(e) {}
  try { db.exec(`ALTER TABLE poles ADD COLUMN line_angle_deg REAL DEFAULT 0`) } catch(e) {}
}


initDb()

export { initDb }
export default db
