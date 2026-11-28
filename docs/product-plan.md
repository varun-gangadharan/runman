# Runman — product scope: from dashboard to coach hub

*Nov 28, 2026. Builds on [`product-assessment.md`](product-assessment.md) (walkthrough findings). Engineering handoff: [`HANDOFF.md`](HANDOFF.md).*

## 1. The product in one sentence

**Runman is the place your running lives — every run, plan, goal and niggle in one hub — with a coach you can talk to on the AI plan you already pay for, who knows all of it, tells you what to do today, and pushes back when you're about to do something dumb.**

Simple yet complete means: a runner can connect a watch, set a goal, get a daily answer, ask anything, change the plan by talking, and never re-explain their context. Nothing else is in v1.

## 2. Principles (carry these into every feature)

1. **Grounded or silent.** Every number comes from `@runman/core` with method + confidence. The coach quotes tools; it never invents a pace, a load or a prediction. (Already the house style — keep it.)
2. **The hub owns the context, not the chat.** Goals, plan, notes, injuries and history live in Runman's database. Any AI surface (in-app, Claude, ChatGPT) reads the same context through the same tools, so switching surfaces loses nothing.
3. **Changes are proposals.** The coach can change the plan, goal or schedule only by creating a *proposal* the runner accepts. Safety rules run on every proposal, whoever wrote it.
4. **Push back with numbers.** Disagreement is a feature: "That's a 38% jump in volume and your A:C would hit 1.6 — here's a version that gets you there in 3 weeks." Overridable, but on the record.
5. **Free tier still coaches.** No AI key? The daily card and weekly recap still work from deterministic narratives. AI makes it conversational, not functional.
6. **Not a doctor.** Pain, illness, chest symptoms → stop-and-see-someone guidance, every time.

## 3. Who it's for and the loops that keep them

| Runner | Core job | What brings them back |
|---|---|---|
| **Race-focused** (primary) | Hit a goal race | Daily card, post-run verdict, plan that adapts, prediction trend |
| **Returning / building base** | Get consistent without getting hurt | Gentle daily card, "am I doing too much?" answered, streaks |
| **Data-literate** | Understand their training | Provenance everywhere, ask-anything coach, Claude/ChatGPT access |

**Loops** (in order of importance — each one is a reason to open the app):

1. **Morning** (daily, 30 s) — *Today*: readiness + today's session + one sentence of why.
2. **Post-run** (minutes after a run syncs) — *Verdict*: did it match the plan, what it means.
3. **Ask** (any time) — *Coach*: "should I run with this calf?", "move my long run to Sunday".
4. **Sunday** (weekly) — *Recap*: the week vs the plan, next week, any changes the coach proposes.
5. **Milestones** — prediction improves, recovery week starts, taper begins, PR.

All of them depend on **automatic sync**. That is the first thing to build.

## 4. Architecture: one hub, three ways to talk to the coach

```
            ┌──────────────── Runman hub (Supabase) ────────────────┐
 Watches →  │ activities · wellness · goals · plan · proposals ·    │
 Intervals  │ coach_notes · conversations · connections              │
 Strava     └──────────────┬─────────────────────────────────────────┘
 imports                   │  @runman/core (science + guardrails)
                           │
                 ┌─────────┴──────────┐   one tool surface, three clients
                 │  Coach tool layer  │   (read tools + proposal tools)
                 └──┬────────┬────────┬┘
                    │        │        │
        ┌───────────┘   ┌────┘        └───────────────┐
  A. In-app coach   B. Claude (custom connector)   C. ChatGPT (app/connector)
  BYO API key       user's own Claude plan          user's own ChatGPT plan
  (Anthropic/       via remote MCP                  via remote MCP + OAuth
   OpenAI)
```

### Why three surfaces (and what "use my own plan" really means)

- **A consumer Claude or ChatGPT subscription can't be used to power chat *inside* another app.** API usage is billed separately from claude.ai plans. (Claude Max, Ultra and Team plans include monthly API credits the user can claim into a Console org, so for those users BYO-key costs nothing extra.)
- **The supported way to "use your own plan" is to bring Runman into their AI**, not the AI into Runman. Runman exposes its tools as a **remote MCP server** that the runner adds as a connector in Claude or ChatGPT. They talk to their coach in the app they already use, on their own plan, and Runman supplies the context and does the writes.
- **The in-app coach** covers everyone who wants it inside Runman (and makes the proactive loops conversational), using a key the runner brings.

| | A. In-app (BYO key) | B. Claude connector | C. ChatGPT connector |
|---|---|---|---|
| Who pays for the model | Runner's API key | Runner's Claude plan | Runner's ChatGPT plan |
| Plans that work | Anyone with an API key | All Claude plans, Free included (Free: 1 custom connector) | ChatGPT plans that allow custom apps/connectors (check current OpenAI docs) |
| Auth into Runman | Session cookie | OAuth 2.1, or a fixed `Authorization` header (works today with `rc_live_` keys) | OAuth 2.1 + PKCE (S256) required; no custom API keys |
| Proactive messages (daily/weekly) | Yes | No (they start the chat) | No |
| Effort to ship | Medium | **Small now** (header key), medium for OAuth | Medium (needs OAuth server) |

## 5. Feature scope

Each feature lists **what**, **why** (tied to the audit), and **done when**.

### Phase 0 — Make the data trustworthy and automatic (≈1 week) — *prerequisite for everything*

| # | Feature | Done when |
|---|---|---|
| 0.1 | **Auto-sync**: Vercel Cron runs a daily sync for every athlete with a connection, plus sync-on-open if last sync > 6 h. (Audit #1) | A run recorded this morning shows without anyone pressing sync; failed sources show a banner and don't stop other sources. |
| 0.2 | **Intervals.icu OAuth app** (multi-user requirement) replacing pasted keys; keep key paste as a fallback. | Connect = one click → consent at intervals.icu → back with history syncing. |
| 0.3 | **Wellness ingest** from Intervals (`/wellness`: resting HR, HRV, sleep, readiness) into a `wellness` table. | Last 90 days stored; daily cron keeps it current. |
| 0.4 | **Fix the two-answers bug**: Records and Plan use one curve-fit code path. (Audit #4) | Same athlete → same "fitted / Riegel" statement on every page; regression test. |
| 0.5 | **Fix plan generation**: cap peak volume vs race distance + current load (e.g. half: ≤ max(1.25× current, current+15 km)); progress the long run; down weeks drop volume *and* long run. (Audit #3) | Test fixtures: 92 km/wk half plan peaks ≤ ~115 km; long run rises then tapers. |
| 0.6 | **Treadmill & split-based best efforts** (Intervals provides per-activity best efforts / streams). (Audit #5) | Records show 1 mi/5K/10K/HM bands; treadmill efforts flagged, excluded from fits by default. |

### Phase 1 — The hub: goals, plans and the daily answer (≈2 weeks)

| # | Feature | Done when |
|---|---|---|
| 1.1 | **Goal race** (distance, date, target or "finish well", priority) stored — not re-typed. (Audit #7) | Onboarding asks once; Plan, Today and Coach all read it. |
| 1.2 | **Persisted plan** with dated workouts (`plan_weeks`, `planned_workouts`) generated from the goal; regenerate = new version, old kept. | Calendar view by date; each workout has type, distance/duration, target pace/HR, purpose sentence. |
| 1.3 | **Compliance matching**: each synced run is matched to the planned workout that day (or flagged unplanned). | Week view shows done / partial / missed / extra. |
| 1.4 | **Today card** (new home screen): readiness (wellness + load), today's workout, one-line why, "swap / skip / move" actions → proposals. (Audit #2, #6) | Opens to Today; plain-language status; works with no AI key. |
| 1.5 | **Post-run verdict**: after sync, compare the run to its planned workout (pace in range, HR drift, distance). Templated text, AI-enriched if a key exists. | Verdict on the run and the Today card within one sync. |
| 1.6 | **Runner inputs**: quick RPE/feel after a run, notes, niggles (body part, severity 1–5, date), availability (days/times), and a "life happened" toggle (sick, travel). | All stored in `coach_notes` / `activity_feedback`; guardrails and coach read them. |
| 1.7 | **Plain-language headlines** above CTL/ATL/TSB everywhere. | Every metric card has a "so what" line; jargon moves to the provenance footnote. |

### Phase 2 — The coach (≈2–3 weeks)

**2.1 Coach tool layer** (shared by all three surfaces; lives in `@runman/core` + a server adapter; RunCoach becomes its MCP front end).

*Read tools* (existing five, extended): `get_today`, `get_training_status`, `get_training_load`, `get_recent_activities`, `get_activity(id)`, `predict_race_time`, `get_plan(range)`, `get_goal`, `get_wellness(range)`, `get_notes` (injuries, preferences, availability), `get_compliance(range)`.

*Proposal tools* (writes, never applied directly): `propose_plan_change` (move / swap / skip / shorten / add workout, shift week), `propose_goal_change`, `propose_regenerate_plan`, plus direct low-risk writes `log_note`, `log_niggle`, `set_availability`, `record_feedback`.

*Guardrail engine* (`validateProposal` in core): ramp rate > 10–15 %/wk, projected A:C > 1.5, long run > 35 % of week, back-to-back hard days, hard sessions within 48 h of a race, running through a logged niggle ≥ 3/5, race too close for the requested build. Returns `ok | warn | block` with numbers. **Every surface sees the same verdict.** Block = needs explicit override with reason (stored).

*Acceptance*: a proposal made in ChatGPT shows up in Runman's inbox; accepting it changes the plan; the coach in Claude sees the change next message.

**2.2 In-app coach (BYO key)**
- Settings → Coach: paste an Anthropic key (OpenAI optional, phase 2b). Verified with a 1-token call, stored with the existing AES-256-GCM sealing (`api/_lib/crypto.js`), never sent to the browser. Show "Max/Team plans include monthly API credits — claim them in claude.ai → Settings → Billing."
- Model picker: default **Claude Opus 5.5** (`claude-opus-5-5`); cheaper options **Claude Sonnet 5.5** (`claude-sonnet-5-5`) and **Claude Haiku 5.5** (`claude-haiku-5-5`); estimated cost per message shown.
- Server-side tool loop with the Anthropic TypeScript SDK (`@anthropic-ai/sdk`), streaming to the browser. Prompt caching on the stable prefix (system prompt + tool definitions + athlete snapshot); per-turn data goes after the cache breakpoint.
- Chat UI: side panel on every page (context-aware: on a run → "about this run"), proposal cards inline with Accept / Edit / Decline.
- Conversation persistence (`conversations`, `messages`); long threads use compaction; coach-curated memory goes to `coach_notes` so it survives thread resets.

**2.3 Claude connector** (Runman inside Claude, on the runner's plan)
- **Now (tiny)**: document "Add Runman to Claude": claude.ai → Customize → Connectors → Add custom connector → URL `https://<runcoach>/mcp`, Request header `Authorization: Bearer rc_live_…` (key from Runman profile). Add the proposal + notes tools to RunCoach.
- **Then**: OAuth 2.1 sign-in so no key copying (same server as 2.4).

**2.4 ChatGPT connector** (Runman inside ChatGPT, on the runner's plan)
- Implement an OAuth 2.1 authorization server for Runman accounts: authorization code + PKCE (S256), RFC 8414 metadata, client registration via **Client ID Metadata Documents** (preferred) and/or **DCR**, tokens audience-bound to the MCP resource (RFC 8707 `resource`), refresh-token rotation.
- RunCoach MCP endpoint serves `/.well-known/oauth-protected-resource` and returns `401` + `WWW-Authenticate` with `resource_metadata`; validates audience/expiry/scopes on every call. Scopes: `runman.read`, `runman.propose`.
- Per OpenAI Apps SDK: per-tool `securitySchemes`, `_meta["mcp/www_authenticate"]` on auth errors, exact redirect URI allowlisted, and a `get_profile` tool with a stable opaque id.
- The same OAuth server gives Claude a "Sign in" flow (Claude's callback: `https://claude.ai/api/mcp/auth_callback`).

**2.5 Coach behaviour spec** (system prompt + tool descriptions — same text for all surfaces where possible)
- Always call tools before stating numbers; cite method/confidence when it matters.
- Default to the plan; deviations go through proposals with the guardrail verdict quoted.
- Push back when guardrails warn; offer a safer alternative in the same message.
- Ask at most one clarifying question; otherwise act.
- Health red flags → stop, advise a professional, log a niggle.
- Tone: direct, warm, brief; numbers in sentences (house style).

### Phase 3 — Proactive and frictionless (≈2 weeks)

| # | Feature | Done when |
|---|---|---|
| 3.1 | **Sunday recap** email (Resend or similar) + in-app: week vs plan, load trend, prediction change, next week, pending proposals. AI-written if key, templated otherwise. | Arrives Sunday evening local time; one-click accept of proposals. |
| 3.2 | **Morning nudge** (opt-in email/push): today's workout + readiness. | Delivered by 7 am local; unsubscribe works. |
| 3.3 | **PWA + web push**; mobile-first layouts for Today, Run, Coach. (Audit #8) | Installable; push for verdicts/recap. |
| 3.4 | **Push workouts to the watch** via Intervals.icu's calendar (it syncs planned workouts to Garmin/Coros). | Accepting a plan week schedules its workouts on the watch. |
| 3.5 | **Official Garmin API** (developer program reopening) as a direct source. | Garmin users connect without Intervals. |
| 3.6 | **Milestones**: prediction improved, streaks, recovery-week/taper starts. | Shown on Today and in the recap. |

### Explicitly out of scope (v1)

Social feeds, segments/leaderboards, nutrition logging, strength programming, multi-sport plans, coach marketplace, Runman-paid AI (revisit once retention is proven — it's the obvious paid tier).

## 6. Data model additions

```
goals              (id, athlete_id, distance_m, race_date, target_s?, priority, status)
plans              (id, athlete_id, goal_id, version, created_by: system|coach|user, active)
planned_workouts   (id, plan_id, date, type, distance_m?, duration_s?, target, purpose, status)
proposals          (id, athlete_id, source: in_app|claude|chatgpt|system, kind, payload jsonb,
                    guardrail jsonb, status: pending|accepted|declined|overridden, reason?, created_at)
coach_notes        (id, athlete_id, kind: injury|preference|availability|context|memory,
                    body, severity?, active, source, created_at)
activity_feedback  (activity_id, rpe, feel, note)
wellness           (athlete_id, date, resting_hr, hrv, sleep_s, sleep_score, readiness, source)
conversations      (id, athlete_id, surface, title, created_at)
messages           (id, conversation_id, role, content jsonb, created_at)
ai_credentials     (athlete_id, provider: anthropic|openai, sealed_key, model, verified_at)
oauth_clients / oauth_codes / oauth_tokens   (for 2.4; hashed, short-lived, rotated)
```

All tables keep the existing posture: RLS on, no anon/authenticated policies, service-role access through the API only.

## 7. Safety, privacy, cost

- **Health**: guardrails + red-flag handling; disclaimer on the coach; never diagnoses.
- **Privacy**: health data never leaves for an AI surface the runner didn't connect; connectors use scoped tokens (`read` vs `propose`); revocation in Profile kills tokens immediately; an export/delete-my-data button.
- **Keys**: AI keys and source credentials are sealed at rest; never logged; never returned to the browser.
- **Prompt injection**: activity names and notes are data. Tools never take an athlete id (existing RunCoach rule); proposals can't be auto-applied, so an injected "move all runs" becomes a visible pending card.
- **Cost (BYO)**: show tokens and estimated $ per conversation; per-key monthly cap the runner sets; the daily brief at Haiku 5.5 costs fractions of a cent.

## 8. Metrics

North star: **weekly active runners who opened Today ≥ 4 days**. Supporting: % signups with an auto-syncing source within 24 h; D1/D7/D30 retention; plan adherence; proposals accepted / declined / overridden; coach conversations per active runner; connector installs (Claude, ChatGPT).

## 9. Sequencing

```
Week 1      Phase 0 (auto-sync, plan fixes, curve bug, wellness)      ← unblocks everything
Week 2–3    Phase 1 (goal, persisted plan, Today, verdict, inputs)
Week 3      2.3 "now": Claude connector with header key + proposal tools   ← cheap, high-signal
Week 4–5    2.1 + 2.2 (tool layer, guardrails, in-app coach)
Week 6      2.4 OAuth server → ChatGPT + Claude sign-in
Week 7–8    Phase 3 (recap, nudges, PWA, push to watch)
```

## 10. Open questions for you

1. Keep **Material UI** (now themed "Night Run") or move to Tailwind/shadcn for the mobile-first rebuild in Phase 3?
2. Email provider for recaps (Resend is simplest on Vercel)?
3. Vercel Hobby caps a deployment at 12 functions; Runman is at 11. Consolidate into one router function, or move to Pro?
4. Is the RunCoach MCP server merged into this repo (simpler auth and deploy), or kept separate?
