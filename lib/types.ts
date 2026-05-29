export interface SimilarPole {
  pole_id: string;
  pole_length_ft: number;
  line_angle_deg: number | null;
  pole_type: 'deadend' | 'tangent' | null;
  taper_in_per_ft: number;
  tube1_thickness_in: number;
  max_pole_usage: number;
  governing_load_case: string;
  design_status: string;
  analysis_text: string;
  feedback_text: string | null;
  governing_regime: string;
  quality_rating: number | null;
  compliance_summary: string | null;
}

export interface Pole {
  pole_id: string;
  project: string;
  title: string;
  user_name: string;
  date: string;
  file_name: string;
  pole_length_ft: number;
  tip_diameter_in: number;
  taper_in_per_ft: number;
  line_angle_deg: number | null;
  pole_type: 'deadend' | 'tangent' | null;
  shape: string;
  max_pole_usage: number;
  max_base_plate_usage: number;
  governing_load_case: string;
  design_status: string;
  created_at: string;
}

export interface LLMAnalysis {
  id: number;
  pole_id: string;
  model_used: string;
  analysis_text: string;
  governing_regime: string;
  quality_rating: number | null;
  feedback_text: string | null;
  rag_context_used: string | null;
  created_at: string;
}
