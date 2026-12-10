# See the mission gauge

As a kid, I want to see my current points and how close I am to my next $5 on a neon space-themed fuel gauge, so that I stay motivated toward 30 points.

## Acceptance criteria

1. Opening the Kid Mission Dashboard with 12 seeded points displays "12" in `span#balance`.
2. The fuel gauge indicator `span#gauge-progress` displays "12/30" and `span#points-to-go` displays "18 points to go".
3. The dashboard root `div#kid-dashboard` carries the neon space theme marker `data-theme="neon-space"`.

## What must not change

- Viewing the gauge must not create, edit, or save any point events.
