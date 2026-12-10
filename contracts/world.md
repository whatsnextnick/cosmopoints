# CosmoPoints: world

## Who writes what

| Key | What it holds | Writer | Readers | How it is written |
|---|---|---|---|---|
| events | List of [PointEvent](points.md#pointevent) | core | core, kid-screen, parent-screen | Append a new `award`, `deduct`, `deposit`, or `redeem` event (append-only; never edited or deleted). |
| categories | List of [Category](points.md#category) | core | core, kid-screen, parent-screen | Add a new category, rename an existing category, or set `active` to `false` to retire it. |
| wishlist | List of [WishlistItem](points.md#wishlistitem) | core | core, kid-screen, parent-screen | Add a `pending` item, set `costPoints` to move to `priced`, or mark as `redeemed`. |
| dailyNotes | List of [DailyNote](points.md#dailynote) | core | core, kid-screen, parent-screen | Create or update today's note only; past dates are never modified. |
| config | Single [Config](points.md#config) | parent-screen | parent-screen, kid-screen | Set or update the local demo-grade `parentPIN` after parent verification. |

## Contract files

- [points.md](points.md): [PointEvent](points.md#pointevent), [Category](points.md#category), [WishlistItem](points.md#wishlistitem), [DailyNote](points.md#dailynote), [Config](points.md#config).
