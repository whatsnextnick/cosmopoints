---
kind: native-only
reason: Browser localStorage persistence, QuotaExceededError handling, and DOM shell mounting are physical browser host effects that simulated ports cannot fake.
---

# Browser Storage Adapter and App Shell (`storage-adapter`)

## Dependencies

- [core](core.prompt.md)
- [kid-screen](kid-screen.prompt.md)
- [parent-screen](parent-screen.prompt.md)
- [Who writes what](../contracts/world.md#who-writes-what)

## 1. Boundary and runtime contract

This thin adapter owns browser `localStorage` persistence and Day-0 local shell bootstrap. Dependency direction is strictly inverted: this file depends on the checkable prompts above, and none of the checkable prompts depend on this file.

- **Unified storage key:** Persists one JSON envelope under `window.localStorage` key `"cosmopoints.world.v1"` shared across both `kid-screen` and `parent-screen` through a single `core` engine instance.
- **Persisted JSON shape:**

```json
{
  "schema_version": 1,
  "revision": 0,
  "world": {
    "events": [],
    "categories": [],
    "wishlist": [],
    "dailyNotes": []
  },
  "config": {
    "parentPIN": "1234"
  }
}
```

## Ports

Exact port bindings implemented for the linked checkable prompts:

- `storage.load_world({ key: "world" })`: reads `"cosmopoints.world.v1"` from `localStorage`. When the key is absent (brand-new browser profile), returns `{ value: { events: [], categories: [], wishlist: [], dailyNotes: [] } }`. When present, parses and deeply validates JSON structure, every record's required fields, positive safe-integer `PointEvent.amount` values, non-negative derived balance, and ID allowlist, returning `{ value: envelope.world }` (throwing `storage_corrupt` if malformed or tampered).
- `storage.save_world({ key: "world", value: world })`: reads current `"cosmopoints.world.v1"` (or default config `{ parentPIN: "1234" }` when absent; throws `storage_corrupt` without overwriting if existing JSON is corrupt), checks monotonic `revision` (failing closed with `storage_conflict` if another tab advanced `revision` since the last load), increments `revision`, merges `world` with `config`, and writes atomically via `localStorage.setItem`.
- `storage.read_config({ key: "config" })`: reads `"cosmopoints.world.v1"`. When the key is absent (brand-new browser profile), returns `{ value: { parentPIN: "1234" } }`. When present, validates JSON structure and returns `{ value: envelope.config }` (throwing `storage_corrupt` if malformed).
- `storage.write_config({ key: "config", value: config })`: reads current `"cosmopoints.world.v1"` (or empty default world when absent; throws `storage_corrupt` without overwriting if existing JSON is corrupt), checks monotonic `revision`, increments `revision`, updates `envelope.config` without altering `envelope.world`, and writes atomically via `localStorage.setItem`.

## App shell bootstrap and cross-screen handoff

- Mounts a single static browser app with a top role switch between `kid-screen` (default on load) and `parent-screen` (always starts locked), wired to the same `storage` port and `core` module. Zero external network calls.
- **Role-switch auto-relock & lockout persistence:** Switching from `parent-screen` back to `kid-screen` always resets `parent-screen` `unlocked` to `false` while **preserving `failed_pin_attempts` and `pin_locked_out` for the session** so switching tabs cannot bypass the 3-attempt PIN lockout. Clicking the already-active `parent` tab does not reset an active parent session.
- **Live host clock:** The browser shell supplies the live local calendar date (`YYYY-MM-DD`) as `today` and `new Date().toISOString()` as `timestamp` on every render and mutation (never hardcoding a fixture date in production).
- **Cross-tab refresh:** Subscribes to browser `window` `"storage"` events on `"cosmopoints.world.v1"` to reload fresh state when another tab writes.
- **Celebration handoff (Journey J1):** When an award on `parent-screen` sets `celebration_level` to `"award"` or `"deposit"`, the shell forwards that `celebration_level` into `kid-screen`'s next `render` state until dismissed, preserving `"deposit"` precedence so a smaller follow-up award never downgrades an unseen `+$5` deposit celebration.
- **Safe browser storage boot:** Browser startup resolves `window.localStorage` lazily inside a `try/catch` (passing `null` if blocked by private-browsing/security policies) so `#storage-banner` always renders cleanly instead of aborting module load.
- **Known local-only threat boundary:** Plaintext `localStorage` (~5 MiB UTF-16 browser quota) is user-inspectable via DevTools; this demo-grade role gate is honestly documented in the README as non-security.

## 2. Error mapping and failure behavior

All storage errors fail closed by throwing a structured error `{ code, message }` — never silently wiping valid user data or partially mutating stored state:

| Host failure | Observable behavior |
|---|---|
| `localStorage` unavailable (private browsing / security restriction) | Throws `{ code: "storage_unavailable", message: "Local browser storage is unavailable." }`; the shell renders a non-destructive warning banner without losing in-memory view. |
| `QuotaExceededError` on `setItem` | Throws `{ code: "storage_quota_exceeded", message: "Browser storage is full; changes were not saved." }`; previous stored snapshot remains intact. |
| Corrupt or non-JSON payload in `"cosmopoints.world.v1"` | Throws `{ code: "storage_corrupt", message: "Saved mission data could not be read." }` on both reads and writes; never overwrites the corrupt key without an explicit user reset action. |
| Missing required top-level fields (`world` or `config`) or invalid record schema (`deposit` amount !== 30, negative balance, `pending` item with `costPoints`) | Throws `{ code: "storage_corrupt", message: "Saved mission data is incomplete." }` rather than fabricating partial records. |
| Cross-tab stale `revision` on write (`save_world` / `write_config`) | Throws `{ code: "storage_conflict", message: "Mission data changed in another tab; please refresh before saving." }`; leaves the newer tab's saved snapshot intact and surfaces a non-destructive warning banner in the shell. |

## 3. Real-host verification cases

Verified in a real local browser / Node host environment (no mocked-only stubs) and registered in `pdd.json` `verify.paths`:

1. **Cross-reload persistence:** Award 5 points on `parent-screen`, reload the browser page, and confirm `kid-screen` displays the updated derived balance and history entry from `localStorage["cosmopoints.world.v1"]`.
2. **Large payload (> 4 KiB):** Persist 60+ `PointEvent` records exceeding 4 KiB serialized JSON, reload, and verify exact derived balance and newest-first history ordering.
3. **Corrupt JSON fail-closed check:** Write `"{bad-json"` directly to `localStorage["cosmopoints.world.v1"]`, reload, and verify the adapter reports `storage_corrupt` without overwriting the raw value.
4. **Unmocked end-to-end journey (`J1`–`J4`):** Start the local static server, unlock `parent-screen` with PIN, create a category, award points across 30 to trigger the `+$5` deposit, add/price/redeem a wishlist item, and save today's daily note — verifying every state change in real `localStorage`.
