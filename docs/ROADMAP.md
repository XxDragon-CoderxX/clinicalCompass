# MedLog — Development Roadmap
**Version:** 1.0  
**Last Updated:** June 2026  
**Developer:** Hem (product owner) + AI (technical director + code generation)  
**Methodology:** Step-by-step instruction — every task is given as an explicit prompt to paste into Cursor  

---

## How This Roadmap Works

- Every phase has a list of tasks
- Every task has a Cursor prompt ready to copy and paste
- Nothing is skipped — every file, every install, every config is spelled out
- When a task is done, move to the next one
- If something breaks, stop and report the error before continuing

---

## Phase 0 — Environment Check
**Goal:** Confirm Mac is ready to build. No code written yet.  
**Time:** 30 minutes  
**Status:** ⬜ Not started

### Task 0.1 — Check if Node.js is installed
Open Terminal on your Mac and run:
```bash
node --version
```
**Expected output:** Something like `v20.x.x` or `v22.x.x`  
**If you get "command not found":** Go to https://nodejs.org → Download the LTS version → Run the installer → Restart Terminal → Run again

### Task 0.2 — Check if Git is installed
```bash
git --version
```
**Expected output:** Something like `git version 2.x.x`  
**If not found:** Run `xcode-select --install` in Terminal → Accept the popup → Wait for install to finish

### Task 0.3 — Check npm version
```bash
npm --version
```
**Expected output:** `10.x.x` or higher. npm comes with Node so this should work if 0.1 passed.

### Task 0.4 — Install Expo CLI globally
```bash
npm install -g expo-cli eas-cli
```
Then verify:
```bash
expo --version
eas --version
```

### Task 0.5 — Download Expo Go on iPhone
Go to the App Store on your iPhone → Search "Expo Go" → Install the free app by Expo  
(You will use this every time to preview the app on your phone)

### Task 0.6 — Log in to GitHub in Terminal
```bash
git config --global user.name "Your Name"
git config --global user.email "your@email.com"
```

---

## Phase 1 — Project Setup
**Goal:** Create the React Native project, connect Supabase, push to GitHub  
**Time:** 2–3 hours  
**Status:** ⬜ Not started  
**Prerequisite:** Phase 0 complete

### Task 1.1 — Create the Expo project

Run in Terminal (navigate to your Desktop or Projects folder first):
```bash
npx create-expo-app@latest medlog --template blank-typescript
cd medlog
```

### Task 1.2 — Install all core dependencies

```bash
npx expo install expo-router react-native-safe-area-context react-native-screens expo-linking expo-constants expo-status-bar
```
```bash
npm install nativewind tailwindcss
```
```bash
npm install @supabase/supabase-js
```
```bash
npm install zustand @tanstack/react-query react-hook-form
```
```bash
npx expo install expo-secure-store expo-notifications expo-print expo-sharing
```
```bash
npm install react-native-reanimated react-native-gesture-handler
```
```bash
npx expo install react-native-svg
```

### Task 1.3 — Configure NativeWind (Tailwind for React Native)

**Cursor Prompt:**
```
Set up NativeWind v4 with Tailwind CSS in my Expo project.

1. Create a tailwind.config.js file at the root with content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"]
2. Create a global.css file at the root with the three Tailwind directives
3. Update app.json to add the expo-router scheme and the metro bundler config for NativeWind
4. Update the root _layout.tsx to import global.css
5. Update babel.config.js to include the NativeWind babel preset

Show me every file that needs to be created or modified.
```

### Task 1.4 — Set up Expo Router file structure

**Cursor Prompt:**
```
Set up Expo Router file-based routing for a React Native app called MedLog.

Create this exact folder and file structure under the /app directory:
- app/_layout.tsx (root layout with auth guard)
- app/(auth)/_layout.tsx
- app/(auth)/login.tsx (empty screen with "Login Screen" placeholder text)
- app/(auth)/signup.tsx (empty screen placeholder)
- app/(tabs)/_layout.tsx (bottom tab bar with 5 tabs: Home, Log, Reflections, Experiences, Insights)
- app/(tabs)/index.tsx (Dashboard — placeholder)
- app/(tabs)/log.tsx (Log Session — placeholder)
- app/(tabs)/reflections.tsx (Reflections — placeholder)
- app/(tabs)/experiences.tsx (Experiences — placeholder)
- app/(tabs)/insights.tsx (AI Insights — placeholder)
- app/session/rate.tsx (Rating sliders screen — placeholder)

Use TypeScript. Use NativeWind className for all styles. 
The tab bar should use these Tabler Icons: 
home (index), plus-circle (log), notebook (reflections), map-pin (experiences), sparkles (insights).
Primary color: #4F46E5 (indigo).
```

### Task 1.5 — Set up Supabase project

1. Go to https://supabase.com → Sign in with GitHub
2. Click "New Project"
3. Name: `medlog`
4. Password: (generate a strong one and save it somewhere)
5. Region: US East (or closest to you)
6. Click "Create new project" → Wait 2 minutes

Then:
1. Go to Project Settings → API
2. Copy "Project URL" and "anon public" key

### Task 1.6 — Connect Supabase to the app

Create a `.env` file at the root of your project:
```
EXPO_PUBLIC_SUPABASE_URL=your_project_url_here
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
```

**Cursor Prompt:**
```
Create a Supabase client file at lib/supabase.ts for a React Native Expo app.

Use @supabase/supabase-js. Read the URL and anon key from:
EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY environment variables.

Use expo-secure-store for the storage adapter instead of AsyncStorage 
(required for React Native). Export a single `supabase` client instance.
```

### Task 1.7 — Create the database schema in Supabase

1. In your Supabase dashboard → Go to SQL Editor
2. Open the file `DATABASE.md` from your project docs
3. Copy each `CREATE TABLE` block one at a time and run them in order:
   - profiles
   - locations
   - physicians
   - sessions
   - session_ratings
   - tags
   - session_tags
   - glossary_terms
   - goals
   - learning_tracker
4. Then run the three VIEW queries
5. Then run all the RLS POLICY queries

### Task 1.8 — Set up Supabase Auth

1. In Supabase dashboard → Authentication → Providers
2. Make sure Email is enabled
3. Enable Google provider (follow the OAuth setup guide in Supabase docs)

**Cursor Prompt:**
```
Create an auth hook at hooks/useAuth.ts for a React Native Expo app using Supabase.

It should:
1. Listen to supabase.auth.onAuthStateChange and store the session in Zustand
2. Export functions: signInWithEmail(email, password), signUpWithEmail(email, password), signOut(), getCurrentUser()
3. Return: { user, session, loading, signIn, signUp, signOut }

Also create the Zustand auth store at stores/authStore.ts with user and session state.
```

### Task 1.9 — Create GitHub repository

1. Go to github.com → New Repository
2. Name: `medlog`
3. Private
4. Do NOT initialize with README (we already have files)
5. Click Create

Then in Terminal:
```bash
git init
git add .
git commit -m "initial project setup"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/medlog.git
git push -u origin main
```

### Task 1.10 — Test live preview on iPhone

Run in Terminal:
```bash
npx expo start
```
Scan the QR code with your iPhone camera → Opens in Expo Go  
You should see the placeholder tab bar with 5 tabs.

**Phase 1 is complete when:** The app opens on your iPhone via Expo Go showing all 5 tabs.

---

## Phase 2 — Core App: Auth + Session Logging
**Goal:** Users can sign up, log in, and log a complete shadowing session with ratings  
**Time:** 2–3 weeks  
**Status:** ⬜ Not started  
**Prerequisite:** Phase 1 complete

### Task 2.1 — Build the Login screen

**Cursor Prompt:**
```
Build the Login screen at app/(auth)/login.tsx for MedLog, a React Native Expo app.

Design requirements:
- MedLog logo/wordmark at the top (text-based, indigo #4F46E5)
- Email input field with validation
- Password input field with show/hide toggle
- "Sign In" button (indigo gradient background)
- "Don't have an account? Sign Up" link
- Google Sign In button
- Forgot password link
- All styled with NativeWind Tailwind classes
- Primary color: #4F46E5 (indigo)
- Background: #F0F2FF (light indigo tint)
- Cards/inputs: white with subtle shadow

Wire up:
- Email/password to supabase.auth.signInWithPassword()
- On success: navigate to /(tabs)/
- Show loading state on button while signing in
- Show error messages inline

Use the useAuth hook from hooks/useAuth.ts
```

### Task 2.2 — Build the Sign Up screen

**Cursor Prompt:**
```
Build the Sign Up screen at app/(auth)/signup.tsx for MedLog.

Fields:
- Full name
- Email
- Password (with strength indicator)
- Confirm password

Wire to supabase.auth.signUp(). On success, create a row in the profiles table
with the user's name and email, then navigate to /(tabs)/.
Same visual design as the login screen.
Use NativeWind for styling. Use react-hook-form for form validation.
```

### Task 2.3 — Build the Log Session form

**Cursor Prompt:**
```
Build the Log Session screen at app/(tabs)/log.tsx for MedLog. This is the most important screen in the app.

The screen has a scrollable form with these sections, all as white cards with subtle shadow (shadow-sm) and rounded-2xl corners, on a #F0F2FF background:

SECTION 1 — "Session Details" card:
- Date picker row (default: today)
- Location row: text input with autocomplete from previously saved locations (query Supabase locations table)
- Physician name row: text input with autocomplete from previously saved physicians
- Specialty row: text input with autocomplete from common specialties list
- Start time picker row
- End time picker row
- Total hours row: auto-calculated from start/end, displayed as a green badge "X hrs auto-calculated"

SECTION 2 — "Type of Experience" card:
- Horizontal pill selectors: Shadowing, Medical Scribing, Med Camp, Volunteer, Research, Clinical Observation
- Only one can be selected at a time. Selected pill: indigo background + white text. Unselected: gray border + gray text.

SECTION 3 — "Reflection Prompts" card:
- Section title: "Reflection"
- 4 tappable prompt cards in indigo-50 background:
  1. "What did you observe today?"
  2. "What surprised you?"
  3. "What did you learn about patient care?"
  4. "Memorable patient interaction?"
- Tapping a prompt expands a text input below it
- Students can answer any or all prompts
- All answers concatenated into the session notes field

SECTION 4 — "Theme Tags" card:
- Multi-select tags: patient communication, ethics, teamwork, leadership, clinical decision-making, compassion, health disparities, critical thinking, diversity, end-of-life care, cultural competency
- Selected tags: indigo background. Unselected: gray border.
- "+ Add custom tag" option

Save button at bottom: indigo gradient, "Save Session"

On save:
1. Validate: date, location, specialty, start time, end time are required
2. Insert into Supabase sessions table (with user_id from auth)
3. Upsert location into locations table if new
4. Upsert physician into physicians table if new
5. Insert session_tags rows for selected tags
6. Navigate to app/session/rate.tsx passing the new session_id

Use react-hook-form for form state. Use NativeWind for all styling.
TypeScript with proper types from types/index.ts.
```

### Task 2.4 — Build the Five Ratings screen

**Cursor Prompt:**
```
Build the post-session rating screen at app/session/rate.tsx for MedLog.

This screen appears immediately after saving a session. It receives a session_id as a route param.

Design: white background, centered content

Header: 
- "Rate this experience" (large bold title)
- "How did [specialty] feel? This helps you compare specialties over time." (subtitle in gray)

Five rating sliders with these labels and descriptions:
1. Work-life balance — "How sustainable did this specialty's lifestyle feel?"
2. Patient interaction — "How much direct patient contact was there?"
3. Stress level — "How intense was the clinical environment?"
4. Pace — "How fast-paced was the work?"
5. Interest level — "How excited are you about this specialty?"

Each slider:
- Label on the left, current value (e.g. "7/10") in indigo on the right
- Slider bar: gray track, indigo fill, indigo thumb
- Range: 1–10
- Default value: 5
- Left endpoint label (e.g. "Very poor") and right endpoint label (e.g. "Excellent")

"Save Ratings" button at bottom (indigo gradient)

On save:
1. Insert into session_ratings table: { session_id, user_id, work_life_balance, patient_interaction, stress_level, pace, interest_level }
2. Call the AI reflection coach (POST to Supabase Edge Function /functions/v1/medlog-ai with action: 'reflection_coach' and the session notes)
3. Show the AI response in a bottom sheet modal with 2–3 follow-up questions
4. Each question has a text input below it. User can answer or skip.
5. If answered, update the session's ai_coach_answers field in Supabase
6. "Done" button dismisses the modal and navigates to /(tabs)/ (Dashboard)

Use NativeWind. TypeScript. Use @gorhom/bottom-sheet for the modal.
```

### Task 2.5 — Build the Dashboard screen

**Cursor Prompt:**
```
Build the Dashboard home screen at app/(tabs)/index.tsx for MedLog.

Fetch data from Supabase:
- dashboard_summary view (total_sessions, total_hours, specialty_count, reflection_count)
- profiles table (amcas_goal_hrs)
- sessions table: 3 most recent sessions with their ratings and tags

Layout (scroll view, background: #F0F2FF):

1. HERO SECTION — indigo-to-violet gradient background (#3730A3 → #7C3AED):
   - Top row: "Good morning, [first name] 👋" + notification bell button
   - Floating white card with:
     - Left: SVG circular progress ring showing total_hours / amcas_goal_hrs as percentage
       Ring: 78px diameter, indigo stroke, gray track, percentage in center
     - Right: "142" large bold number, "shadowing hours" label, "toward 200h AMCAS goal" sub-label
     - Bottom row inside card: 3 mini stats: Sessions | Specialties | Reflections

2. CONTENT (white padding 20px, gap between sections 18px):
   
   Quick actions — 3 buttons in a row:
   - "+ Log Session" (indigo icon, navigates to log tab)
   - "📓 Reflections" (green icon, navigates to reflections tab)  
   - "✨ AI Insights" (violet icon, navigates to insights tab)

   Goal progress card:
   - "AMCAS Goal Progress" + "142 / 200 hrs"
   - Indigo gradient progress bar
   - "🔥 On track — [dynamic message based on pace]"

   Specialties explored:
   - Horizontal scroll of specialty chips, each showing name and hours
   - Each chip has a colored dot (different color per specialty)

   Recent sessions (last 3):
   - Each as a card: location name, date, hours badge, note preview, tags
   - Five rating mini bars (tiny 3px bars showing each rating 1–10)

Use React Query to fetch data. Show loading skeletons while fetching.
Refresh on pull-to-refresh. NativeWind styling. TypeScript.
```

**Phase 2 is complete when:** You can sign up, log in, log a full session, rate it, see AI coach questions, and view the dashboard with your data.

---

## Phase 3 — Organization, Search & Insights Screens
**Goal:** Reflections screen, Experiences screen (Timeline/Locations/Specialties), search  
**Time:** 1–2 weeks  
**Status:** ⬜ Not started  
**Prerequisite:** Phase 2 complete

### Task 3.1 — Build the Reflections screen with search
### Task 3.2 — Build the Experiences screen (Timeline tab)
### Task 3.3 — Build the Experiences screen (Locations tab)
### Task 3.4 — Build the Experiences screen (Specialties tab with radar chart)
### Task 3.5 — Build the full-text search with filters

*(Detailed Cursor prompts provided when Phase 2 is complete)*

---

## Phase 4 — AI Features
**Goal:** All 7 AI features working via Supabase Edge Function + Gemini  
**Time:** 1–2 weeks  
**Status:** ⬜ Not started  
**Prerequisite:** Phase 3 complete

### Task 4.1 — Deploy the Supabase Edge Function
### Task 4.2 — Build the AI Insights screen
### Task 4.3 — AMCAS description writer
### Task 4.4 — Interview answer generator
### Task 4.5 — Gap and pattern spotter
### Task 4.6 — Personal statement theme extractor
### Task 4.7 — Weekly digest with push notifications

*(Detailed Cursor prompts provided when Phase 3 is complete)*

---

## Phase 5 — Export & Polish
**Goal:** PDF export, onboarding, CSV import, app icon, splash screen  
**Time:** 1 week  
**Status:** ⬜ Not started  
**Prerequisite:** Phase 4 complete

### Task 5.1 — Build the export screen (PDF, Word, CSV)
### Task 5.2 — Interview prep sheet export
### Task 5.3 — Onboarding flow (3 intro screens)
### Task 5.4 — CSV import from existing spreadsheet
### Task 5.5 — App icon and splash screen design
### Task 5.6 — Privacy policy page (required for App Store)
### Task 5.7 — Performance audit and bug fixes

*(Detailed Cursor prompts provided when Phase 4 is complete)*

---

## Phase 6 — App Store Launch
**Goal:** Live on the iOS App Store  
**Time:** 1 week  
**Status:** ⬜ Not started  
**Prerequisite:** Phase 5 complete

### Task 6.1 — Create Apple Developer account ($99/year)
1. Go to https://developer.apple.com/programs/enroll/
2. Sign in with your Apple ID
3. Enroll as an Individual
4. Pay $99 — this unlocks App Store submissions

### Task 6.2 — Configure EAS Build
```bash
eas login
eas build:configure
```

### Task 6.3 — Build for TestFlight (beta testing)
```bash
eas build --platform ios --profile preview
```
Upload to TestFlight via App Store Connect — test on your own device first.

### Task 6.4 — Submit to App Store
```bash
eas build --platform ios --profile production
eas submit --platform ios
```

### Task 6.5 — App Store Connect setup
- App name: MedLog
- Subtitle: Shadowing Hours & Reflections
- Category: Medical
- Screenshots (6.5" iPhone required)
- App description
- Keywords: shadowing, pre-med, AMCAS, medical school, clinical hours
- Privacy policy URL (required)
- Age rating: 4+

### Task 6.6 — Apple review
Typical wait: 1–3 days. Apple may ask for additional information. Respond promptly.

**Phase 6 is complete when:** MedLog is live on the App Store.

---

## Reference: Common Commands

```bash
# Start development server
npx expo start

# Start with cache cleared (use when something weird happens)
npx expo start --clear

# Install a new package
npx expo install package-name

# Build for iOS TestFlight
eas build --platform ios --profile preview

# Build for production
eas build --platform ios --profile production

# Submit to App Store
eas submit --platform ios

# Deploy Supabase Edge Function
supabase functions deploy medlog-ai

# Set Gemini API key as Supabase secret (never put in .env)
supabase secrets set GEMINI_API_KEY=your-key-here

# Push code to GitHub
git add .
git commit -m "description of what you built"
git push
```

---

## Reference: Useful Links

| Resource | URL |
|---|---|
| Supabase Dashboard | https://supabase.com/dashboard |
| Expo Documentation | https://docs.expo.dev |
| Expo Router Docs | https://docs.expo.dev/router/introduction |
| NativeWind Docs | https://www.nativewind.dev |
| EAS Build Docs | https://docs.expo.dev/build/introduction |
| Google AI Studio (Gemini key) | https://aistudio.google.com |
| Apple Developer | https://developer.apple.com |
| App Store Connect | https://appstoreconnect.apple.com |
| Tabler Icons (for React Native) | https://tabler.io/icons |
```
