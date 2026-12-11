# Parent Mission Control (`parent-screen`)

## Dependencies

- [core](core.prompt.md)
- [PointEvent](../contracts/points.md#pointevent)
- [Category](../contracts/points.md#category)
- [WishlistItem](../contracts/points.md#wishlistitem)
- [DailyNote](../contracts/points.md#dailynote)
- [Config](../contracts/points.md#config)

## Domain decisions

- **Fail-closed PIN gate with 3-attempt lockout:** `parent-screen` always starts locked (`unlocked: false`, `failed_pin_attempts: 0`, `pin_locked_out: false`) unless `state.unlocked === true`. While locked, parent-only controls (`form#award-form`, `form#deduct-form`, category management, wishlist pricing, `form#pin-change-form`) are hidden, and any parent action event submitted while `unlocked: false` is rejected by setting `pin_error` to `"Parent PIN required."` with zero state mutation and zero storage writes.
- **PIN verification via config port:** If `pin_locked_out` is `true`, submitting `form#pin-form` fails closed immediately without unlocking (`pin_error: "Too many wrong PIN attempts. Parent controls are locked for this session."`, 0 writes). Otherwise, submitting `form#pin-form` calls `storage.read_config({ key: "config" })` and verifies that `config` exists, `config.parentPIN` is a non-empty trimmed string, and trimmed `pin` matches trimmed `config.parentPIN` literally. If `storage.read_config` returns `{ value: null }`, a missing/empty `parentPIN`, throws a storage error, or if `pin` does not match, fail closed: increment `failed_pin_attempts` by `1`, set `pin_locked_out: true` once `failed_pin_attempts >= 3`, set `pin_error` to a friendly non-empty message, keep `unlocked: false`, and make **zero** calls to `storage.write_config` or `core.*` mutators. A matching PIN sets `unlocked: true`, resets `failed_pin_attempts: 0` and `pin_locked_out: false`, clears `pin_error` to `null`, and reveals mission control for the session.
- **PIN update:** While unlocked, submitting `form#pin-change-form` with a non-empty trimmed `newPin` calls `storage.write_config({ key: "config", value: { parentPIN: newPin } })`, sets `pin_updated: true`, and clears `pin_change_error` to `null`. Empty or whitespace-only PINs fail closed with a non-empty `pin_change_error`, `pin_updated: false`, and zero writes.
- **Parent core boundaries:** While unlocked, this screen calls `core.balance`, `core.history`, `core.award`, `core.deduct`, `core.list_categories`, `core.create_category`, `core.rename_category`, `core.retire_category`, `core.list_wishlist`, `core.price_wishlist_item`, `core.list_notes`, and `core.save_daily_note`.
- **Strict safe-integer parsing before mutation:** Numeric form fields (`amount`, `costPoints`) must be strings matching `/^[1-9]\d{0,4}$/` after trimming whose parsed integer is in `[1, 10000]`. Non-strings, scientific notation (`"1e2"`), oversized strings, non-integers (`"2.5"`), zero (`"0"`), negative, or empty strings fail closed immediately with a non-empty error message (`award_error`, `deduct_error`, or `price_error`) and zero state mutation.
- **Inert text rendering (XSS guardrail):** All dynamic user-entered strings (event descriptions, category names, wishlist names/notes, daily notes), HTML attribute values, `<textarea>` bodies, and rendered `p#*-error` messages are HTML-escaped (`&`, `<`, `>`, `"`, `'`) so payloads such as `<script>alert(1)</script>`, `" onfocus="alert(1)`, or `</textarea>` render strictly as literal escaped text and never execute. Submitted form inputs are cleared on success (and HTML-escaped if ever re-rendered) so raw HTML/script never leaks into `html`.
- **Active-only dropdowns with preserved history labels:** `select#award-category` and `select#deduct-category` render only categories in `state.active_categories` (where `active === true`, loaded via `core.list_categories`). Past history rows in `ul#mission-log` keep displaying the original category name even after a category is retired.

## Ports

- `storage.read_config({ key: "config" })` -> `{ value: { parentPIN } | null }`
- `storage.write_config({ key: "config", value: { parentPIN } })` -> persists updated `Config` (never called on wrong PIN, missing PIN, or empty PIN).

## Appearance

Fidelity: Relational

![Parent Mission Control](views/parent-screen--normal__control.ui.svg)

## Screen layout and HTML contract

### Initial open (`render`)
- Renders inside `div#parent-control` (`data-theme="neon-space"`, `data-locked="{!unlocked}"`).
- **When locked (`unlocked: false`):** Renders `form#pin-form` (field `pin`) and `p#pin-error` (if any). Does not render `form#award-form`, `form#deduct-form`, category admin forms, `form#wishlist-price-form`, or `form#pin-change-form`.
- **When unlocked (`unlocked: true`):** Calls `core.balance`, `core.history`, `core.list_categories`, `core.list_wishlist`, and `core.list_notes` (using `state.today`, defaulting to `"2026-12-10"`), and renders:
  - `span#balance` (current derived balance) and `button#lock-parent`.
  - `form#award-form` (`amount`, `select#award-category` / `categoryId`, `description`) + `p#award-error`.
  - `form#deduct-form` (`amount`, `select#deduct-category` / `categoryId`, `description`) + `p#deduct-error`.
  - `form#category-create-form` (`name`), `form#category-rename-form` (`categoryId`, `name`), `form#category-retire-form` (`categoryId`) + `p#category-error`.
  - `form#wishlist-price-form` (`wishlistItemId`, `costPoints`) + `p#price-error`, plus `ul#wishlist-list` showing each item's status and price (`"{costPoints} pts"` or `"awaiting price"`).
  - `form#daily-note-form` (`text`, `editor` defaulting to `"parent"`) + `p#daily-note-error`.
  - `form#pin-change-form` (`newPin`) + `p#pin-change-error`.
  - `ul#mission-log` showing newest-first history rows with escaped descriptions and preserved retired category labels.

### User events (`handle_event`)
| Event | Action | State & UI result |
|---|---|---|
| `submit` on `pin-form` (`fields: { pin }`) | Calls `storage.read_config` | Match -> `unlocked: true`, loads dashboard state. Mismatch -> `unlocked: false`, sets `pin_error`, 0 writes. |
| `button` on `lock-parent` | Locks session | Sets `unlocked: false`, `pin_updated: false`, clears `pin_error`, hides parent controls. |
| `submit` on `award-form` (`fields: { amount, categoryId, description? }`) | Validates positive integer + category, calls `core.award` then refreshes `core.history` | On success: updates `balance`, `events`, sets `celebration_level` (`"deposit"` if `deposit_triggered` else `"award"`), clears `award_error` to `null`. On failure: sets non-empty `award_error`, 0 saves. |
| `submit` on `deduct-form` (`fields: { amount, categoryId, description? }`) | Validates positive integer + category, calls `core.deduct` then refreshes `core.history` | On success: updates `balance`, `events`, clears `deduct_error` to `null`. On failure: sets non-empty `deduct_error`, 0 saves. |
| `submit` on `category-create-form` (`fields: { name }`) | Calls `core.create_category` | On success: updates `active_categories` (active-only) and refreshes `events` via `core.history`, clears `category_error` to `null`. On failure: sets non-empty `category_error`, 0 saves. |
| `submit` on `category-rename-form` (`fields: { categoryId, name }`) | Calls `core.rename_category` | On success: updates `active_categories` (active-only) and refreshes `events` via `core.history`, clears `category_error` to `null`. On failure: sets non-empty `category_error`, 0 saves. |
| `submit` on `category-retire-form` (`fields: { categoryId }`) | Calls `core.retire_category` | On success: removes the retired category from `active_categories` while refreshing `events` via `core.history` so past rows keep their original `categoryName`, clears `category_error` to `null`. |
| `submit` on `wishlist-price-form` (`fields: { wishlistItemId, costPoints }`) | Validates positive integer, calls `core.price_wishlist_item` | On success: updates `wishlist` (item moves to `"priced"` with `costPoints`), clears `price_error` to `null`. On failure: sets non-empty `price_error`, 0 saves. |
| `submit` on `daily-note-form` (`fields: { text, date? }`) | Calls `core.save_daily_note` with `editor: "parent"` | On success: updates `today_note` and `past_notes`, clears `note_error` to `null`. On failure: sets non-empty `note_error`, 0 saves. |
| `submit` on `pin-change-form` (`fields: { newPin }`) | Calls `storage.write_config` | On non-empty `newPin`: saves new PIN, sets `pin_updated: true`, clears `pin_change_error` to `null`. On empty: sets non-empty `pin_change_error`, `pin_updated: false`, 0 writes. |

## Returned state fields

Both `render` and `handle_event` return `{ html, state }` where `state` contains:
- `theme` (`"neon-space"`), `unlocked` (`false` initially unless passed `true`), `failed_pin_attempts` (`0` initially; increments on each wrong PIN; resets to `0` on unlock), `pin_locked_out` (`false` initially; `true` at `failed_pin_attempts >= 3`), `balance`, `celebration_level` (`"none"`, `"award"`, or `"deposit"`), `active_categories` (active categories only), `events`, `wishlist`, `today`, `today_note` (`null` when absent), `past_notes`, `pin_updated` (`false` initially and on lock; `true` after successful PIN change).
- Error fields: `pin_error`, `pin_change_error`, `award_error`, `deduct_error`, `category_error`, `price_error`, `note_error` — each is `null` when cleared and a non-empty string when an error is active.
