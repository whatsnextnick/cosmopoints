# Wishlist add item

As a kid, I want to add a wishlist item with a name and an optional note about why I want it, so that my parent can see my goals and price them in points.

## Acceptance criteria

1. Submitting `form#wishlist-add-form` on the Kid Mission Dashboard with name "Lego rocket" and note "For building a Mars launchpad" adds the item to the wishlist with status "pending" and label "awaiting price".
2. Submitting `form#wishlist-add-form` with an empty or whitespace-only name shows a rejection message in `p#wishlist-error` and saves nothing.
3. Wishlist names and notes render as escaped inert text without executing HTML or script.

## Rules to check

- Blank wishlist names fail closed. Forbidden: adding a nameless wishlist item or calling storage save on rejection.
