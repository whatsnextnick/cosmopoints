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

- **Exact port bindings:**
  - `storage.load_world({ key: "world" })`: reads `"cosmopoints.world.v1"` from `localStorage`, validates JSON structure, and returns `{ value: envelope.world }` (or seeded default empty arrays + default PIN `"1234"` on a brand-new empty browser profile when the key is absent).
  - `storage.save_world({ key: "world", value: world })`: merges `world` with current `config` inside `"cosmopoints.world.v1"` and writes atomically via `localStorage.setItem`.
  - `storage.read_config({ key: "config" })`: reads `"cosmopoints.world.v1"` and returns `{ value: envelope.config }`.
  - `storage.write_config({ key: "config", value: config })`: updates `envelope.config` without altering `envelope.world` and writes atomically via `localStorage.setItem`.
- **App shell bootstrap:** Mounts a single static browser app with a top role switch between `kid-screen` (default on load) and `parent-screen` (always starts locked), wired to the same `storage` port and `core` module. Zero external network calls.

## 2. Error mapping and failure behavior

All storage errors fail closed — never silently wipe valid user data or partially mutate stored state:

| Host failure | Observable behavior |
|---|---|
| `localStorage` unavailable (private browsing / security restriction) | Throws/returns structured `{ code: "storage_unavailable", message: "Local browser storage is unavailable." }` and renders a non-destructive warning banner without losing in-memory view. |
| `QuotaExceededError` on `setItem` | Fails closed with `{ code: "storage_quota_exceeded", message: "Browser storage is full; changes were not saved." }`; previous stored snapshot remains intact. |
| Corrupt or non-JSON payload in `"cosmopoints.world.v1"` | Fails closed with `{ code: "storage_corrupt", message: "Saved mission data could not be read." }`; does not overwrite the corrupt key automatically without an explicit user reset action. |
| Missing required top-level fields (`world` or `config`) | Fails closed with `{ code: "storage_corrupt" }` rather than fabricating partial records. |

## 3. Real-host verification cases

Verified in a real local browser / Node host environment (no mocked-only stubs) and registered in `pdd.json` `verify.paths`:

1. **Cross-reload persistence:** Award 5 points on `parent-screen`, reload the browser page, and confirm `kid-screen` displays the updated derived balance and history entry from `localStorage["cosmopoints.world.v1"]`.
2. **Large payload (> 4 KiB):** Persist 60+ `PointEvent` records exceeding 4 KiB serialized JSON, reload, and verify exact derived balance and newest-first history ordering.
3. **Corrupt JSON fail-closed check:** Write `"{bad-json"` directly to `localStorage["cosmopoints.world.v1"]`, reload, and verify the adapter reports `storage_corrupt` without overwriting the raw value.
4. **Unmocked end-to-end journey (`J1`–`J4`):** Start the local static server, unlock `parent-screen` with PIN, create a category, award points across 30 to trigger the `+$5` deposit, add/price/redeem a wishlist item, and save today's daily note — verifying every state change in real `localStorage`.
