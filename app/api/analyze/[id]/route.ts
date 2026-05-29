import Database from 'better-sqlite3'
import path from 'path'
import { NextRequest } from 'next/server'
import { getSimilarPoles, formatRAGContext } from '../../../../lib/rag'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const poleId = decodeURIComponent(id)
  
  const db = new Database(path.join(process.cwd(), 'data', 'poles.db'))
  
  try {
    // Fetch all data needed for analysis
    const pole: any = db.prepare('SELECT * FROM poles WHERE pole_id = ?').get(poleId)
    if (!pole) {
      return new Response('Pole not found', { status: 404 })
    }
    
    const usages: any[] = db.prepare(
      'SELECT * FROM usages WHERE pole_id = ? ORDER BY maximum_usage DESC'
    ).all(poleId)
    
    const lcParams: any[] = db.prepare(
      'SELECT * FROM load_case_parameters WHERE pole_id = ? ORDER BY load_case_number'
    ).all(poleId)
    
    // Get latest compliance run
    const latestCompliance: any[] = db.prepare(`
      SELECT check_id, category, label, status, detail
      FROM ssp_plant_compliance
      WHERE pole_id = ? AND checked_at = (
        SELECT MAX(checked_at) FROM ssp_plant_compliance WHERE pole_id = ?
      )
    `).all(poleId, poleId)

    // Get governing load case segments
    const governingLC = usages[0]
    const segments: any[] = db.prepare(`
      SELECT * FROM segment_stresses 
      WHERE pole_id = ? AND load_case_number = (
        SELECT load_case_number FROM load_case_parameters 
        WHERE pole_id = ? AND load_case_description = ?
      )
      ORDER BY max_usage DESC
      LIMIT 10
    `).all(poleId, poleId, governingLC?.load_case_description || '')

    // Get governing LC parameters  
    const govLCParams = lcParams.find(
      lc => lc.load_case_description === governingLC?.load_case_description
    )

    // Determine line angle context
    const isAngleUnknown = pole.line_angle_deg === null || pole.line_angle_deg === undefined
    const lineAngle = isAngleUnknown ? 0 : pole.line_angle_deg
    
    let regimeDescription = ''
    if (isAngleUnknown) {
      if (pole.pole_type === 'deadend') {
        regimeDescription = "Dead-End Configuration (Angle Unknown): Generalizing analysis as a primary longitudinal tension structure. Assuming wire tension in the dead-end direction dominates the base moment. Analysis focuses on longitudinal load capacity and slip-joint integrity under directional tension."
      } else {
        regimeDescription = "Tangent Configuration (Angle Unknown): Assuming a standard straight-line tangent structure (<5°). Analysis focuses on transverse wind loads and vertical weight. Minimal longitudinal tension is assumed under normal conditions."
      }
    } else {
      regimeDescription = lineAngle <= 30 
        ? `Low angle pole (${lineAngle}°): longitudinal dead-end tension dominates. Transverse loads are minor. Deadend load case almost always governs. Base bending from longitudinal moment is the critical load path.`
        : lineAngle <= 70
        ? `Mid angle pole (${lineAngle}°): biaxial bending — both longitudinal and transverse loads are significant. Both deadend and wind cases are competitive. Both Mx and My at base must be checked.`
        : `High angle pole (${lineAngle}°): transverse loads dominate. Wire tensions rotate toward transverse direction. At this angle transverse exceeds longitudinal in the deadend case. Wind cases (NESC Heavy, TXU Extreme Wind) are highly competitive with or governing over the deadend case.`
    }

    // Build governing segment stress fingerprint (FIX 4)
    const govSegment = segments[0] || {}
    const resKsi = govSegment.res_ksi || 0
    const msKsi = Math.abs(govSegment.m_s_ksi || 0)
    const trKsi = Math.abs(govSegment.t_r_ksi || 0)
    const vqKsi = Math.abs(govSegment.v_q_ksi || 0)
    const paKsi = Math.abs(govSegment.p_a_ksi || 0)
    
    const bendingPct = resKsi > 0 ? ((msKsi / resKsi) * 100).toFixed(1) : 'N/A'
    const torsionPct = resKsi > 0 ? ((trKsi / resKsi) * 100).toFixed(1) : 'N/A'
    const shearPct   = resKsi > 0 ? ((vqKsi / resKsi) * 100).toFixed(1) : 'N/A'
    const axialPct   = resKsi > 0 ? ((paKsi / resKsi) * 100).toFixed(1) : 'N/A'
    
    const longMom = Math.abs(govSegment.long_mom_ftk || 0)
    const transMom = Math.abs(govSegment.trans_mom_ftk || 0)
    const torsMom = Math.abs(govSegment.tors_mom_ftk || 0)
    const momRatioLongTrans = transMom > 0 
      ? (longMom / transMom).toFixed(1) 
      : 'N/A'
    
    // Load regime from line angle 
    let regime = 'TRANSVERSE'
    if (pole.pole_type === 'deadend') {
      regime = isAngleUnknown || lineAngle <= 30 ? 'LONGITUDINAL' : 'TRANSVERSE'
    }

    // Determine if GL ROT is present in load cases
    const glRotCase = usages.find(u => 
      u.load_case_description?.toLowerCase().includes('gl rot') ||
      u.load_case_description?.toLowerCase().includes('gl_rot')
    )
    const plainDeadendCase = usages.find(u => {
      const lc = u.load_case_description?.toLowerCase() || ''
      return lc.includes('deadend') && 
             !lc.includes('gl rot') && 
             !lc.includes('gl_rot') && 
             !lc.includes('unfact')
    })
    const glRotDelta = (glRotCase && plainDeadendCase)
      ? (glRotCase.maximum_usage - plainDeadendCase.maximum_usage).toFixed(2)
      : null

    // Top 3 and bottom 3 load cases for context
    const sortedUsages = [...usages].sort((a,b) => b.maximum_usage - a.maximum_usage)
    const top3 = sortedUsages.slice(0, 3)
    const bottom3 = sortedUsages.slice(-3)

    // Format compliance summary
    const allComplianceList = latestCompliance.map(c => `[${c.status}] ${c.category} — ${c.label}: ${c.detail}`).join('\n')

    // Format load cases and context blocks BEFORE the main prompt string
    const lcParamsText = govLCParams ? `- Dead load factor: ${govLCParams.dead_load_factor}
- Wind area factor: ${govLCParams.wind_area_factor}
- SF for steel poles: ${govLCParams.sf_for_steel_poles}
- Transverse wind pressure: ${govLCParams.trans_wind_pressure_psf} psf
- Longitudinal wind pressure: ${govLCParams.longit_wind_pressure_psf} psf
- Ice thickness: ${govLCParams.ice_thick_in} in
- Temperature: ${govLCParams.temperature_f}°F
- Joint displacement applied: ${govLCParams.has_joint_displacement ? 'YES' : 'No'}` : 'Not available';

    const glRotText = glRotDelta !== null ? `- GL ROT displacement is present. Plain deadend usage: ${plainDeadendCase?.maximum_usage}%. GL ROT adds ${glRotDelta}% to usage.` : '- No GL ROT displacement in this load set.';

    const top3Text = top3.map(u => `- ${u.load_case_description}: ${u.maximum_usage}%`).join('\n');
    
    const bottom3Text = bottom3.map(u => `- ${u.load_case_description}: ${u.maximum_usage}%`).join('\n');

    // Build the prompt with RAG context
    const similarPoles = getSimilarPoles(db, pole)
    const formattedRAG = similarPoles.length > 0 ? formatRAGContext(similarPoles) : ""
    const ragContextIds = JSON.stringify(similarPoles.map(p => p.pole_id))

    const prompt = `
${formattedRAG}

CRITICAL INSTRUCTIONS — READ BEFORE ANALYZING:
1. You are analyzing a SPECIFIC pole. Use ONLY the data provided below. Do NOT use generic values.
2. All numerical values in your response MUST come from the data below. Do not estimate or approximate.
3. If a value is shown as 'N/A', state it is not available. Do NOT substitute a fabricated value.
4. Valid ASTM A572 yield strength grades are: 42, 50, 55, 60, and 65 ksi ONLY. Do not recommend grades outside this list. The pole already uses the maximum standard grade (65 ksi) — do NOT recommend increasing yield strength.
5. Taper and base diameter are inversely related — increasing taper INCREASES base diameter and INCREASES section modulus. Reducing taper DECREASES capacity. Do not recommend reducing taper to improve usage.
6. The governing section is at ${govSegment.rel_dist_ft} ft from tip. All optimization recommendations must address the tube at that location, not other tubes.
7. Pole Type is ${pole.pole_type || 'Unknown'} and Line Angle is ${isAngleUnknown ? 'Unknown' : lineAngle + '°'}. Both values were specified by the engineer and are authoritative. Use them to correctly identify whether longitudinal or transverse loads govern. ${isAngleUnknown ? "Since the angle is unknown, generalize based on the Pole Type (Dead-Ends are typically longitudinal drivers)." : ""}
8. NEVER assume geometry — ONLY use exact tabular values from the data provided in this prompt.
9. For compliance results: flag any WARN item where the actual value is within 10% of the limit.
10. Flag any lap lengths that are exactly at the minimum limit (zero margin).
11. Compare base plate usage vs shaft usage to clearly identify where the governing constraint truly is.
12. HISTORICAL FEEDBACK & HALLUCINATION LOGS: Review the "ENGINEER FEEDBACK" section in the context above. If previous analyses for similar poles were flagged for hallucinations (e.g., incorrect yield stress, misunderstood taper, or wrong load cases), ENSURE this report corrects those specific failure modes and adheres to the engineering corrections provided by the human expert.
${formattedRAG ? "13. Reference the historical context above where relevant to identify patterns or confirm risks." : ""}

You are a senior structural engineer specializing in steel transmission pole design for overhead power lines. 
Analyze the following PLS-POLE data and provide a structured engineering report.

POLE IDENTITY:
- Pole ID: ${pole.pole_id}
- Length: ${pole.pole_length_ft} ft
- Shape: ${pole.shape} (${pole.shape?.replace(/\D/g,'')||12}-sided polygon)
- Taper: ${pole.taper_in_per_ft} in/ft
- Tip Diameter: ${pole.tip_diameter_in} in
- Base Diameter (flat-to-flat): ${Math.max(pole.tube2_bot_diameter_in||0, pole.tube1_bot_diameter_in||0).toFixed(2)} in
- Line Angle: ${isAngleUnknown ? 'Unknown' : lineAngle + '°'} (user-specified)
- Pole Type: ${pole.pole_type === 'deadend' ? 'Dead-End' : pole.pole_type === 'tangent' ? 'Tangent' : 'Unknown'} (user-specified)
- Design Status: ${pole.design_status}
- Total Weight: ${((pole.tube1_weight_lbs||0) + (pole.tube2_weight_lbs||0)).toLocaleString()} lbs
- Shaft Usage vs Base Plate Usage: Shaft is ${pole.max_pole_usage ?? 'N/A'}%, Base Plate is ${pole.max_base_plate_usage ?? 'N/A'}%

TUBE GEOMETRY & DETAILS:
- Tube 1: ${pole.tube1_length_ft} ft, T=${pole.tube1_thickness_in} in, Fy=${pole.tube1_yield_stress_ksi} ksi, Bot Diam=${pole.tube1_bot_diameter_in} in
- Tube 2: ${pole.tube2_length_ft} ft, T=${pole.tube2_thickness_in} in, Fy=${pole.tube2_yield_stress_ksi} ksi, Bot Diam=${pole.tube2_bot_diameter_in} in
- Max W/T Tube 1: ${pole.tube1_max_wt} (limit 35)
- Max W/T Tube 2: ${pole.tube2_max_wt} (limit 35)
- Lap Length Tube 1: Actual Overlap ${pole.tube1_actual_overlap_ft ?? 'N/A'} ft vs Required (based on 1.5x ID equivalent) ${pole.tube1_1_5x_lap_ft ?? 'N/A'} ft
- Lap Length Tube 2: Actual Overlap ${pole.tube2_actual_overlap_ft ?? 'N/A'} ft vs Required (based on 1.5x ID equivalent) ${pole.tube2_1_5x_lap_ft ?? 'N/A'} ft

GOVERNING LOAD CASE:
- Case: ${governingLC?.load_case_description || 'Unknown'}
- Maximum Usage: ${governingLC?.maximum_usage}%
- SSP Limit: 99.5%
- Margin to limit: ${(99.5 - (governingLC?.maximum_usage||0)).toFixed(2)}%

GOVERNING LOAD CASE PARAMETERS:
${lcParamsText}

STRESS FINGERPRINT AT GOVERNING LOCATION (FIX 4):
- Location: ${govSegment.rel_dist_ft ?? 'N/A'} ft from tip (joint: ${govSegment.joint_label ?? 'N/A'})
- Resultant stress: ${resKsi} ksi  
- Fy (yield): ${pole.tube2_yield_stress_ksi || pole.tube1_yield_stress_ksi || 65} ksi
- Usage at this section: ${resKsi > 0 ? ((resKsi / (pole.tube2_yield_stress_ksi || 65)) * 100).toFixed(1) : 'N/A'}%
- Bending (m_s):  ${msKsi} ksi = ${bendingPct}% of resultant ← PRIMARY DRIVER
- Torsion (t_r):  ${trKsi} ksi = ${torsionPct}% of resultant
- Shear (v_q):    ${vqKsi} ksi = ${shearPct}% of resultant  
- Axial (p_a):    ${paKsi} ksi = ${axialPct}% of resultant
- Longitudinal moment at section: ${longMom} ft-k
- Transverse moment at section:   ${transMom} ft-k
- Long/Trans moment ratio: ${momRatioLongTrans}× (>1 means longitudinal dominates, <1 means transverse dominates)
- Torsional moment: ${torsMom} ft-k
${glRotText}

TOP 3 LOAD CASES (highest usage):
${top3Text}

BOTTOM 3 LOAD CASES (lowest usage, for context):
${bottom3Text}

LINE ANGLE & LOAD REGIME:
${regimeDescription}

PROJECT WIRE SYSTEM:
- Wire A: OPGW fiber optic ground wire (shield wire)
- Wire B: Large ACSS/TW conductor (primary power conductor)
- At low angles (≤30°): longitudinal dead-end load dominates
- Load crossover (transverse > longitudinal) occurs near 85-90°

SSP PLANT COMPLIANCE STATUS (ALL RESULTS):
${allComplianceList || 'No compliance records found'}

SSP ENG-D-100 DESIGN CONSTRAINTS:
- Max shaft usage: 99.5% | Max base plate usage: 99.5%
- W/T ratio max: 35 | Fa minimum: 60 ksi
- Max taper: 0.50 in/ft (slip-jointed) | Min taper: 0.15 in/ft
- Section length limits: T≤0.500 in → 53 ft max; T≤0.750 in → 40 ft max
- Material: A572-65 for T≤1.25 in (Fy=65 ksi)
- Anchor bolts: ASTM A615 #18J, 75 ksi, 2.25 in dia

Please provide a comprehensive engineering analysis with the following sections:

## ROOT CAUSE ANALYSIS
Explain in plain engineering language why this specific load case governs and what physical loads are driving the usage to ${governingLC?.maximum_usage}%. Include the stress composition breakdown and where along the pole the critical section occurs.

## STRESS BREAKDOWN
Quantify the contribution of each stress component (bending, torsion, shear, axial) to the resultant stress at the governing location. Explain what each component represents in terms of physical loads on the structure.

## COMPLIANCE ASSESSMENT  
Review all SSP Plant compliance flags. Explain the engineering significance of each failure and warning. Are any failures structurally critical or just manufacturing/transport constraints?

## OPTIMIZATION RECOMMENDATIONS
Provide 2-3 specific, actionable recommendations to reduce the governing usage while staying within all SSP ENG-D-100 constraints. For each recommendation:
- What to change and by how much
- Expected impact on governing usage (quantified if possible)
- Trade-offs and risks
- Which constraints it approaches or affects

## RISK FLAGS
Identify any aspects of this design that warrant special attention during fabrication, transport, installation, or long-term operation.

Be specific and quantitative. Reference actual values from the data above. Write as a senior engineer would in a design review memo.`

    // Stream the Ollama response
    const ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434'
    const model = process.env.OLLAMA_MODEL || 'deepseek-r1:14b'

    const ollamaResponse = await fetch(`${ollamaUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream: true,
        options: {
          temperature: 0.3,
          num_predict: 2000,
        }
      })
    })

    if (!ollamaResponse.ok) {
      return new Response(
        JSON.stringify({ error: `Ollama error: ${ollamaResponse.statusText}` }),
        { status: 500 }
      )
    }

    const govRegime = pole.pole_type === 'deadend'
      ? (isAngleUnknown || lineAngle <= 30 ? 'longitudinal' : 'transverse')
      : 'transverse'

    // Create record first to get ID for feedback
    const { lastInsertRowid: analysisId } = db.prepare(`
      INSERT INTO llm_analyses (pole_id, model_used, analysis_text, governing_regime, rag_context_used)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      poleId, model, '', 
      govRegime,
      ragContextIds
    )

    const updateAnalysis = db.prepare(`
      UPDATE llm_analyses SET analysis_text = ? WHERE id = ?
    `)

    // Stream response
    const encoder = new TextEncoder()
    let fullText = ''

    const stream = new ReadableStream({
      async start(controller) {
        const reader = ollamaResponse.body!.getReader()
        const decoder = new TextDecoder()

        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            
            const chunk = decoder.decode(value)
            const lines = chunk.split('\n').filter(Boolean)
            
            for (const line of lines) {
              try {
                const json = JSON.parse(line)
                if (json.response) {
                  fullText += json.response
                  controller.enqueue(encoder.encode(json.response))
                }
                if (json.done) {
                  // Save final text to DB
                  try {
                    updateAnalysis.run(fullText, analysisId)
                  } catch(e) { console.error('[Analysis] Storage update error:', e) }
                }
              } catch(e) { /* skip malformed JSON */ }
            }
          }
        } finally {
          controller.close()
          reader.releaseLock()
          db.close()
        }
      }
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Transfer-Encoding': 'chunked',
        'X-Pole-ID': poleId,
        'X-Analysis-ID': String(analysisId),
        'X-RAG-Count': String(similarPoles.length)
      }
    })

  } catch (error) {
    db.close()
    return new Response(
      JSON.stringify({ error: `Failed to connect to Ollama: ${error}` }),
      { status: 500 }
    )
  }
}
