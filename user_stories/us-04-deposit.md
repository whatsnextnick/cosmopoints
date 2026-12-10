# Automatic deposit at 30 points

As a kid, I want reaching 30 points to automatically trigger a "+$5" deposit celebration, subtract 30 points once, and carry any remainder, so that every milestone is rewarded accurately.

## Acceptance criteria

1. Awarding 5 points from a balance of 28 triggers a "+$5" deposit celebration, appends both the `award` (5) and a `deposit` (30) event, and results in a derived balance of 3.
2. Awarding 5 points from a balance of 25 (reaching exactly 30) triggers one "+$5" deposit event and results in a derived balance of 0.
3. Awarding 5 points from a balance of 58 (reaching 63) triggers exactly one "+$5" deposit event and results in a derived balance of 33 with no double-fire.

## Rules to check

- Single-fire deposit crossing. Forbidden: firing more than one deposit per award or losing remainder points.
- Event conservation. Forbidden: derived balance diverging from `awards - deductions - 30 * deposits - redemptions`.
