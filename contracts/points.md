# Points

Owner: R1

## Entity map

```mermaid
erDiagram
    PointEvent {
        text id PK "unique event id"
        text timestamp "ISO-8601 UTC timestamp"
        text type "award or deduct or deposit or redeem"
        integer amount "positive integer points"
        text categoryId FK "optional ref to Category"
        text description "optional user text rendered inert"
        text wishlistItemId FK "optional ref to WishlistItem"
    }
    Category {
        text id PK "unique category id"
        text name "non-empty unique category name"
        boolean active "true when selectable in dropdowns"
    }
    WishlistItem {
        text id PK "unique wishlist item id"
        text name "non-empty item name"
        text kidNote "optional kid note rendered inert"
        integer costPoints "optional positive integer cost"
        text status "pending or priced or redeemed"
    }
    DailyNote {
        text date PK "YYYY-MM-DD local date"
        text text "shared reflection rendered inert"
        text lastEditedBy "kid or parent"
    }
    Config {
        text parentPIN "demo-grade local parent PIN"
    }
    PointEvent }o..o| Category : "references"
    PointEvent }o..o| WishlistItem : "redeems"
```

## Records

### PointEvent
Writer: core. One immutable append-only point transaction. Current balance is always derived by summing `PointEvent` records (`awards - deductions - 30 per deposit - redemption costs`); balance is never stored directly.

| Field | Type | Req | Rules |
|---|---|---|---|
| id | text | yes | Unique identifier for this event. |
| timestamp | text | yes | ISO-8601 UTC timestamp; history displays newest first. |
| type | text | yes | `award`, `deduct`, `deposit`, or `redeem`. |
| amount | integer | yes | Positive integer (`> 0`). Always `30` for `deposit` (representing `+$5`). |
| categoryId | text | no | References [Category](#category) `id`. Required for `award` and `deduct`; omitted for `deposit` and `redeem`. |
| description | text | no | Optional plain text rendered as escaped inert text (never executed as HTML/script). |
| wishlistItemId | text | no | References [WishlistItem](#wishlistitem) `id`. Required for `redeem`; omitted otherwise. |

### Category
Writer: core. One parent-defined mission category for awarding or deducting points.

| Field | Type | Req | Rules |
|---|---|---|---|
| id | text | yes | Unique identifier referenced by [PointEvent](#pointevent) `categoryId`. |
| name | text | yes | Non-empty trimmed string; unique (case-insensitive) across categories. |
| active | boolean | yes | `true` while selectable in award/deduct dropdowns; `false` when retired (retired categories remain resolvable on historical events). |

### WishlistItem
Writer: core. One reward added by the kid, priced in points by the parent, and optionally redeemed.

| Field | Type | Req | Rules |
|---|---|---|---|
| id | text | yes | Unique identifier referenced by [PointEvent](#pointevent) `wishlistItemId` upon redemption. |
| name | text | yes | Non-empty trimmed string rendered as escaped inert text. |
| kidNote | text | no | Optional note explaining why the kid wants the item; rendered as escaped inert text. |
| costPoints | integer | no | Positive integer (`> 0`) set by the parent. Absent while `pending`; required for `priced` and `redeemed`. |
| status | text | yes | Lifecycle state: `pending` -> `priced` -> `redeemed`. |

### DailyNote
Writer: core. One shared daily reflection keyed by calendar date.

| Field | Type | Req | Rules |
|---|---|---|---|
| date | text | yes | Calendar date in `YYYY-MM-DD` format. Only today's date is writable; past dates are read-only. |
| text | text | yes | Shared reflection text rendered as escaped inert text. |
| lastEditedBy | text | yes | `kid` or `parent`, recording who most recently saved this note. |

### Config
Writer: parent-screen. Local demo-grade parent role-gate configuration (honestly documented as non-security in the README).

| Field | Type | Req | Rules |
|---|---|---|---|
| parentPIN | text | yes | Non-empty PIN string used to unlock parent-only controls for the current session. |
