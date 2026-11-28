# DevPractice — Planned Changes & Sequential Implementation Roadmap

**Created:** 2026-11-28  
**Project:** `/Applications/Agents/DEVSTART /DevPractice`  
**Purpose:** Complete theoretical analysis and ordered step-by-step implementation plan before writing any code. Each step below can be executed one by one via dedicated prompts.

---

## 1. Current Codebase Analysis (Root Causes Identified)

1. **Authentication Split-Brain (`AuthContext` vs. `middleware.ts`):**
   - `src/context/AuthContext.tsx` stores sessions in `localStorage` (`devpractice_session`) and sets a client cookie (`devpractice_token`), whereas `src/middleware.ts` validates **Supabase (`supabase.auth.getUser()`)** or **NextAuth JWT (`getToken()`)**.
   - As a result, a user who logs in via the client form appears logged in on the UI (showing the username and **Log Out** button), but gets blocked/redirected when navigating to protected routes (`/dashboard`, `/problems`, `/practice`, etc.).

2. **Navbar Links & Redirect Loop When Logged In:**
   - `src/components/layout/Navbar.tsx` uses landing-page hash links (`/#home`, `/#practice-modes`, `/#ai-assistant`, `/#placement-tracks`) and hides itself completely on `/dashboard` (`if (pathname?.startsWith('/dashboard')) return null;`).
   - Meanwhile, `src/app/(marketing)/page.tsx` (`LandingPage`) automatically redirects authenticated users away from `/` to `/dashboard`.
   - Therefore, clicking **Home**, **Practice Modes**, **AI Assistant**, or **Placement Tracks** while logged in either loops or fails to navigate to the intended feature.

3. **Missing "Problems" Section in Navbar & Hardcoded Challenges:**
   - `Navbar.tsx` does not have a **Problems** link.
   - `src/app/(app)/problems/page.tsx` currently displays a basic 2-column card grid backed by `problemRepository` falling back to hardcoded `DEFAULT_CHALLENGES`.
   - `src/app/(admin)/admin/problems/page.tsx` is currently a static placeholder with no form or API to create/manage problems.
   - `supabase/migrations/0001_initial_schema.sql` (`problems` table) has `difficulty` (`Easy`, `Medium`, `Hard`) and `mode`, but lacks a **`category` / `track`** column (e.g., `web-development`, `full-stack`, `ai`, `machine-learning`).

4. **IDE Workspace & AI Chatbot Toggle Behavior:**
   - `src/features/workspace/components/IDEWorkspace.tsx` defaults `leftSidebarTab` to `'files'` instead of `'details'` (the question), and defaults `showAiAssistant` to `true` instead of letting the user open the AI Chatbot on demand via the toggle button.

---

## 2. Sequential Implementation Plan (Step-by-Step)

Execute these steps **in exact order** so each layer builds cleanly on the previous one:

---

### Step 1: Unify Authentication & Session Guard (`AuthContext` + `NextAuth` / `Supabase` + `middleware.ts`)
- **Problem:** Client-side `localStorage` login does not create a server-readable session cookie, causing `middleware.ts` to reject or redirect logged-in users.
- **Theoretical Change:**
  - Align `AuthContext.tsx`, `/login`, and `/signup` to authenticate through NextAuth (`signIn('credentials', ...)` / OAuth) or Supabase Auth so a real, verifiable session cookie is always issued.
  - Ensure `middleware.ts` and `ProtectedRoute.tsx` agree on the exact same session state, eliminating redirect loops.
  - Verify that logging in properly redirects to the intended destination (or Homepage/Dashboard) and that clicking **IDE Workspace**, **Dashboard**, or **Log Out** in the username dropdown works reliably.

---

### Step 2: Fix Navbar Behavior & Logged-In Routing (`Navbar.tsx` & `(marketing)/page.tsx`)
- **Problem:** Clicking **Home**, **Practice Modes**, **AI Assistant**, or **Placement Tracks** in the Navbar does not navigate properly when logged in, and the Navbar disappears on `/dashboard`.
- **Theoretical Change:**
  - Keep `Navbar` consistently accessible (or provide unified top navigation across app pages) so users never lose navigation context.
  - Route logged-in Navbar links to real app routes instead of landing-page hash anchors:
    - **Home** → `/` (or `/dashboard` as the authenticated home, without trapping the user in broken hash links)
    - **Problems** → `/problems` *(newly added Navbar item)*
    - **Practice Modes** → `/practice` (resolving cleanly to the Practice view)
    - **AI Assistant** → `/dashboard?tab=AI%20Assistant` (or dedicated AI view)
    - **Placement Tracks** → `/assessments` (proctored mocks / placement tracks)
  - Ensure the **username dropdown** cleanly opens **IDE Workspace** (`/problems/[slug]` or `/dashboard?view=ide`), **Dashboard**, **Learning Goal**, and **Log Out**.

---

### Step 3: Extend Database Schema & Types for Problem Categories (`supabase/` & `src/types/`)
- **Problem:** Problems need to be categorized by **Difficulty** (`Easy`, `Medium`, `Hard`) and **Type / Domain** (`Web Development`, `Full Stack Development`, `AI`, `Machine Learning`), with **Web Development** as the initial focus.
- **Theoretical Change:**
  - Add a new SQL migration (`supabase/migrations/0002_problem_categories.sql`) adding a `category` column (e.g., `'web-development' | 'full-stack' | 'ai' | 'machine-learning'`) and `tags` / `starter_instructions` to `public.problems`, plus admin write RLS policies.
  - Update `src/types/database.types.ts`, `src/types/ide.ts`, and `src/lib/validation/problem.ts` to include `category` and difficulty/type validation.
  - Remove reliance on hardcoded `DEFAULT_CHALLENGES` for problem listings so problems come strictly from the database (managed via Admin).

---

### Step 4: Build Admin Problem Management (`/admin/problems` & Admin API)
- **Problem:** Problems must NOT be hardcoded by the assistant; they must be added and managed by an admin through the Admin page.
- **Theoretical Change:**
  - Create server-side Admin API routes (e.g., `POST /api/admin/problems`, `PATCH /api/admin/problems/[id]`, `DELETE /api/admin/problems/[id]`) protected by role-based authorization (`instructor` / `org_admin` / `platform_admin`).
  - Build `src/app/(admin)/admin/problems/page.tsx` with a structured form to create, edit, and publish problems:
    - Title, Slug, Description, Instructions
    - **Category / Track:** `Web Development` (default/primary), `Full Stack Development`, `AI`, `Machine Learning`
    - **Difficulty:** `Easy`, `Medium`, `Hard`
    - **Language & Starter Files** (multi-file code templates)
    - **Sample Test Cases** & **Hidden Test Cases**

---

### Step 5: Build LeetCode-Style Problems Listing Page (`/problems`)
- **Problem:** Users need a dedicated LeetCode-style problem browser reachable from the **Problems** option in the Navbar, filterable by level and domain, starting with Web Development.
- **Theoretical Change:**
  - Upgrade `src/server/repositories/problem.repository.ts` and `src/server/services/problem.service.ts` to query published problems from Supabase with filtering by `category`, `difficulty`, `language`, and search text (no hardcoded mock problems).
  - Redesign `src/app/(app)/problems/page.tsx` (and feature components under `src/features/problems/`) as a clean **LeetCode-style problem table/list**:
    - Category tabs: **Web Development** (active default), **Full Stack**, **AI**, **Machine Learning**
    - Difficulty filter pills: **All**, **Easy**, **Medium**, **Hard**
    - Search bar + status/title/difficulty/language columns
    - Clicking any problem row navigates directly to `/problems/[slug]`.

---

### Step 6: Configure Problem IDE Layout & AI Chatbot Toggle (`/problems/[slug]` & `IDEWorkspace.tsx`)
- **Problem:** When clicking a problem, the IDE must load with the **Question on the left**, **Code Editor / IDE on the right**, and an **AI Chatbot toggle button** that opens/closes the AI Assistant panel on click.
- **Theoretical Change:**
  - Update `src/features/workspace/components/IDEWorkspace.tsx` (and `/problems/[slug]/page.tsx`):
    - Fetch the selected problem by `slug` from the database (via `problemService.getProblemBySlug(slug)`).
    - Default the left panel (`leftSidebarTab`) to **`'details'`** (`ChallengeDetailsPanel`) so the problem statement, examples, and constraints appear immediately on the left, with a tab to switch to `Files`.
    - Display the Monaco Code Editor, Run/Submit toolbar, and Output/Test Results panel on the right/center.
    - Default `showAiAssistant` to **`false`** (hidden initially) and wire the **AI Chatbot Toggle Button** (`AiToggle` in the workspace header/toolbar) so clicking it toggles the `AIAssistantPanel` open and closed smoothly.

---

### Step 7: End-to-End Verification & Testing
- **Theoretical Change:**
  - Verify TypeScript compilation (`tsc --noEmit`) and production build (`npm run build`).
  - Test the complete user flow:
    1. Log in → redirected cleanly, Navbar shows username dropdown + **Problems** + working navigation links.
    2. Admin creates a **Web Development** (`Easy`/`Medium`/`Hard`) problem in `/admin/problems`.
    3. User opens **Problems** from Navbar → filters by **Web Development** and difficulty → clicks the problem.
    4. `/problems/[slug]` loads with Question on the left, IDE on the right, and AI Chatbot appearing when the toggle button is clicked.





You are working on DevPractice, a LeetCode-style "find and fix the bug" coding
platform. Project root: /Applications/Agents/DEVSTART /DevPractice

Stack: Next.js 15 (App Router), React 19, TypeScript, Tailwind, Supabase
(Postgres + Auth + RLS), Monaco editor, Piston for code execution.

Architecture rules (do not break):
- Routes -> services (src/server/services) -> repositories (src/server/repositories).
  Only repositories talk to Supabase.
- Features live in src/features/*. Features never import each other directly.
- Server-only code never gets imported into client components.
- Hidden test cases must NEVER reach the browser. Only is_hidden = false tests
  may be sent to the client.
- Do NOT hardcode problems, demo data, or fake results. Problems come from the DB.
- Every API route must check auth; admin routes must check role server-side.
- Validate all input with zod (src/lib/validation).

Working rules:
1. Before editing, read the relevant existing files and summarize what you found.
2. Make the smallest change that fully solves the step. No unrelated refactors.
3. After finishing, run `npx tsc --noEmit` and `npm run build`; fix all errors.
4. Finish with: files changed, what changed and why, how to test manually,
   and anything left unresolved.
5. Do NOT start the next step. Stop and wait for my next prompt.


STEP 1: Unify authentication on Supabase Auth.

PROBLEM
AuthContext.tsx stores the session in localStorage (devpractice_session) and a
client cookie (devpractice_token), but middleware.ts validates Supabase
(supabase.auth.getUser()) or a NextAuth JWT. A user can look logged in on the UI
and still be redirected away from /dashboard, /problems, /practice, etc.

TASK
1. Audit: list every file touching auth (AuthContext, ProtectedRoute, session.ts,
   login/signup pages, middleware.ts, lib/auth.ts, NextAuth route, SocialButtons).
   Show me the audit before changing anything.
2. Make Supabase Auth the ONLY auth system:
   - Use @supabase/ssr with lib/supabase/client.ts and server.ts.
   - login: supabase.auth.signInWithPassword; signup: signUp; OAuth (Google,
     GitHub, Azure): signInWithOAuth with redirect to /auth/callback.
   - Implement/verify src/app/auth/callback/route.ts (code exchange).
   - Rewrite AuthContext.tsx to subscribe to onAuthStateChange and expose
     { user, profile, loading, signIn, signUp, signOut }. Remove all localStorage
     session and manual token-cookie logic.
   - middleware.ts: refresh session via Supabase, protect app routes, redirect
     unauthenticated users to /login?redirect=<path> (relative paths only, keep
     the open-redirect validation).
   - ProtectedRoute.tsx must read the same AuthContext state so UI and
     middleware always agree.
3. Remove NextAuth (package, route handler, DEMO_USERS, src/lib/session.ts) once
   nothing references them. Clean .env.example accordingly.
4. Ensure a profiles row exists after signup (DB trigger on auth.users in a new
   migration, or an upsert in the callback). Verify role defaults to 'student'.

ACCEPTANCE CRITERIA
- Login via email and OAuth yields a real server-readable session.
- Visiting /dashboard, /problems, /practice while logged in never bounces.
- Logged-out visits redirect to /login?redirect=... and return after login.
- Log Out clears the session everywhere (UI + server).
- grep finds no references to next-auth, DEMO_USERS, devpractice_session,
  devpractice_token.





  STEP 2: Fix Navbar behavior and logged-in routing.

PROBLEM
Navbar.tsx uses landing hash links (/#home, /#practice-modes, /#ai-assistant,
/#placement-tracks) and returns null on /dashboard. The landing page redirects
authenticated users to /dashboard, so these links loop or do nothing when logged in.

TASK
1. Read Navbar.tsx, (marketing)/page.tsx, and the (app) layout. Summarize first.
2. Make the Navbar render on every page, including /dashboard and app routes
   (no `return null` on /dashboard). Prefer one shared navigation in the (app)
   layout for authenticated pages and the marketing navbar for public pages, with
   no duplicated nav markup.
3. Logged-in link map (use next/link, not hash anchors):
   - Home -> /dashboard
   - Problems -> /problems  (NEW item)
   - Practice Modes -> /practice
   - AI Assistant -> /dashboard?tab=AI%20Assistant (or a dedicated route if one exists)
   - Placement Tracks -> /assessments
   Logged-out visitors keep the landing hash links.
4. Username dropdown: IDE Workspace, Dashboard, Learning Goal, Log Out. Each must
   navigate or act correctly. Log Out uses signOut from AuthContext.
5. Highlight the active link using usePathname. Keep mobile menu working.
6. Remove any redirect loop between "/" and "/dashboard".

ACCEPTANCE CRITERIA
- Every navbar item works when logged in and when logged out.
- Navbar is visible on /dashboard, /problems, /practice, /assessments.
- No console errors, no redirect loops, active-state highlighting is correct.







STEP 3: Extend the database schema and types for problem categories.

CONTEXT
problems currently has difficulty (Easy/Medium/Hard) and mode but no category.
Problems must be classifiable by DIFFICULTY and by CATEGORY (track):
web-development (primary/default), full-stack, ai, machine-learning.

TASK
1. Read supabase/migrations/0001_initial_schema.sql, types/database.types.ts,
   types/ide.ts, lib/validation/problem.ts, problem.repository.ts,
   problem.service.ts.
2. Create supabase/migrations/0002_problem_categories.sql:
   - Create enum problem_category ('web-development','full-stack','ai','machine-learning').
   - ALTER problems: add category (NOT NULL, default 'web-development'),
     tags text[] default '{}', instructions text, ensure difficulty is constrained.
   - Add indexes on (published, category, difficulty) and slug (unique).
   - RLS: published problems readable by authenticated users; INSERT/UPDATE/DELETE
     on problems, problem_files, test_cases only for admin roles
     (instructor / org_admin / platform_admin) via profiles.role.
   - test_cases with is_hidden = true remain unreadable by clients. Provide a view
     (e.g. sample_test_cases) exposing only non-hidden tests.
3. Update database.types.ts (regenerate if the CLI is available, else edit by hand
   consistent with the migration), types/ide.ts, and zod schemas in
   lib/validation/problem.ts with category and difficulty enums shared across
   forms, API and DB mapping.
4. Remove DEFAULT_CHALLENGES as a source for listings. The repository must read
   from Supabase only. Keep a clear empty state if no problems exist. Do not seed
   fake problems.

ACCEPTANCE CRITERIA
- Migration applies cleanly on a fresh DB and on top of 0001.
- A non-admin cannot write to problems; a student cannot read hidden tests.
- tsc passes; no import of DEFAULT_CHALLENGES remains in listing code.
- Provide the exact command to apply the migration.





STEP 4: Build admin problem management.

CONTEXT
Problems must be created by an admin through the UI, never hardcoded. Allowed
roles: instructor, org_admin, platform_admin.

TASK
1. API routes (server-side role check on EVERY handler, zod-validated):
   - POST   /api/admin/problems
   - PATCH  /api/admin/problems/[id]
   - DELETE /api/admin/problems/[id]
   - GET    /api/admin/problems (includes unpublished, for the admin table)
   Route -> problem.service -> problem.repository. Use the service-role client
   (lib/supabase/admin.ts) only inside the repository and only after the role
   check passes.
2. Replace the placeholder in src/app/(admin)/admin/problems/page.tsx with:
   - A table of all problems (title, category, difficulty, published, updated).
   - A create/edit form (put components in src/features/admin/):
     title, slug (auto-generated from title, editable, unique check),
     description (markdown), instructions, category (default Web Development),
     difficulty, tags, ai_enabled toggle, published toggle,
     language + multi-file starter code (buggy code) editor using Monaco,
     sample test cases and hidden test cases (add/remove rows: input, expected
     output, is_hidden).
   - Delete with confirmation; publish/unpublish toggle.
3. Admin layout/middleware must block non-admins (redirect to /dashboard) and
   the API must still enforce it independently.
4. Loading, error and success states, with inline field validation messages.

ACCEPTANCE CRITERIA
- Admin can create, edit, publish, unpublish and delete a problem end-to-end.
- A student calling /api/admin/* directly gets 403.
- Hidden tests are stored but never returned by any student-facing endpoint.
- A problem cannot be published without at least one starter file and one test case.



STEP 5: Build the LeetCode-style problems listing at /problems.

TASK
1. Update problem.repository.ts / problem.service.ts: query published problems
   from Supabase with filters category, difficulty, language, search text, plus
   pagination. Return only listing fields (id, slug, title, difficulty, category,
   tags, languages, user's solved status). No mock data.
2. Redesign src/app/(app)/problems/page.tsx as a server component (thin) that
   renders components from src/features/problems/:
   - Category tabs: Web Development (default active), Full Stack, AI,
     Machine Learning.
   - Difficulty pills: All, Easy, Medium, Hard (color coded).
   - Search input (debounced) and a table/list with columns:
     Status, Title, Difficulty, Language(s), Tags.
   - Whole row links to /problems/[slug].
   - Filters stored in URL search params so views are shareable and
     back-button friendly.
   - Loading skeletons, empty state ("No problems yet"), and error state.
3. Status comes from user_progress (solved / attempted / unsolved) for the
   current user, using the Supabase RLS-safe query.
4. Match the existing dark/light theme and component style.

ACCEPTANCE CRITERIA
- Filtering by category + difficulty + search works and survives page reload.
- Clicking a row opens /problems/[slug].
- No hardcoded problem anywhere in the listing path.
- Performs well: a single query, indexed columns, no N+1.





STEP 7: End-to-end verification. Do not add features; only fix defects found.

1. Run `npx tsc --noEmit` and `npm run build`. Fix every error and warning
   that affects behavior.
2. Walk through this flow and report pass/fail for each item (with fixes):
   a. Sign up and log in -> lands on /dashboard, navbar shows username dropdown,
      Problems, and all links work; Log Out works.
   b. As admin, create a Web Development problem for each of Easy, Medium and
      Hard at /admin/problems, publish them.
   c. As student, open Problems -> filter Web Development + difficulty -> search
      -> open a problem.
   d. /problems/[slug] shows the question left, the IDE right, and the AI toggle
      opens and closes the chatbot.
   e. Student hitting /admin/* and /api/admin/* is blocked.
   f. Hidden tests never appear in any client response.
3. Grep for leftovers: next-auth, DEMO_USERS, DEFAULT_CHALLENGES, devpractice_token.
4. Output a final checklist table and a list of known issues for the next phase
   (real execution via Piston, then restricted AI).