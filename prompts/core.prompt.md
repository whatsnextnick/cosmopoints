# CosmoPoints Core Engine

## Dependencies

- [PointEvent](../contracts/points.md#pointevent)
- [Category](../contracts/points.md#category)
- [WishlistItem](../contracts/points.md#wishlistitem)
- [DailyNote](../contracts/points.md#dailynote)
- [Who writes what](../contracts/world.md#who-writes-what)

## Domain decisions

- **Event-sourced single truth:** Current point balance is always derived by summing `world.events`: `sum(award.amount) - sum(deduct.amount) - sum(deposit.amount) - sum(redeem.amount)`. Balance is never stored as a mutable counter. Existing items in `world.events` are strictly append-only (never edited or deleted).
- **Local domain-kernel boundary:** `core` is an unauthenticated headless domain kernel; parent-vs-kid authorization is enforced by the UI shell (`parent-screen` PIN gate, per demo-grade role-gate decision `Q1`).
- **Safe positive-integer inputs only:** Point amounts (`award`, `deduct`) and wishlist costs (`price_wishlist_item`) must be finite safe integers in `1..10000` where `balance + amount` remains a safe integer; explicitly reject booleans (`true`/`false`), strings, `0`, negative numbers, fractional numbers (`1.5`, `2.5`), `NaN`, `Infinity`, and oversized numbers. Invalid amounts fail closed by throwing error code `"invalid_amount"` with **zero calls** to `storage.save_world`.
- **ID safety, uniqueness, and string length caps:** Caller-supplied IDs (`event_id`, `deposit_event_id`, `category_id`, `wishlist_id`) must match `/^[a-zA-Z0-9_-]{1,64}$/` (`"invalid_id"`, 0 saves) and must never collide with existing IDs in their collection (and `event_id !== deposit_event_id`), failing closed with `"duplicate_id"` and 0 saves. Auto-generated sequential IDs compute strictly above the maximum existing numeric suffix using arbitrary-precision integer arithmetic (`evt-<max+1>`, `cat-<max+1>`, `wish-<max+1>`) so large numeric suffixes never overflow or loop. Optional `description` and `kidNote` must be strings when provided (`"invalid_description"` / `"invalid_note"`, 0 saves). String lengths are bounded fail-closed (`"text_too_long"`, 0 saves): category and wishlist `name <= 100` chars, `description` and `kidNote <= 300` chars, daily note `text <= 2000` chars.
- **Error contract:** Every failing `core` operation fails closed by throwing a structured error with exact `code` matching the failure table below and a friendly `message`, performing **zero calls** to `storage.save_world` and leaving persisted state untouched. Any storage port error (`storage_unavailable`, `storage_quota_exceeded`, `storage_corrupt`) propagates fail-closed without partial mutation.
- **Floor-at-zero guard (`deduct`):** Before appending a `deduct` event, derive current balance. If `amount > balance`, fail closed by throwing error code `"insufficient_balance"` with kid-friendly message `"Cannot deduct {amount} points because balance is {balance} and cannot go below 0."`, and **zero calls** to `storage.save_world`.
- **Single-fire 30-point deposit (`award`):** After appending the `award` event, compute `after_award = previous_balance + amount`. If `after_award >= 30`, append **exactly one** `deposit` event (`id: deposit_event_id` when given else next sequential id, `timestamp`: same as the triggering award event, `type: "deposit"`, `amount: 30`, no `categoryId`, `description: "+$5 automatic deposit"`) and carry the remainder (`balance = after_award - 30`, `deposit_triggered = true`, `deposit_event = <appended deposit event>`, `deposit_bonus_label = "+$5"`). Never loop or fire twice on a single award (for example, `25 + 5 -> 0` with one deposit; `58 + 5 -> 33` with one deposit). If `after_award < 30`, set `deposit_triggered = false`, `deposit_event = null`, `deposit_bonus_label = null`, and `balance = after_award`. Persist once via `storage.save_world`.
- **Category lifecycle:** Category names are trimmed; empty names fail closed (`"empty_category_name"`, 0 saves). Case-insensitive duplicate names across **all** existing categories (both active and retired, excluding the target category itself during rename) fail closed (`"duplicate_category_name"`, 0 saves) so retired names cannot create ambiguous labels in history. `award` and `deduct` require `categoryId` to reference an existing category with `active: true` (`"invalid_category"`, 0 saves). `rename_category` updates the category's label in place while keeping `Category.id` stable; `retire_category` sets `active: false` without removing the record so historical events continue resolving their `categoryName`. Category mutators (`create_category`, `rename_category`, `retire_category`) return `categories` filtered to active categories (`active: true`).
- **Wishlist lifecycle (`pending` -> `priced` -> `redeemed`):**
  - `add_wishlist_item` requires a non-empty trimmed `name` (`"empty_wishlist_name"`, 0 saves) and creates a `pending` item without `costPoints`.
  - `price_wishlist_item` requires an existing non-redeemed item (`"invalid_wishlist_item"` or `"already_redeemed"`, 0 saves) and a positive integer `costPoints` (`"invalid_amount"`, 0 saves); sets `costPoints` and `status: "priced"`.
  - `redeem_wishlist_item` requires an existing item (`"invalid_wishlist_item"`, 0 saves) with `status === "priced"` (`"not_priced"` or `"already_redeemed"`, 0 saves) and `balance >= item.costPoints`. If `balance < item.costPoints`, fail closed (`"insufficient_balance"`, `shortfall = item.costPoints - balance`, message `"{shortfall} more points to go"`, 0 saves). Otherwise append a `redeem` event (`amount: item.costPoints`, `wishlistItemId: item.id`, `description: item.name`), set `item.status = "redeemed"`, and save once.
- **Daily notes:** `save_daily_note` validates that `date` and `today` are valid `YYYY-MM-DD` calendar dates (`"invalid_date"`, 0 saves). If `today` is earlier than the latest existing note date in `world.dailyNotes`, fail closed (`"clock_rollback_rejected"`, 0 saves). If `date !== today`, fail closed (`"past_note_read_only"`, 0 saves). Empty/whitespace `text` fails closed (`"empty_note"`, 0 saves). Invalid `editor` (anything other than `"kid"` or `"parent"`) fails closed (`"invalid_editor"`, 0 saves). Otherwise upsert today's note and save once. `list_notes` returns `today_note` matching `today` (`null` when absent) and `past_notes` strictly filtered to `date < today` sorted newest date first.
- **Inert text fidelity:** Store user text (`description`, `name`, `kidNote`, `text`) verbatim as plain strings; UI screens escape all user strings at render time.
- **Deterministic IDs and timestamps:** Mutating operations accept optional `event_id`, `deposit_event_id`, `category_id`, `wishlist_id`, and `timestamp` inputs. When omitted, generate sequential IDs (`evt-<n>`, `cat-<n>`, `wish-<n>`) and use the provided timestamp or default `"2026-12-10T12:00:00Z"`.

## Ports

All world reads and writes go through the injected `storage` port (never direct `localStorage` access):

- `storage.load_world({ key: "world" })` -> `{ value: { events, categories, wishlist, dailyNotes } | null }` (treat `null` or missing arrays as empty arrays `[]`).
- `storage.save_world({ key: "world", value: world })` -> persists the full updated world object atomically. Never called on read-only operations or rejected mutations.

## Public contract

| Operation | Input | Output on success | Failure codes (0 saves) |
|---|---|---|---|
| `balance` | `{}` | `{ balance, points_to_go, gauge_progress }` (`points_to_go = max(0, 30 - balance)`, `gauge_progress = "{balance}/30"`) | — |
| `history` | `{}` | `{ events }` ordered newest `timestamp` first (stable reverse-append tie-break), each enriched with `categoryName` (if `categoryId` present) and exact `signed_amount` by type: `award` -> `"+{amount}"`, `deduct` -> `"-{amount}"`, `deposit` -> `"+$5 (-{amount})"`, `redeem` -> `"-{amount}"` | — |
| `award` | `{ amount, categoryId, description?, timestamp?, event_id?, deposit_event_id? }` | `{ balance, points_to_go, gauge_progress, event, deposit_triggered, deposit_event, deposit_bonus_label }` | `invalid_amount`, `invalid_category`, `invalid_description`, `text_too_long`, `invalid_id`, `duplicate_id` |
| `deduct` | `{ amount, categoryId, description?, timestamp?, event_id? }` | `{ balance, points_to_go, gauge_progress, event }` | `invalid_amount`, `invalid_category`, `invalid_description`, `text_too_long`, `insufficient_balance`, `invalid_id`, `duplicate_id` |
| `list_categories` | `{ include_retired? }` | `{ categories }` (defaults to active-only when `include_retired` is false/omitted) | — |
| `create_category` | `{ name, category_id? }` | `{ category, categories }` (`categories` contains active categories only) | `empty_category_name`, `text_too_long`, `duplicate_category_name`, `invalid_id`, `duplicate_id` |
| `rename_category` | `{ categoryId, name }` | `{ category, categories }` (`categories` contains active categories only) | `invalid_category`, `empty_category_name`, `text_too_long`, `duplicate_category_name` |
| `retire_category` | `{ categoryId }` | `{ category, categories }` (`categories` contains active categories only) | `invalid_category` |
| `list_wishlist` | `{}` | `{ items, balance }` (each `priced` item includes `can_redeem: balance >= costPoints` and `points_needed: max(0, costPoints - balance)`) | — |
| `add_wishlist_item` | `{ name, kidNote?, wishlist_id? }` | `{ item, items }` | `empty_wishlist_name`, `invalid_note`, `text_too_long`, `invalid_id`, `duplicate_id` |
| `price_wishlist_item` | `{ wishlistItemId, costPoints }` | `{ item, items }` | `invalid_wishlist_item`, `already_redeemed`, `invalid_amount` |
| `redeem_wishlist_item` | `{ wishlistItemId, timestamp?, event_id? }` | `{ balance, event, item, items }` | `invalid_wishlist_item`, `not_priced`, `already_redeemed`, `insufficient_balance`, `invalid_id`, `duplicate_id` |
| `list_notes` | `{ today }` | `{ today_note, past_notes }` (`today_note` is `null` when no note exists for `today`; `past_notes` sorted newest date first, excluding `today`) | `invalid_date` |
| `save_daily_note` | `{ date, today, text, editor }` | `{ note, today_note, past_notes }` | `invalid_date`, `clock_rollback_rejected`, `past_note_read_only`, `empty_note`, `text_too_long`, `invalid_editor` |
