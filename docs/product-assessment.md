# Runman — product assessment (Nov 2026)

Walkthrough done locally on a fresh email account with ~10 months of real Garmin
history (356 activities, Jan–Nov 2026), loaded the same way an Intervals.icu
connection would load it.

## Verdict

Runman is an unusually honest **analysis engine**: every number shows its method,
its confidence and what was excluded, and it refuses rather than guesses. That is
a real differentiator against Strava/Garmin's opaque scores.

But today it is a **dashboard you check, not a coach that checks on you**. Nothing
brings a runner back tomorrow: sync is a manual button, there is no "what do I do
today", the plan is a one-off table, and there is no conversation. A runner who
wants to get better will open it twice, nod at the numbers, and drift back to
Garmin Connect.

## What a real runner hits, in order

| # | Finding | Severity |
|---|---|---|
| 1 | **Data stops arriving.** Strava's API is off for the whole app (owner-level paywall), so the dashboard read "Detraining — no runs in 28 days" for a runner doing 92 km/week. *Fixed in this change* via Intervals.icu + dedup, but sync is still manual. | Critical → partly fixed |
| 2 | **No "today" answer.** The dashboard is trend-level (CTL 119, ATL 129, TSB −10). The 6 a.m. question — *what do I run today and how hard* — has no answer anywhere. | High |
| 3 | **The plan is not safe or usable as generated.** Half-marathon plan from 92.5 km/wk peaks at **148 km/wk** (+60%); long run is **flat at 23.2 km for 14 weeks**; plan isn't saved, dated against a calendar, tracked for compliance, adapted, or sendable to a watch. | High |
| 4 | **Two pages disagree about the same athlete.** Records: "performance curve fitted, 4 efforts, R² 0.996". Plan page: "not enough distinct distances to fit a personal curve — using Riegel". The plan's own footer then says it *did* fit the curve. For a product whose pitch is trust, this is the most damaging bug. | High |
| 5 | **Records are whole-activity, not best efforts.** Bands like 2.1 km / 8.9 km / 27.4 km instead of 5K/10K; the 1-mile "PR" is a treadmill run. Needs split/stream-based best efforts and treadmill flagging. | Medium |
| 6 | **Jargon without a "so what".** CTL/ATL/TSB as raw numbers. The provenance text is excellent; the headline needs plain language ("You're carrying a bit of fatigue — normal mid-build. Keep tomorrow easy."). | Medium |
| 7 | **No feedback loop.** No RPE/feel, notes, niggles, sleep, or saved goal race (it's re-typed into a form each visit). A coach without inputs can't coach. | Medium |
| 8 | **Desktop-first.** Runners check their phone right after a run. | Medium |

## Who it's for, and what each needs

- **Returning / new-to-structure runner** — "am I doing too much?", safe ramp, reassurance after missed days. Needs: plain-language status, guardrails, gentle nudges.
- **Race-focused intermediate** (the core user) — goal race, today's session, prediction trend, taper. Needs: saved goal, adaptive plan, workouts on the watch, post-run verdicts.
- **Data-literate runner** — provenance, exports, "use my data in Claude". Already well served; the RunCoach MCP is a power feature worth surfacing in the UI.

## Retention: the access patterns to design for

| Moment | Frequency | What Runman should do |
|---|---|---|
| Morning check | Daily, ~30 s | **Today card**: readiness (HRV/sleep/RHR from Intervals wellness) + today's session + one-line why. Push/email optional. |
| Post-run | 4–7×/week | Auto-sync, then a **run verdict** vs the plan: "Tempo held 4:12/km (target 4:05–4:22), HR drift 4% — on track." |
| Weekly review | Sunday | **Recap**: volume, load trend, prediction change, next week's plan (adjusted if the week went sideways). |
| Milestones | Irregular | "Half prediction improved 1:30:10 → 1:28:50", streaks, recovery-week reminders. |
| Ask anything | Any time | **Coach chat** grounded in the same tools ("should I race Saturday with this calf?"). |

The daily + post-run loops are what make it habitual; both depend on **automatic sync**, so that is the first thing to build.

## Coach chat with bring-your-own key

- **Shape:** chat panel in the app; server route runs a tool-use loop over the *existing RunCoach tools* (training status, load, prediction, activities, plan), so answers stay grounded and carry provenance.
- **BYO key:** user pastes an Anthropic or OpenAI key; store it with the same AES-256-GCM sealing used for Intervals keys (`api/_lib/crypto.js`); calls go server-side so the key never sits in the browser. Show estimated cost per message.
- **Memory:** a `coach_notes` table (goal race, injuries, preferences, availability) the coach reads every turn and can propose updates to — this is what turns chat into a coach.
- **Proactive messages:** the same coach writes the daily brief and weekly recap (on the user's key). Without a key, fall back to the deterministic narratives `@runman/core` already produces, so the free tier still has the loops.
- **Power path:** keep the MCP endpoint; add a "Use Runman in Claude" button on Profile.

## Prioritised roadmap

**P0 — make it come back by itself (≈1 week)**
1. Automatic sync: Vercel cron (daily) + sync-on-open; later Intervals webhooks.
2. Fix the plan: cap peak volume relative to race distance and current load, progress the long run, persist the plan with dates.
3. Fix the curve-fit disagreement between Records and Plan (one code path, one answer).
4. Save the goal race; Today card driven by plan + recent load.

**P1 — make it a coach**
5. Coach chat (BYO key) + coach memory.
6. Post-run verdicts and Sunday recap (email first; push once it's a PWA).
7. Ingest Intervals wellness (HRV, sleep, RHR) for readiness.

**P2 — make it frictionless**
8. Push planned workouts to Intervals' calendar → it syncs them to Garmin/Coros watches.
9. Register an Intervals.icu OAuth app (required for multi-user) and apply to the reopened Garmin Connect Developer Program.
10. Split-based best efforts; treadmill flagging. Mobile-first PWA.

**Measure:** % of signups with an auto-syncing source connected; D1/D7/D30 retention; days/week with a Today-card view; plan adherence; chat messages per active user.
