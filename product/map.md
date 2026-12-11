# CosmoPoints: map

Sentence: "CosmoPoints turns chores and kindness into a neon space mission where kids earn points toward automatic $5 deposits, track a parent-priced wishlist, and share a daily note, while parents run mission control behind a PIN."
Size: medium (12 CORE Stories, 3 parts)

## Parts

| Part | Folder | What it is |
|---|---|---|
| `core` | `src/core` | Headless points engine: event-sourced balance derivation, award/deduct/deposit/redeem rules, categories, wishlist items, and daily notes. |
| `kid-screen` | `src/kid-screen` | User-facing kid dashboard: neon space fuel gauge toward 30 points, mission log history, wishlist creation and redemption, daily note editor, animations, and friendly empty states. |
| `parent-screen` | `src/parent-screen` | User-facing parent mission control: PIN gate and PIN settings, award and deduct controls, category management (create/rename/retire), and wishlist point pricing. |

## Screens

| Screen | Part | Purpose | States | Drawing |
|---|---|---|---|---|
| Kid Mission Dashboard | `kid-screen` | Displays current point balance, 30-point fuel gauge, mission log history, wishlist, daily note, and locked parent-control entry in a neon space theme. | `normal`, `empty`, `locked`, `celebration`, `deposit` | `prompts/views/kid-screen--normal__dashboard.ui.svg` |
| Parent Mission Control | `parent-screen` | Gates parent-only actions behind a PIN, then provides award/deduct forms, category management, wishlist pricing, and PIN configuration. | `locked`, `normal`, `empty`, `celebration`, `deposit` | `prompts/views/parent-screen--normal__control.ui.svg` |

## Stories

| Id | Part | Story | Tag |
|---|---|---|---|
| US-1 | `kid-screen` | As a kid, I want to see my current points and how close I am to my next $5 on a neon space-themed fuel gauge, so that I stay motivated toward 30 points. | CORE |
| US-2 | `parent-screen` | As a parent, I want to award points with a required category and an optional description, so that my kid's balance updates immediately and the reason is recorded safely in history. | CORE |
| US-3 | `core` | As a parent, I want to deduct points with a category and optional description while preventing the balance from ever going below 0, so that consequences are fair and oversized deductions are rejected cleanly. | CORE |
| US-4 | `core` | As a kid, I want reaching 30 points to automatically trigger a "+$5" deposit celebration, subtract 30 points once, and carry any remainder, so that every milestone is rewarded accurately. | CORE |
| US-5 | `parent-screen` | As a parent, I want to create, rename, and retire point categories without losing labels on past history entries, so that our mission categories stay relevant over time. | CORE |
| US-6 | `kid-screen` | As a kid or parent, I want to view a newest-first mission log of all point events with distinct styling for deposits and redemptions, so that we can always see how points were earned and spent. | CORE |
| US-7 | `parent-screen` | As a parent, I want parent-only actions locked behind a PIN that rejects wrong entries without changing state, so that my kid cannot accidentally award points or alter settings. | CORE |
| US-8 | `kid-screen` | As a kid, I want to add wishlist items with a name and an optional note about why I want them, so that my parent can see my goals and price them in points. | CORE |
| US-9 | `parent-screen` | As a parent and kid, I want the parent to set a point cost on a wishlist item and the kid to redeem it only when their balance covers the cost, so that points can be traded for agreed rewards. | CORE |
| US-10 | `kid-screen` | As a kid or parent, I want to edit today's shared daily note with automatic date and editor tracking while past notes stay read-only, so that we can reflect on what we are mastering together. | CORE |
| US-11 | `kid-screen` | As a kid or parent, I want a neon-on-space theme with a small animation on awards and a visibly bigger celebration on $5 deposits, so that earning points feels exciting and rewarding. | CORE |
| US-12 | `kid-screen` | As a kid or parent, I want friendly, encouraging empty states when history, wishlist, or today's note have no entries yet, so that a fresh screen feels inviting rather than blank. | CORE |

## Journeys

| Id | Journey | Stories |
|---|---|---|
| J1 | Award -> gauge -> deposit: parent awards points, kid watches the 30-point fuel gauge fill, and crossing 30 triggers the automatic "+$5" deposit celebration and remainder carry. | US-2, US-1, US-4 |
| J2 | Wishlist lifecycle: kid adds a wishlist item ("awaiting price"), parent assigns a point cost, and kid redeems it once their balance covers the cost. | US-8, US-9 |
| J3 | Daily note: kid and parent write and update today's shared reflection while previous days' notes remain read-only. | US-10 |
| J4 | Parent setup: parent unlocks mission control with the PIN and creates, renames, or retires point categories. | US-5, US-7 |

## Questions

| Id | Question | Recommendation | Example | Answer |
|---|---|---|---|---|
| Q1 | How should the parent PIN be stored for v1? | Store it in a local `Config` key as a demo-grade role gate and document honestly in the README that it is not production security (no accounts, passwords, or backend auth). | Parent configures PIN `1234` in `Config.parentPIN`; kid view shows parent controls locked until `1234` is entered for the session. | Accepted default: store in local `Config.parentPIN` as a demo-grade role gate and document honestly as non-security in the README. |
| Q2 | What happens when an award brings the balance to exactly 30 points (or over 60)? | Fire the "+$5" deposit at 30, subtract 30 once per award, and carry the remainder — including `0` at exact 30 and no double-fire above 60. | Balance `25` + award `5` -> `30` logs one `+$5` deposit and sets balance to `0` (TV-4.2); balance `58` + award `5` -> `63` logs one `+$5` deposit and sets balance to `33` (TV-4.3). | Accepted default: fire the `+$5` deposit at 30, subtract 30 once per award, carry remainder (`0` at exact 30, no double-fire above 60). |
| Q3 | Should point amounts accept integers only? | Yes — require positive integers for award, deduct, and wishlist cost inputs; reject zero, negative, or fractional values with a friendly message and zero state mutation. | Submitting `2.5`, `0`, or `-3` points is rejected without changing balance or adding a history event. | Accepted default: positive integers only; reject `0`, negative, or fractional values with a friendly message and zero state mutation. |

## Rules to check

| Id | Owner | Rule | Verified By |
|---|---|---|---|
| R1 | `core` | Floor-at-zero: balance can never go below `0`; a deduction larger than the current balance is rejected with a kid-friendly message and zero state mutation (no save calls). | `tests/us-03-deduct.json` (TV-3.2) |
| R2 | `core` | Deposit fires exactly once per crossing: reaching 30 or more triggers one `+$5` deposit event, subtracts 30, and carries the remainder (including exact `30 -> 0` and `58 + 5 -> 33`). | `tests/us-04-deposit.json` (TV-4.1, TV-4.2, TV-4.3) |
| R3 | `parent-screen` | Wrong PIN causes zero state mutation and locks out after 3 consecutive failed attempts; switching back to `kid-screen` always relocks `parent-screen`. | `tests/us-07-parent-gate.json` (TV-7.1, lockout) |
| R4 | `core` | Event-sourced conservation, safe-integer cap (`1..10000`), duplicate-ID rejection, and append-only history: balance always equals `awards - deductions - 30 * deposits - redemptions`; non-integer/unsafe/duplicate inputs fail closed with zero saves. | `tests/us-02-award.json`, `tests/us-03-deduct.json`, `tests/us-04-deposit.json`, `tests/us-09-wishlist-redeem.json` |
| R5 | `kid-screen` | Inert user text (XSS guardrail): all dynamic user text, attributes, textarea bodies, and error messages render as literal escaped text and never execute as HTML or script. | `tests/us-02-award.json` (TV-2.2), `tests/us-08-wishlist-add.json` |
| R6 | `kid-screen` | Author and past-note integrity: `kid-screen` hardcodes `editor: "kid"` (no parent spoofing), past notes (`date < today`) are immutable, and clock rollbacks below existing note dates are rejected. | `tests/us-10-daily-note.json` (TV-10.1, TV-10.2) |
