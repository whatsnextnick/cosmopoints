# Shared daily note

As a kid or parent, I want to write and edit today's shared daily note while keeping past notes read-only, so that we can reflect on what we are mastering and who we are becoming.

## Acceptance criteria

1. Submitting `form#daily-note-form` on the Kid Mission Dashboard for today ("2026-12-10") with text "Mastering multiplication facts" and editor "kid" saves today's note with date "2026-12-10" and `lastEditedBy` set to "kid".
2. Updating today's note as "parent" with text "Proud of your calm focus today" replaces today's text and updates `lastEditedBy` to "parent".
3. Yesterday's note ("2026-12-09") displays in a read-only past-notes section, and attempting to edit a past date is rejected with zero state mutation.

## Rules to check

- Past-note immutability. Forbidden: modifying or overwriting any daily note dated before today.
