# Award points

As a parent, I want to award points with a category and an optional description, so that my kid's balance updates immediately and the reason is recorded safely in history.

## Acceptance criteria

1. Submitting `form#award-form` on an unlocked Parent Mission Control screen with amount "5", category "Act of Kindness", and description "Shared toys with sister" adds 5 points to the derived balance (12 -> 17) and records an `award` event with that category and description.
2. Submitting `form#award-form` with an empty amount, non-integer amount ("2.5"), non-positive amount ("0"), or missing category shows a rejection message in `p#award-error` and saves nothing.
3. Submitting `form#award-form` with description `<script>alert(1)</script>` stores and renders the history entry text as the literal escaped string `<script>alert(1)</script>` without executing HTML or script.

## Rules to check

- Invalid award inputs fail closed. Forbidden: mutating events or calling storage save when amount or category is invalid.
- User descriptions must render as inert text. Forbidden: interpreting HTML tags or script payloads.
