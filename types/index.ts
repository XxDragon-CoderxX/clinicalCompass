export type PurposeType =
  | 'shadowing'
  | 'scribing'
  | 'med_camp'
  | 'volunteer'
  | 'research'
  | 'clinical_observation';

export type LocationType =
  | 'hospital'
  | 'clinic'
  | 'private_practice'
  | 'med_camp'
  | 'research'
  | 'other';

export type PhysicianTitle = 'MD' | 'DO' | 'PA' | 'NP' | 'MBBS' | 'other';

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  school: string | null;
  graduation_year: number | null;
  amcas_goal_hrs: number;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Location {
  id: string;
  user_id: string;
  name: string;
  city: string | null;
  state: string | null;
  country: string;
  type: LocationType | null;
  notes: string | null;
  created_at: string;
}

export interface Physician {
  id: string;
  user_id: string;
  name: string;
  specialty: string | null;
  title: PhysicianTitle | null;
  location_id: string | null;
  contact_info: string | null;
  notes: string | null;
  created_at: string;
}

export interface Session {
  id: string;
  user_id: string;
  date: string;                    // ISO date string
  start_time: string;              // HH:MM:SS
  end_time: string;                // HH:MM:SS
  total_hours: number;
  location_id: string | null;
  location_name: string | null;
  physician_id: string | null;
  physician_name: string | null;
  specialty: string;
  purpose: PurposeType;
  notes: string | null;
  is_starred: boolean;
  ai_coach_questions: string[] | null;
  ai_coach_answers: Record<string, string> | null;
  ai_terminology: GlossaryTerm[] | null;
  created_at: string;
  updated_at: string;
  // Joined
  ratings?: SessionRating;
  tags?: Tag[];
}

export interface SessionRating {
  id: string;
  session_id: string;
  user_id: string;
  work_life_balance: number | null;     // 1–10
  patient_interaction: number | null;   // 1–10
  stress_level: number | null;          // 1–10
  pace: number | null;                  // 1–10
  interest_level: number | null;        // 1–10
  created_at: string;
}

export interface Tag {
  id: string;
  user_id: string;
  name: string;
  color: string | null;
  created_at: string;
}

export interface GlossaryTerm {
  id: string;
  user_id: string;
  session_id: string | null;
  term: string;
  definition: string;
  specialty: string | null;
  created_at: string;
}

export interface Goal {
  id: string;
  user_id: string;
  type: 'total_hours' | 'specialty_count' | 'reflection_streak' | 'weekly_hours' | 'custom';
  title: string;
  target_value: number | null;
  current_value: number;
  is_completed: boolean;
  deadline: string | null;
  created_at: string;
}

export interface SpecialtyStats {
  user_id: string;
  specialty: string;
  session_count: number;
  total_hours: number;
  avg_work_life_balance: number | null;
  avg_patient_interaction: number | null;
  avg_stress_level: number | null;
  avg_pace: number | null;
  avg_interest_level: number | null;
}

export interface LocationStats {
  user_id: string;
  location_id: string | null;
  location_name: string | null;
  session_count: number;
  total_hours: number;
  specialty_count: number;
  physician_count: number;
  first_session: string | null;
  last_session: string | null;
}

export interface DashboardSummary {
  user_id: string;
  total_sessions: number;
  total_hours: number;
  specialty_count: number;
  location_count: number;
  physician_count: number;
  reflection_count: number;
}
