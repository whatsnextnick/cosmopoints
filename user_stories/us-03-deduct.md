# Deduct points

As a parent, I want to deduct points with a category and an optional description while preventing the balance from dropping below 0, so that consequences are fair and oversized deductions are rejected cleanly.

## Acceptance criteria

1. Deducting 4 points with category "Homework Hero" and description "Skipped reading" from a balance of 10 reduces the derived balance to 6 and appends a `deduct` event with amount 4, category "Homework Hero", and description "Skipped reading".
2. Attempting to deduct 5 points from a balance of 3 is rejected with a kid-friendly error message stating that the balance cannot go below 0, leaves the balance at 3, and saves nothing.
3. Attempting to deduct a non-integer ("1.5") or non-positive ("0") amount is rejected with an integer-only error message and saves nothing.

## Rules to check

- Floor-at-zero invariant. Forbidden: allowing the derived balance to drop below 0 or calling storage save when a deduction is rejected.
