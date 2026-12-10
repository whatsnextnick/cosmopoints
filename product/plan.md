# CosmoPoints: plan

Through: code

## Boundaries

| From | To | What crosses | Contract |
|---|---|---|---|
| `kid-screen` | `core` | `core.balance`, `core.history`, `core.list_categories`, `core.list_wishlist`, `core.add_wishlist_item`, `core.redeem_wishlist_item`, `core.list_notes`, `core.save_daily_note` | `contracts/points.md#pointevent`, `contracts/points.md#category`, `contracts/points.md#wishlistitem`, `contracts/points.md#dailynote` |
| `parent-screen` | `core` | `core.balance`, `core.history`, `core.award`, `core.deduct`, `core.list_categories`, `core.create_category`, `core.rename_category`, `core.retire_category`, `core.list_wishlist`, `core.price_wishlist_item`, `core.list_notes`, `core.save_daily_note` | `contracts/points.md#pointevent`, `contracts/points.md#category`, `contracts/points.md#wishlistitem`, `contracts/points.md#dailynote` |
| `parent-screen` | `config` | `storage.read_config`, `storage.write_config` (verify and update demo-grade parent PIN) | `contracts/points.md#config`, `contracts/world.md#who-writes-what` |
| `core` | `storage` | `storage.load_world`, `storage.save_world` (atomic read/write of append-only events, categories, wishlist, and daily notes) | `contracts/world.md#who-writes-what` |

## Runs

| Run | Part | Slice | Stories | Needs |
|---|---|---|---|---|
| R1 | core | S1 | US-3, US-4 | - |
| R2 | kid-screen | S1 | US-1, US-6, US-8, US-10, US-11, US-12 | R1 |
| R3 | parent-screen | S1 | US-2, US-5, US-7, US-9 | R1, R2 |

## Prompts

### Checkable prompts

- `prompts/core.prompt.md` (`core`, headless) — Owns `src/core`: event-sourced balance derivation, positive-integer validation, award/deduct/deposit/redeem transitions (including floor-at-zero and single-fire 30-point deposit carry), category lifecycle (create/rename/retire while preserving labels on historical events), wishlist creation/pricing/redemption, and daily note read/write rules. Links exact section anchors in `contracts/points.md` and `contracts/world.md` and declares an injected `storage` port; never depends on `prompts/storage-adapter.prompt.md`.
- `prompts/kid-screen.prompt.md` (`kid-screen`, user-facing) — Owns `src/kid-screen`: neon space dashboard displaying current balance, `X/30` fuel gauge with `"N points to go"`, newest-first mission log with distinct deposit/redemption styling, wishlist creation and affordability-gated redemption, today's daily note editor (past notes read-only), award/deposit animations, friendly empty states, and locked parent-control indicator. Paired with `.ui.svg` mockups under `prompts/views/`. Depends on `prompts/core.prompt.md` and section-anchored contract links.
- `prompts/parent-screen.prompt.md` (`parent-screen`, user-facing) — Owns `src/parent-screen`: parent PIN gate (fail-closed with zero state mutation on wrong PIN, session unlock, and PIN configuration), award/deduct forms with required category and optional description (escaped inert text), category management dropdown/controls, and wishlist pricing controls. Paired with `.ui.svg` mockups under `prompts/views/`. Depends on `prompts/core.prompt.md` and section-anchored contract links.

### `kind: native-only` boundary spec

- `prompts/storage-adapter.prompt.md` (`kind: native-only`) — Owns the thin browser `localStorage` persistence adapter and Day-0 app shell bootstrap. Inverts dependency direction by listing `prompts/core.prompt.md`, `prompts/kid-screen.prompt.md`, and `prompts/parent-screen.prompt.md` under `## Dependencies` (never the reverse).
  - **Shared persistence:** Single browser `localStorage` key (`cosmopoints.world.v1`) storing the serialized world state shared across both screens through `core` — no disconnected per-screen stores.
  - **Error mapping:** Maps `localStorage` unavailable, `QuotaExceededError`, and malformed/corrupted JSON fail-closed to structured domain errors without silently wiping valid data or partially mutating state.
  - **Real-host verification:** Exercises real browser `localStorage` persistence across page reloads, oversized/corrupt payload recovery, and an unmocked end-to-end journey recipe registered in `pdd.json` `verify.paths` (run by `pdd prove`).

### Startup, wiring, and scope boundaries

- **Single-part codegen isolation:** Each planned run (`R1`, `R2`, `R3`) delivers generated code strictly inside its own part folder (`src/core`, `src/kid-screen`, `src/parent-screen`), wired through the contracts above.
- **Local-only runtime:** Starts via a single local static dev command (no backend server, no external network calls, no third-party auth or payment rails). Both `kid-screen` and `parent-screen` mount inside one browser app shell backed by one shared `core` instance and the `localStorage` adapter.
- **Role perimeter (honest demo scope):** Parent actions are gated locally by `Config.parentPIN` in `parent-screen` (`Q1` in `product/map.md`); there are no remote sessions, accounts, or server clocks.
