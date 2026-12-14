# CosmoPoints

CosmoPoints turns chores and kindness into a neon space mission. Kids earn points across parent-defined categories (*Act of Kindness*, *Homework Hero*), watch their fuel gauge fill toward 30 points for an automatic **`+$5` deposit celebration** (subtracting 30 once and carrying any remainder), build a wishlist that parents price in points, and share a daily reflection note — while parents run Mission Control behind a local demo PIN.

This repository is built end-to-end with **Prompt-Driven Development (PDD)**: Product Space map/plan/architecture, single-writer topic contracts, 12 customer-language user stories, 4 module prompts (100% Truth ownership), 2 neon-space `.ui.svg` mockups, 12 executable golden scenarios, an independent adversarial audit, a Tier 1 code-bound formal suite (14,760 transitions), two Deliberate-Break Probes, and clean-context Fresh Verifier + Blind Read-Only Reviews.

---

## Screenshots

### Kid Mission Dashboard — `+$5` Deposit Celebration & Fuel Gauge
![Kid Mission Dashboard with +$5 deposit milestone celebration and 3/30 fuel gauge](docs/screenshots/01-kid-dashboard-deposit.png)

### Kid View — Event-Sourced Mission Log, Affordability-Gated Wishlist & Shared Daily Note
![Mission Log with gold +$5 deposit highlight, Space Wishlist with points-to-go buttons, and Shared Daily Note](docs/screenshots/02-mission-log-and-wishlist.png)

### Parent Mission Control — Fail-Closed PIN Gate
![Parent Mission Control locked behind demo PIN gate](docs/screenshots/03-parent-pin-gate.png)

### Parent Mission Control — Award, Deduct (Floor at 0) & Category Management
![Unlocked Parent Mission Control showing Award Points, Deduct Points, and Manage Categories](docs/screenshots/04-parent-mission-control.png)

### Parent Mission Control — Wishlist Pricing, Shared Daily Note & PIN Settings
![Parent Mission Control showing Wishlist Pricing, Shared Daily Note, and Parent PIN settings](docs/screenshots/05-parent-pricing-note-pin.png)

---

## Architecture

CosmoPoints is **event-sourced**: the point balance is never stored directly as a mutable counter — it is always derived by summing append-only `PointEvent` records (`awards - deductions - 30 per deposit - redemption costs`). History is the single source of truth.

```mermaid
flowchart TD
    Kid["Kid Mission Dashboard (src/kid-screen)"] -->|"core.balance, history, wishlist, note"| Core["Headless Points Engine (src/core)"]
    Parent["Parent Mission Control (src/parent-screen)"] -->|"core.award, deduct, categories, price"| Core
    Parent -->|"storage.read_config, write_config"| Port["Injected Storage Port"]
    Core -->|"storage.load_world, save_world"| Port
    Adapter["Browser Storage Adapter (src/storage-adapter, native-only)"] -.->|"implements port and boots shell"| Port
    Adapter --> LS["Browser localStorage (cosmopoints.world.v1)"]
```

### 100% Truth Prompt Ownership (`pdd owner`)

| Production File | Owning Prompt (Top-of-File `// Prompt:` Header) | Role |
|---|---|---|
| [`src/core/engine.js`](src/core/engine.js) | [`prompts/core.prompt.md`](prompts/core.prompt.md) | Headless event-sourced points engine |
| [`src/kid-screen/screen.js`](src/kid-screen/screen.js) | [`prompts/kid-screen.prompt.md`](prompts/kid-screen.prompt.md) | Neon-space Kid Mission Dashboard UI |
| [`src/parent-screen/screen.js`](src/parent-screen/screen.js) | [`prompts/parent-screen.prompt.md`](prompts/parent-screen.prompt.md) | PIN-gated Parent Mission Control UI |
| [`src/storage-adapter/adapter.js`](src/storage-adapter/adapter.js) | [`prompts/storage-adapter.prompt.md`](prompts/storage-adapter.prompt.md) | `kind: native-only` browser `localStorage` adapter & shell (inverted dependency) |

---

## How to Run & Verify

Requires **Node.js 22+** (zero external `npm` dependencies — uses built-in `node:http` and `node:test`).

```bash
# 1. Start the local app (zero external network calls)
npm start
# Open http://127.0.0.1:4173
# Default demo Parent PIN: 1234

# 2. Run the full native test suite (12 golden equivalence + 7 adversarial/regression + 3 Tier 1 formal)
npm test

# 3. Run the real-host HTTP server + unmocked J1-J4 disk persistence verification
npm run verify

# 4. Run offline PDD structural lint & ownership checks (if pdd CLI is installed)
pdd lint
pdd owner src/core/engine.js src/kid-screen/screen.js src/parent-screen/screen.js src/storage-adapter/adapter.js
```

---

## Evaluation Metrics

Copied verbatim from [`EVAL-LOG.md`](EVAL-LOG.md) — full per-run analysis, caught bugs, Deliberate-Break Probes, and `Not proved` disclosures live in [`EVAL-REPORT.md`](EVAL-REPORT.md).

| run | date | git SHA | scope | criterion pass | vector pass | AI calls | wall s | notes |
|---|---|---|---|---|---|---|---|---|
| 1 | 2026-12-10 | `d2497b5` | `pdd lint` + read-only AI review (4 prompts, 12 stories, 12 tests) | n/a (lint: 0 errors, 0 warnings) | n/a (12/12 scenarios within caps) | 0 (offline lint) + 1 (read-only AI review) | 0.48 | Offline `pdd lint` clean (`0 errors, 0 warnings`). Read-only AI review caught 4 blocking prompt ambiguities and 3 story wording leaks; all tightened in `d2497b5`. |
| 2 | 2026-12-11 | `e44f972` | `pdd test` (all 12 stories — Strike 1) | `Not proved` | `Not proved` | 0 | 3.96 | Hosted runtime connection failed (`exit 4`) in proxy shell (`https://runtime.promptdriven.ai/v1/lint`). |
| 3 | 2026-12-11 | `e44f972` | `pdd test us-03-deduct` (single story — Strike 2) | `Not proved` | `Not proved` | 0 | 1.33 | Hosted runtime connection failed again (`exit 4`); triggered PDD two-strike service stop rule. |
| 4 | 2026-12-11 | `668ca9d` | `pdd test us-03-deduct` (user terminal, batch `20261211-062921-96f8`) | `Not proved` (`0/3`, `unknown`) | `Not proved` (`unknown`) | 1 | 181.2 | Hosted lint passed with 0 errors, then aborted on turn 1 (`timeout-no-retry`: prefill/TTFT silent stall timeout expired). |
| 5 | 2026-12-11 | `3404366` | Code Space native equivalence + adversarial + Tier 1 formal + real-host verify + Deliberate-Break Probe | 38/38 ACs (100% native equivalence across 12/12 stories) | 12/12 golden scenarios + 5/5 adversarial/adapter + 14,760 formal transitions | 0 (local Node 22) | 2.06 | `npm test` 20/20 pass; `npm run verify` pass; floor-at-zero Deliberate-Break Probe caught by formal + `us-03` then reverted green. `pdd prove` `Not proved` (`exit 3`, Windows `os error 3`). |
| 6 | 2026-12-11 | `3ad242c` | Independent Fresh Verifier (6.1) + Blind Read-Only Reviewer (6.2) + Convergence (6.3) | 38/38 ACs (100% native equivalence across 12/12 stories) | 12/12 golden scenarios + 7/7 adversarial/regression + 14,760 formal transitions | 0 (local Node 22) + 2 (clean-context verifier & blind reviewer) | 1.04 | Independent exact-30 Deliberate-Break Probe passed; 7 must-fix + 4 should-fix findings converged (prompts first, then code & tests). `pdd lint` 0 errors/0 warnings, `npm test` 22/22 pass, `npm run verify` pass. |

---

## Deliberate Engineering Trade-Offs (v1 Scope Cuts)

1. **One child profile:** The data model stays kid-agnostic, while the v1 UI showcases one child mission dashboard. Multi-kid switching is deferred to next steps.
2. **Demo-grade parent PIN, not real authentication:** Parent controls are gated locally by `Config.parentPIN` in browser `localStorage` (no accounts, password hashing, or backend sessions). This is a convenience role gate for a single-device family demo, not security against someone opening browser DevTools.
3. **Local persistence only:** All data lives in one unified browser `localStorage` key (`cosmopoints.world.v1`, subject to the browser's ~5 MiB UTF-16 quota) with zero backend services or cloud sync.
4. **`+$5` deposit is a display milestone, not payment rails:** Crossing 30 points logs a `deposit` event (`amount: 30`, label `"+$5"`) and triggers the celebration banner with no real banking integration. Per confirmed design decision `Q2` / `TV-4.3`, a single award triggers at most one deposit crossing (`58 + 5 → 33`, no double-fire).

---

## Guardrails by Design (Protocol P5)

Because CosmoPoints is a kid-facing app handling money-like point balances:
- **Inert text rendering (XSS defense):** Every dynamic string (descriptions, category names, wishlist names/notes, daily notes), HTML attribute, `<textarea>` body, and error message passes through a single HTML escaper (`&`, `<`, `>`, `"`, `'`). Verified against `<script>alert(1)</script>` (`TV-2.2`), `<img src=x onerror=alert(1)>`, and `"></textarea>` breakout payloads.
- **Fail-closed invariants & zero-save refusals:** Point amounts and wishlist costs accept only safe positive integers in `1..10000` (with overflow guards); floor-at-zero rejects oversized deductions with zero storage writes; event history is strictly append-only with `BigInt`-safe sequential IDs and duplicate-ID refusal; string lengths are capped (`100` / `300` / `2000` chars).
- **Role & temporal integrity:** `kid-screen` hardcodes `editor: "kid"` (blocking parent authorship spoofing), past daily notes (`date < today`) are immutable with clock-rollback rejection, `parent-screen` enforces a 3-strike session PIN lockout preserved across tab switches and auto-relocks when returning to `kid-screen`, and `storage-adapter` performs deep record validation plus monotonic `revision` compare-and-swap across tabs.
- **Zero network calls & zero real child data:** No external APIs, analytics, CDNs, or real personal/child data exist anywhere in the repository or seeds.

---

## Honest Limitations & `Not proved` Disclosures

- **Local demo PIN boundary:** Because `Config.parentPIN` lives in plaintext `localStorage`, anyone with DevTools access on the same browser can inspect or edit it.
- **Hosted `pdd test` (`Not proved`):** Hit `exit 4` connection failures inside the proxy-configured agent shell and an upstream `timeout-no-retry` (`prefill/TTFT silent stall timeout expired` after `181.2s`, passing hosted lint with 0 errors) from the local terminal. Full details in [`EVAL-REPORT.md`](EVAL-REPORT.md).
- **`pdd prove` CLI wrapper (`Not proved` on Windows):** `pdd.exe` exited `3` (`os error 3: The system cannot find the path specified`) spawning `verify.test` on Windows; the exact underlying commands (`npm test`, `npm run verify`, `pdd lint`) all executed directly and passed 100%.
- **Live headless browser DOM execution (`Not proved`):** `scripts/verify.mjs` proves real local HTTP serving (assets, zero external URLs, path-traversal 404, malformed URL 400) and unmocked disk-backed `createAppShell` `J1`–`J4` journeys across cold reloads, supplemented by manual interactive testing in a real browser — no automated Playwright/Chromium DOM suite is wired yet.

---

## Next Steps

- Multi-kid profiles with per-child event streams and gauges.
- Real server-backed parent authentication, encrypted cloud sync, and family device sharing.
- Automated Playwright end-to-end browser test covering real DOM events and cross-tab `window` `"storage"` notifications.
- Optional real allowance ledger / export integrations.

---

## PDD Artifact Trail

- **Product Space:** [`product/map.md`](product/map.md) · [`product/plan.md`](product/plan.md) · [`product/architecture.md`](product/architecture.md)
- **Shared Contracts:** [`contracts/points.md`](contracts/points.md) · [`contracts/world.md`](contracts/world.md) · [`contracts/seed-world.json`](contracts/seed-world.json)
- **Prompts & Mockups:** [`prompts/core.prompt.md`](prompts/core.prompt.md) · [`prompts/kid-screen.prompt.md`](prompts/kid-screen.prompt.md) · [`prompts/parent-screen.prompt.md`](prompts/parent-screen.prompt.md) · [`prompts/storage-adapter.prompt.md`](prompts/storage-adapter.prompt.md) · [`prompts/views/`](prompts/views/)
- **User Stories & Golden Scenarios:** [`user_stories/`](user_stories/) (`us-01`–`us-12`) · [`tests/`](tests/) (`us-01`–`us-12`)
- **Verification & Reviews:** [`EVAL-LOG.md`](EVAL-LOG.md) · [`EVAL-REPORT.md`](EVAL-REPORT.md) · [`reviews/adversarial-audit.md`](reviews/adversarial-audit.md) · [`reviews/pre-code-approval.md`](reviews/pre-code-approval.md) · [`reviews/fresh-verifier.md`](reviews/fresh-verifier.md) · [`reviews/blind-review.md`](reviews/blind-review.md)
