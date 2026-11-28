# Handoff — Runman coach hub

For the next agent picking this up. Read this first, then [`product-plan.md`](product-plan.md) (what to build and why) and [`product-assessment.md`](product-assessment.md) (what a real runner hit). Written Nov 28, 2026.

---

## 0. TL;DR

- **Goal:** turn Runman from a training dashboard into a coach hub. It already has data ingestion, sign-in and a UI theme. Next it needs a goal and a persisted plan, a daily answer, and a coach the runner can talk to through (a) an in-app chat on their own API key, (b) a Claude custom connector, and (c) a ChatGPT connector. See plan §4.
- **State:** a large batch of work is **uncommitted** in `~/runman` and `~/runcoach` (§2). Tests pass: 144 in runman. Database migration `0002` **has been applied to the production Supabase project**.
- **Your first job:** get the owner's go-ahead to commit and open a PR, then start **Phase 0** (plan §5): auto-sync cron, plan-generation fixes, the Records/Plan curve-fit disagreement, wellness ingest.

---

## 1. Repos and how they fit

| Repo | Path | What it is |
|---|---|---|
| `varun-gangadharan/runman` | `~/runman` | Web app (React + Vite + MUI) in `apps/web`, Vercel functions in `api/`, shared science in `packages/core` (`@runman/core`), Supabase migrations in `supabase/` |
| `varun-gangadharan/runcoach` | `~/runcoach` | MCP server exposing the runner's data as tools; it vendors runman as a git **submodule** (`vendor/runman`) for `@runman/core` |

Live sites: runman at `runman-pied.vercel.app`, runcoach at `runcoach-ruby.vercel.app/mcp`. Both read the same Supabase project, `kftyeqvtjebfclsgxqft`.

> ⚠️ **The live runman deployment runs UI that is not in git:** a dashboard with a "Load trend" chart and an "Acute : Chronic" tile. Deploying `main` will replace it. Ask the owner whether that code exists anywhere before deploying.

---

## 2. What this session changed (all uncommitted)

### Data sources and accounts (runman)
- **Strava is dead for everyone:** the Strava API app is "inactive" until the owner pays. Sync returns `application_inactive` (503). Already-synced history is kept.
- **Intervals.icu connector:** `api/_lib/intervals.js` is the client (Basic auth `API_KEY:<key>`, athlete id `0`). `api/connections.js` handles connect, list and disconnect; the key is verified before it's stored. `api/_lib/sources.js` holds the per-source sync routines. `api/sync.js` now syncs every connected source independently and reports each one separately.
- **Credentials at rest:** `api/_lib/crypto.js` encrypts with AES-256-GCM using the new env var `CONNECTIONS_ENCRYPTION_KEY` (32 bytes, base64).
- **Cross-source dedup:** `packages/core/src/dedup.ts` treats two activities as the same run when they start within 180 s and their distances are within 5% (150 m floor). `saveActivities` sets `duplicate_of` on the newcomer, and **every read filters `duplicate_of is null`**. That includes RunCoach (`~/runcoach/src/data/supabaseRepository.ts`, its only change).
- **Intervals mapper:** `packages/core/src/intervals.ts` prefixes ids with `icu:`, skips Strava stubs, and never treats a time without a time zone as UTC.
- **Runman's own accounts:** `api/auth/identity.js` uses Supabase Auth for email magic links, 6-digit codes, and Google/Apple. The Google/Apple buttons appear only when that provider is enabled in Supabase. Every path ends in Runman's own signed httpOnly cookie. When the runner is already signed in, the new login is **linked** to the current athlete instead of creating a new one.
- **Strava callback** (`api/auth/callback.js`) now links Strava to the signed-in account. It refuses with `strava_linked_elsewhere` if that Strava account belongs to another athlete.
- **Migration** `supabase/migrations/0002_accounts_and_sources.sql` adds `athletes.auth_user_id/email/strava_athlete_id`, a `connections` table, and `activities.source` and `activities.duplicate_of`. It only adds things. **It has been applied in prod.**
- **UI:** `pages/Login.jsx` (email first, then Google/Apple, then Strava), `pages/AuthEmail.jsx` (the `/auth/email` callback), `components/Connections.jsx` (data sources card on Profile and in the empty state), and `hooks/useDataGate.jsx` (the empty state).
- **Local dev:** `scripts/dev-api.mjs` serves the `api/` functions on :3001 without the Vercel CLI. Run `npm run dev:api` alongside `npm run dev`.
- `api/import.test.js` moved to `api/_lib/` so it doesn't count as a Vercel function.

### Night Run redesign (runman)
- Built with the VibeCurb `visual-redesign` skill, installed in `.claude/skills/`. All logic is untouched; the restyle runs through the theme.
- `apps/web/src/theme/tokens.js` holds the single source of colors, fonts, easings and chart colors. `theme/theme.js` is the MUI theme (glass surfaces, coral `#FF6B5B`, mint `#5EEAD4`, Sora/Inter/JetBrains Mono). `theme/night.css` adds the background glow, grain, staggered entry motion and reduced-motion handling.
- The charts in `pages/Analytics.jsx` and `pages/Records.jsx` read colors from `chart` tokens. `components/StatCard.jsx` uses instrument-style readouts. **The Dashboard is now a hero:** `pages/Dashboard.jsx` shows a 1–3 word status ("Building.") over `components/HeroCurve.jsx`, which draws the athlete's 120-day fitness curve as an animated SVG (draws in, light streak, pulse at today; renders still under reduced motion). All the metric cards sit behind "See the numbers". `components/Navbar.jsx` has the frosted bar, active pill, and a wrapping scrollable nav on mobile.

### Docs
`docs/product-assessment.md`, `docs/product-plan.md`, and this file.

---

## 3. Running it locally

```bash
cd ~/runman && npm install
npm test                 # core + api + web; must stay green
npm run dev:api          # :3001 functions (reads .env.local)
npm run dev              # :3000 web, proxies /api → :3001
```

`.env.local` is gitignored and already exists. It has the Supabase URL and service key, `SESSION_SECRET`, `CONNECTIONS_ENCRYPTION_KEY`, and `APP_URL=http://localhost:3000`. The Strava id and secret are blank on purpose. Production needs `CONNECTIONS_ENCRYPTION_KEY` added in Vercel before the new code deploys.

In this desktop app, the preview servers are named `runman-api` and `runman-web` in `~/.claude/launch.json`.

**Test data in the prod DB:** an auth user `runman-local-test@example.com` and its athlete row (a UUID id), holding 356 activities imported from the owner's Garmin history (Jan–Nov 2026, `source='import'`, ids `garmin:<id>`). It's useful for local testing. Delete it if the owner asks.

**Supabase dashboard state:**
- The redirect URL `http://localhost:3000/auth/email` is allowlisted. Add the production URL before deploying.
- Only email auth is enabled. Google and Apple need provider setup (Apple needs a paid Apple Developer account).
- The 6-digit code only appears in emails once the Magic Link template includes `{{ .Token }}`.
- Supabase's built-in email sender is heavily rate-limited, so production needs custom SMTP.

---

## 4. Conventions in this codebase (follow them)

- **Show your work:** every computed value carries `method`, `confidence` and `explanation` (`Derived<T>` in `packages/core/src/types.ts`). UI and tools surface them. Refusing is valid output.
- **Tool output is prose, not JSON** (see the RunCoach README). **Tools never take an athlete id**: the athlete always comes from the authenticated key or session.
- **Env:** `requireEnv` throws by name, and nothing has a default (`api/_lib/env.js`).
- **Database:** RLS is on and has no anon or authenticated policies. Only the service role reaches the database, through `api/`. New tables keep this posture.
- **Tests:** `node --test` for core and api, Vitest for web. Fixtures live in `packages/core/test/fixtures.ts` and RunCoach shares them. Comments explain *why*, often naming the bug they prevent. Match that style.
- **Vercel Hobby allows 12 functions per deployment, and runman is at 11.** Adding endpoints means consolidating into a router (for example `api/[...route].js`) or the owner moving to Pro. Ask first.
- **Styling:** use theme tokens, never literal colors in components.

---

## 5. Known bugs and debt (from the audit)

| Issue | Where |
|---|---|
| Records says "curve fitted, 4 efforts, R² 0.996" while Plan says "not enough distances… Riegel". The plan's own footer then says it fitted the curve. | `packages/core/src/racePrediction.ts`, `trainingPlan.ts`, `performance.ts`; `pages/Records.jsx`, `pages/TrainingPlan.jsx` |
| Plan peaks at 148 km/wk for a half marathon from 92.5 km/wk, and the long run stays flat at 23.2 km for 14 weeks | `packages/core/src/trainingPlan.ts` |
| Records use whole-activity distances (bands like 2.1 km, 8.9 km), and a treadmill run is the 1-mile "PR" | `packages/core/src/performance.ts` |
| The Analytics load chart shows only Fitness; the Fatigue line seems missing (unverified) | `pages/Analytics.jsx` |
| React missing-`key` warning | `pages/TrainingPlan.jsx` |
| Sync is manual only | none yet; Phase 0.1 |
| Intervals.icu asks multi-user apps to use OAuth, not personal keys | `api/_lib/intervals.js` is shaped for a Bearer swap |
| Intervals.icu warned (Oct 2026) that Garmin-sourced data via its API may be cut off as Garmin reopens its developer program | Plan 3.5: apply to Garmin's program |
| A Garmin export-file importer was **not built**: nobody could confirm the units in `summarizedActivities.json` | Needs a real sample file first |

---

## 6. Decisions already made with the owner (don't relitigate)

1. **Garmin goes through Intervals.icu, not an unofficial Garmin login.** That library works only by evading Garmin's Cloudflare bot protection, which we won't build. Long term: the official Garmin API.
2. **Runman has its own accounts** (email, Google, Apple), and Strava is a linked source.
3. **The visual direction is "Night Run":** ink-navy, coral, frosted glass.
4. **The coach runs on the runner's own AI**, with nothing paid for by Runman in v1. Constraints, verified against Anthropic and OpenAI docs:
   - A consumer Claude or ChatGPT plan **cannot** power chat inside a third-party app. Anthropic API usage is never billed to claude.ai plans; Claude Max, Ultra and Team plans include monthly API credits the user can claim into a Console org.
   - **Claude custom connectors** are available on every Claude plan (Free: one). They accept OAuth, or fixed request headers, so `Authorization: Bearer rc_live_…` works **today**. The OAuth callback is `https://claude.ai/api/mcp/auth_callback`.
   - **ChatGPT apps and connectors** need OAuth 2.1 auth code + PKCE (S256), protected-resource metadata, client registration (CIMD preferred, or DCR, or a predefined client), and audience-bound tokens. **No custom API keys.**
   - The MCP authorization spec (2025-11-25) requires RFC 9728 protected resource metadata, RFC 8414 or OIDC discovery, PKCE S256, and the RFC 8707 `resource` parameter with audience validation, and forbids token passthrough.
5. **Coach writes are proposals** the runner accepts. A guardrail engine in core checks every proposal, whatever surface it came from.

---

## 7. Workstreams, in order

Each one should be its own PR with tests. File paths are suggestions.

**WS1 — Ship what exists**
- Get the owner's OK, then commit runman and runcoach and open PRs.
- Before deploying: add `CONNECTIONS_ENCRYPTION_KEY` in Vercel, allowlist the production redirect URL in Supabase, and confirm the unpushed-UI question (§1).
- Deploy runcoach after the migration, which is already done.

**WS2 — Phase 0** (plan §5)
- `api/cron/sync.js` with Vercel Cron, mindful of the function cap.
- The plan-generation caps and long-run progression.
- One curve-fit path for Records and Plan.
- A `wellness` table with Intervals `/wellness` ingest.
- Treadmill flagging.
- Intervals OAuth: the owner registers the app with Intervals.icu.

**WS3 — Phase 1 hub**
- `goals`, `plans`, `planned_workouts` and `activity_feedback`.
- Compliance matching in core.
- A Today page as the new home route, and the post-run verdict.
- Inputs for notes, niggles and availability.

**WS4 — Coach tool layer** (`packages/core/src/coach/`)
- Read tools plus proposal tools.
- `validateProposal` guardrails, with fixture tests for each rule.
- A `proposals` table and an inbox UI.
- RunCoach registers the new tools. Ship the header-key Claude connector docs right away.

**WS5 — In-app coach (BYO key)**
- An `ai_credentials` table using the existing seal.
- `api/coach.js` streaming a server-side tool loop with `@anthropic-ai/sdk`: default `claude-opus-5-5`, options `claude-sonnet-5-5` and `claude-haiku-5-5`, adaptive thinking, prompt caching on system + tools + athlete snapshot.
- `conversations` and `messages` tables.
- A chat side panel with inline proposal cards.
- Load the `claude-api` skill before writing this code, because the API surface has changed recently.

**WS6 — OAuth server and connectors**
- Authorization code + PKCE, RFC 8414 metadata, CIMD + DCR, tokens audience-bound to the MCP URL, refresh rotation, scopes `runman.read` and `runman.propose`.
- RunCoach: `/.well-known/oauth-protected-resource`, `401 WWW-Authenticate resource_metadata`, per-tool `securitySchemes`, `_meta["mcp/www_authenticate"]`, and a `get_profile` tool.
- Test from both claude.ai and ChatGPT.

**WS7 — Phase 3**
- Sunday recap and morning nudge emails.
- PWA with web push.
- Push planned workouts to Intervals' calendar.
- Milestones.

---

## 8. Open questions to ask the owner

These are listed in `product-plan.md` §10:
- Keep MUI, or move to Tailwind?
- Which email provider?
- Vercel Pro, or a router function?
- Merge RunCoach into this repo?

Also ask:
- Does the unpushed live UI still exist?
- Should the test account in prod be deleted?
