# MedLog — Product Requirements Document (PRD)
**Version:** 1.0  
**Last Updated:** June 2026  
**Product Owner:** Hem  
**Status:** In Development  

---

## 1. Product Overview

### What is MedLog?
MedLog is a mobile application for pre-medical students to log physician shadowing hours, write structured reflections, rate clinical experiences across five dimensions, and use AI to automatically generate medical school application materials.

### The Problem
Pre-med students currently track shadowing across spreadsheets, Notes apps, Google Docs, and random PDFs. The biggest pain point is not logging hours — it is remembering meaningful experiences months later when writing AMCAS applications, personal statements, and preparing for medical school interviews.

### The Solution
MedLog is the "Notion + Strava for Medical Shadowing." It combines structured hour tracking with guided reflection journaling, five-dimension specialty ratings, AI-powered application writing tools, and automatic PDF portfolio generation — all in one mobile app.

### Target Audience
- Pre-medical undergraduate and post-bacc students in the United States
- Students preparing for AMCAS/AACOMAS applications
- Students with 50–300+ hours of clinical shadowing experience
- High school students with early clinical exposure (like the founder)

### Platform
- iOS (primary, App Store launch)
- Android (secondary, Google Play Store)
- Built with React Native + Expo for a single shared codebase

---

## 2. Core Value Propositions

1. **Reflection-first journaling** — Guided prompts turn raw notes into interview-ready stories
2. **Application preparation** — AI generates AMCAS activity descriptions, interview answers, and personal statement themes
3. **Automatic PDF portfolio** — A shareable document of all hours, reflections, and key learnings organized by location
4. **Specialty comparison** — Five-dimension ratings reveal which fields actually fit the student's personality and goals

---

## 3. Feature Requirements

### 3.1 Session Logging (Core)

Every shadowing session must capture:

| Field | Type | Required |
|---|---|---|
| Date | Date picker | Yes |
| Start time | Time picker | Yes |
| End time | Time picker | Yes |
| Total hours | Auto-calculated | Yes |
| Location | Text / autocomplete from saved | Yes |
| Physician name | Text | Yes |
| Specialty | Text / autocomplete | Yes |
| Purpose type | Single select pill | Yes |
| Reflection notes | Rich text | No |
| Theme tags | Multi-select | No |
| Five ratings | Sliders 1–10 | Yes (post-save screen) |

**Purpose types:** Shadowing, Medical Scribing, Med Camp, Volunteer, Research, Clinical Observation

**Five rating dimensions (shown after every session save on a dedicated screen):**
1. Work-life balance (1 = very poor, 10 = excellent)
2. Level of patient interaction (1 = none, 10 = extensive)
3. Stress level (1 = very relaxed, 10 = extremely high stress)
4. Pace (1 = very slow, 10 = extremely fast-paced)
5. Interest level (1 = not interested, 10 = extremely interested)

Ratings are stored per session and averaged per specialty over time.

### 3.2 Reflection Journal (Core — Most Important Feature)

- Rich text editor for daily reflections
- Four guided writing prompts shown as tappable cards:
  1. What did you observe today?
  2. What surprised you?
  3. What did you learn about patient care?
  4. Memorable patient interaction?
  5. Questions you still have?
- Students can answer any or all prompts, or write freely
- All reflection text is indexed for full-text search
- Theme tagging system with pre-suggested tags:
  - Patient communication, Ethics, Teamwork, Leadership, Clinical decision-making, Compassion, Health disparities, Critical thinking, Diversity, End-of-life care, Cultural competency

### 3.3 Location Organization (Core)

- All sessions automatically grouped by location/site
- Per-location view shows:
  - Total hours at that location
  - Number of sessions
  - All specialties observed
  - All physicians at that location
  - Average ratings across all sessions at that location
  - All reflection notes from that location
- Locations: Hospital, Clinic, Private Practice, Med Camp, Other

### 3.4 Hours Dashboard (Core)

- Total lifetime hours logged
- AMCAS progress bar (goal: 200 hours, adjustable)
- Monthly hours breakdown
- Hours by specialty (bar chart)
- Hours by purpose type
- Session count and streak tracking
- Activity calendar heatmap (GitHub-style contribution chart)

### 3.5 Searchable Notes Database (Core)

Full-text search across all reflection notes with filters:
- Keyword in text
- Theme tag (multi-select)
- Specialty
- Location
- Date range (start / end picker)
- Rating range for any of the five dimensions
- Purpose type

Results display as cards showing location, date, hours, specialty, and a note preview with keyword highlighting.

### 3.6 Experience Timeline (Tier 2)

Visual vertical timeline of all shadowing:
- Sorted by date, most recent first
- Each entry shows: month/year, location, specialty, hours, purpose type
- Color-coded by specialty
- Shows breadth of exposure at a glance

### 3.7 Specialty Breakdown (Tier 2)

- Horizontal bar chart of hours per specialty
- Five-dimension radar/spider chart per specialty (averages of all session ratings)
- Specialty discovery checklist: shows which fields the student has and has not yet explored
- Interest trend line per specialty over time

### 3.8 Physician Contact Log (Tier 2)

Per physician contact card:
- Name
- Specialty
- Hospital/clinic
- Contact info (optional)
- Personal notes (e.g. "strong LOR candidate")
- All sessions with that physician
- Auto-built from physician field on each session

### 3.9 Memory Vault / Key Moments (Tier 2)

- Students can star or bookmark specific reflection entries
- Starred entries appear in a dedicated "Key Moments" collection
- Used as the source pool for interview story generation
- Example: "Patient was nervous before surgery and physician spent 20 minutes reassuring them"

### 3.10 Learning Tracker (Tier 2)

Students log:
- Diseases/conditions observed (e.g. atrial fibrillation, CHF, STEMI)
- Procedures observed (e.g. colonoscopy, CABG, echocardiogram)
- Medical terminology learned
- Each entry stored with the session it was observed in

### 3.11 Shadowing Goals (Tier 2)

Student-set goals with progress tracking:
- Total hours target
- Number of specialties to shadow
- Reflections per session streak
- Weekly hours target
- Custom goals

### 3.12 Weekly Recap (Tier 2)

Every Sunday, AI generates a short summary:
- Hours logged that week
- Themes that emerged
- A reflection question for the next session
- Delivered as a push notification with full digest in-app

---

## 4. AI Features (Powered by Google Gemini API)

### 4.1 Smart Reflection Coach
**Trigger:** Automatically after every session save  
**How:** AI reads the student's raw reflection notes and generates 2–3 targeted follow-up questions to deepen the entry  
**Example input:** "Doctor spent a lot of time explaining treatment options"  
**Example output:** "You mentioned the doctor explained treatment options at length — what specific technique did they use to check the patient understood? How did the patient respond emotionally?"  
**UI:** Bottom sheet modal with text input under each question. Answers appended to the session notes.

### 4.2 AMCAS Activity Description Writer
**Trigger:** On demand from the location detail screen  
**How:** AI reads all sessions + notes for a location and drafts a 700-character AMCAS activity description  
**UI:** Editable text area with character counter, copy button, regenerate button  

### 4.3 Interview Answer Generator
**Trigger:** On demand from the Insights screen  
**How:** Student picks a common med school interview question. AI finds the most relevant reflection entries and drafts a full answer in the student's voice.  
**Common questions pre-loaded:**
- "Tell me about a meaningful clinical experience"
- "Why medicine over PA or NP?"
- "Describe a time you witnessed a difficult patient interaction"
- "Tell me about a time you saw a patient in a vulnerable moment"
- "What did you learn from your shadowing that surprised you?"

### 4.4 Gap and Pattern Spotter
**Trigger:** On demand from Insights screen, also shown as a weekly digest  
**How:** AI reads all theme tag frequencies and reflection content to surface what themes appear often and what gaps exist  
**Output:** Green list (strong themes) + red list (missing themes important for interviews)  

### 4.5 Medical Terminology Explainer
**Trigger:** Runs automatically on note save  
**How:** AI detects clinical terms in the reflection text and saves plain-language definitions  
**UI:** Detected terms are underlined in the notes view. Tap to see definition. All definitions saved to a personal glossary in Supabase.

### 4.6 Personal Statement Theme Extractor
**Trigger:** On demand  
**How:** AI reads all reflections and extracts recurring themes the student keeps writing about (e.g. patient communication, rural healthcare, health disparities)  
**Output:** A list of themes with supporting quotes from the student's own reflections — a starting point for personal statement writing

### 4.7 Interview Story Generator (AI)
**Trigger:** On demand from Insights screen  
**How:** AI analyzes all reflections and maps the best entries to common interview question categories  
**Output:** Per question: top 2–3 matching reflections with a suggested narrative arc

---

## 5. Export Features

### 5.1 Summary Document Export
Generates a complete PDF/Word document containing:
- Total hours, session count, specialty breakdown
- All physician contacts
- Key learnings per location, organized narratively
- Selected reflection entries (student chooses which to include)
- Timeline of shadowing journey
- Statistics summary

**Formats:** PDF, Word (.docx), Google Drive sync

### 5.2 Raw Data Export
CSV export of all session data including all five rating dimensions and theme tags.

### 5.3 Interview Prep Sheet
A PDF organized by interview question type with the student's best reflection excerpts under each question. AI selects top 2–3 per category. Editable before export.

### 5.4 Resume/CV Summary
A one-paragraph professional summary of all shadowing experience, formatted for a medical school CV or resume.

---

## 6. Navigation Structure

```
TAB 1: Home (Dashboard)
  - Total hours + ring progress chart
  - AMCAS goal progress bar
  - Quick actions: Log Session, Reflections, AI Insights
  - Specialties explored (horizontal scroll chips)
  - Most recent session card with ratings
  - This week summary

TAB 2: Log Session
  - Session details form
  - Purpose type selector
  - Reflection prompts (4 guided cards)
  - Five ratings sliders (shown after save)
  - Theme tag selector

TAB 3: Reflections
  - AI reflection coach nudge card (if pending)
  - Search bar
  - Filter chips (theme tags)
  - Chronological list of journal entries with ratings
  - Each entry: location, date, hours, specialty, note preview, tags, rating bars

TAB 4: Experiences
  - Sub-tabs: Timeline | Locations | Specialties
  - Timeline: visual vertical timeline of all sessions
  - Locations: per-site stats, specialties, hours
  - Specialties: bar chart, ratings breakdown, interest trends

TAB 5: Insights (AI)
  - Gap and pattern analysis
  - Interview story bank (mapped to questions)
  - AMCAS activity description generator
  - Personal statement theme extractor
  - Weekly digest card
  - Export options
```

---

## 7. Non-Functional Requirements

- **Performance:** App must load the dashboard in under 2 seconds on a standard WiFi connection
- **Offline support:** Students must be able to log sessions and write reflections without an internet connection. Data syncs to Supabase when connection is restored.
- **Data privacy:** All user data is private by default. No user data is shared with other users. Privacy policy required before App Store submission.
- **Authentication:** Email/password and Google OAuth sign-in via Supabase Auth
- **Security:** All API keys stored as environment variables, never hardcoded. Gemini API called from a Supabase Edge Function, not directly from the client.

---

## 8. Out of Scope (v1.0)

- Social features or sharing between users
- In-app messaging
- Web version
- Paid subscription or in-app purchases
- Integration with AMCAS/AACOMAS directly
- Multi-language support

---

## 9. Success Metrics

- User logs at least one reflection per session (not just hours)
- User exports at least one document before med school application season
- App Store rating of 4.5+ stars
- Zero crash reports in first 30 days post-launch
