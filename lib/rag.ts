import Database from 'better-sqlite3';
import path from 'path';
import { SimilarPole } from './types';

export function getSimilarPoles(db: Database.Database, currentPole: any, limit = 3): SimilarPole[] {
  console.log(`[RAG] Searching for similar poles for: ${currentPole.pole_id}`);

  const sql = `
    SELECT 
      p.pole_id,
      p.pole_length_ft,
      p.line_angle_deg,
      p.taper_in_per_ft,
      p.tube1_thickness_in,
      p.max_pole_usage,
      p.governing_load_case,
      p.design_status,
      a.analysis_text,
      a.governing_regime,
      a.quality_rating,
      a.feedback_text,
      c.compliance_summary
    FROM poles p
    INNER JOIN llm_analyses a ON a.pole_id = p.pole_id
    LEFT JOIN (
      SELECT pole_id, 
             GROUP_CONCAT(category || ': ' || label || ' = ' || status, ' | ') as compliance_summary
      FROM ssp_plant_compliance
      WHERE status IN ('FAIL','WARN')
      GROUP BY pole_id
    ) c ON c.pole_id = p.pole_id
    WHERE p.pole_id != ?
      AND p.pole_type IS NOT NULL
      AND p.pole_type = ?
      AND ABS(p.pole_length_ft - ?) < 15
      ${currentPole.line_angle_deg !== null && currentPole.line_angle_deg !== undefined 
        ? "AND ABS(p.line_angle_deg - ?) < 25" 
        : ""}
      AND (a.quality_rating IS NULL OR a.quality_rating = 1)
    ORDER BY ABS(p.max_pole_usage - ?) ASC
    LIMIT ?
  `;

  try {
    const params = [
      currentPole.pole_id,
      currentPole.pole_type,
      currentPole.pole_length_ft
    ]
    if (currentPole.line_angle_deg !== null && currentPole.line_angle_deg !== undefined) {
      params.push(currentPole.line_angle_deg)
    }
    params.push(currentPole.max_pole_usage, limit)

    const results = db.prepare(sql).all(...params) as SimilarPole[];

    console.log(`[RAG] Found ${results.length} similar poles for context`);
    return results;
  } catch (error) {
    console.error(`[RAG] Error fetching similar poles: ${error}`);
    return [];
  }
}

export function formatRAGContext(similarPoles: SimilarPole[]): string {
  if (similarPoles.length === 0) return "";

  let context = "=== HISTORICAL CONTEXT FROM PROJECT DATABASE ===\n\n";
  context += "The following similar poles have been analyzed previously. \n";
  context += "Use these as reference when evaluating patterns, compliance risks, and recommendations.\n\n";

  similarPoles.forEach((pole, index) => {
    context += `[SIMILAR POLE ${index + 1}]\n`;
    context += `Pole ID: ${pole.pole_id} | Length: ${pole.pole_length_ft}ft | Line Angle: ${pole.line_angle_deg}° | Taper: ${pole.taper_in_per_ft} in/ft\n`;
    context += `Max Usage: ${pole.max_pole_usage.toFixed(2)}% | Status: ${pole.design_status} | Governing: ${pole.governing_load_case}\n`;
    context += `Compliance Issues: ${pole.compliance_summary || 'None'}\n`;
    context += `ENGINEER FEEDBACK / HALLUCINATION LOG: ${pole.feedback_text || 'No previous feedback logged for this reference pole.'}\n`;
    
    // Truncate analysis text to 400 characters
    const summary = pole.analysis_text.substring(0, 400).replace(/\n/g, ' ');
    context += `Prior Analysis Summary: ${summary}...\n\n`;
  });

  context += "=== END HISTORICAL CONTEXT ===";
  return context;
}
