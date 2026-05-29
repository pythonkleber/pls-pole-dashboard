import { XMLParser } from 'fast-xml-parser'

export interface PoleData {
  pole_id: string
  project: string
  title: string
  user_name: string
  date: string
  pole_length_ft: number
  tip_diameter_in: number
  taper_in_per_ft: number
  line_angle_deg: number | null
  pole_type: 'deadend' | 'tangent' | null
  shape: string
  
  // Expanded fields
  base_diameter_in: number
  default_drag_coef: number
  tube_count: number
  
  tube1_length_ft: number
  tube1_thickness_in: number
  tube1_weight_lbs: number
  tube1_lap_length_ft: number
  tube1_yield_stress_ksi: number
  tube1_center_of_gravity_ft: number
  tube1_top_diameter_in: number
  tube1_bot_diameter_in: number
  
  tube2_length_ft: number
  tube2_thickness_in: number
  tube2_weight_lbs: number
  tube2_lap_length_ft: number
  tube2_yield_stress_ksi: number
  tube2_center_of_gravity_ft: number
  tube2_top_diameter_in: number
  tube2_bot_diameter_in: number
  
  base_plate_diameter_in: number
  base_plate_thickness_in: number
  bolt_count: number
  bolt_diameter_in: number
  plate_weight_lbs: number
  bolt_pattern_diam_in: number
  steel_yield_stress_ksi: number
  hole_diam_in: number
  
  // W/T ratio fields
  tube1_max_wt: number
  tube1_max_wt_location_ft: number
  tube1_max_wt_outer_diam_in: number
  tube1_max_wt_moment_cap_ftk: number
  tube2_max_wt: number
  tube2_max_wt_location_ft: number
  tube2_max_wt_outer_diam_in: number
  tube2_max_wt_moment_cap_ftk: number

  tube1_1_5x_lap_ft: number
  tube1_actual_overlap_ft: number
  tube2_1_5x_lap_ft: number
  tube2_actual_overlap_ft: number

  tube1_calculated_taper: number
  tube2_calculated_taper: number
  max_calculated_taper: number

  max_pole_usage: number
  max_base_plate_usage: number
  governing_load_case: string
  design_status: string
  load_cases: Array<{ case_number: number; description: string }>
  load_case_parameters: Array<{
    load_case_number: number
    load_case_description: string
    dead_load_factor: number
    wind_area_factor: number
    sf_for_steel_poles: number
    trans_wind_pressure: number
    longit_wind_pressure: number
    ice_thick: number
    ice_density: number
    temperature: number
    pole_deflection_check: string
    has_joint_displacement: number
    joint_displacement_detail: string
  }>
  segment_stresses: Array<{
    load_case_number: number
    load_case_description: string
    segment_number: number
    joint_label: string
    joint_position: string
    rel_dist_ft: number
    trans_mom_ftk: number
    long_mom_ftk: number
    tors_mom_ftk: number
    axial_force_kips: number
    tran_shear_kips: number
    long_shear_kips: number
    p_a_ksi: number
    m_s_ksi: number
    v_q_ksi: number
    t_r_ksi: number
    res_ksi: number
    max_usage: number
  }>
  usages: Array<{ load_case_description: string; maximum_usage: number; pole_usage: number }>
}

export function parsePoleXML(xmlContent: string, fileName: string): PoleData {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    allowBooleanAttributes: true,
  })

  const parsed = parser.parse(xmlContent)
  const root = parsed.root

  // Creator metadata
  const creator = root.creator || {}
  const pole_id = creator['@_project'] || fileName.replace('.xml', '').replace('.XML', '')
  const project = creator['@_project'] || ''
  const title = creator['@_title'] || ''
  const user_name = creator['@_username'] || ''
  const date = creator['@_date'] || ''

  // Helper to get table rows as array
  const getRows = (tagName: string) => {
    const tables = Array.isArray(root.table) ? root.table : [root.table]
    const table = tables.find((t: any) => t['@_tagname'] === tagName)
    if (!table) return []
    const rows = table[tagName]
    if (!rows) return []
    return Array.isArray(rows) ? rows : [rows]
  }

  // Helper to extract value (handles #text for nodes with attributes)
  const val = (v: any) => {
    if (v === null || v === undefined) return ''
    if (typeof v === 'object') return v['#text'] || ''
    return String(v)
  }

  // Pole geometry
  const poleProps = getRows('steel_pole_properties')[0] || {}
  const pole_property_label = val(poleProps.steel_pole_property_label) || ''
  const pole_length_ft = parseFloat(val(poleProps.length)) || 0
  const tip_diameter_in = parseFloat(val(poleProps.tip_diameter)) || 0
  
  // FIX 1: Read taper directly from spProps
  const taper_in_per_ft = parseFloat(val(poleProps.taper)) || 0
  
  // FIX 2: Extract line_angle_deg from filename/label
  const angleMatch = pole_property_label.match(/(\d+)DEG/i)
  const line_angle_deg = angleMatch ? parseInt(angleMatch[1]) : (parseFloat(val(poleProps.line_angle)) || 0)

  const shape = val(poleProps.shape) || ''
  const base_diameter_in = parseFloat(val(poleProps.base_diameter)) || 0
  const default_drag_coef = parseFloat(val(poleProps.drag_coef)) || 1.0
  const tube_count = parseInt(val(poleProps.number_of_tubes)) || 0

  // Tube properties
  const tubes = getRows('steel_tubes_properties')
  const tube1 = tubes.find((t: any) => parseInt(val(t.tube_no)) === 1) || {}
  const tube2 = tubes.find((t: any) => parseInt(val(t.tube_no)) === 2) || {}

  const tube1_length_ft = parseFloat(val(tube1.length)) || 0
  const tube1_thickness_in = parseFloat(val(tube1.thickness)) || 0
  const tube1_weight_lbs = parseFloat(val(tube1.tube_weight)) || 0
  const tube1_lap_length_ft = parseFloat(val(tube1.lap_length)) || 0
  const tube1_yield_stress_ksi = parseFloat(val(tube1.yield_stress)) || 65
  const tube1_center_of_gravity_ft = parseFloat(val(tube1.center_of_gravity)) || 0
  const tube1_top_diameter_in = parseFloat(val(tube1.tube_top_diameter)) || 0
  const tube1_bot_diameter_in = parseFloat(val(tube1.tube_bot_diameter)) || 0

  const tube2_length_ft = parseFloat(val(tube2.length)) || 0
  const tube2_thickness_in = parseFloat(val(tube2.thickness)) || 0
  const tube2_weight_lbs = parseFloat(val(tube2.tube_weight)) || 0
  const tube2_lap_length_ft = parseFloat(val(tube2.lap_length)) || 0
  const tube2_yield_stress_ksi = parseFloat(val(tube2.yield_stress)) || 65
  const tube2_center_of_gravity_ft = parseFloat(val(tube2.center_of_gravity)) || 0
  const tube2_top_diameter_in = parseFloat(val(tube2.tube_top_diameter)) || 0
  const tube2_bot_diameter_in = parseFloat(val(tube2.tube_bot_diameter)) || 0

  const tube1_1_5x_lap_ft = parseFloat(val(tube1._1_5x_diam_lap_length)) || 0
  const tube1_actual_overlap_ft = parseFloat(val(tube1.actual_overlap)) || 0
  const tube2_1_5x_lap_ft = parseFloat(val(tube2._1_5x_diam_lap_length)) || 0  
  const tube2_actual_overlap_ft = parseFloat(val(tube2.actual_overlap)) || 0

  const tube1_calculated_taper = parseFloat(val(tube1.calculated_taper)) || 0
  const tube2_calculated_taper = parseFloat(val(tube2.calculated_taper)) || 0
  const max_calculated_taper = Math.max(tube1_calculated_taper, tube2_calculated_taper)

  // Base plate
  const basePlate = getRows('base_plate_properties')[0] || {}
  const base_plate_diameter_in = parseFloat(val(basePlate.plate_diam)) || 0
  const base_plate_thickness_in = parseFloat(val(basePlate.plate_thick)) || 0
  const bolt_count = parseInt(val(basePlate.num_of_bolts)) || 0
  const bolt_diameter_in = parseFloat(val(basePlate.bolt_diam)) || 0
  const plate_weight_lbs = parseFloat(val(basePlate.plate_weight)) || 0
  const bolt_pattern_diam_in = parseFloat(val(basePlate.bolt_pattern_diam)) || 0
  const steel_yield_stress_ksi = parseFloat(val(basePlate.steel_yield_stress)) || 0
  const hole_diam_in = parseFloat(val(basePlate.hole_diam)) || 0

  // W/T ratio - parse pole_steel_properties table
  const wtRows = getRows('pole_steel_properties')
  
  // Tube 1 covers the top portion
  const tube1CutoffFt = tube1_length_ft - (parseFloat(val(tube1.lap_length)) || 5.5)
  
  const tube1WtRows = wtRows.filter((r: any) => parseFloat(val(r.rel_dist)) <= tube1CutoffFt)
  const tube2WtRows = wtRows.filter((r: any) => parseFloat(val(r.rel_dist)) > tube1CutoffFt)

  const findMaxWt = (rows: any[]) => rows.reduce((max: any, r: any) => {
    const wt = parseFloat(val(r.w_t_max)) || 0
    return wt > (parseFloat(val(max?.w_t_max)) || 0) ? r : max
  }, rows[0])

  const tube1MaxWtRow = findMaxWt(tube1WtRows) || {}
  const tube2MaxWtRow = findMaxWt(tube2WtRows) || {}

  const tube1_max_wt = parseFloat(val(tube1MaxWtRow.w_t_max)) || 0
  const tube1_max_wt_location_ft = parseFloat(val(tube1MaxWtRow.rel_dist)) || 0
  const tube1_max_wt_outer_diam_in = parseFloat(val(tube1MaxWtRow.outer_diam)) || 0
  const tube1_max_wt_moment_cap_ftk = parseFloat(val(tube1MaxWtRow.t_moment_capacity)) || 0

  const tube2_max_wt = parseFloat(val(tube2MaxWtRow.w_t_max)) || 0
  const tube2_max_wt_location_ft = parseFloat(val(tube2MaxWtRow.rel_dist)) || 0
  const tube2_max_wt_outer_diam_in = parseFloat(val(tube2MaxWtRow.outer_diam)) || 0
  const tube2_max_wt_moment_cap_ftk = parseFloat(val(tube2MaxWtRow.t_moment_capacity)) || 0

  // Load cases
  const loadCaseRows = getRows('vector_load_cases')
  const load_cases = loadCaseRows.map((lc: any, index: number) => ({
    case_number: index + 1,
    description: val(lc.load_case_description) || '',
  }))

  // Load case parameters
  const load_case_parameters = loadCaseRows.map((row: any, index: number) => ({
    load_case_number: index + 1,
    load_case_description: val(row.load_case_description) || '',
    dead_load_factor: parseFloat(val(row.dead_load_factor)) || 0,
    wind_area_factor: parseFloat(val(row.wind_area_factor)) || 0,
    sf_for_steel_poles: parseFloat(val(row.sf_for_steel_poles_tubular_arms_and_towers)) || 0,
    trans_wind_pressure: parseFloat(val(row.trans_wind_pressure)) || 0,
    longit_wind_pressure: parseFloat(val(row.longit_wind_pressure)) || 0,
    ice_thick: parseFloat(val(row.ice_thick)) || 0,
    ice_density: parseFloat(val(row.ice_density)) || 0,
    temperature: parseFloat(val(row.temperature)) || 0,
    pole_deflection_check: val(row.pole_deflection_check) || '',
    has_joint_displacement: val(row.joint_displ) && val(row.joint_displ).trim() !== '' ? 1 : 0,
    joint_displacement_detail: val(row.joint_displ) || '',
  }))

  // Segment stresses - handle multiple detailed_steel_pole_usages tables
  const tables = Array.isArray(root.table) ? root.table : [root.table]
  const stressTables = tables.filter((t: any) => t['@_tagname'] === 'detailed_steel_pole_usages')
  
  const segment_stresses: any[] = []
  stressTables.forEach((table: any, i: number) => {
    const rows = table.detailed_steel_pole_usages
    if (!rows) return
    const rowList = Array.isArray(rows) ? rows : [rows]
    const lcDesc = load_cases[i]?.description || `Case ${i + 1}`
    
    rowList.forEach((row: any, rowIndex: number) => {
      const segment_number = parseInt(val(row.rownum)) + 1 || (rowIndex + 1)
      
      // Log first row of first table to see structure
      if (i === 0 && rowIndex === 0) {
        console.log(`[parser] row structure:`, JSON.stringify(row))
      }

      segment_stresses.push({
        load_case_number: i + 1,
        load_case_description: lcDesc,
        segment_number,
        joint_label: val(row.joint_label),
        joint_position: val(row.joint_position),
        rel_dist_ft: parseFloat(val(row.rel_dist)) || 0,
        trans_mom_ftk: parseFloat(val(row.trans_mom_local_mx)) || 0,
        long_mom_ftk: parseFloat(val(row.long_mom_local_my)) || 0,
        tors_mom_ftk: parseFloat(val(row.tors_mom)) || 0,
        axial_force_kips: parseFloat(val(row.axial_force)) || 0,
        tran_shear_kips: parseFloat(val(row.tran_shear)) || 0,
        long_shear_kips: parseFloat(val(row.long_shear)) || 0,
        p_a_ksi: parseFloat(val(row.p_a)) || 0,
        m_s_ksi: parseFloat(val(row.m_s)) || 0,
        v_q_ksi: parseFloat(val(row.v_q)) || 0,
        t_r_ksi: parseFloat(val(row.t_r)) || 0,
        res_ksi: parseFloat(val(row.res)) || 0,
        max_usage: parseFloat(val(row.max_usage)) || 0,
      })
    })
  })

  // Usages per load case
  const maxUsageRows = getRows('summary_of_maximum_usages_by_load_case')
  const poleUsageRows = getRows('summary_of_steel_pole_usages_by_load_case')

  const usages = maxUsageRows.map((row: any, index: number) => ({
    load_case_description: load_cases[index]?.description || `Case ${index + 1}`,
    maximum_usage: parseFloat(val(row.maximum_usage)) || 0,
    pole_usage: parseFloat(val(poleUsageRows[index]?.maximum_usage)) || 0,
  }))

  // Governing load case and max usage
  const maxUsage = usages.reduce((max: any, u: any) =>
    u.maximum_usage > (max?.maximum_usage || 0) ? u : max, usages[0])

  const max_pole_usage = usages.length > 0 ? Math.max(...usages.map((u: any) => u.pole_usage)) : 0
  const max_base_plate_usage = usages.length > 0 ? Math.max(...usages.map((u: any) => u.maximum_usage - u.pole_usage)) : 0
  const governing_load_case = maxUsage?.load_case_description || ''

  // Design status
  let design_status = 'nominal'
  if (max_pole_usage >= 95) design_status = 'constrained'
  else if (max_pole_usage >= 90) design_status = 'near-limit'
  else if (max_pole_usage < 80) design_status = 'optimizable'

  const result: PoleData = {
    pole_id, project, title, user_name, date,
    pole_length_ft, tip_diameter_in, taper_in_per_ft, line_angle_deg, 
    pole_type: null,
    shape,
    base_diameter_in, default_drag_coef, tube_count,
    tube1_length_ft, tube1_thickness_in, tube1_weight_lbs, tube1_lap_length_ft, tube1_yield_stress_ksi, tube1_center_of_gravity_ft, tube1_top_diameter_in, tube1_bot_diameter_in,
    tube2_length_ft, tube2_thickness_in, tube2_weight_lbs, tube2_lap_length_ft, tube2_yield_stress_ksi, tube2_center_of_gravity_ft, tube2_top_diameter_in, tube2_bot_diameter_in,
    tube1_1_5x_lap_ft, tube1_actual_overlap_ft, tube2_1_5x_lap_ft, tube2_actual_overlap_ft,
    tube1_calculated_taper, tube2_calculated_taper, max_calculated_taper,
    base_plate_diameter_in, base_plate_thickness_in, bolt_count, bolt_diameter_in, plate_weight_lbs, bolt_pattern_diam_in, steel_yield_stress_ksi, hole_diam_in,
    tube1_max_wt, tube1_max_wt_location_ft, tube1_max_wt_outer_diam_in, tube1_max_wt_moment_cap_ftk,
    tube2_max_wt, tube2_max_wt_location_ft, tube2_max_wt_outer_diam_in, tube2_max_wt_moment_cap_ftk,
    max_pole_usage, max_base_plate_usage,
    governing_load_case, design_status,
    load_cases, load_case_parameters, segment_stresses, usages,
  }

  // FIX 3: Verification logs
  console.log(`[parser] loadCaseParameters: ${result.load_case_parameters?.length}`)
  console.log(`[parser] segmentStresses: ${result.segment_stresses?.length}`)
  
  return result
}
