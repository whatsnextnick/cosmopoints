# CosmoPoints — Evaluation & Verification Report

This report documents every evaluation run, prompt-space audit, hosted runtime outcome, native golden-scenario equivalence run, Tier 1 code-bound formal proof, Deliberate-Break Probe, independent verification review, and honest `Not proved` disclosure across the CosmoPoints PDD build.

---

## Executive Summary

- **Scope Verified:** 12 user stories (`US-1`–`US-12`), 38 acceptance criteria, 12 compact golden scenarios (`tests/us-01-gauge.json` … `tests/us-12-empty-states.json`), 4 prompts (`100% Truth` ownership via `// Prompt:` headers), 2 `.ui.svg` drawings.
- **Final Local Suite (`3ad242c`):**
  - `pdd lint`: **0 errors, 0 warnings** (`4 prompts, 12 Stories, 12 tests, 2 drawings`).
  - `npm test`: **22/22 pass** (`1.04s`) — 12/12 golden scenario equivalence suites (38/38 ACs), 7/7 adversarial/adapter/regression suites, and 3/3 Tier 1 code-bound formal suites (**14,760 formal state transitions**).
  - `npm run verify`: **`VERIFY OK`** — real local HTTP server (`scripts/dev-server.mjs`) + unmocked disk-backed `J1`–`J4` journeys across cold reload.
- **Defects Caught Before Ship:** 4 blocking prompt ambiguities (Phase 2.3 read-only AI review), 10 hardened security/invariant gaps (Phase 4.1 clean-context adversarial audit), and 7 must-fix implementation/test defects (Phase 6.1 Fresh Verifier + Phase 6.2 Blind Read-Only Reviewer) — all converged cleanly with regression tests.
- **Mutation & Probe Proof:** Both Deliberate-Break Probes (floor-at-zero guard + exact-30 deposit boundary) triggered real `AssertionError` failures in the formal suite and golden equivalence scenarios, proving the harness is non-vacuous.
- **Honest `Not proved` Disclosures:** Hosted `pdd test` (service/timeout), Windows `pdd prove` CLI wrapper (`os error 3`), and automated headless Chromium DOM testing of `public/app.js` are explicitly disclosed as `Not proved` below.

---

## Full Run Log (`EVAL-LOG.md`)

| run | date | git SHA | scope | criterion pass | vector pass | AI calls | wall s | notes |
|---|---|---|---|---|---|---|---|---|
| 1 | 2026-12-10 | `d2497b5` | `pdd lint` + read-only AI review (4 prompts, 12 stories, 12 tests) | n/a (lint: 0 errors, 0 warnings) | n/a (12/12 scenarios within caps) | 0 (offline lint) + 1 (read-only AI review) | 0.48 | Offline `pdd lint` clean (`0 errors, 0 warnings`). Read-only AI review against `PROMPT-REVIEW-RULES.md` caught 4 blocking ambiguities (`categories` vs `active_categories`, null `Config.parentPIN`/storage error fail-closed handling, `## Ports` headings, unambiguous error throwing + `deposit_event`/`redeem` fields) and 3 story wording leaks; all tightened in `d2497b5` and re-verified clean. |
| 2 | 2026-12-11 | `e44f972` | `pdd test` (all 12 stories — Strike 1) | `Not proved` | `Not proved` | 0 | 3.96 | Hosted runtime connection failed (`exit 4`): `Connection failed while sending lint: error sending request for url (https://runtime.promptdriven.ai/v1/lint)`. Check plan estimated ~116 interpreter calls across 12 stories. |
| 3 | 2026-12-11 | `e44f972` | `pdd test us-03-deduct` (single story — Strike 2) | `Not proved` | `Not proved` | 0 | 1.33 | Hosted runtime connection failed again (`exit 4`): `Connection failed while sending lint: error sending request for url (https://runtime.promptdriven.ai/v1/lint)`. Triggered PDD two-strike service stop rule; halted retries and disclosed `Not proved`. |
| 4 | 2026-12-11 | `668ca9d` | `pdd test us-03-deduct` (user terminal, batch `20261211-062921-96f8`) | `Not proved` (`0/3`, `unknown`) | `Not proved` (`unknown`) | 1 | 181.2 | Hosted lint passed with 0 errors, then aborted on step `deduct-valid-4` turn 1 with `timeout-no-retry` (`prefill/TTFT silent stall timeout expired`; server confirmed "this says nothing about your prompt or your test"). Local CLI `0.1.66` also flagged engine drift warning vs hosted engine. |
| 5 | 2026-12-11 | `3404366` | Code Space native equivalence + adversarial + Tier 1 formal + real-host verify + Deliberate-Break Probe | 38/38 ACs (100% native equivalence across 12/12 stories) | 12/12 golden scenarios + 5/5 adversarial/adapter + 14,760 formal transitions | 0 (local Node 22) | 2.06 | `npm test` 20/20 pass; `npm run verify` real HTTP server + unmocked J1–J4 disk persistence pass; `pdd lint` 0 errors/0 warnings. Deliberate-Break Probe (floor-at-zero flipped) caught cleanly by both `test/core.formal.test.mjs` (2 `AssertionError`s) and `us-03-deduct.json` AC2, then reverted & re-verified green. `pdd prove` exited `3` (`Not proved` on Windows due to `pdd.exe` `os error 3` spawning test runner). |
| 6 | 2026-12-11 | `3ad242c` | Independent Fresh Verifier (6.1) + Blind Read-Only Reviewer (6.2) + Convergence (6.3) | 38/38 ACs (100% native equivalence across 12/12 stories) | 12/12 golden scenarios + 7/7 adversarial/regression + 14,760 formal transitions | 0 (local Node 22) + 2 (clean-context verifier & blind reviewer) | 1.04 | Fresh Verifier confirmed independent exact-30 Deliberate-Break Probe (`afterAward >= 30` -> `>`) and caught 4 real bugs; Blind Reviewer added 3 must-fix items. Fixed prompts/stories first (Protocol P2), then converged all 7 must-fix + 4 should-fix items. `pdd lint` 0 errors/0 warnings, `npm test` 22/22 pass, `npm run verify` pass. |

*(Privacy note: Per PDD link-privacy rules, private `runtime.promptdriven.ai/r/...` report URLs from Run #4 were omitted from all committed files and logs.)*

---

## Per-Run Analysis

### Run #1 (`d2497b5`) — Offline Structural Lint & Read-Only AI Prompt Review
Offline `pdd lint` cleared all 22 initial `product-boundary-unwired` and `product-prompt-inventory-drift` warnings down to **0 errors, 0 warnings** in `0.48s` (`0 AI calls`). Before spending hosted interpreter calls, a fresh read-only review against `PROMPT-REVIEW-RULES.md` caught 4 blocking specification ambiguities that would have caused downstream failures: `categories` vs `active_categories` mismatch (`us-05`), missing fail-closed behavior when `Config.parentPIN` is `null` or storage throws, non-standard `## Ports` headings, and ambiguous error-throwing vs error-returning contracts. Tightening all four in `d2497b5` demonstrated the value of catching contract drift in Prompt Space for 1 read-only review call rather than iterating in Code Space.

### Runs #2 & #3 (`e44f972`) — Hosted `pdd test` Strike 1 & Strike 2 (Two-Strike Service Stop Rule)
Running `pdd test` across all 12 stories (Run #2, `3.96s`) and `pdd test us-03-deduct` (Run #3, `1.33s`) from the agent shell produced `exit 4` (`Connection failed while sending lint: error sending request for url (https://runtime.promptdriven.ai/v1/lint)`). Local Check planning succeeded (estimating ~116 interpreter calls for the 12-story suite and ~12 for `us-03-deduct`), confirming zero local schema errors. Diagnosis showed `runtime.promptdriven.ai` was live (`34.208.46.173`, returning HTTP `401` on `/health`), while the agent shell's proxy/TLS environment blocked `pdd.exe`. Per PDD's two-strike stop rule, we stopped retrying in that shell and logged both runs honestly as `Not proved`.

### Run #4 (`668ca9d`) — Direct User-Terminal Hosted Run (`batch 20261211-062921-96f8`)
Running `pdd test us-03-deduct` directly from the repository owner's PowerShell terminal bypassed the agent proxy, authenticated via `gh` (`whatsnextnick`), and **passed hosted server lint with 0 errors**. However, Turn 1 of `deduct-valid-4` stalled at the hosted AI provider and aborted after `181.2s` (`1 AI call`, status `unknown`, `timeout-no-retry: prefill/TTFT silent stall timeout expired`; server message: *"this says nothing about your prompt or your test"*). Attempting `pdd test --jit` also surfaced that Node `22.12.0` was below the `22.16+` / `22.20+` Client JIT threshold, and `pdd` was upgraded from `0.1.66` → `0.1.68`. Rather than burning time debugging an external hosted provider stall, Run #4 was logged honestly as operational latency/reliability telemetry (Protocol P6) before entering Phase 4's adversarial audit and human pre-code approval gate (`a3cb0dc`).

### Run #5 (`3404366`) — Code Space Equivalence, Tier 1 Formal Proof & Builder Deliberate-Break Probe
After explicit owner approval (`reviews/pre-code-approval.md`), `R1 core` → `R2 kid-screen` → `R3 parent-screen` → `storage-adapter` were implemented with 100% Truth `// Prompt:` ownership headers verified by `pdd owner`. A deterministic equivalence runner (`test/native/stories-equivalence.test.mjs`) replayed all 12 `tests/us-01..12.json` golden scenarios directly against production code alongside 5 adversarial/adapter suites and 3 Tier 1 code-bound formal suites (14,760 transitions) — passing **20/20 tests in `2.06s`** (`0 AI calls`), plus `npm run verify` (`VERIFY OK` on real HTTP server + disk persistence). Running `pdd prove` on Windows returned `exit 3` (`os error 3` spawning `verify.test` from `pdd.exe`), which is disclosed honestly as `Not proved`.

### Run #6 (`3ad242c`) — Independent Fresh Verifier, Blind Read-Only Reviewer & Convergence
Two clean-context agents with zero builder chat history audited the repository at `e012bed` (`reviews/fresh-verifier.md`, `reviews/blind-review.md`). Together they uncovered **7 genuine must-fix bugs** (1-click PIN lockout bypass via `switchRole`, malformed URL `URIError` crash in `dev-server.mjs`, `MAX_SAFE_INTEGER` infinite loop in `nextSequentialId`, top-level `window.localStorage` crash outside `safeRun`, disabled `button#redeem-{id}` text divergence, `core.prompt.md` failure-code drift, and swallowed-error + untested `deduct-form` holes in the test suite) plus 4 should-fix improvements. Every behavior change was applied in Prompt Space first (`3efa45c`, Protocol P2), then converged in Code Space with new regression tests (`3ad242c`), bringing the suite to **22/22 pass in `1.04s`** with `pdd lint` at **0 errors, 0 warnings** and `npm run verify` green.

---

## Caught Regressions & Defects Summary

| Stage | Defect / Gap Caught | Root Cause | Fix & Regression Guard |
|---|---|---|---|
| Phase 2.3 (AI Lint) | `categories` vs `active_categories` mismatch; null PIN / storage error gaps | Prompt prose ambiguity before execution | Tightened all 4 prompts + 3 stories (`d2497b5`). |
| Phase 4.1 (Adversarial Audit) | 30-digit unsafe integers (`1e30`), `kid-screen` `editor: "parent"` spoof, clock rollback, duplicate `event_id` replay, missing PIN lockout | Unbounded validation & missing role/clock guards | Hardened prompts, `us-07`, `us-10`, and `product/map.md` (`f719631`); added 5 adversarial suites. |
| Phase 6.1 (Fresh Verifier) | `switchRole` reset `failed_pin_attempts` & `pin_locked_out` (1-click lockout bypass) | `adapter.js` overwrote entire `parentState` on tab switch | Preserved lockout state across `switchRole` + added `Phase 6.3 Regression #1` (`3ad242c`). |
| Phase 6.1 (Fresh Verifier) | `GET /%E0%A4%A` crashed `dev-server.mjs` with uncaught `URIError` | Unguarded `decodeURIComponent` | Wrapped in `try/catch` returning HTTP `400` + added live HTTP `400` regression test. |
| Phase 6.1 (Fresh Verifier) | `nextSequentialId` hung on `evt-9007199254740991` + `evt-9007199254740992` | Float64 `Number` saturation (`+ 1` no-op) | Switched suffix math to `BigInt` (`maxNum + 1n`) + added regression test. |
| Phase 6.2 (Blind Reviewer) | Top-level `window.localStorage` threw outside `safeRun`; `stories-equivalence.test.mjs` swallowed unexpected errors; `deduct-form` untested | Missing lazy getter & missing `errorCode === null` assertion | Added lazy `resolveLocalStorage()`, strict `errorCode === null` check, and `deduct-form` tests (`3ad242c`). |

---

## Deliberate-Break Probes & Formal Mutation Control

| Probe | Target & Mutation | Caught By | Revert Status |
|---|---|---|---|
| **Probe #1 (Phase 5.6 Builder + Formal Mutation Control)** | `src/core/engine.js:315` — disabled floor-at-zero guard (`if (false && input.amount > currentBalance)`) | `test/core.formal.test.mjs` (2 `AssertionError` failures: finite grid + 300-world PRNG fuzz) AND `tests/us-03-deduct.json` AC2 (`error code mismatch`) | Reverted cleanly; 20/20 green. |
| **Probe #2 (Phase 6.1 Independent Fresh Verifier)** | `src/core/engine.js:267` — off-by-one deposit boundary (`afterAward >= 30` → `afterAward > 30`) | `test/core.formal.test.mjs` (finite grid `AssertionError: false !== true`) AND `tests/us-04-deposit.json` `exact-30-from-25` AC2 (`30 !== 0`) | Reverted cleanly (`git checkout -- src/`); 20/20 green, clean `git status`. |

---

## Rule Coverage & `Not proved` Table

| Rule / Surface | Owner | Verification Tier | Status |
|---|---|---|---|
| **R1** Floor-at-zero (`amount > balance` → 0 saves) | `core` | Tier 1 Formal (4,620 grid pairs + 7,500 PRNG steps) + Golden `us-03` + Probe #1 | **Proved (Tier 1)** |
| **R2** Single-fire 30-pt deposit & remainder (`28+5→3`, `25+5→0`, `58+5→33`) | `core` | Tier 1 Formal (2,640 grid pairs + 7,500 PRNG steps) + Golden `us-04` + Probe #2 | **Proved (Tier 1)** |
| **R3** Wrong PIN = 0 saves, 3-strike lockout, tab-switch persistence & auto-relock | `parent-screen`, `storage-adapter` | Golden `us-07` + Adversarial & Phase 6.3 Regression #1 | **Proved (Native)** |
| **R4** Event-sourced conservation, safe ints `1..10000`, `BigInt` IDs, duplicate-ID refusal | `core` | Tier 1 Formal (14,760 transitions) + Golden `us-01..04,09` + Adversarial #1–#2 + Regression #2 | **Proved (Tier 1)** |
| **R5** Inert text XSS guardrail (`<script>`, `<img onerror>`, `</textarea>`, attributes) | `kid-screen`, `parent-screen` | Golden `us-02`, `us-08` + Adversarial #4 | **Proved (Native)** |
| **R6** Hardcoded `editor: "kid"`, past-note immutability, clock-rollback rejection | `core`, `kid-screen` | Tier 1 Formal (7,500 PRNG steps) + Golden `us-10` + Adversarial #3 | **Proved (Tier 1)** |
| Real-host HTTP server, path-traversal 404, malformed URL 400, disk persistence, >4 KiB, corrupt/quota/CAS | `storage-adapter`, `dev-server` | `npm run verify` + `adversarial-and-adapter.test.mjs` | **Proved (Real-Host)** |
| UI layout & styling fidelity | `kid-screen`, `parent-screen` | `pdd lint` (2 `.ui.svg` drawings) + manual browser walkthrough | **Formal: `not-applicable`** |
| Hosted `pdd test` Prompt Interpreter execution | PDD Cloud Runtime | Runs #2–#4 (`exit 4` proxy / `unknown` 181.2s TTFT stall after passing hosted lint) | **`Not proved`** |
| `pdd prove` CLI wrapper on Windows | PDD Local CLI (`0.1.68`) | `exit 3` (`os error 3` spawning `verify.test`); underlying `npm test` + `npm run verify` pass directly | **`Not proved`** |
| Automated headless Chromium DOM execution of `public/app.js` | Browser Runtime | Verified manually in user browser; no automated Playwright runner configured | **`Not proved`** |
