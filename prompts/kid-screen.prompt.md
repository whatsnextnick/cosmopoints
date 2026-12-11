# Kid Mission Dashboard (`kid-screen`)

## Dependencies

- [core](core.prompt.md)
- [PointEvent](../contracts/points.md#pointevent)
- [Category](../contracts/points.md#category)
- [WishlistItem](../contracts/points.md#wishlistitem)
- [DailyNote](../contracts/points.md#dailynote)

## Domain decisions

- **Neon space theme:** The screen root is `div#kid-dashboard` with attribute `data-theme="neon-space"`, dark space background styling, and high-contrast neon accents.
- **Read and kid-permitted boundaries only:** This screen calls `core.balance`, `core.history`, `core.list_categories`, `core.list_wishlist`, `core.add_wishlist_item`, `core.redeem_wishlist_item`, `core.list_notes`, and `core.save_daily_note`. It never exposes or invokes parent-only award, deduct, category admin, wishlist pricing, or PIN-write controls; instead it displays `span#parent-lock-badge` reading `"Parent controls locked"`.
- **Inert text rendering (XSS guardrail):** Every dynamic user-supplied string (`description`, wishlist `name`, `kidNote`, daily note `text`, category `name`), every HTML attribute value, every `<textarea>` body, and every rendered error message (`p#*-error`) is HTML-escaped (`&`, `<`, `>`, `"`, `'`) before insertion into HTML so payloads such as `<script>alert(1)</script>`, `" onfocus="alert(1)`, or `</textarea>` render strictly as literal inert text and never execute. Submitted form inputs are cleared on success (and HTML-escaped if ever re-rendered) so raw HTML/script never leaks into `html`.
- **Celebration states:** `div#celebration-banner` carries `data-celebration` set to `"none"`, `"award"` (subtle animation for normal awards), or `"deposit"` (full celebration displaying `"+$5"` when a 30-point deposit occurred). Clicking `button#dismiss-celebration` resets `celebration_level` to `"none"` without altering balance or history.
- **Friendly empty states:** When `events` is empty, render `p#empty-history` with encouraging copy (e.g. `"No missions logged yet — complete your first act of kindness to launch your fuel gauge!"`) and no fabricated events. When `wishlist` is empty, render `p#empty-wishlist` inviting the kid to add a dream reward. When `today_note` is null, render `p#empty-note` inviting today's reflection.
- **Storage error propagation:** Read errors from `core` (such as `storage_unavailable` or `storage_corrupt`) propagate fail-closed to the enclosing browser shell so it can render its non-destructive storage warning banner without fabricating state.

## Appearance

Fidelity: Relational

![Kid Mission Dashboard](views/kid-screen--normal__dashboard.ui.svg)

## Screen layout and HTML contract

### Initial open (`render`)
- Calls `core.balance`, `core.history`, `core.list_categories`, `core.list_wishlist`, and `core.list_notes` (using `state.today`, defaulting to `"2026-12-10"`).
- Preserves any incoming `state.celebration_level` (`"none"`, `"award"`, or `"deposit"`, defaulting to `"none"`).
- Renders inside `div#kid-dashboard` (`data-theme="neon-space"`):
  - **Fuel gauge:** `span#balance` displays the integer balance (e.g. `"12"`), `span#gauge-progress` displays `"{balance}/30"` (e.g. `"12/30"`), and `span#points-to-go` displays `"{points_to_go} points to go"` (e.g. `"18 points to go"`).
  - **Parent lock indicator:** `span#parent-lock-badge` displays `"Parent controls locked"`.
  - **Celebration banner:** `div#celebration-banner` (`data-celebration="{celebration_level}"`); when `"deposit"`, displays `"+$5"` milestone celebration copy; when `"award"`, displays subtle award animation copy; includes `button#dismiss-celebration`.
  - **Mission log:** When non-empty, `ul#mission-log` lists events newest-first. Each `li` carries `data-event-type="{event.type}"` and displays signed amount (`"+5"`, `"-4"`, `"+$5 (-30)"`, `"-20"`), type, category name (when present), escaped description (when present), and timestamp. When empty, renders `p#empty-history`.
  - **Wishlist:** When non-empty, `ul#wishlist-list` shows each item with escaped name, escaped note (if present), status badge (`"awaiting price"` for `pending`, `"{costPoints} pts"` for `priced`, `"Redeemed"` for `redeemed`), and for `priced` items: `button#redeem-{id}` (with attribute `disabled="true"` and text `"{points_needed} more points to go"` when `balance < costPoints`, or with the `disabled` attribute omitted completely when `balance >= costPoints`). When empty, renders `p#empty-wishlist`. Below the list, `form#wishlist-add-form` accepts `name` and optional `kidNote`, with `p#wishlist-error` for validation errors.
  - **Daily note:** `form#daily-note-form` edits today's note (`text`, optional `date` defaulting to `today`), with `p#daily-note-error` for errors and `p#empty-note` when `today_note` is null. Kid-screen always hardcodes `editor: "kid"` (ignoring any caller-supplied `fields.editor` so kids cannot spoof `"parent"` authorship). Past notes (`date < today`) render read-only inside `ul#past-notes` (no edit inputs for past dates).

### User events (`handle_event`)
| Event | Action | State & UI result |
|---|---|---|
| `submit` on `wishlist-add-form` (`fields: { name, kidNote? }`) | Calls `core.add_wishlist_item` | On success: clears `wishlist_error`, refreshes `wishlist`. On failure: sets `wishlist_error` and renders it in `p#wishlist-error`; saves nothing. |
| `button` on `redeem-<wishlistItemId>` | Calls `core.redeem_wishlist_item` | On success: clears `wishlist_error`, refreshes `balance`, `points_to_go`, `gauge_progress`, `events`, and `wishlist`. On failure: sets `wishlist_error` (e.g. `"10 more points to go"`), leaves balance and items unchanged. |
| `submit` on `daily-note-form` (`fields: { text, date? }`) | Calls `core.save_daily_note` with `today: state.today` and hardcoded `editor: "kid"` | On success: clears `note_error`, updates `today_note` and `past_notes`. On failure (e.g. past date or empty text): sets `note_error` in `p#daily-note-error` and leaves notes unchanged. |
| `button` on `dismiss-celebration` | Clears overlay | Sets `celebration_level` to `"none"` without touching balance or events. |

## Returned state fields

Both `render` and `handle_event` return `{ html, state }` where `state` contains:
- `theme` (`"neon-space"`), `balance`, `points_to_go`, `gauge_progress`, `celebration_level` (`"none"`, `"award"`, or `"deposit"`), `events`, `categories`, `wishlist`, `today`, `today_note` (`null` when absent), `past_notes`.
- Error fields: `wishlist_error` and `note_error` — `null` when cleared, non-empty string when an error is active.
- Empty flags (recomputed on both `render` and `handle_event`): `empty_history` (`events.length === 0`), `empty_wishlist` (`wishlist.length === 0`), `empty_note` (`today_note === null`).
