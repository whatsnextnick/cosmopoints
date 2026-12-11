# Manage categories

As a parent, I want to create, rename, and retire point categories without losing labels on past history entries, so that our mission categories stay relevant over time.

## Acceptance criteria

1. Submitting `form#category-create-form` with name "Room Rescue" on an unlocked Parent Mission Control screen adds "Room Rescue" to the active award and deduct category dropdowns.
2. Renaming an active category updates its label in the active dropdowns while keeping past history entries linked to that category.
3. Retiring "Act of Kindness" removes it from the active award and deduct dropdowns, while past mission log history entries still display "Act of Kindness".
4. Submitting an empty category name or a duplicate category name (case-insensitive, such as "act of kindness") shows a rejection message in `p#category-error` and saves nothing.

## Rules to check

- Duplicate and empty category names fail closed. Forbidden: overwriting an existing category or mutating saved state on rejection.
