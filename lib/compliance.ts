export interface ComplianceResult {
  id: string
  category: string
  label: string
  status: 'PASS' | 'WARN' | 'FAIL'
  detail: string
}

export function computeSSPPlantCompliance(pole: any): ComplianceResult[] {
  const checks: ComplianceResult[] = []

  // Helper for values that might be null/missing
  const val = (v: any) => v || 0

  const t1 = val(pole.tube1_thickness_in)
  const t2 = val(pole.tube2_thickness_in)
  const tubeCount = val(pole.tube_count)

  // --- SHAFT GEOMETRY ---
  
  // Check 1: Min thickness
  const minThick = 0.1875
  checks.push({
    id: 'min_thick',
    category: 'SHAFT',
    label: 'Minimum thickness',
    status: (t1 >= minThick && (tubeCount < 2 || t2 >= minThick)) ? 'PASS' : 'FAIL',
    detail: `Min 3/16 in required. Tube 1: ${t1} in${tubeCount >= 2 ? `, Tube 2: ${t2} in` : ''}`
  })

  const getMaxLength = (t: number) => t <= 0.5 ? 53 : t <= 0.75 ? 40 : t <= 0.875 ? 17 : 12

  // Check 2: Tube 1 length vs thickness
  const maxL1 = getMaxLength(t1)
  const len1 = val(pole.tube1_length_ft)
  checks.push({
    id: 'len_t1',
    category: 'SHAFT',
    label: 'Tube 1 length vs thickness',
    status: len1 > maxL1 ? 'FAIL' : (len1 === maxL1 || len1 > maxL1 * 0.95) ? 'WARN' : 'PASS',
    detail: `Tube 1: ${len1} ft at T=${t1} in. Max allowed: ${maxL1} ft`
  })

  // Check 3: Tube 2 length
  if (tubeCount >= 2) {
    const maxL2 = getMaxLength(t2)
    const len2 = val(pole.tube2_length_ft)
    checks.push({
      id: 'len_t2',
      category: 'SHAFT',
      label: 'Tube 2 length vs thickness',
      status: len2 > maxL2 ? 'FAIL' : (len2 === maxL2 || len2 > maxL2 * 0.95) ? 'WARN' : 'PASS',
      detail: `Tube 2: ${len2} ft at T=${t2} in. Max allowed: ${maxL2} ft`
    })
  }

  const getMinDiam = (t: number) => t <= 0.3125 ? 9 : t <= 0.375 ? 11.5 : t <= 0.4375 ? 16 : t <= 0.5 ? 20 : 24

  // Check 4: Min diameter vs thickness (Tube 1)
  const minD1 = getMinDiam(t1)
  const diam1 = val(pole.tube1_top_diameter_in)
  checks.push({
    id: 'diam_t1',
    category: 'SHAFT',
    label: 'Tube 1 min diameter',
    status: diam1 < minD1 ? 'FAIL' : 'PASS',
    detail: `Tube 1 top diam: ${diam1} in at T=${t1} in. Min required: ${minD1} in`
  })

  // Check 5: Tube 2 min diam
  if (tubeCount >= 2) {
    const minD2 = getMinDiam(t2)
    const diam2 = val(pole.tube2_top_diameter_in)
    checks.push({
      id: 'diam_t2',
      category: 'SHAFT',
      label: 'Tube 2 min diameter',
      status: diam2 < minD2 ? 'FAIL' : 'PASS',
      detail: `Tube 2 top diam: ${diam2} in at T=${t2} in. Min required: ${minD2} in`
    })
  }

  // --- W/T RATIO ---
  checks.push({
    id: 'wt_t1',
    category: 'W/T RATIO',
    label: 'Tube 1 max W/T',
    status: pole.tube1_max_wt > 35 ? 'FAIL' : pole.tube1_max_wt > 30 ? 'WARN' : 'PASS',
    detail: `Tube 1 max W/T: ${pole.tube1_max_wt}. Limit: 35`
  })

  if (tubeCount >= 2 && pole.tube2_max_wt > 0) {
    checks.push({
      id: 'wt_t2',
      category: 'W/T RATIO',
      label: 'Tube 2 max W/T',
      status: pole.tube2_max_wt > 35 ? 'FAIL' : pole.tube2_max_wt > 30 ? 'WARN' : 'PASS',
      detail: `Tube 2 max W/T: ${pole.tube2_max_wt}. Limit: 35`
    })
  }

  // --- USAGE LIMITS ---
  const usage = val(pole.max_pole_usage)
  checks.push({
    id: 'usage_shaft',
    category: 'USAGE',
    label: 'Max shaft usage',
    status: usage > 99.5 ? 'FAIL' : usage > 95 ? 'WARN' : 'PASS',
    detail: `Max pole usage: ${usage}% (limit 99.5%)`
  })

  // Check 9: Max base plate usage
  const bpUsage = val(pole.max_base_plate_usage)
  checks.push({
    id: 'usage_bp',
    category: 'USAGE',
    label: 'Max base plate usage',
    status: bpUsage > 99.5 ? 'FAIL' : bpUsage > 95 ? 'WARN' : 'PASS',
    detail: `Base plate usage: ${bpUsage}% (limit 99.5%)`
  })

  // Use max_calculated_taper from tubes table, not pole-level taper
  const taper = val(pole.max_calculated_taper) || val(pole.taper_in_per_ft)
  
  // Min taper for slip-jointed poles: 0.15 in/ft
  // Max taper (all poles except switch): 0.50 in/ft
  const MIN_TAPER = 0.15
  const MAX_TAPER = 0.50

  let status: 'PASS' | 'WARN' | 'FAIL' = 'PASS'
  let detail = `Max calculated taper across tubes: ${taper.toFixed(4)} in/ft (range: ${MIN_TAPER}–${MAX_TAPER} in/ft)`

  if (taper < MIN_TAPER || taper > MAX_TAPER) {
    status = 'FAIL'
  } else if (taper > MAX_TAPER * 0.90 || taper < MIN_TAPER * 1.10) {
    status = 'WARN'
    detail += ` — approaching limit`
  }

  checks.push({
    id: 'taper_range',
    category: 'TAPER',
    label: 'Taper range (per tube calculated_taper)',
    status,
    detail
  })

  // --- ANCHOR BOLTS & HOLES ---
  
  // LargestBotDiameter = MAX of all tube bottom diameters (per Excel workbook)
  const d_AF = Math.max(
    val(pole.tube1_bot_diameter_in),
    val(pole.tube2_bot_diameter_in)
  )
  
  const calcHoleDiam = (d: number): number => {
    if (d >= 72) return Math.floor(0.65 * d * 2) / 2
    if (d >= 42) return Math.floor(0.70 * d * 2) / 2
    if (d >= 33) return Math.floor((d - 10) * 2) / 2
    if (d >= 18) return Math.floor((d - 8) * 2) / 2
    return Math.floor((d - 6) * 2) / 2
  }

  const expectedHole = calcHoleDiam(d_AF)
  const actualHole = val(pole.hole_diam_in)

  let holeStatus: 'PASS' | 'WARN' | 'FAIL' = 'PASS'
  let holeDetail = `Largest tube bot diam (d_AF): ${d_AF.toFixed(2)} in → Expected hole: ${expectedHole.toFixed(1)} in, Actual hole: ${actualHole.toFixed(1)} in`

  if (actualHole < expectedHole - 0.5) {
    holeStatus = 'FAIL'
    holeDetail += ' — hole undersized'
  } else if (actualHole < expectedHole) {
    holeStatus = 'WARN'  
    holeDetail += ' — hole slightly undersized'
  }

  checks.push({
    id: 'hole_diam',
    category: 'BOLTS',
    label: 'Base plate hole diameter',
    status: holeStatus,
    detail: holeDetail
  })

  // Bolt circle diameter check
  const W_BOLT_NUT = 4.063
  const t_pole = tubeCount >= 2 ? t2 : t1
  const d_pole_AP = d_AF / Math.cos(Math.PI / 12)
  const rawDBC = d_pole_AP + (2 * t_pole) + W_BOLT_NUT + 1
  const calcDBC = Math.ceil(rawDBC * 2) / 2
  const actualDBC = val(pole.bolt_pattern_diam_in)

  checks.push({
    id: 'bolt_circle',
    category: 'BOLTS',
    label: 'Bolt circle diameter',
    status: (actualDBC < calcDBC - 1.0) ? 'FAIL' : (actualDBC < calcDBC) ? 'WARN' : (Math.abs(actualDBC - calcDBC) <= 0.5) ? 'PASS' : 'PASS',
    detail: `Calc bolt circle: ${calcDBC.toFixed(1)} in, Designed: ${actualDBC.toFixed(1)} in`
  })

  // --- MATERIAL GRADE ---
  const getExpectedFy = (t: number) => t <= 1.25 ? 65 : t <= 4 ? 50 : 42
  
  const expFy1 = getExpectedFy(t1)
  const fy1 = val(pole.tube1_yield_stress_ksi)
  checks.push({
    id: 'fy_t1',
    category: 'MATERIAL',
    label: 'Tube 1 grade vs thickness',
    status: fy1 !== expFy1 ? 'WARN' : 'PASS',
    detail: `Tube 1: T=${t1} in, Fy=${fy1} ksi. Expected: ${expFy1} ksi`
  })

  if (tubeCount >= 2) {
    const expFy2 = getExpectedFy(t2)
    const fy2 = val(pole.tube2_yield_stress_ksi)
    checks.push({
      id: 'fy_t2',
      category: 'MATERIAL',
      label: 'Tube 2 grade vs thickness',
      status: fy2 !== expFy2 ? 'WARN' : 'PASS',
      detail: `Tube 2: T=${t2} in, Fy=${fy2} ksi. Expected: ${expFy2} ksi`
    })
  }

  // --- FA MINIMUM ---
  checks.push({
    id: 'fa_min',
    category: 'MATERIAL',
    label: 'Minimum Fa',
    status: (fy1 < 60 || (tubeCount >= 2 && val(pole.tube2_yield_stress_ksi) < 60)) ? 'FAIL' : 'PASS',
    detail: `Fa min 60 ksi required. T1: ${fy1} ksi${tubeCount >= 2 ? `, T2: ${pole.tube2_yield_stress_ksi} ksi` : ''}`
  })

  // --- LAP LENGTH ---
  const checkLap = (no: number, lap15x: number, actual: number) => {
    if (lap15x <= 0) return
    const required = Math.ceil(lap15x * 1.1 * 4) / 4
    checks.push({
      id: `lap_t${no}`,
      category: 'LAP LENGTH',
      label: `Tube ${no} lap length`,
      status: actual < required ? 'FAIL' : actual < required * 1.05 ? 'WARN' : 'PASS',
      detail: `Tube ${no} lap: required ${required.toFixed(2)} ft (1.1 × 1.5×ID = 1.1 × ${lap15x.toFixed(3)} ft, rounded to 0.25 ft). Actual overlap: ${actual.toFixed(2)} ft`
    })
  }

  checkLap(1, val(pole.tube1_1_5x_lap_ft), val(pole.tube1_actual_overlap_ft))
  checkLap(2, val(pole.tube2_1_5x_lap_ft), val(pole.tube2_actual_overlap_ft))

  return checks
}
