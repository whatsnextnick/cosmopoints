# Wishlist price and redeem

As a parent and kid, I want the parent to set a point cost on a wishlist item and the kid to redeem it only when their balance covers the cost, so that points can be traded for agreed rewards.

## Acceptance criteria

1. Setting cost "20" on pending wishlist item "Lego rocket" from an unlocked Parent Mission Control screen moves it to status "priced" and displays "20 pts".
2. When the kid's balance is 10 points and the item costs 20 points, redeeming is rejected and the UI shows "10 more points to go" with the redeem button disabled and zero state mutation.
3. When the kid's balance is 25 points and the item costs 20 points, redeeming reduces the derived balance to 5, marks the item status "redeemed", and appends a `redeem` event for 20 points referencing the wishlist item.

## Rules to check

- Redemption affordability invariant. Forbidden: redeeming an unpriced item, redeeming an already-redeemed item, or redeeming when balance is below cost.
