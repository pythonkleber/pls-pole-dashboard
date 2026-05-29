import { NextRequest, NextResponse } from 'next/server'
import { parsePoleXML } from '@/lib/xmlParser'
import db, { initDb } from '@/lib/database'
import { computeSSPPlantCompliance } from '@/lib/compliance'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  // Ensure tables exist
  initDb()
  try {
    const formData = await request.formData()
    const files = formData.getAll('files') as File[]
    const pole_type = formData.get('pole_type') as string
    const angleInput = formData.get('line_angle_deg') as string
    const line_angle_deg = (angleInput === 'null' || angleInput === '') ? null : parseFloat(angleInput)

    if (!files || files.length === 0) {
      return NextResponse.json({ error: 'No files provided' }, { status: 400 })
    }

    const results = []

    for (const file of files) {
      try {
        const content = await file.text()
        const poleData = parsePoleXML(content, file.name)
        
        // Override with user-supplied values
        poleData.pole_type = pole_type as 'deadend' | 'tangent'
        poleData.line_angle_deg = line_angle_deg

        // Save pole to database
        const insertPole = db.prepare(`
          INSERT OR REPLACE INTO poles (
            pole_id, project, title, user_name, date, file_name,
            pole_length_ft, tip_diameter_in, taper_in_per_ft, shape,
            base_diameter_in, default_drag_coef, tube_count,
            tube1_length_ft, tube1_thickness_in, tube1_weight_lbs, tube1_lap_length_ft, tube1_yield_stress_ksi, tube1_center_of_gravity_ft, tube1_top_diameter_in, tube1_bot_diameter_in,
            tube2_length_ft, tube2_thickness_in, tube2_weight_lbs, tube2_lap_length_ft, tube2_yield_stress_ksi, tube2_center_of_gravity_ft, tube2_top_diameter_in, tube2_bot_diameter_in,
            tube1_1_5x_lap_ft, tube1_actual_overlap_ft, tube2_1_5x_lap_ft, tube2_actual_overlap_ft,
            base_plate_diameter_in, base_plate_thickness_in, bolt_count, bolt_diameter_in, plate_weight_lbs, bolt_pattern_diam_in, steel_yield_stress_ksi, hole_diam_in,
            tube1_max_wt, tube1_max_wt_location_ft, tube1_max_wt_outer_diam_in, tube1_max_wt_moment_cap_ftk,
            tube2_max_wt, tube2_max_wt_location_ft, tube2_max_wt_outer_diam_in, tube2_max_wt_moment_cap_ftk,
            tube1_calculated_taper, tube2_calculated_taper, max_calculated_taper,
            line_angle_deg, pole_type,
            max_pole_usage, max_base_plate_usage,
            governing_load_case, design_status
          ) VALUES (
            @pole_id, @project, @title, @user_name, @date, @file_name,
            @pole_length_ft, @tip_diameter_in, @taper_in_per_ft, @shape,
            @base_diameter_in, @default_drag_coef, @tube_count,
            @tube1_length_ft, @tube1_thickness_in, @tube1_weight_lbs, @tube1_lap_length_ft, @tube1_yield_stress_ksi, @tube1_center_of_gravity_ft, @tube1_top_diameter_in, @tube1_bot_diameter_in,
            @tube2_length_ft, @tube2_thickness_in, @tube2_weight_lbs, @tube2_lap_length_ft, @tube2_yield_stress_ksi, @tube2_center_of_gravity_ft, @tube2_top_diameter_in, @tube2_bot_diameter_in,
            @tube1_1_5x_lap_ft, @tube1_actual_overlap_ft, @tube2_1_5x_lap_ft, @tube2_actual_overlap_ft,
            @base_plate_diameter_in, @base_plate_thickness_in, @bolt_count, @bolt_diameter_in, @plate_weight_lbs, @bolt_pattern_diam_in, @steel_yield_stress_ksi, @hole_diam_in,
            @tube1_max_wt, @tube1_max_wt_location_ft, @tube1_max_wt_outer_diam_in, @tube1_max_wt_moment_cap_ftk,
            @tube2_max_wt, @tube2_max_wt_location_ft, @tube2_max_wt_outer_diam_in, @tube2_max_wt_moment_cap_ftk,
            @tube1_calculated_taper, @tube2_calculated_taper, @max_calculated_taper,
            @line_angle_deg, @pole_type,
            @max_pole_usage, @max_base_plate_usage,
            @governing_load_case, @design_status
          )
        `)

        insertPole.run({ ...poleData, file_name: file.name })

        // Save load cases
        const deleteLc = db.prepare('DELETE FROM load_cases WHERE pole_id = ?')
        deleteLc.run(poleData.pole_id)
        const insertLc = db.prepare(
          'INSERT INTO load_cases (pole_id, case_number, description) VALUES (?, ?, ?)'
        )
        for (const lc of poleData.load_cases) {
          insertLc.run(poleData.pole_id, lc.case_number, lc.description)
        }

        // Save usages
        const deleteUsage = db.prepare('DELETE FROM usages WHERE pole_id = ?')
        deleteUsage.run(poleData.pole_id)
        const insertUsage = db.prepare(
          'INSERT INTO usages (pole_id, load_case_description, maximum_usage, pole_usage) VALUES (?, ?, ?, ?)'
        )
        for (const u of poleData.usages) {
          insertUsage.run(poleData.pole_id, u.load_case_description, u.maximum_usage, u.pole_usage)
        }

        // Run compliance checks and save results
        const complianceResults = computeSSPPlantCompliance(poleData)
        const insertCompliance = db.prepare(`
          INSERT INTO ssp_plant_compliance (
            pole_id, check_id, category, label, status, detail, checked_at
          ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
        `)
        for (const res of complianceResults) {
          insertCompliance.run(
            poleData.pole_id, res.id, res.category, res.label, res.status, res.detail
          )
        }

        // Insert load case parameters
        const deleteLCP = db.prepare('DELETE FROM load_case_parameters WHERE pole_id = ?')
        deleteLCP.run(poleData.pole_id)
        const insertLCP = db.prepare(`
          INSERT INTO load_case_parameters (
            pole_id, load_case_number, load_case_description,
            dead_load_factor, wind_area_factor, sf_for_steel_poles,
            trans_wind_pressure_psf, longit_wind_pressure_psf,
            ice_thick_in, ice_density_lbs_ft3, temperature_f,
            pole_deflection_check, has_joint_displacement, 
            joint_displacement_detail
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `)
        for (const lcp of poleData.load_case_parameters) {
          insertLCP.run(
            poleData.pole_id, lcp.load_case_number, lcp.load_case_description,
            lcp.dead_load_factor, lcp.wind_area_factor, lcp.sf_for_steel_poles,
            lcp.trans_wind_pressure, lcp.longit_wind_pressure,
            lcp.ice_thick, lcp.ice_density, lcp.temperature,
            lcp.pole_deflection_check, lcp.has_joint_displacement,
            lcp.joint_displacement_detail
          )
        }

        // Insert segment stresses for top 3 load cases
        const topLCIndices = poleData.usages
          .map((u, i) => ({ index: i + 1, usage: u.maximum_usage }))
          .sort((a, b) => b.usage - a.usage)
          .slice(0, 3)
          .map(u => u.index)

        const deleteSS = db.prepare('DELETE FROM segment_stresses WHERE pole_id = ?')
        deleteSS.run(poleData.pole_id)
        const insertSS = db.prepare(`
          INSERT INTO segment_stresses (
            pole_id, load_case_number, load_case_description,
            segment_number, joint_label, joint_position, rel_dist_ft,
            trans_mom_ftk, long_mom_ftk, tors_mom_ftk, axial_force_kips,
            tran_shear_kips, long_shear_kips,
            p_a_ksi, m_s_ksi, v_q_ksi, t_r_ksi, res_ksi, max_usage
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        `)
        for (const ss of poleData.segment_stresses) {
          if (topLCIndices.includes(ss.load_case_number)) {
            insertSS.run(
              poleData.pole_id, ss.load_case_number, ss.load_case_description,
              ss.segment_number, ss.joint_label, ss.joint_position, ss.rel_dist_ft,
              ss.trans_mom_ftk, ss.long_mom_ftk, ss.tors_mom_ftk,
              ss.axial_force_kips, ss.tran_shear_kips, ss.long_shear_kips,
              ss.p_a_ksi, ss.m_s_ksi, ss.v_q_ksi, ss.t_r_ksi,
              ss.res_ksi, ss.max_usage
            )
          }
        }

        // FIX 3: Verification logs in API
        const ssCount = db.prepare(
          'SELECT COUNT(*) as cnt FROM segment_stresses WHERE pole_id = ?'
        ).get(poleData.pole_id) as { cnt: number }
        console.log(`[upload] segment_stresses rows for ${poleData.pole_id}: ${ssCount.cnt}`)

        const lcpCount = db.prepare(
          'SELECT COUNT(*) as cnt FROM load_case_parameters WHERE pole_id = ?'
        ).get(poleData.pole_id) as { cnt: number }
        console.log(`[upload] load_case_parameters rows for ${poleData.pole_id}: ${lcpCount.cnt}`)

        results.push({ file: file.name, status: 'success', pole_id: poleData.pole_id })
      } catch (err) {
        results.push({ file: file.name, status: 'error', error: String(err) })
      }
    }

    return NextResponse.json({ results })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
