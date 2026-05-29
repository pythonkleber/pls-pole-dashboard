'use client'
import { useState, useEffect, useCallback } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from 'recharts'
import { computeSSPPlantCompliance, type ComplianceResult } from '@/lib/compliance'

interface Pole {
  pole_id: string
  project: string
  title: string
  pole_length_ft: number
  max_pole_usage: number
  max_base_plate_usage: number
  governing_load_case: string
  design_status: string
  tube1_thickness_in: number
  tube2_thickness_in: number
  base_plate_thickness_in: number
  bolt_count: number
  date: string
  shape: string
  tip_diameter_in: number
  taper_in_per_ft: number
  tube1_length_ft: number
  tube1_weight_lbs: number
  tube2_length_ft: number
  tube2_weight_lbs: number
  base_plate_diameter_in: number
  bolt_diameter_in: number
  
  // Expanded fields
  base_diameter_in: number
  default_drag_coef: number
  tube_count: number
  tube1_lap_length_ft: number
  tube1_yield_stress_ksi: number
  tube1_center_of_gravity_ft: number
  tube1_top_diameter_in: number
  tube1_bot_diameter_in: number
  tube2_lap_length_ft: number
  tube2_yield_stress_ksi: number
  tube2_center_of_gravity_ft: number
  tube2_top_diameter_in: number
  tube2_bot_diameter_in: number
  plate_weight_lbs: number
  bolt_pattern_diam_in: number
  steel_yield_stress_ksi: number
  hole_diam_in: number
  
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
  pole_type?: 'deadend' | 'tangent' | null
  line_angle_deg?: number | null
}

interface Usage {
  load_case_description: string
  maximum_usage: number
  pole_usage: number
}

function statusColor(status: string) {
  if (status === 'constrained') return '#E24B4A'
  if (status === 'near-limit') return '#EF9F27'
  if (status === 'nominal') return '#378ADD'
  if (status === 'optimizable') return '#1D9E75'
  return '#378ADD'
}

function usageColor(usage: number) {
  if (usage >= 95) return '#E24B4A'      // red
  if (usage >= 90) return '#EF9F27'      // amber  
  if (usage >= 80) return '#378ADD'      // blue
  return '#1D9E75'                        // green
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    constrained:  'bg-red-100 text-red-700 border-red-200',
    'near-limit': 'bg-amber-100 text-amber-700 border-amber-200',
    nominal:      'bg-blue-100 text-blue-700 border-blue-200',
    optimizable:  'bg-green-100 text-green-700 border-green-200',
  }
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${colors[status] || colors.nominal}`}>
      {status}
    </span>
  )
}


function BasePlateDiagram({ pole }: { pole: Pole }) {
  const [bpTooltip, setBpTooltip] = useState<{
    label: string
    value: string
    x: number
    y: number
  } | null>(null)

  const centerX = 370
  const centerY = 270
  const plate_diam_in = pole.base_plate_diameter_in || 69.5
  const bolt_pattern_diam_in = pole.bolt_pattern_diam_in || 63.5
  const bolt_count = pole.bolt_count || 24
  
  const scale = 220 / (plate_diam_in / 2)
  const boltRadius = (bolt_pattern_diam_in / 2) * scale
  const plateRadius = (plate_diam_in / 2) * scale

  // Shaft details (12-sided polygon)
  const numSides = 12
  const flatToFlatDiam = pole.tube2_bot_diameter_in > 0 
    ? pole.tube2_bot_diameter_in 
    : pole.tube1_bot_diameter_in
  const inscribedRadius = (flatToFlatDiam / 2) * scale
  const circumRadius = inscribedRadius / Math.cos(Math.PI / numSides)
  const holeRadius = (pole.hole_diam_in / 2) * scale

  const shaftPoints = Array.from({ length: numSides }, (_, i) => {
    const angle = (2 * Math.PI * i) / numSides + Math.PI / 12
    const px = centerX + circumRadius * Math.cos(angle)
    const py = centerY + circumRadius * Math.sin(angle)
    return `${px.toFixed(2)},${py.toFixed(2)}`
  }).join(' ')

  return (
    <div className="border-b border-gray-300 overflow-hidden relative">
      <div className="bg-gray-800 text-white px-4 py-2">
        <p className="text-xs font-mono font-semibold tracking-wider">BASE PLATE LAYOUT</p>
      </div>
      <div className="bg-black p-4 flex justify-center relative">
        <svg width="650" height="520" viewBox="0 0 650 520" className="max-w-full h-auto">
          <rect width="650" height="520" fill="black" />
          
          {/* Grid lines every 10 inches */}
          {Array.from({ length: 14 }).map((_, i) => {
            const pos = i * 50
            return (
              <g key={i}>
                 <line x1={pos} y1="0" x2={pos} y2="520" stroke="#333" strokeWidth="1" />
                 <line x1="0" y1={pos} x2="650" y2={pos} stroke="#333" strokeWidth="1" />
              </g>
            )
          })}

          <text x="325" y="30" fill="white" fontSize="11" textAnchor="middle" fontFamily="monospace">
            Base Plate for "{pole.pole_id}"
          </text>

          {/* legend (repositioned to the left) */}
          <g fontFamily="monospace" fontSize="10">
            <g transform="translate(0, 60)">
              <rect x="10" y="-7" width="8" height="8" fill="#FF00FF" />
              <text x="22" y="0" fill="#FF00FF">Pole shape: 12</text>
            </g>
            <g transform="translate(0, 75)">
              <rect x="10" y="-7" width="8" height="8" fill="#0088FF" />
              <text x="22" y="0" fill="#0088FF">Shaft (flat-to-flat): {flatToFlatDiam.toFixed(2)}"</text>
            </g>
            <g transform="translate(0, 90)">
              <rect x="10" y="-7" width="8" height="8" fill="#00FF00" />
              <text x="22" y="0" fill="#00FF00">Bolt shaft: 2.25" dia (ASTM A615 Gr.75)</text>
            </g>
            <g transform="translate(0, 105)">
              <rect x="10" y="-7" width="8" height="8" fill="#FFC800" />
              <text x="22" y="0" fill="#FFC800">Hex nut: 3.500" across flats (A194 2H)</text>
            </g>
            <g transform="translate(0, 120)">
              <rect x="10" y="-7" width="8" height="8" fill="#FFFFFF" />
              <text x="22" y="0" fill="#FFFFFF">Hole diam: {pole.hole_diam_in?.toFixed(2)}"</text>
            </g>
          </g>

          {/* Outer plate circle (magenta) */}
          <g
            onMouseMove={(e) => {
              const rect = e.currentTarget.closest('svg')!.getBoundingClientRect()
              setBpTooltip({
                label: 'Base Plate Outer Diameter',
                value: `${pole.base_plate_diameter_in?.toFixed(3)} in`,
                x: e.clientX - rect.left + 12,
                y: e.clientY - rect.top - 28,
              })
            }}
            onMouseLeave={() => setBpTooltip(null)}
            style={{ cursor: 'crosshair' }}
          >
            <circle cx={centerX} cy={centerY} r={plateRadius} fill="none" stroke="transparent" strokeWidth="16" />
            <circle cx={centerX} cy={centerY} r={plateRadius} stroke="#FF00FF" strokeWidth="2" fill="none" />
          </g>
          
          {/* Bolt connection circle (blue thin - hover target only) */}
          <g
            onMouseMove={(e) => {
              const rect = e.currentTarget.closest('svg')!.getBoundingClientRect()
              setBpTooltip({
                label: 'Anchor Bolt Circle',
                value: `${pole.bolt_pattern_diam_in?.toFixed(3)} in diameter · ${bolt_count} bolts`,
                x: e.clientX - rect.left + 12,
                y: e.clientY - rect.top - 28,
              })
            }}
            onMouseLeave={() => setBpTooltip(null)}
            style={{ cursor: 'crosshair' }}
          >
            <circle cx={centerX} cy={centerY} r={boltRadius} fill="none" stroke="transparent" strokeWidth="16" />
            <circle cx={centerX} cy={centerY} r={boltRadius} stroke="#0088FF" strokeWidth="1" strokeOpacity="0.3" fill="none" />
          </g>

          {/* Shaft Cross-Section (12-sided polygon) */}
          <g
            onMouseMove={(e) => {
              const rect = e.currentTarget.closest('svg')!.getBoundingClientRect()
              setBpTooltip({
                label: 'Shaft Cross-Section (flat-to-flat)',
                value: `${flatToFlatDiam.toFixed(3)} in · 12-sided polygon`,
                x: e.clientX - rect.left + 12,
                y: e.clientY - rect.top - 28,
              })
            }}
            onMouseLeave={() => setBpTooltip(null)}
            style={{ cursor: 'crosshair' }}
          >
             <polygon
              points={shaftPoints}
              fill="transparent"
              stroke="transparent"
              strokeWidth="12"
            />
            <polygon
              points={shaftPoints}
              fill="rgba(0, 136, 255, 0.08)"
              stroke="#0088FF"
              strokeWidth="2"
            />
          </g>

          {/* Hole circle (white dashed) */}
          <g
            onMouseMove={(e) => {
              const rect = e.currentTarget.closest('svg')!.getBoundingClientRect()
              setBpTooltip({
                label: 'Base Plate Hole Diameter',
                value: `${pole.hole_diam_in?.toFixed(3)} in`,
                x: e.clientX - rect.left + 12,
                y: e.clientY - rect.top - 28,
              })
            }}
            onMouseLeave={() => setBpTooltip(null)}
            style={{ cursor: 'crosshair' }}
          >
            <circle cx={centerX} cy={centerY} r={holeRadius} fill="none" stroke="transparent" strokeWidth="16" />
            <circle cx={centerX} cy={centerY} r={holeRadius} fill="rgba(255,255,255,0.05)" stroke="#FFFFFF" strokeWidth="1" strokeDasharray="5 3" />
          </g>

          {/* Enhanced Anchor Bolts (Scaled Nut Hexagon + Bolt Shaft) */}
          {Array.from({ length: bolt_count }).map((_, i) => {
             const BOLT_DIAM_IN = 2.25
             const NUT_ACROSS_FLATS_IN = 3.50
             
             const scaledBoltRadius = (BOLT_DIAM_IN / 2) * scale
             const nutInscribedRadius = (NUT_ACROSS_FLATS_IN / 2) * scale
             const nutCircumRadius = nutInscribedRadius / Math.cos(Math.PI / 6)

             const boltAngle = (2 * Math.PI * i) / bolt_count - Math.PI/2
             const boltX = centerX + boltRadius * Math.cos(boltAngle)
             const boltY = centerY + boltRadius * Math.sin(boltAngle)
             
             // Hex nut points
             const nutPoints = Array.from({ length: 6 }, (_, ni) => {
               const angle = (2 * Math.PI * ni) / 6 + Math.PI / 6
               const hx = boltX + nutCircumRadius * Math.cos(angle)
               const hy = boltY + nutCircumRadius * Math.sin(angle)
               return `${hx.toFixed(2)},${hy.toFixed(2)}`
             }).join(' ')

             const labelOffset = nutCircumRadius + 5
             const lx = centerX + (boltRadius + labelOffset) * Math.cos(boltAngle)
             const ly = centerY + (boltRadius + labelOffset) * Math.sin(boltAngle)
             
             return (
               <g
                 key={i}
                 onMouseMove={(e) => {
                   const rect = e.currentTarget.closest('svg')!.getBoundingClientRect()
                   setBpTooltip({
                     label: `Anchor Bolt #${i + 1}`,
                     value: `Bolt: ${BOLT_DIAM_IN}" dia (ASTM A615 Gr.75 #18J) · Nut: ${NUT_ACROSS_FLATS_IN}" across flats (ASME B18.2.2 2H)`,
                     x: e.clientX - rect.left + 12,
                     y: e.clientY - rect.top - 28,
                   })
                 }}
                 onMouseLeave={() => setBpTooltip(null)}
                 style={{ cursor: 'crosshair' }}
               >
                 {/* Nut Hexagon */}
                 <polygon
                    points={nutPoints}
                    fill="rgba(255, 200, 0, 0.15)"
                    stroke="#FFC800"
                    strokeWidth="1"
                 />
                 {/* Bolt Shaft Circle */}
                 <circle
                   cx={boltX} cy={boltY} r={scaledBoltRadius}
                   fill="#00FF00"
                   stroke="#00CC00"
                   strokeWidth="0.5"
                 />
                 {/* Label outside nut */}
                 <text
                   x={lx} y={ly}
                   fill="#00FF00" fontSize="9" textAnchor="middle" dominantBaseline="middle" fontFamily="monospace"
                   pointerEvents="none"
                 >
                   {i + 1}
                 </text>
               </g>
             )
          })}

          {/* Axis labels */}
          <text x={centerX} y="510" fill="white" fontSize="10" textAnchor="middle" fontFamily="monospace">Transverse (Y) Axis (in)</text>
          <text x="15" y={centerY} fill="white" fontSize="10" textAnchor="middle" transform={`rotate(-90, 15, ${centerY})`} fontFamily="monospace">Longitudinal (X) Axis (in)</text>
        </svg>

        {bpTooltip && (
          <div style={{
            position: 'absolute',
            left: bpTooltip.x,
            top: bpTooltip.y,
            background: 'rgba(0,0,0,0.85)',
            color: '#ffffff',
            padding: '6px 10px',
            borderRadius: '4px',
            fontSize: '11px',
            fontFamily: 'monospace',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            border: '1px solid rgba(255,255,255,0.2)',
            zIndex: 50,
          }}>
            <div style={{ color: '#aaaaaa', fontSize: '10px', marginBottom: '2px' }}>{bpTooltip.label}</div>
            <div style={{ fontWeight: 'bold' }}>{bpTooltip.value}</div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [poles, setPoles] = useState<Pole[]>([])
  const [selected, setSelected] = useState<Pole | null>(null)
  const [usages, setUsages] = useState<Usage[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadMsg, setUploadMsg] = useState('')
  const [uploadQueue, setUploadQueue] = useState<File[]>([])
  const [currentUploadFile, setCurrentUploadFile] = useState<File | null>(null)
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [showPassChecks, setShowPassChecks] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisText, setAnalysisText] = useState('')
  const [analysisError, setAnalysisError] = useState('')
  const [analysisId, setAnalysisId] = useState<number | null>(null)
  const [ragCount, setRagCount] = useState<number>(0)
  const [ratingValue, setRatingValue] = useState<number | null>(null)
  const [feedbackText, setFeedbackText] = useState('')
  const [ratingSubmitting, setRatingSubmitting] = useState(false)
  const [ratingFeedback, setRatingFeedback] = useState('')

  // Reset analysis when pole selection changes
  useEffect(() => {
    setAnalysisText('')
    setAnalysisError('')
    setAnalyzing(false)
    setAnalysisId(null)
    setRagCount(0)
    setRatingValue(null)
    setRatingFeedback('')
  }, [selected?.pole_id])

  const runAnalysis = async () => {
    if (!selected) return
    setAnalyzing(true)
    setAnalysisText('')
    setAnalysisError('')

    try {
      const response = await fetch(
        `/api/analyze/${encodeURIComponent(selected.pole_id)}`
      )
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      
      const aId = response.headers.get('X-Analysis-ID')
      const rCount = response.headers.get('X-RAG-Count')
      if (aId) setAnalysisId(parseInt(aId))
      if (rCount) setRagCount(parseInt(rCount))

      const reader = response.body!.getReader()
      const decoder = new TextDecoder()
      
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value)
        setAnalysisText(prev => prev + chunk)
      }
    } catch (err) {
      setAnalysisError(`Analysis failed: ${err}. Make sure Ollama is running.`)
    } finally {
      setAnalyzing(false)
    }
  }

  const handleRate = async (rating: number) => {
    if (!analysisId) return
    setRatingSubmitting(true)
    try {
      const res = await fetch(`/api/analyses/${analysisId}/rate`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, feedbackText })
      })
      if (!res.ok) throw new Error('Failed to save rating')
      setRatingValue(rating)
      setRatingFeedback('✓ Feedback saved — this improves future analyses')
    } catch (err) {
      alert('Error saving feedback')
    } finally {
      setRatingSubmitting(false)
    }
  }

  const loadPoles = async () => {
    const res = await fetch('/api/poles')
    const data = await res.json()
    setPoles(data.poles || [])
  }

  useEffect(() => { loadPoles() }, [])

  const loadDetail = async (pole: Pole) => {
    setSelected(pole)
    const res = await fetch(`/api/poles/${encodeURIComponent(pole.pole_id)}`)
    const data = await res.json()
    setUsages(data.usages || [])
  }

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const fileArray = Array.from(files)
    setUploadQueue(fileArray)
    setCurrentUploadFile(fileArray[0])
    setShowUploadModal(true)
  }

  const processUploadQueue = async (metadata: { pole_type: string, line_angle_deg: number | null }) => {
    if (!currentUploadFile) return
    
    setUploading(true)
    const formData = new FormData()
    formData.append('files', currentUploadFile)
    formData.append('pole_type', metadata.pole_type)
    formData.append('line_angle_deg', metadata.line_angle_deg === null ? 'null' : metadata.line_angle_deg.toString())

    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData })
      const data = await res.json()
      const success = data.results?.filter((r: any) => r.status === 'success').length || 0
      setUploadMsg(`Uploaded ${currentUploadFile.name}`)
      loadPoles()
    } catch (err) {
      setUploadMsg(`Failed to upload ${currentUploadFile.name}`)
    } finally {
      setUploading(false)
      
      // Move to next file in queue
      const nextQueue = uploadQueue.slice(1)
      setUploadQueue(nextQueue)
      if (nextQueue.length > 0) {
        setCurrentUploadFile(nextQueue[0])
      } else {
        setCurrentUploadFile(null)
        setShowUploadModal(false)
      }
    }
  }

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    handleUpload(e.dataTransfer.files)
  }, [])

  return (
    <div className="min-h-screen bg-gray-50 font-sans">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-8 py-4">
        <div className="w-full flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">PLS-POLE Dashboard</h1>
            <p className="text-sm text-gray-500">Structural analysis · {poles.length} pole{poles.length !== 1 ? 's' : ''} loaded</p>
          </div>
          <div className="flex items-center gap-4">
            <a href="/db-viewer" className="text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors underline underline-offset-4">
              Database Viewer
            </a>
            <label className="cursor-pointer">
              <input type="file" accept=".xml" multiple className="hidden" onChange={e => handleUpload(e.target.files)} />
              <span className="bg-blue-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors">
                {uploading ? 'Uploading...' : 'Upload XML files'}
              </span>
            </label>
          </div>
        </div>
      </div>

      <div className="w-full px-4 py-6 flex gap-4">
        {/* Left — pole list */}
        <div className="flex-shrink-0 flex flex-col gap-4" style={{ width: '280px' }}>
          {/* Drop zone */}
          <div
            onDragOver={e => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${dragging ? 'border-blue-400 bg-blue-50' : 'border-gray-200 bg-white'}`}
          >
            <p className="text-sm text-gray-500">Drop PLS-POLE XML files here</p>
            <p className="text-xs text-gray-400 mt-1">or use the Upload button above</p>
            {uploadMsg && <p className="text-xs text-green-600 mt-2 font-medium">{uploadMsg}</p>}
          </div>

          {/* Pole cards */}
          {poles.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
              <p className="text-sm text-gray-400">No poles loaded yet.</p>
              <p className="text-xs text-gray-300 mt-1">Upload an XML file to get started.</p>
            </div>
          ) : (
            poles.map(pole => (
              <div
                key={pole.pole_id}
                onClick={() => loadDetail(pole)}
                className={`bg-white rounded-xl border cursor-pointer transition-all p-4 hover:shadow-md ${selected?.pole_id === pole.pole_id ? 'border-blue-400 shadow-md' : 'border-gray-200'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{pole.pole_id}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{pole.pole_length_ft} ft · {pole.date}</p>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        loadDetail(pole)
                        setTimeout(runAnalysis, 100)
                      }}
                      className="mt-2 w-full text-xs font-mono py-1 px-2 
                                 bg-indigo-600 hover:bg-indigo-700 text-white 
                                 rounded transition-colors"
                    >
                      ⚡ Analyze
                    </button>
                  </div>
                  <StatusBadge status={pole.design_status} />
                </div>
                  <div className="mt-3 flex items-center gap-2">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400">
                      Type
                    </span>
                    {pole.pole_type === 'deadend' ? (
                      <span className="bg-gray-800 text-white text-[10px] px-1.5 py-0.5 rounded font-bold uppercase">
                        Dead-End
                      </span>
                    ) : pole.pole_type === 'tangent' ? (
                      <span className="border border-gray-400 text-gray-600 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase">
                        Tangent
                      </span>
                    ) : (
                      <span className="text-gray-300 text-[10px] font-bold">—</span>
                    )}
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                  <div className="flex-1 bg-gray-100 rounded-full h-2">
                    <div
                      className="h-2 rounded-full transition-all"
                      style={{ width: `${Math.min(pole.max_pole_usage, 100)}%`, backgroundColor: usageColor(pole.max_pole_usage) }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-gray-700 w-12 text-right">
                    {pole.max_pole_usage.toFixed(1)}%
                  </span>
                </div>
                <p className="text-xs text-gray-400 mt-1">Governing: {pole.governing_load_case}</p>
              </div>
            ))
          )}
        </div>

        {/* Right — detail panel */}
        <div className="flex-1 min-w-0 pr-6">
          {!selected ? (
            <div className="bg-white rounded-xl border border-gray-200 h-64 flex items-center justify-center">
              <p className="text-sm text-gray-400">Select a pole to see details</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">{selected.pole_id}</h2>
                    <div className="flex items-center gap-4 mt-2">
                      <div>
                        <p className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Project</p>
                        <p className="text-sm text-gray-600 truncate max-w-[200px]">{selected.project || '—'}</p>
                      </div>
                      <div className="h-8 w-px bg-gray-100"></div>
                      <div>
                        <p className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Pole Type</p>
                        <p className="text-sm font-semibold text-indigo-600">
                          {selected.pole_type === 'deadend' ? 'Dead-End' : selected.pole_type === 'tangent' ? 'Tangent' : '—'}
                        </p>
                      </div>
                      <div className="h-8 w-px bg-gray-100"></div>
                      <div>
                        <p className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Line Angle</p>
                        <p className="text-sm font-semibold text-indigo-600">
                          {selected.line_angle_deg !== null && selected.line_angle_deg !== undefined 
                            ? `${selected.line_angle_deg}°` 
                            : 'Unknown'}
                        </p>
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={selected.design_status} />
                </div>
              </div>

              {/* SECTION: SSP PLANT COMPLIANCE CHECK */}
              {(() => {
                const checks = computeSSPPlantCompliance(selected)
                const failChecks = checks.filter(c => c.status === 'FAIL')
                const warnChecks = checks.filter(c => c.status === 'WARN')
                const passChecks = checks.filter(c => c.status === 'PASS')
                
                return (
                  <div className="border-b border-gray-300">
                    <div className="bg-gray-800 text-white px-4 py-2 flex items-center justify-between">
                      <p className="text-xs font-mono font-semibold tracking-wider">
                        SSP PLANT COMPLIANCE CHECK
                      </p>
                      <div className="flex gap-2">
                        {failChecks.length > 0 && (
                          <span className="bg-red-600 text-white text-xs px-2 py-0.5 rounded font-mono">
                            {failChecks.length} FAIL
                          </span>
                        )}
                        {warnChecks.length > 0 && (
                          <span className="bg-amber-500 text-white text-xs px-2 py-0.5 rounded font-mono">
                            {warnChecks.length} WARN
                          </span>
                        )}
                        {failChecks.length === 0 && warnChecks.length === 0 && (
                          <span className="bg-green-600 text-white text-xs px-2 py-0.5 rounded font-mono">
                            ALL PASS
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="divide-y divide-gray-200">
                      {/* FAIL rows */}
                      {failChecks.map(check => (
                        <div key={check.id} className="flex items-start gap-3 px-4 py-2 bg-red-50">
                          <span className="text-red-600 text-sm mt-0.5">❌</span>
                          <div>
                            <span className="text-xs font-mono font-semibold text-red-700">
                              {check.category} — {check.label}
                            </span>
                            <p className="text-xs font-mono text-red-600 mt-0.5">
                              {check.detail}
                            </p>
                          </div>
                        </div>
                      ))}

                      {/* WARN rows */}
                      {warnChecks.map(check => (
                        <div key={check.id} className="flex items-start gap-3 px-4 py-2 bg-amber-50">
                          <span className="text-amber-500 text-sm mt-0.5">⚠️</span>
                          <div>
                            <span className="text-xs font-mono font-semibold text-amber-700">
                              {check.category} — {check.label}
                            </span>
                            <p className="text-xs font-mono text-amber-600 mt-0.5">
                              {check.detail}
                            </p>
                          </div>
                        </div>
                      ))}

                      {/* Collapsed PASS summary */}
                      <div className="px-4 py-2">
                        <button
                          onClick={() => setShowPassChecks(!showPassChecks)}
                          className="text-xs font-mono text-gray-500 hover:text-gray-700 flex items-center gap-1"
                        >
                          ✅ {passChecks.length} checks passed 
                          {showPassChecks ? ' ▾' : ' ▸'}
                        </button>
                        {showPassChecks && (
                          <div className="mt-2 divide-y divide-gray-100">
                            {passChecks.map(check => (
                              <div key={check.id} className="flex items-start gap-3 py-1.5">
                                <span className="text-green-500 text-xs mt-0.5">✅</span>
                                <div>
                                  <span className="text-xs font-mono text-gray-500">
                                    {check.category} — {check.label}
                                  </span>
                                  <p className="text-xs font-mono text-gray-400 mt-0.5">
                                    {check.detail}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })()}

              {/* LLM Analysis Panel */}
              <div className="border-b border-gray-300 px-4 py-3 
                              flex items-center justify-between bg-gray-50">
                <div>
                  <p className="text-xs font-mono font-semibold text-gray-700">
                    LLM ENGINEERING ANALYSIS
                  </p>
                  <p className="text-xs font-mono text-gray-400 mt-0.5">
                    Powered by local inference · deepseek-r1:14b
                  </p>
                </div>
                <button
                  onClick={runAnalysis}
                  disabled={analyzing}
                  className="text-xs font-mono py-1.5 px-4 
                             bg-indigo-600 hover:bg-indigo-700 
                             disabled:bg-indigo-400 text-white rounded 
                             transition-colors flex items-center gap-2"
                >
                  {analyzing ? (
                    <>
                      <span className="animate-spin">⟳</span> Analyzing...
                    </>
                  ) : (
                    '⚡ Analyze This Pole'
                  )}
                </button>
              </div>

              {(analysisText || analyzing || analysisError) && (
                <div className="border-b border-gray-300">
                  <div className="bg-indigo-900 text-white px-4 py-2 flex 
                                  items-center justify-between">
                    <div className="flex items-center gap-3">
                      <p className="text-xs font-mono font-semibold tracking-wider">
                        ENGINEERING ANALYSIS REPORT
                      </p>
                      {ragCount > 0 && (
                        <span className="bg-indigo-700/50 text-indigo-200 text-[10px] px-2 py-0.5 rounded-full border border-indigo-500/30 flex items-center gap-1">
                          🔗 Informed by {ragCount} similar poles
                        </span>
                      )}
                    </div>
                    {analysisText && (
                      <button
                        onClick={() => setAnalysisText('')}
                        className="text-xs font-mono text-indigo-300 
                                   hover:text-white"
                      >
                        ✕ Clear
                      </button>
                    )}
                  </div>
                  <div className="px-4 py-4 bg-gray-50 min-h-32">
                    {analysisError && (
                      <p className="text-xs font-mono text-red-600">{analysisError}</p>
                    )}
                    {analyzing && !analysisText && (
                      <div className="flex items-center gap-2 text-xs 
                                      font-mono text-indigo-600">
                        <span className="animate-spin">⟳</span>
                        Connecting to Ollama (deepseek-r1:14b)...
                      </div>
                    )}
                    {analysisText && (
                      <div className="text-xs font-mono text-gray-800 
                                      leading-relaxed whitespace-pre-wrap">
                        {analysisText}
                        {analyzing && (
                          <span className="animate-pulse text-indigo-600">▊</span>
                        )}
                      </div>
                    )}
                    
                    {/* Rating & Feedback UI */}
                    {analysisText && !analyzing && analysisId && (
                      <div className="mt-6 pt-4 border-t border-gray-200">
                        {!ratingFeedback ? (
                          <div className="space-y-4">
                            <div>
                              <p className="text-xs font-bold text-gray-700 uppercase tracking-wide mb-2">
                                Hallucination Log / Structural Comments
                              </p>
                              <textarea
                                value={feedbackText}
                                onChange={(e) => setFeedbackText(e.target.value)}
                                placeholder="Did the AI miss a constraint? Misunderstand a load path? Log it here to prevent future errors..."
                                className="w-full h-24 p-3 text-xs font-mono border border-gray-200 rounded-lg focus:ring-1 focus:ring-indigo-500 outline-none resize-none"
                              />
                            </div>
                            
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-mono text-gray-500">
                                Was this analysis helpful?
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleRate(1)}
                                  disabled={ratingSubmitting}
                                  className="flex items-center gap-2 px-3 py-1.5 rounded bg-white border border-gray-200 hover:border-green-500 text-gray-600 hover:text-green-600 transition-all text-xs font-semibold"
                                >
                                  👍 Useful
                                </button>
                                <button
                                  onClick={() => handleRate(0)}
                                  disabled={ratingSubmitting}
                                  className="flex items-center gap-2 px-3 py-1.5 rounded bg-white border border-gray-200 hover:border-red-500 text-gray-600 hover:text-red-600 transition-all text-xs font-semibold"
                                >
                                  👎 Contains Errors
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="bg-green-50 text-green-700 p-4 rounded-lg border border-green-100">
                            <p className="text-xs font-bold flex items-center gap-2">
                              <span>{ratingValue === 1 ? '👍' : '👎'}</span>
                              {ratingFeedback}
                            </p>
                            {feedbackText && (
                              <p className="mt-2 text-[10px] italic font-mono opacity-80">
                                "{feedbackText}"
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Section: Steel Pole Properties */}
              <div className="border-b border-gray-300">
                <div className="bg-gray-800 text-white px-4 py-2">
                  <p className="text-xs font-mono font-semibold tracking-wider">
                    STEEL POLE PROPERTIES
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono border-collapse">
                    <thead>
                      <tr className="bg-gray-100 border-b border-gray-400">
                        <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Property Label</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Length (ft)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Base Plate</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Shape</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Tip Diam (in)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Base Diam (in)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Taper (in/ft)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Drag Coef</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Tubes</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Strength Check</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300 border-r-0">Texture</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-gray-300 hover:bg-gray-50">
                        <td className="text-left px-3 py-2 font-semibold text-gray-900 border-r border-gray-300 whitespace-nowrap">{selected.pole_id}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.pole_length_ft?.toFixed(2)}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">Yes</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.shape}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.tip_diameter_in?.toFixed(1)}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.base_diameter_in?.toFixed(1) ?? '0.0'}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.taper_in_per_ft?.toFixed(4)}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.default_drag_coef?.toFixed(2) ?? '1.00'}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.tube_count ?? 2} tubes</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">Calculated</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300 border-r-0">Galvanized Steel</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section: Steel Tubes Properties */}
              <div className="border-b border-gray-300">
                <div className="bg-gray-800 text-white px-4 py-2">
                  <p className="text-xs font-mono font-semibold tracking-wider">
                    STEEL TUBES PROPERTIES
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono border-collapse">
                    <thead>
                      <tr className="bg-gray-100 border-b border-gray-400">
                        <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Tube No.</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Length (ft)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Thickness (in)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Lap Length (ft)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Yield Stress (ksi)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Weight (lbs)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">CG (ft)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Top Diam (in)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300 border-r-0">Bot Diam (in)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        {
                          no: 1,
                          length: selected.tube1_length_ft,
                          thickness: selected.tube1_thickness_in,
                          lap: selected.tube1_lap_length_ft,
                          yield_stress: selected.tube1_yield_stress_ksi,
                          weight: selected.tube1_weight_lbs,
                          cg: selected.tube1_center_of_gravity_ft,
                          top_diam: selected.tube1_top_diameter_in,
                          bot_diam: selected.tube1_bot_diameter_in,
                        },
                        {
                          no: 2,
                          length: selected.tube2_length_ft,
                          thickness: selected.tube2_thickness_in,
                          lap: selected.tube2_lap_length_ft,
                          yield_stress: selected.tube2_yield_stress_ksi,
                          weight: selected.tube2_weight_lbs,
                          cg: selected.tube2_center_of_gravity_ft,
                          top_diam: selected.tube2_top_diameter_in,
                          bot_diam: selected.tube2_bot_diameter_in,
                        },
                      ].filter(t => t.length > 0).map(tube => (
                        <tr key={tube.no} className="border-b border-gray-300 hover:bg-gray-50">
                          <td className="text-left px-3 py-2 font-semibold text-gray-900 border-r border-gray-300">{tube.no}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{tube.length?.toFixed(2)}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{tube.thickness}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{tube.lap?.toFixed(3)}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{tube.yield_stress?.toFixed(1)}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{tube.weight?.toLocaleString()}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{tube.cg?.toFixed(2)}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{tube.top_diam?.toFixed(2)}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300 border-r-0">{tube.bot_diam?.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section: Max W/T Ratio by Tube */}
              <div className="border-b border-gray-300">
                <div className="bg-gray-800 text-white px-4 py-2">
                  <p className="text-xs font-mono font-semibold tracking-wider">
                    MAX W/T RATIO BY TUBE
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono border-collapse">
                    <thead>
                      <tr className="bg-gray-100 border-b border-gray-400">
                        <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Tube No.</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Location (ft)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Outer Diam (in)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Max W/T</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Fy (ksi)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300 border-r-0">Moment Capacity (ft-k)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        {
                          no: 1,
                          location: selected.tube1_max_wt_location_ft,
                          outer_diam: selected.tube1_max_wt_outer_diam_in,
                          max_wt: selected.tube1_max_wt,
                          fy: selected.tube1_yield_stress_ksi,
                          moment_cap: selected.tube1_max_wt_moment_cap_ftk,
                        },
                        {
                          no: 2,
                          location: selected.tube2_max_wt_location_ft,
                          outer_diam: selected.tube2_max_wt_outer_diam_in,
                          max_wt: selected.tube2_max_wt,
                          fy: selected.tube2_yield_stress_ksi,
                          moment_cap: selected.tube2_max_wt_moment_cap_ftk,
                        },
                      ].filter(t => (t.max_wt !== undefined && t.max_wt > 0)).map(tube => (
                        <tr key={tube.no} className="border-b border-gray-300 hover:bg-gray-50">
                          <td className="text-left px-3 py-2 font-semibold text-gray-900 border-r border-gray-300">{tube.no}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{tube.location?.toFixed(2)}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{tube.outer_diam?.toFixed(2)}</td>
                          <td className="text-right px-3 py-2 font-bold text-gray-900 border-r border-gray-300">{tube.max_wt?.toFixed(1)}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{tube.fy?.toFixed(1)}</td>
                          <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300 border-r-0">{tube.moment_cap?.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="text-xs text-gray-400 font-mono px-3 py-2">
                    W/T ratio checked per ASCE 48. Values shown are maximum per tube segment.
                  </p>
                </div>
              </div>

              {/* Section: Base Plate Properties */}
              <div className="border-b border-gray-300">
                <div className="bg-gray-800 text-white px-4 py-2">
                  <p className="text-xs font-mono font-semibold tracking-wider">BASE PLATE PROPERTIES</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono border-collapse">
                    <thead>
                      <tr className="bg-gray-100 border-b border-gray-400">
                        <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Plate Diam (in)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Plate Shape</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Plate Thick (in)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Plate Weight (lbs)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Hole Diam (in)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Steel Density</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Steel Yield (ksi)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Bolt Diam (in)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Bolt Pattern (in)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300 border-r-0">Num of Bolts</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-gray-300 hover:bg-gray-50">
                        <td className="text-left px-3 py-2 font-bold text-gray-900 border-r border-gray-300">{selected.base_plate_diameter_in?.toFixed(3)}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">0</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.base_plate_thickness_in?.toFixed(3)}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.plate_weight_lbs?.toLocaleString()}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.hole_diam_in?.toFixed(3)}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">490.0</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.steel_yield_stress_ksi?.toFixed(1)}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.bolt_diameter_in?.toFixed(3)}</td>
                        <td className="text-right px-3 py-2 text-gray-900 border-r border-gray-300">{selected.bolt_pattern_diam_in?.toFixed(3)}</td>
                        <td className="text-right px-3 py-2 font-bold text-gray-900 border-r border-gray-300 border-r-0">{selected.bolt_count}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <BasePlateDiagram pole={selected} />

              {/* Section: Summary of Maximum Usages by Load Case */}
              <div className="border-b border-gray-300 pb-4">
                <div className="bg-gray-800 text-white px-4 py-2 flex items-center justify-between">
                  <p className="text-xs font-mono font-semibold tracking-wider">SUMMARY OF MAXIMUM USAGES BY LOAD CASE</p>
                  <span className={`text-xs font-mono px-2 py-0.5 rounded ${selected.max_pole_usage >= 100 ? 'bg-red-600' : selected.max_pole_usage >= 90 ? 'bg-amber-500' : 'bg-green-600'} text-white`}>
                    MAX: {selected.max_pole_usage?.toFixed(2)}%
                  </span>
                </div>
                {/* Governing case banner */}
                <div 
                  className="px-4 py-2 bg-gray-50 border-b border-gray-300 font-mono text-xs"
                  style={{ color: (selected.max_pole_usage || 0) >= 100 ? '#DC2626' : (selected.max_pole_usage || 0) >= 90 ? '#D97706' : '#1D9E75' }}
                >
                  Governing: <span className="font-semibold">{selected.governing_load_case}</span>
                  <span className="ml-4">Design status: </span>
                  <StatusBadge status={selected.design_status} />
                </div>
                {/* All within limits banner */}
                {selected.max_pole_usage < 100 && (
                  <div className="px-4 py-2 bg-green-50 border-b border-gray-300 font-mono text-xs text-green-700 flex items-center gap-2">
                    <span>✓</span>
                    <span>All usages within limits — maximum pole usage is {selected.max_pole_usage.toFixed(2)}%. No member exceeds 100%.</span>
                  </div>
                )}
                {/* Usage table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono border-collapse">
                    <thead>
                      <tr className="bg-gray-100 border-b border-gray-400">
                        <th className="text-left px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Load Case</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300">Max Usage (%)</th>
                        <th className="text-right px-3 py-2 font-medium text-gray-600 whitespace-nowrap border-r border-gray-300 border-r-0">Pole Usage (%)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usages.length === 0 ? (
                        <tr><td colSpan={3} className="text-center py-4 text-gray-400">Loading...</td></tr>
                      ) : (
                        usages.map((u, i) => {
                          const rowColor = u.maximum_usage >= 100 ? '#DC2626' : u.maximum_usage >= 90 ? '#D97706' : undefined
                          return (
                            <tr 
                              key={i} 
                              className="border-b border-gray-300 hover:bg-gray-50"
                              style={{ color: rowColor }}
                            >
                              <td className="text-left px-3 py-2 border-r border-gray-300 truncate">{u.load_case_description}</td>
                              <td 
                                className="text-right px-3 py-2 border-r border-gray-300"
                                style={{ 
                                  color: u.maximum_usage >= 100 ? '#DC2626' : u.maximum_usage >= 90 ? '#D97706' : undefined,
                                  fontWeight: u.maximum_usage >= 90 ? 'bold' : 'normal'
                                }}
                              >
                                {u.maximum_usage.toFixed(2)}
                              </td>
                              <td 
                                className="text-right px-3 py-2 border-r border-gray-300 border-r-0"
                                style={{ 
                                  color: u.pole_usage >= 100 ? '#DC2626' : u.pole_usage >= 90 ? '#D97706' : undefined,
                                  fontWeight: u.pole_usage >= 90 ? 'bold' : 'normal'
                                }}
                              >
                                {u.pole_usage.toFixed(2)}
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                {/* Bar chart */}
                {usages.length > 0 && (
                  <div className="px-4 pt-6">
                    <ResponsiveContainer width="100%" height={280}>
                      <BarChart data={[...usages].reverse()} layout="vertical" margin={{ left: 160, right: 60, top: 8, bottom: 8 }}>
                        <XAxis type="number" domain={[0, 100]} tickFormatter={v => `${v}%`} tick={{ fontSize: 10, fontFamily: 'monospace' }} />
                        <YAxis type="category" dataKey="load_case_description" tick={{ fontSize: 10, fontFamily: 'monospace' }} width={155} />
                        <ReferenceLine x={100} stroke="#E24B4A" strokeDasharray="4 4" strokeWidth={1.5} />
                        <Tooltip formatter={(v: any) => `${parseFloat(String(v)).toFixed(2)}%`} contentStyle={{ fontFamily: 'monospace', fontSize: 11 }} />
                        <Bar dataKey="maximum_usage" radius={[0, 3, 3, 0]} name="Max usage">
                          {[...usages].reverse().map((u, i) => (
                            <Cell 
                              key={i} 
                              fill={
                                u.maximum_usage >= 100 ? '#DC2626' : 
                                u.maximum_usage >= 90 ? '#D97706' : 
                                u.maximum_usage >= 80 ? '#378ADD' : 
                                '#1D9E75'
                              } 
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {showUploadModal && currentUploadFile && (
        <UploadMetadataModal
          file={currentUploadFile}
          loading={uploading}
          onConfirm={processUploadQueue}
          onCancel={() => {
            setShowUploadModal(false)
            setUploadQueue([])
            setCurrentUploadFile(null)
          }}
        />
      )}
    </div>
  )
}

function UploadMetadataModal({ 
  file, 
  onConfirm, 
  onCancel, 
  loading 
}: { 
  file: File, 
  onConfirm: (metadata: { pole_type: string, line_angle_deg: number | null }) => void,
  onCancel: () => void,
  loading: boolean
}) {
  const [poleType, setPoleType] = useState<string>('')
  const [lineAngle, setLineAngle] = useState<string>('')
  const [error, setError] = useState<string>('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!poleType) {
      setError('Please select a pole type')
      return
    }
    const angleInput = lineAngle.trim()
    const angle = angleInput === '' ? null : parseFloat(angleInput)
    
    if (angle !== null && (isNaN(angle) || angle < 0 || angle > 90)) {
      setError('Line angle must be between 0 and 90')
      return
    }
    onConfirm({ pole_type: poleType, line_angle_deg: angle })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="bg-indigo-600 px-6 py-4 text-white">
          <h3 className="text-lg font-semibold">Confirm Design Intent</h3>
          <p className="text-indigo-100 text-xs mt-1">Metadata required for structural reasoning</p>
        </div>
        
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* File display */}
          <div className="bg-gray-50 rounded-lg p-3 border border-gray-100">
            <p className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Target File</p>
            <p className="text-sm font-mono text-gray-700 mt-1 truncate">{file.name}</p>
          </div>

          {/* Pole Type */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-wide">
              Pole Type <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => { setPoleType('deadend'); setError('') }}
                className={`py-3 px-4 rounded-xl border-2 transition-all flex flex-col items-center gap-1 ${poleType === 'deadend' ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-gray-100 hover:border-gray-200 text-gray-500'}`}
              >
                <span className="text-sm font-bold">Dead-End</span>
                <span className="text-[10px] opacity-60">0-30° Angle</span>
              </button>
              <button
                type="button"
                onClick={() => { setPoleType('tangent'); setError('') }}
                className={`py-3 px-4 rounded-xl border-2 transition-all flex flex-col items-center gap-1 ${poleType === 'tangent' ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-gray-100 hover:border-gray-200 text-gray-500'}`}
              >
                <span className="text-sm font-bold">Tangent</span>
                <span className="text-[10px] opacity-60">0-5° Angle</span>
              </button>
            </div>
          </div>

          {/* Line Angle */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-700 uppercase tracking-wide">
              Line Angle (degrees) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              value={lineAngle}
              onChange={e => { setLineAngle(e.target.value); setError('') }}
              placeholder="e.g. 0, 30, 90"
              min="0"
              max="90"
              step="1"
              className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
            />
            <p className="text-[10px] text-gray-400 italic">
              Leave blank if exact angle is unknown (defaults to generic {poleType || 'pole'} reasoning).
            </p>
          </div>

          {error && (
            <div className="bg-red-50 text-red-600 text-xs p-3 rounded-lg border border-red-100 animate-in slide-in-from-top-1">
              {error}
            </div>
          )}

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 px-4 py-3 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-3 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200 disabled:opacity-50"
            >
              {loading ? 'Processing...' : 'Parse & Analyze'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
