# CosmoPoints Core Engine

## Dependencies

- [PointEvent](../contracts/points.md#pointevent)
- [Category](../contracts/points.md#category)
- [WishlistItem](../contracts/points.md#wishlistitem)
- [DailyNote](../contracts/points.md#dailynote)
- [Who writes what](../contracts/world.md#who-writes-what)

## Domain decisions

- **Event-sourced single truth:** Current point balance is always derived by summing `world.events`: `sum(award.amount) - sum(deduct.amount) - sum(deposit.amount) - sum(redeem.amount)`. Balance is never stored as a mutable counter. Existing items in `world.events` are strictly append-only (never edited or deleted).
- **Positive-integer inputs only:** Point amounts (`award`, `deduct`) and wishlist costs (`price_wishlist_item`) must be finite positive integers (`typeof n === "number" && Number.isInteger(n) && n > 0`, explicitly rejecting booleans `true`/`false`, strings, `0`, negative numbers, fractional numbers such as `1.5`/`2.5`, `NaN`, and missing values). Invalid amounts fail closed by throwing error code `"invalid_amount"` with **zero calls** to `storage.save_world`.
- **Error contract:** Every failing `core` operation fails closed by throwing a structured error with exact `code` matching the failure table below and a friendly `message`, performing **zero calls** to `storage.save_world` and leaving persisted state untouched. Any storage port error (`storage_unavailable`, `storage_quota_exceeded`, `storage_corrupt`) propagates fail-closed without partial mutation.
- **Floor-at-zero guard (`deduct`):** Before appending a `deduct` event, derive current balance. If `amount > balance`, fail closed by throwing error code `"insufficient_balance"` with kid-friendly message `"Cannot deduct {amount} points because balance is {balance} and cannot go below 0."`, and **zero calls** to `storage.save_world`.
- **Single-fire 30-point deposit (`award`):** After appending the `award` event, compute `after_award = previous_balance + amount`. If `after_award >= 30`, append **exactly one** `deposit` event (`id: deposit_event_id` when given else next sequential id, `timestamp`: same as the triggering award event, `type: "deposit"`, `amount: 30`, no `categoryId`, `description: "+$5 automatic deposit"`) and carry the remainder (`balance = after_award - 30`, `deposit_triggered = true`, `deposit_event = <appended deposit event>`, `deposit_bonus_label = "+$5"`). Never loop or fire twice on a single award (for example, `25 + 5 -> 0` with one deposit; `58 + 5 -> 33` with one deposit). If `after_award < 30`, set `deposit_triggered = false`, `deposit_event = null`, `deposit_bonus_label = null`, and `balance = after_award`. Persist once via `storage.save_world`.
- **Category lifecycle:** Category names are trimmed; empty names fail closed (`"empty_category_name"`, 0 saves). Case-insensitive duplicate names across **all** existing categories (both active and retired, excluding the target category itself during rename) fail closed (`"duplicate_category_name"`, 0 saves). `award` and `deduct` require `categoryId` to reference an existing category with `active: true` (`"invalid_category"`, 0 saves). Retiring sets `active: false` without removing the record so historical events continue resolving their `categoryName`. Category mutators (`create_category`, `rename_category`, `retire_category`) return `categories` filtered to active categories (`active: true`).
- **Wishlist lifecycle (`pending` -> `priced` -> `redeemed`):**
  - `add_wishlist_item` requires a non-empty trimmed `name` (`"empty_wishlist_name"`, 0 saves) and creates a `pending` item without `costPoints`.
  - `price_wishlist_item` requires an existing non-redeemed item (`"invalid_wishlist_item"` or `"already_redeemed"`, 0 saves) and a positive integer `costPoints` (`"invalid_amount"`, 0 saves); sets `costPoints` and `status: "priced"`.
  - `redeem_wishlist_item` requires an existing item (`"invalid_wishlist_item"`, 0 saves) with `status === "priced"` (`"not_priced"` or `"already_redeemed"`, 0 saves) and `balance >= item.costPoints`. If `balance < item.costPoints`, fail closed (`"insufficient_balance"`, `shortfall = item.costPoints - balance`, message `"{shortfall} more points to go"`, 0 saves). Otherwise append a `redeem` event (`amount: item.costPoints`, `wishlistItemId: item.id`, `description: item.name`), set `item.status = "redeemed"`, and save once.
- **Daily notes:** `save_daily_note` accepts `date`, `today` (`YYYY-MM-DD`), `text`, and `editor` (`"kid"` or `"parent"`). If `date !== today`, fail closed (`"past_note_read_only"`, 0 saves). Empty/whitespace `text` fails closed (`"empty_note"`, 0 saves). Invalid `editor` fails closed (`"invalid_editor"`, 0 saves). Otherwise upsert today's note and save once.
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
| `award` | `{ amount, categoryId, description?, timestamp?, event_id?, deposit_event_id? }` | `{ balance, points_to_go, gauge_progress, event, deposit_triggered, deposit_event, deposit_bonus_label }` | `invalid_amount`, `invalid_category` |
| `deduct` | `{ amount, categoryId, description?, timestamp?, event_id? }` | `{ balance, points_to_go, gauge_progress, event }` | `invalid_amount`, `invalid_category`, `insufficient_balance` |
| `list_categories` | `{ include_retired? }` | `{ categories }` (defaults to active-only when `include_retired` is false/omitted) | — |
| `create_category` | `{ name, category_id? }` | `{ category, categories }` (`categories` contains active categories only) | `empty_category_name`, `duplicate_category_name` |
| `rename_category` | `{ categoryId, name }` | `{ category, categories }` (`categories` contains active categories only) | `invalid_category`, `empty_category_name`, `duplicate_category_name` |
| `retire_category` | `{ categoryId }` | `{ category, categories }` (`categories` contains active categories only) | `invalid_category` |
| `list_wishlist` | `{}` | `{ items, balance }` (each `priced` item includes `can_redeem: balance >= costPoints` and `points_needed: max(0, costPoints - balance)`) | — |
| `add_wishlist_item` | `{ name, kidNote?, wishlist_id? }` | `{ item, items }` | `empty_wishlist_name` |
| `price_wishlist_item` | `{ wishlistItemId, costPoints }` | `{ item, items }` | `invalid_wishlist_item`, `already_redeemed`, `invalid_amount` |
| `redeem_wishlist_item` | `{ wishlistItemId, timestamp?, event_id? }` | `{ balance, event, item, items }` | `invalid_wishlist_item`, `not_priced`, `already_redeemed`, `insufficient_balance` |
| `list_notes` | `{ today }` | `{ today_note, past_notes }` (`today_note` is `null` when no note exists for `today`; `past_notes` sorted newest date first, excluding `today`) | — |
| `save_daily_note` | `{ date, today, text, editor }` | `{ note, today_note, past_notes }` | `past_note_read_only`, `empty_note`, `invalid_editor` |
