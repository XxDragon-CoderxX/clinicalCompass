# MedLog — Database Schema
**Version:** 1.0  
**Last Updated:** June 2026  
**Database:** Supabase (PostgreSQL)  

---

## 1. Overview

All data is stored in Supabase (PostgreSQL). Every table has Row Level Security (RLS) enabled so users can only access their own data. The `user_id` column on every table references `auth.users.id` from Supabase Auth.

---

## 2. Entity Relationship Diagram

```
auth.users (Supabase managed)
    │
    ├── profiles (1:1)
    │
    ├── sessions (1:many)
    │       │
    │       ├── session_ratings (1:1)
    │       └── session_tags (1:many) ──► tags
    │
    ├── locations (1:many)
    │       └── referenced by sessions.location_id
    │
    ├── physicians (1:many)
    │       └── referenced by sessions.physician_id
    │
    ├── tags (1:many)
    │       └── referenced by session_tags
    │
    ├── glossary_terms (1:many)
    │       └── auto-populated by AI terminology feature
    │
    └── goals (1:many)
```

---

## 3. Table Schemas

### 3.1 `profiles`
Stores additional user info beyond what Supabase Auth provides.

```sql
CREATE TABLE profiles (
  id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name       TEXT,
  email           TEXT,
  school          TEXT,                    -- e.g. "Georgia Tech"
  graduation_year INTEGER,
  amcas_goal_hrs  INTEGER DEFAULT 200,     -- adjustable hours goal
  avatar_url      TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT WITH CHECK (auth.uid() = id);
```

---

### 3.2 `locations`
Reusable locations so students don't retype them every session.

```sql
CREATE TABLE locations (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,              -- e.g. "Piedmont Urgent Care"
  city         TEXT,                       -- e.g. "Canton"
  state        TEXT,                       -- e.g. "Georgia"
  country      TEXT DEFAULT 'USA',
  type         TEXT CHECK (type IN (
                 'hospital', 'clinic', 'private_practice',
                 'med_camp', 'research', 'other'
               )),
  notes        TEXT,                       -- e.g. "Contact is Dr. Smith"
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own locations"
  ON locations FOR ALL USING (auth.uid() = user_id);
```

---

### 3.3 `physicians`
Reusable physician profiles so students build a contact log over time.

```sql
CREATE TABLE physicians (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,              -- e.g. "Dr. Ami Varaiya"
  specialty    TEXT,                       -- e.g. "Pathology"
  title        TEXT CHECK (title IN (
                 'MD', 'DO', 'PA', 'NP', 'MBBS', 'other'
               )),
  location_id  UUID REFERENCES locations(id),
  contact_info TEXT,                       -- optional email/phone
  notes        TEXT,                       -- e.g. "Strong LOR candidate"
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE physicians ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own physicians"
  ON physicians FOR ALL USING (auth.uid() = user_id);
```

---

### 3.4 `sessions`
The core table. Every shadowing session is one row.

```sql
CREATE TABLE sessions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Session basics
  date            DATE NOT NULL,
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  total_hours     NUMERIC(4,2) GENERATED ALWAYS AS (
                    EXTRACT(EPOCH FROM (end_time::interval - start_time::interval)) / 3600
                  ) STORED,
  
  -- Location and physician (FK to reusable tables)
  location_id     UUID REFERENCES locations(id),
  location_name   TEXT,                    -- denormalized for quick display
  physician_id    UUID REFERENCES physicians(id),
  physician_name  TEXT,                    -- denormalized for quick display
  
  -- Clinical context
  specialty       TEXT NOT NULL,           -- e.g. "Pathology"
  purpose         TEXT NOT NULL CHECK (purpose IN (
                    'shadowing', 'scribing', 'med_camp',
                    'volunteer', 'research', 'clinical_observation'
                  )),
  
  -- Reflection
  notes           TEXT,                    -- Full reflection text
  is_starred      BOOLEAN DEFAULT FALSE,   -- Memory Vault / Key Moments
  
  -- AI-generated content (cached to avoid re-calling Gemini)
  ai_coach_questions   JSONB,             -- Array of follow-up questions
  ai_coach_answers     JSONB,             -- Student's answers to coach questions
  ai_terminology       JSONB,             -- Detected terms and definitions
  
  -- Metadata
  synced_at       TIMESTAMPTZ,            -- For offline sync tracking
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for common queries
CREATE INDEX sessions_user_id_idx ON sessions(user_id);
CREATE INDEX sessions_date_idx ON sessions(user_id, date DESC);
CREATE INDEX sessions_specialty_idx ON sessions(user_id, specialty);
CREATE INDEX sessions_location_idx ON sessions(user_id, location_id);

-- Full-text search index on notes
CREATE INDEX sessions_notes_fts_idx ON sessions 
  USING GIN (to_tsvector('english', COALESCE(notes, '')));

-- RLS
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own sessions"
  ON sessions FOR ALL USING (auth.uid() = user_id);
```

---

### 3.5 `session_ratings`
The five dimension ratings for each session. Stored separately to keep sessions table clean.

```sql
CREATE TABLE session_ratings (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id           UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id              UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Five rating dimensions (all 1–10)
  work_life_balance    SMALLINT CHECK (work_life_balance BETWEEN 1 AND 10),
  patient_interaction  SMALLINT CHECK (patient_interaction BETWEEN 1 AND 10),
  stress_level         SMALLINT CHECK (stress_level BETWEEN 1 AND 10),
  pace                 SMALLINT CHECK (pace BETWEEN 1 AND 10),
  interest_level       SMALLINT CHECK (interest_level BETWEEN 1 AND 10),
  
  created_at           TIMESTAMPTZ DEFAULT NOW()
);

-- Each session has exactly one ratings row
CREATE UNIQUE INDEX session_ratings_session_idx ON session_ratings(session_id);

-- RLS
ALTER TABLE session_ratings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own ratings"
  ON session_ratings FOR ALL USING (auth.uid() = user_id);
```

---

### 3.6 `tags`
Master list of all theme tags a user has created or selected.

```sql
CREATE TABLE tags (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,               -- e.g. "patient communication"
  color      TEXT,                        -- hex color for UI display
  created_at TIMESTAMPTZ DEFAULT NOW(),
  
  UNIQUE(user_id, name)                   -- no duplicate tag names per user
);

-- RLS
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own tags"
  ON tags FOR ALL USING (auth.uid() = user_id);
```

---

### 3.7 `session_tags`
Junction table linking sessions to tags (many-to-many).

```sql
CREATE TABLE session_tags (
  session_id  UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  tag_id      UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  PRIMARY KEY (session_id, tag_id)
);

-- RLS
ALTER TABLE session_tags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own session tags"
  ON session_tags FOR ALL USING (auth.uid() = user_id);
```

---

### 3.8 `glossary_terms`
Personal medical vocabulary built automatically by the AI terminology feature.

```sql
CREATE TABLE glossary_terms (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  term         TEXT NOT NULL,             -- e.g. "frozen section"
  definition   TEXT NOT NULL,            -- AI-generated plain-language definition
  session_id   UUID REFERENCES sessions(id),  -- which session it was first seen in
  specialty    TEXT,                      -- which specialty it belongs to
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  
  UNIQUE(user_id, term)                  -- no duplicate terms per user
);

-- RLS
ALTER TABLE glossary_terms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own glossary"
  ON glossary_terms FOR ALL USING (auth.uid() = user_id);
```

---

### 3.9 `goals`
Student-set goals with progress tracking.

```sql
CREATE TABLE goals (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type         TEXT NOT NULL CHECK (type IN (
                 'total_hours', 'specialty_count', 'reflection_streak',
                 'weekly_hours', 'custom'
               )),
  title        TEXT NOT NULL,            -- e.g. "Reach 200 shadowing hours"
  target_value NUMERIC,                  -- e.g. 200
  current_value NUMERIC DEFAULT 0,       -- auto-updated by triggers
  is_completed BOOLEAN DEFAULT FALSE,
  deadline     DATE,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own goals"
  ON goals FOR ALL USING (auth.uid() = user_id);
```

---

### 3.10 `learning_tracker`
Procedures and conditions observed during shadowing.

```sql
CREATE TABLE learning_tracker (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id   UUID REFERENCES sessions(id) ON DELETE SET NULL,
  type         TEXT NOT NULL CHECK (type IN ('procedure', 'condition', 'terminology')),
  name         TEXT NOT NULL,            -- e.g. "Colonoscopy", "Atrial fibrillation"
  notes        TEXT,
  specialty    TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE learning_tracker ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own learning tracker"
  ON learning_tracker FOR ALL USING (auth.uid() = user_id);
```

---

## 4. Useful Database Views

These views simplify common queries in the app.

### 4.1 `specialty_stats` — Aggregated stats per specialty

```sql
CREATE VIEW specialty_stats AS
SELECT
  s.user_id,
  s.specialty,
  COUNT(s.id)                          AS session_count,
  SUM(s.total_hours)                   AS total_hours,
  ROUND(AVG(r.work_life_balance), 1)   AS avg_work_life_balance,
  ROUND(AVG(r.patient_interaction), 1) AS avg_patient_interaction,
  ROUND(AVG(r.stress_level), 1)        AS avg_stress_level,
  ROUND(AVG(r.pace), 1)                AS avg_pace,
  ROUND(AVG(r.interest_level), 1)      AS avg_interest_level
FROM sessions s
LEFT JOIN session_ratings r ON r.session_id = s.id
GROUP BY s.user_id, s.specialty;
```

### 4.2 `location_stats` — Aggregated stats per location

```sql
CREATE VIEW location_stats AS
SELECT
  s.user_id,
  s.location_id,
  s.location_name,
  COUNT(s.id)            AS session_count,
  SUM(s.total_hours)     AS total_hours,
  COUNT(DISTINCT s.specialty)   AS specialty_count,
  COUNT(DISTINCT s.physician_id) AS physician_count,
  MIN(s.date)            AS first_session,
  MAX(s.date)            AS last_session
FROM sessions s
GROUP BY s.user_id, s.location_id, s.location_name;
```

### 4.3 `dashboard_summary` — Single row dashboard stats per user

```sql
CREATE VIEW dashboard_summary AS
SELECT
  s.user_id,
  COUNT(s.id)                    AS total_sessions,
  COALESCE(SUM(s.total_hours), 0) AS total_hours,
  COUNT(DISTINCT s.specialty)    AS specialty_count,
  COUNT(DISTINCT s.location_id)  AS location_count,
  COUNT(DISTINCT s.physician_id) AS physician_count,
  COUNT(CASE WHEN s.notes IS NOT NULL AND LENGTH(s.notes) > 10 THEN 1 END) AS reflection_count
FROM sessions s
GROUP BY s.user_id;
```

---

## 5. Full-Text Search Query

How to search reflections in the app:

```sql
-- Search sessions by keyword in notes
SELECT
  s.id,
  s.date,
  s.location_name,
  s.specialty,
  s.total_hours,
  s.notes,
  ts_headline('english', s.notes, query, 'MaxWords=20, MinWords=10') AS highlighted
FROM sessions s,
  plainto_tsquery('english', 'patient communication') query
WHERE s.user_id = auth.uid()
  AND to_tsvector('english', COALESCE(s.notes, '')) @@ query
ORDER BY s.date DESC;
```

---

## 6. Row Level Security Summary

| Table | Policy | Rule |
|---|---|---|
| profiles | SELECT, UPDATE, INSERT | `auth.uid() = id` |
| locations | ALL | `auth.uid() = user_id` |
| physicians | ALL | `auth.uid() = user_id` |
| sessions | ALL | `auth.uid() = user_id` |
| session_ratings | ALL | `auth.uid() = user_id` |
| tags | ALL | `auth.uid() = user_id` |
| session_tags | ALL | `auth.uid() = user_id` |
| glossary_terms | ALL | `auth.uid() = user_id` |
| goals | ALL | `auth.uid() = user_id` |
| learning_tracker | ALL | `auth.uid() = user_id` |

---

## 7. TypeScript Types (for the app)

```typescript
// types/index.ts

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

export interface DashboardSummary {
  user_id: string;
  total_sessions: number;
  total_hours: number;
  specialty_count: number;
  location_count: number;
  physician_count: number;
  reflection_count: number;
}
```

---

## 8. Supabase Edge Function — AI Proxy

```typescript
// supabase/functions/medlog-ai/index.ts

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY')!;
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';

type AIAction =
  | 'reflection_coach'
  | 'amcas_writer'
  | 'interview_answer'
  | 'gap_analysis'
  | 'terminology'
  | 'weekly_digest'
  | 'personal_statement';

const prompts: Record<AIAction, (data: any) => string> = {
  reflection_coach: (data) => `
    A pre-medical student just completed a shadowing session and wrote these notes:
    "${data.notes}"
    
    Generate exactly 3 follow-up questions that would help deepen their reflection
    into interview-ready material. Questions should be specific to what they wrote,
    not generic. Return as a JSON array of 3 strings only.
  `,
  amcas_writer: (data) => `
    Generate a polished AMCAS activity description (maximum 700 characters) for a
    pre-medical student's shadowing experience at ${data.location_name}.
    Sessions: ${JSON.stringify(data.sessions)}
    Make it specific, active voice, and highlight key learnings and skills demonstrated.
    Return only the description text, no preamble.
  `,
  interview_answer: (data) => `
    A pre-medical student is preparing for medical school interviews.
    Question: "${data.question}"
    Their relevant reflection notes: ${JSON.stringify(data.reflections)}
    Draft a natural, specific interview answer in the student's voice using
    their actual experiences as evidence. 150–200 words. Return only the answer text.
  `,
  gap_analysis: (data) => `
    A pre-medical student has these theme tag frequencies from their shadowing reflections:
    ${JSON.stringify(data.tag_frequencies)}
    
    Common medical school interview themes: patient communication, ethics/moral distress,
    clinical decision-making, health disparities, teamwork, end-of-life care,
    cultural competency, leadership, empathy, patient advocacy.
    
    Return a JSON object with two arrays:
    { "strong": ["theme with count"], "missing": ["theme that should be explored"] }
  `,
  terminology: (data) => `
    A pre-medical student wrote: "${data.notes}"
    Identify any clinical or medical terms and return a JSON array of objects:
    [{ "term": "term name", "definition": "plain language definition in 2 sentences" }]
    Only include real medical/clinical terms. If none found, return empty array.
  `,
  weekly_digest: (data) => `
    Generate a weekly insight digest for a pre-med student.
    This week's sessions: ${JSON.stringify(data.sessions)}
    Return a JSON object:
    {
      "summary": "2 sentence summary of what they did this week",
      "theme": "one emerging theme from their reflections",
      "question": "one thoughtful question to reflect on before their next session"
    }
  `,
  personal_statement: (data) => `
    A pre-medical student's shadowing reflections: ${JSON.stringify(data.reflections)}
    Extract the top 5 recurring themes with supporting evidence from their writing.
    Return JSON: [{ "theme": "theme name", "evidence": "quote or paraphrase from notes" }]
  `,
};

serve(async (req) => {
  const { action, data } = await req.json();

  const prompt = prompts[action as AIAction]?.(data);
  if (!prompt) return new Response(JSON.stringify({ error: 'Unknown action' }), { status: 400 });

  const response = await fetch(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 1024 },
    }),
  });

  const result = await response.json();
  const text = result.candidates?.[0]?.content?.parts?.[0]?.text ?? '';

  return new Response(JSON.stringify({ result: text }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
```
