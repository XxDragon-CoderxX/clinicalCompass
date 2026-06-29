import { supabase } from './supabase';

const EDGE_FUNCTION_URL =
  'https://otyjiucsjvkaaofrocyn.supabase.co/functions/v1/clinicalcompass-ai';

async function callAI(action: string, data: Record<string, unknown>): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    throw new Error('Not authenticated');
  }

  const response = await fetch(EDGE_FUNCTION_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ action, data }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`AI request failed: ${response.status} ${errorText}`);
  }

  const result = await response.json();

  if (result.error) {
    throw new Error(result.error);
  }

  return result.result;
}

function parseAIJson<T>(text: string, fallback: T): T {
  try {
    let cleaned = text.trim();
    
    // Remove markdown code blocks - various formats Gemini uses
    cleaned = cleaned.replace(/^```json\s*/i, '');
    cleaned = cleaned.replace(/^```\s*/i, '');
    cleaned = cleaned.replace(/\s*```$/i, '');
    cleaned = cleaned.trim();
    
    // Find the first { or [ and last } or ]
    // This handles any extra text before or after the JSON
    const firstBrace = cleaned.indexOf('{');
    const firstBracket = cleaned.indexOf('[');
    
    let start = -1;
    let isArray = false;
    
    if (firstBrace === -1 && firstBracket === -1) {
      throw new Error('No JSON found in response');
    } else if (firstBrace === -1) {
      start = firstBracket;
      isArray = true;
    } else if (firstBracket === -1) {
      start = firstBrace;
      isArray = false;
    } else if (firstBracket < firstBrace) {
      start = firstBracket;
      isArray = true;
    } else {
      start = firstBrace;
      isArray = false;
    }
    
    const end = isArray 
      ? cleaned.lastIndexOf(']') 
      : cleaned.lastIndexOf('}');
    
    if (start === -1 || end === -1) {
      throw new Error('Malformed JSON');
    }
    
    const jsonStr = cleaned.slice(start, end + 1);
    return JSON.parse(jsonStr);
  } catch (e) {
    console.error('Failed to parse AI JSON:', text.slice(0, 200));
    return fallback;
  }
}

export async function getReflectionCoachQuestions(
  notes: string,
  specialty?: string,
  location?: string
): Promise<string[]> {
  const result = await callAI('reflection_coach', {
    notes,
    specialty,
    location,
  });
  return parseAIJson<string[]>(result, []);
}

export async function generateAMCASDescription(data: {
  location_name: string;
  total_hours: number;
  session_count: number;
  specialties: string[];
  physicians: string[];
  notes_summary: string;
}): Promise<string> {
  const result = await callAI('amcas_writer', data);
  return result;
}

export async function generateInterviewAnswer(
  question: string,
  reflections: Array<{
    date: string;
    location: string;
    notes: string;
    specialty: string;
  }>
): Promise<string> {
  const result = await callAI('interview_answer', {
    question,
    reflections,
  });
  return result;
}

export async function analyzeGapsAndPatterns(data: {
  tag_frequencies: Record<string, number>;
  total_sessions: number;
  specialties: string[];
}): Promise<{
  strong: Array<{ theme: string; count: number; insight: string }>;
  gaps: Array<{ theme: string; suggestion: string }>;
  overall_insight: string;
  readiness_score: number;
}> {
  const result = await callAI('gap_analysis', data);
  return parseAIJson(result, {
    strong: [],
    gaps: [],
    overall_insight: '',
    readiness_score: 0,
  });
}

export async function explainMedicalTerms(
  notes: string
): Promise<Array<{ term: string; definition: string; specialty: string }>> {
  const result = await callAI('terminology', { notes });
  return parseAIJson(result, []);
}

export async function generateWeeklyDigest(data: {
  sessions: Array<{
    date: string;
    specialty: string;
    location: string | null;
    notes?: string;
  }>;
  total_hours: number;
  session_count: number;
  specialties: string[];
}): Promise<{
  summary: string;
  emerging_theme: string;
  reflection_question: string;
  encouragement: string;
}> {
  const result = await callAI('weekly_digest', data);
  return parseAIJson(result, {
    summary: '',
    emerging_theme: '',
    reflection_question: '',
    encouragement: '',
  });
}

export async function extractPersonalStatementThemes(data: {
  reflections: Array<{
    date: string;
    specialty: string;
    location: string | null;
    notes: string | null;
  }>;
  total_hours: number;
  specialties: string[];
}): Promise<
  Array<{
    theme: string;
    description: string;
    evidence: string;
    ps_angle: string;
  }>
> {
  const result = await callAI('personal_statement', data);
  return parseAIJson(result, []);
}
