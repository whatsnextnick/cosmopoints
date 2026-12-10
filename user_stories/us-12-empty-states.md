# Friendly empty states

As a kid, I want encouraging empty states when my mission log, wishlist, and today's note have no entries yet, so that a fresh screen feels welcoming instead of blank.

## Acceptance criteria

1. Opening the Kid Mission Dashboard with zero events renders `p#empty-history` with encouraging copy inviting the first mission points.
2. Opening the Kid Mission Dashboard with an empty wishlist renders `p#empty-wishlist` with encouraging copy inviting the kid to add a dream reward.
3. Opening the Kid Mission Dashboard with no note saved for today renders `p#empty-note` with encouraging copy inviting a shared daily reflection.

## What must not change

- Rendering empty states must not fabricate placeholder events, wishlist items, or saved notes in storage.
