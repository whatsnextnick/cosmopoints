# Mission log history

As a kid, I want to view a newest-first mission log of all point events with clear signs, labels, and distinct styling for deposits and redemptions, so that I can see how my points changed over time.

## Acceptance criteria

1. Opening the Kid Mission Dashboard with seeded `award`, `deduct`, `deposit`, and `redeem` events renders the history list `ul#mission-log` ordered newest timestamp first.
2. Each row displays the signed amount ("+5", "-4", "+$5 (-30)", "-20"), event type, category label (when present), description (when present), and timestamp.
3. Deposit rows carry distinct styling attribute `data-event-type="deposit"` and redemption rows carry `data-event-type="redeem"`.

## What must not change

- Viewing history must not modify or reorder the underlying saved events.
