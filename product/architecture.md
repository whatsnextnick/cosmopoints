# CosmoPoints: architecture

## System overview

CosmoPoints is a local-only, event-sourced web application split into three decoupled parts plus one thin browser persistence adapter:

1. **`core` (headless points engine):** The single source of business truth. It validates inputs, enforces all point and state rules, and derives the current balance strictly by summing append-only `PointEvent` records (`awards - deductions - 30 per deposit - redemption costs`). Balance is never stored directly — the event history is the truth.
2. **`kid-screen` (user-facing Kid Mission Dashboard):** Renders the neon space fuel gauge toward 30 points, newest-first mission log, wishlist creation and affordability-gated redemption, today's daily note editor, award/deposit animations, friendly empty states, and a locked indicator for parent controls. It calls `core` only for read and kid-permitted operations.
3. **`parent-screen` (user-facing Parent Mission Control):** Gates parent-only actions behind the local parent PIN (`Config.parentPIN`), then calls `core` for awarding/deducting points, managing categories (create, rename, retire), and pricing wishlist items, while sharing the same daily note and history view.
4. **`storage-adapter` (`kind: native-only` browser boundary):** Implements the injected `storage` port (`storage.load_world`, `storage.save_world`, `storage.read_config`, `storage.write_config`) against one unified browser `localStorage` key (`cosmopoints.world.v1`) and boots the app shell. Dependency direction is inverted: `storage-adapter` depends on `core`, `kid-screen`, and `parent-screen`; checkable prompts never depend on `localStorage` directly.

```mermaid
flowchart TD
    Kid["Kid Mission Dashboard (kid-screen)"] -->|"core.balance, history, wishlist, note"| Core["Headless Points Engine (core)"]
    Parent["Parent Mission Control (parent-screen)"] -->|"core.award, deduct, categories, price"| Core
    Parent -->|"storage.read_config, write_config"| Port["Injected Storage Port"]
    Core -->|"storage.load_world, save_world"| Port
    Adapter["Browser Storage Adapter (native-only)"] -.->|"implements port and wires shell"| Port
    Adapter --> LS["Browser localStorage (cosmopoints.world.v1)"]
```

All three parts communicate strictly through the shared contracts in `contracts/points.md` and `contracts/world.md`. Neither screen imports internal helpers from the other, and neither screen bypasses `core` to mutate point history, categories, wishlist items, or daily notes.

## Journeys

### J1 — Award -> gauge -> deposit (`US-2`, `US-1`, `US-4`)
1. Parent unlocks `parent-screen` with the valid PIN and submits an award (positive integer amount, active category, optional description).
2. `parent-screen` calls `core.award`. `core` validates the integer amount and active category, appends an `award` `PointEvent`, derives the new balance, and checks the 30-point threshold.
3. If the derived balance reaches `30` or more, `core` automatically appends **one** `deposit` `PointEvent` (`+$5`, subtracting `30` points) and carries any remainder (`28 + 5 -> 3`, `25 + 5 -> 0`, `58 + 5 -> 33` with no double-fire), then persists once via `storage.save_world`.
4. `kid-screen` reads `core.balance` and `core.history`, updates the `X/30` fuel gauge and `"N points to go"`, plays the award animation (or the bigger deposit celebration when a deposit occurred), and displays the new entries at the top of the mission log with escaped inert text.

### J2 — Wishlist lifecycle (`US-8`, `US-9`)
1. Kid submits an item name (non-empty) and optional note on `kid-screen`, which calls `core.add_wishlist_item`. `core` saves the item in `pending` ("awaiting price") status.
2. Parent opens `parent-screen` (PIN-gated) and sets a positive integer `costPoints` via `core.price_wishlist_item`, transitioning the item from `pending` to `priced`.
3. `kid-screen` renders the priced item: if `core.balance < costPoints`, Redeem stays disabled with `"N more points to go"`; once `core.balance >= costPoints`, Kid clicks Redeem -> `core.redeem_wishlist_item` appends a `redeem` `PointEvent`, marks the item `redeemed`, persists via `storage.save_world`, and updates the gauge and mission log.

### J3 — Daily note (`US-10`)
1. Kid or parent opens the daily note panel and writes or edits today's shared reflection.
2. The screen calls `core.save_daily_note` with today's date, text, and editor role (`kid` or `parent`).
3. `core` creates or updates today's `DailyNote` entry and refuses any edit targeting a past date (past notes render read-only).

### J4 — Parent setup (`US-5`, `US-7`)
1. Kid view shows parent controls locked. Entering a wrong PIN on `parent-screen` displays a friendly rejection message and performs zero state mutation (no storage writes).
2. Entering the matching `Config.parentPIN` unlocks parent controls for the session.
3. Parent creates, renames, or retires categories via `core.create_category`, `core.rename_category`, and `core.retire_category`. Empty or duplicate names are rejected with zero state mutation. Retired categories disappear from award/deduct dropdowns, while historical `PointEvent` entries continue displaying their original category label.

## Design rules

- **Event-sourced single truth:** Balance is always derived from append-only `PointEvent` records; events are never modified or deleted in place.
- **Single writer per state key:** `core` is the sole writer for `events`, `categories`, `wishlist`, and `dailyNotes`; `parent-screen` is the sole writer for `config` (`parentPIN`).
- **Positive integers only:** Award amounts, deduction amounts, and wishlist point costs must be positive integers; `0`, negative, and fractional values are rejected before any state mutation.
- **Floor-at-zero & fail-closed guards:** Any invalid input, oversized deduction (`amount > balance`), wrong PIN, past-date note edit, or storage failure leaves persisted state untouched (`storage.save_world` not called).
- **Single-fire deposit carry:** Crossing `30` triggers exactly one `+$5` deposit event per award (`-30` points) and carries the remainder cleanly.
- **Neon space aesthetic & delight:** Dark space palette with high-contrast neon accents throughout, distinct styling for deposits and redemptions, subtle award animation, bigger deposit celebration, and encouraging empty states on a fresh install.
- **Guardrails & honest v1 scope:**
  - All user-entered text renders as literal escaped text (never interpreted as HTML/script — XSS guardrail).
  - Zero external network calls, zero payment rails (`+$5` is a display milestone event), and zero real child data anywhere in repo seeds or demos.
  - One child profile and local `localStorage` persistence only.
  - Parent PIN is a documented demo-grade local role gate, not production authentication.
