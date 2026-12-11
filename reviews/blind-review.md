# CosmoPoints — Phase 6.2 Blind Read-Only Review

- **Commit reviewed:** `e012bed`
- **Context:** Clean-context strictly read-only reviewer (zero builder chat history), given only clean file paths and Phase 6.1 Verifier outputs, reviewing against `references/PROMPT-REVIEW-RULES.md`.

## MUST-FIX Findings

1. **PIN lockout bypass in `switchRole`** (`src/storage-adapter/adapter.js:350-358`): Preserve `failed_pin_attempts` and `pin_locked_out` across `switchRole` transitions and do not reset an already-active unlocked `"parent"` tab.
2. **Disabled redeem button text Truth divergence** (`prompts/kid-screen.prompt.md:35` vs `src/kid-screen/screen.js:87-88`): Put `"{needed} more points to go"` inside disabled `button#redeem-{id}` and assert `html_text` directly on `button#redeem-wish-001`.
3. **`nextSequentialId` infinite loop on `MAX_SAFE_INTEGER` suffix** (`src/core/engine.js:89-95`): Use `BigInt` (`maxNum + 1n`) for sequential ID suffix generation.
4. **Uncaught `URIError` in `scripts/dev-server.mjs:31`**: Wrap `new URL(...)` and `decodeURIComponent(...)` in `try/catch` and return `400 Bad Request`.
5. **Top-level `window.localStorage` crash outside `safeRun`** (`public/app.js:8-11`): Resolve `window.localStorage` lazily inside `try/catch` so restricted browsers render `#storage-banner` without aborting module init.
6. **`core.prompt.md` Public Contract vs `src/core/engine.js` failure-code drift**: Synchronize all thrown error codes (`invalid_id`, `duplicate_id`, `text_too_long`, `invalid_description`, `invalid_note`, `invalid_date`, `clock_rollback_rejected`) between `prompts/core.prompt.md` and `src/core/engine.js`.
7. **Test integrity holes**:
   - `test/native/stories-equivalence.test.mjs` must assert `errorCode === null` whenever a step has no `["error", ...]` check.
   - Add native test coverage for `parent-screen` `form#deduct-form` (previously untested across all suites).
   - Keep live browser DOM execution of `public/app.js` honestly disclosed as `Not proved`.

## SHOULD-FIX Findings

1. Preserve `"deposit"` celebration precedence over `"award"` in `createAppShell.dispatch`.
2. Add `README.md` documenting demo-grade PIN limitations (scheduled for Phase 7.1).
3. Prompt & Story hygiene (`PROMPT-REVIEW-RULES.md`): remove leaked internal names from Stories (`R06`), convert dense PIN bullet in `parent-screen.prompt.md` into a decision table (`R10`), add `storage_conflict` to `storage-adapter.prompt.md` error table (`R11`), replace raw JS syntax in `core.prompt.md` with plain English (`R09`).
4. Strengthen golden scenario checks (`us-08` `<img onerror>` check, `us-09` `button#redeem-wish-001` `html_text` check).
5. Tighten `assertValidWorld` in `src/storage-adapter/adapter.js` (`deposit` `amount === 30`, optional string length checks, `pending` items must not carry `costPoints`).

## VERIFIED-CLEAN
- Layering, inverted `native-only` dependency, explicit `## Ports`, top-of-file `// Prompt:` headers (`pdd owner`), core event-sourced invariants & Tier 1 formal suite (14,760 checks), XSS HTML escaping & hardcoded `editor: "kid"`, static server path-traversal protection, zero-network scope, and honest `EVAL-LOG.md` `Not proved` trail.
