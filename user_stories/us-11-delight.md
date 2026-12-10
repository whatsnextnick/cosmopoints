# Neon space theme and celebrations

As a kid, I want the app to use a neon-on-space theme with a small animation on awards and a visibly bigger celebration on $5 deposits, so that earning points feels exciting and rewarding.

## Acceptance criteria

1. Opening the Kid Mission Dashboard renders the root container `div#kid-dashboard` with `data-theme="neon-space"` and dark space styling with neon accents.
2. When a normal award occurs without crossing 30 points (12 + 5 -> 17), `div#celebration-banner` enters the subtle award celebration state (`celebration_level = "award"`).
3. When an award crosses 30 points (28 + 5 -> 3 with "+$5" deposit), `div#celebration-banner` enters the full deposit celebration state (`celebration_level = "deposit"`) displaying "+$5".

## What must not change

- Dismissing a celebration banner clears the visual overlay without altering balance or point history.
