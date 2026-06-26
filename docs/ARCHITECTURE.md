# MedLog — Technical Architecture
**Version:** 1.0  
**Last Updated:** June 2026  
**Stack Decision:** Final  

---

## 1. Technology Stack

| Layer | Technology | Purpose | Cost |
|---|---|---|---|
| Mobile Framework | React Native + Expo (SDK 51+) | iOS + Android from one codebase | Free |
| Styling | NativeWind v4 | Tailwind CSS classes in React Native | Free |
| Navigation | Expo Router (file-based) | Screen routing and deep links | Free |
| Backend / Database | Supabase | Postgres DB + Auth + Storage + Edge Functions | Free tier |
| AI | Google Gemini API (gemini-1.5-flash) | All AI features | Free tier |
| Build & Deploy | EAS (Expo Application Services) | iOS/Android builds + App Store submission | Free tier |
| Version Control | GitHub | Code storage and history | Free |
| Code Editor | Cursor | AI-assisted development | Free tier |
| App Testing | Expo Go (iPhone app) | Live preview during development | Free |
| App Store | Apple Developer Program | iOS App Store publishing | $99/year |

---

## 2. High-Level Architecture Diagram

```
┌─────────────────────────────────────────────────────┐
│                  USER'S IPHONE                       │
│                                                       │
│  ┌───────────────────────────────────────────────┐   │
│  │         React Native + Expo App               │   │
│  │         (NativeWind / Tailwind styling)        │   │
│  │         (Expo Router navigation)               │   │
│  └───────┬───────────────────────────┬───────────┘   │
│           │                           │               │
└───────────┼───────────────────────────┼───────────────┘
            │ Supabase JS Client        │ Gemini API
            │ (supabase-js)             │ (via Edge Function)
            ▼                           ▼
┌─────────────────────┐    ┌─────────────────────────┐
│      SUPABASE        │    │   SUPABASE EDGE FUNCTION │
│                      │    │   (medlog-ai)            │
│  ┌───────────────┐  │    │   - Receives prompt      │
│  │  PostgreSQL   │  │◄───│   - Calls Gemini API     │
│  │  Database     │  │    │   - Returns AI response  │
│  └───────────────┘  │    │   - API key never exposed│
│  ┌───────────────┐  │    └──────────────┬──────────┘
│  │  Supabase     │  │                   │
│  │  Auth         │  │                   ▼
│  └───────────────┘  │    ┌─────────────────────────┐
│  ┌───────────────┐  │    │   GOOGLE GEMINI API      │
│  │  Supabase     │  │    │   gemini-1.5-flash       │
│  │  Storage      │  │    │   (free tier)            │
│  └───────────────┘  │    └─────────────────────────┘
│  ┌───────────────┐  │
│  │  Row Level    │  │
│  │  Security     │  │
│  └───────────────┘  │
└─────────────────────┘
```

---

## 3. Project Folder Structure

```
medlog/
├── app/                          # Expo Router screens (file-based routing)
│   ├── (auth)/                   # Auth screens (not in tab bar)
│   │   ├── login.tsx
│   │   ├── signup.tsx
│   │   └── forgot-password.tsx
│   ├── (tabs)/                   # Main tab bar screens
│   │   ├── _layout.tsx           # Tab bar configuration
│   │   ├── index.tsx             # Tab 1: Home/Dashboard
│   │   ├── log.tsx               # Tab 2: Log Session
│   │   ├── reflections.tsx       # Tab 3: Reflections
│   │   ├── experiences.tsx       # Tab 4: Experiences
│   │   └── insights.tsx          # Tab 5: AI Insights
│   ├── session/
│   │   ├── [id].tsx              # Session detail view
│   │   └── rate.tsx              # Post-session rating screen (5 sliders)
│   ├── reflection/
│   │   └── [id].tsx              # Full reflection view
│   ├── location/
│   │   └── [id].tsx              # Location detail view
│   ├── export.tsx                # Export screen
│   └── _layout.tsx               # Root layout + auth guard
│
├── components/                   # Reusable UI components
│   ├── ui/                       # Base design system components
│   │   ├── Button.tsx
│   │   ├── Card.tsx
│   │   ├── Badge.tsx
│   │   ├── Pill.tsx
│   │   ├── Slider.tsx
│   │   ├── SearchBar.tsx
│   │   └── ProgressBar.tsx
│   ├── session/
│   │   ├── SessionCard.tsx       # Session list item card
│   │   ├── SessionForm.tsx       # Log session form
│   │   ├── RatingSliders.tsx     # Five rating sliders component
│   │   └── ReflectionPrompts.tsx # Guided prompt cards
│   ├── dashboard/
│   │   ├── HoursRing.tsx         # SVG circular progress ring
│   │   ├── GoalBar.tsx           # AMCAS progress bar
│   │   ├── SpecialtyChip.tsx     # Specialty pill with hours
│   │   └── HeatmapCalendar.tsx   # Activity heatmap
│   ├── insights/
│   │   ├── GapAnalysis.tsx       # Theme gap card
│   │   ├── StoryCard.tsx         # Interview story card
│   │   ├── AMCASWriter.tsx       # AMCAS description generator
│   │   └── AICoachCard.tsx       # Reflection coach nudge
│   └── shared/
│       ├── ScreenHeader.tsx
│       ├── TabBar.tsx            # Sub-tab bar (Timeline/Locations/etc)
│       ├── EmptyState.tsx
│       └── LoadingSpinner.tsx
│
├── lib/                          # Core utilities and services
│   ├── supabase.ts               # Supabase client initialization
│   ├── gemini.ts                 # Gemini API calls (via Edge Function)
│   ├── auth.ts                   # Auth helpers
│   └── export.ts                 # PDF/CSV generation helpers
│
├── hooks/                        # Custom React hooks
│   ├── useSession.ts             # CRUD for sessions
│   ├── useReflections.ts         # Reflections query + search
│   ├── useLocations.ts           # Location grouping
│   ├── useSpecialties.ts         # Specialty aggregation
│   ├── useInsights.ts            # AI insights hooks
│   └── useAuth.ts                # Auth state hook
│
├── stores/                       # Zustand global state
│   ├── authStore.ts              # User auth state
│   ├── sessionStore.ts           # Current session being logged
│   └── uiStore.ts                # UI state (loading, modals)
│
├── types/                        # TypeScript type definitions
│   └── index.ts                  # All shared types (Session, Rating, etc.)
│
├── constants/                    # App-wide constants
│   ├── specialties.ts            # Specialty list
│   ├── themeTags.ts              # Pre-suggested theme tags
│   ├── colors.ts                 # Design token colors
│   └── interviewQuestions.ts     # Pre-loaded interview questions
│
├── supabase/
│   ├── migrations/               # Database schema SQL files
│   │   └── 001_initial_schema.sql
│   └── functions/
│       └── medlog-ai/            # Supabase Edge Function
│           └── index.ts          # Gemini API proxy
│
├── assets/
│   ├── images/
│   ├── fonts/
│   └── icons/
│
├── .env                          # Environment variables (never commit)
├── .env.example                  # Template showing required env vars
├── app.json                      # Expo app configuration
├── tailwind.config.js            # NativeWind / Tailwind config
├── tsconfig.json                 # TypeScript config
└── package.json
```

---

## 4. Authentication Flow

```
App Launch
    │
    ▼
Root Layout (_layout.tsx)
    │
    ├── Check Supabase session
    │       │
    │       ├── Session exists → Route to (tabs)/index (Dashboard)
    │       │
    │       └── No session → Route to (auth)/login
    │
Login Screen
    │
    ├── Email + Password → supabase.auth.signInWithPassword()
    │
    └── Google OAuth → supabase.auth.signInWithOAuth({ provider: 'google' })
            │
            ▼
        Session created → supabase.auth.onAuthStateChange() fires
            │
            ▼
        Redirect to Dashboard
```

---

## 5. Data Flow — Logging a Session

```
User fills Log Session form
    │
    ▼
Tap "Save Session"
    │
    ▼
Validate required fields (date, location, start time, end time)
    │
    ├── Validation fails → Show inline errors
    │
    └── Validation passes
            │
            ▼
        Insert to Supabase: sessions table
        (with user_id from Supabase Auth)
            │
            ▼
        Navigate to rate.tsx (Five Ratings Screen)
            │
            ▼
        User sets 5 sliders (1–10 each)
            │
            ▼
        Update Supabase: sessions table (add ratings)
            │
            ▼
        Trigger Gemini Edge Function:
        POST /functions/v1/medlog-ai
        { action: 'reflection_coach', notes: '...' }
            │
            ▼
        Show AI Reflection Coach bottom sheet
        (2–3 follow-up questions from Gemini)
            │
            ▼
        User answers (optional) → Append to session notes
            │
            ▼
        Navigate back to Dashboard
        (session now visible in recent entries)
```

---

## 6. AI Architecture — Gemini via Edge Function

**Why an Edge Function?**
The Gemini API key must never be exposed in the mobile app bundle. Anyone could decompile the app and steal the key. Instead, all AI calls go through a Supabase Edge Function (a serverless function) that holds the key securely server-side.

```
Mobile App
    │
    │  POST /functions/v1/medlog-ai
    │  Body: { action: 'reflection_coach', data: { notes: '...' } }
    │  Headers: { Authorization: 'Bearer <supabase_anon_key>' }
    │
    ▼
Supabase Edge Function (medlog-ai/index.ts)
    │
    ├── Verify user is authenticated (check JWT)
    │
    ├── Read action from request body
    │
    ├── Build appropriate Gemini prompt based on action:
    │   - 'reflection_coach'     → follow-up question prompt
    │   - 'amcas_writer'         → AMCAS description prompt
    │   - 'interview_answer'     → interview answer prompt
    │   - 'gap_analysis'         → theme gap analysis prompt
    │   - 'terminology'          → term definition prompt
    │   - 'weekly_digest'        → weekly summary prompt
    │   - 'personal_statement'   → theme extraction prompt
    │
    ├── Call Google Gemini API (gemini-1.5-flash)
    │   with GEMINI_API_KEY (stored as Supabase secret)
    │
    └── Return JSON response to mobile app
```

---

## 7. Offline Support Strategy

MedLog must work without an internet connection (students shadow in hospitals with poor WiFi).

- Use **MMKV** (fast local storage) or **WatermelonDB** to cache session data locally
- All session writes go to local cache first, then sync to Supabase when online
- Supabase JS client handles conflict resolution on sync
- AI features gracefully degrade offline (show "AI features require connection" message)
- Search works offline using local cache

---

## 8. State Management

| State Type | Tool | Examples |
|---|---|---|
| Server state | React Query (TanStack Query) | Sessions list, reflections, locations |
| Global UI state | Zustand | Auth user, loading states, modals |
| Local form state | React Hook Form | Log session form, rating sliders |
| Navigation state | Expo Router | Screen stack, params |

---

## 9. Key Dependencies

```json
{
  "expo": "~51.0.0",
  "expo-router": "~3.5.0",
  "react-native": "0.74.x",
  "nativewind": "^4.0.0",
  "tailwindcss": "^3.4.0",
  "@supabase/supabase-js": "^2.43.0",
  "@tanstack/react-query": "^5.0.0",
  "zustand": "^4.5.0",
  "react-hook-form": "^7.51.0",
  "react-native-mmkv": "^2.12.0",
  "expo-secure-store": "~13.0.0",
  "react-native-reanimated": "~3.10.0",
  "react-native-gesture-handler": "~2.16.0",
  "react-native-svg": "15.2.0",
  "victory-native": "^40.0.0",
  "expo-notifications": "~0.28.0",
  "expo-print": "~12.8.0",
  "expo-sharing": "~11.10.0",
  "@expo-google-fonts/inter": "^0.2.3"
}
```

---

## 10. Environment Variables

```bash
# .env (never commit this file)

# Supabase
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Gemini (stored as Supabase secret, NOT in .env)
# Set via: supabase secrets set GEMINI_API_KEY=your-key
```

---

## 11. Security Rules

- **Row Level Security (RLS)** enabled on all Supabase tables
- Every table has a policy: `user_id = auth.uid()` — users can only read/write their own data
- Gemini API key stored only as a Supabase Edge Function secret — never in the app bundle
- Supabase anon key is public (safe to expose) — it only allows what RLS permits
- No sensitive data stored in AsyncStorage — use Expo SecureStore for tokens

---

## 12. Build and Deployment

```
Development
    Cursor (write code) → Expo Go (live preview on iPhone)

Staging / TestFlight
    eas build --platform ios --profile preview
    → Uploads to TestFlight for beta testing

Production / App Store
    eas build --platform ios --profile production
    → Submit to App Store Connect via:
    eas submit --platform ios
```

**eas.json configuration:**
```json
{
  "build": {
    "development": { "developmentClient": true, "distribution": "internal" },
    "preview": { "distribution": "internal" },
    "production": {}
  }
}
```
