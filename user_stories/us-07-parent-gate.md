# Parent PIN gate

As a parent, I want parent-only actions locked behind a parent PIN that rejects wrong entries without changing state, so that my kid cannot accidentally award points or alter settings.

## Acceptance criteria

1. Opening Parent Mission Control starts in the locked state with `form#pin-form` visible and parent award, deduct, category, and pricing controls hidden.
2. Submitting `form#pin-form` with wrong PIN "9999" (when configured PIN is "1234") shows a friendly rejection message in `p#pin-error`, keeps controls locked, and saves nothing.
3. Submitting `form#pin-form` with the configured PIN "1234" unlocks Parent Mission Control for the session and reveals `form#award-form` and parent controls.
4. Once unlocked, submitting `form#pin-change-form` with a new non-empty PIN "5678" updates the saved parent PIN to "5678" so future unlocks require "5678".
5. Entering 3 consecutive wrong PINs locks the PIN gate for the session (`pin_locked_out`) so even a subsequent valid PIN attempt is rejected without unlocking or writing state.

## Rules to check

- Wrong PIN fails closed. Forbidden: unlocking parent controls or writing any state when the entered PIN does not match or after 3 consecutive failed attempts.
