// Prompt: prompts/core.prompt.md

export const MAX_POINTS = 10000;
export const DEPOSIT_THRESHOLD = 30;
export const MAX_NAME_LEN = 100;
export const MAX_DESC_LEN = 300;
export const MAX_NOTE_LEN = 2000;

const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DEFAULT_TIMESTAMP = "2026-12-10T12:00:00Z";

export class CoreError extends Error {
  constructor(code, message, details = undefined) {
    super(message);
    this.name = "CoreError";
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

function fail(code, message, details) {
  throw new CoreError(code, message, details);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function isValidCalendarDate(value) {
  if (typeof value !== "string") return false;
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function assertPositiveSafePoints(n, label = "Points") {
  if (
    typeof n !== "number" ||
    !Number.isSafeInteger(n) ||
    n < 1 ||
    n > MAX_POINTS
  ) {
    fail(
      "invalid_amount",
      `${label} must be a whole number between 1 and ${MAX_POINTS}.`
    );
  }
}

function assertValidId(id) {
  if (typeof id !== "string" || !ID_RE.test(id)) {
    fail("invalid_id", "Identifier must be 1 to 64 alphanumeric, dash, or underscore characters.");
  }
}

function assertMaxLength(value, max, label) {
  if (typeof value === "string" && value.length > max) {
    fail("text_too_long", `${label} must be at most ${max} characters.`);
  }
}

function nextSequentialId(prefix, existingItems) {
  let maxNum = 0;
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  for (const item of existingItems) {
    if (item && typeof item.id === "string") {
      const m = re.exec(item.id);
      if (m) {
        const parsed = Number(m[1]);
        if (Number.isSafeInteger(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
  }
  const existingIds = new Set(existingItems.map((i) => i.id));
  let candidateNum = maxNum + 1;
  let candidate = `${prefix}-${String(candidateNum).padStart(3, "0")}`;
  while (existingIds.has(candidate)) {
    candidateNum += 1;
    candidate = `${prefix}-${String(candidateNum).padStart(3, "0")}`;
  }
  return candidate;
}

function resolveNewId(providedId, prefix, existingItems, extraReserved = new Set()) {
  if (providedId !== undefined && providedId !== null) {
    assertValidId(providedId);
    if (extraReserved.has(providedId) || existingItems.some((item) => item.id === providedId)) {
      fail("duplicate_id", `Identifier "${providedId}" already exists.`);
    }
    return providedId;
  }
  const candidate = nextSequentialId(prefix, existingItems);
  if (extraReserved.has(candidate)) {
    const withReserved = [...existingItems, ...Array.from(extraReserved).map((id) => ({ id }))];
    return nextSequentialId(prefix, withReserved);
  }
  return candidate;
}

export function deriveBalance(events) {
  let total = 0;
  for (const ev of events) {
    if (ev.type === "award") {
      total += ev.amount;
    } else if (ev.type === "deduct" || ev.type === "deposit" || ev.type === "redeem") {
      total -= ev.amount;
    }
  }
  return total;
}

export function formatSignedAmount(ev) {
  if (ev.type === "award") return `+${ev.amount}`;
  if (ev.type === "deduct") return `-${ev.amount}`;
  if (ev.type === "deposit") return `+$5 (-${ev.amount})`;
  if (ev.type === "redeem") return `-${ev.amount}`;
  return String(ev.amount);
}

function gaugeFields(bal) {
  return {
    balance: bal,
    points_to_go: Math.max(0, DEPOSIT_THRESHOLD - bal),
    gauge_progress: `${bal}/${DEPOSIT_THRESHOLD}`,
  };
}

function normalizeWorld(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    events: Array.isArray(src.events) ? clone(src.events) : [],
    categories: Array.isArray(src.categories) ? clone(src.categories) : [],
    wishlist: Array.isArray(src.wishlist) ? clone(src.wishlist) : [],
    dailyNotes: Array.isArray(src.dailyNotes) ? clone(src.dailyNotes) : [],
  };
}

function enrichWishlist(items, bal) {
  return items.map((item) => {
    const copy = clone(item);
    if (copy.status === "priced") {
      copy.can_redeem = bal >= copy.costPoints;
      copy.points_needed = Math.max(0, copy.costPoints - bal);
    }
    return copy;
  });
}

function enrichHistory(events, categories) {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  return events
    .map((ev, index) => ({ ev, index }))
    .sort((a, b) => {
      if (a.ev.timestamp !== b.ev.timestamp) {
        return b.ev.timestamp.localeCompare(a.ev.timestamp);
      }
      return b.index - a.index;
    })
    .map(({ ev }) => {
      const entry = {
        ...clone(ev),
        signed_amount: formatSignedAmount(ev),
      };
      if (ev.categoryId !== undefined && ev.categoryId !== null) {
        entry.categoryName = catMap.get(ev.categoryId) ?? ev.categoryId;
      }
      return entry;
    });
}

function partitionNotes(dailyNotes, today) {
  const todayNote = dailyNotes.find((n) => n.date === today);
  const pastNotes = dailyNotes
    .filter((n) => n.date < today)
    .map((n) => clone(n))
    .sort((a, b) => b.date.localeCompare(a.date));
  return {
    today_note: todayNote ? clone(todayNote) : null,
    past_notes: pastNotes,
  };
}

export function createCore(storage) {
  if (!storage || typeof storage.load_world !== "function" || typeof storage.save_world !== "function") {
    fail("storage_unavailable", "Storage port with load_world and save_world is required.");
  }

  function readWorld() {
    const res = storage.load_world({ key: "world" });
    return normalizeWorld(res ? res.value : null);
  }

  function writeWorld(world) {
    storage.save_world({ key: "world", value: clone(world) });
  }

  function balance() {
    const world = readWorld();
    return gaugeFields(deriveBalance(world.events));
  }

  function history() {
    const world = readWorld();
    return {
      events: enrichHistory(world.events, world.categories),
    };
  }

  function award(input = {}) {
    const world = readWorld();
    assertPositiveSafePoints(input.amount, "Award amount");

    const category = world.categories.find((c) => c.id === input.categoryId && c.active === true);
    if (!category) {
      fail("invalid_category", "Please choose an active mission category.");
    }

    if (input.description !== undefined && input.description !== null) {
      if (typeof input.description !== "string") {
        fail("invalid_description", "Description must be text.");
      }
      assertMaxLength(input.description, MAX_DESC_LEN, "Description");
    }

    const prevBalance = deriveBalance(world.events);
    if (prevBalance + input.amount > Number.MAX_SAFE_INTEGER) {
      fail("invalid_amount", "Point balance would exceed safe integer limit.");
    }

    const eventId = resolveNewId(input.event_id, "evt", world.events);
    const reserved = new Set([eventId]);
    const timestamp =
      typeof input.timestamp === "string" && input.timestamp.length > 0
        ? input.timestamp
        : DEFAULT_TIMESTAMP;

    const awardEvent = {
      id: eventId,
      timestamp,
      type: "award",
      amount: input.amount,
      categoryId: category.id,
    };
    if (typeof input.description === "string" && input.description.length > 0) {
      awardEvent.description = input.description;
    }

    const afterAward = prevBalance + input.amount;
    let depositTriggered = false;
    let depositEvent = null;
    let depositBonusLabel = null;

    if (afterAward >= DEPOSIT_THRESHOLD) {
      const depositId = resolveNewId(input.deposit_event_id, "evt", world.events, reserved);
      depositEvent = {
        id: depositId,
        timestamp,
        type: "deposit",
        amount: DEPOSIT_THRESHOLD,
        description: "+$5 automatic deposit",
      };
      depositTriggered = true;
      depositBonusLabel = "+$5";
    } else if (input.deposit_event_id !== undefined && input.deposit_event_id !== null) {
      resolveNewId(input.deposit_event_id, "evt", world.events, reserved);
    }

    world.events.push(awardEvent);
    if (depositEvent) {
      world.events.push(depositEvent);
    }

    writeWorld(world);

    const newBalance = deriveBalance(world.events);
    return {
      ...gaugeFields(newBalance),
      event: clone(awardEvent),
      deposit_triggered: depositTriggered,
      deposit_event: depositEvent ? clone(depositEvent) : null,
      deposit_bonus_label: depositBonusLabel,
    };
  }

  function deduct(input = {}) {
    const world = readWorld();
    assertPositiveSafePoints(input.amount, "Deduction amount");

    const category = world.categories.find((c) => c.id === input.categoryId && c.active === true);
    if (!category) {
      fail("invalid_category", "Please choose an active mission category.");
    }

    if (input.description !== undefined && input.description !== null) {
      if (typeof input.description !== "string") {
        fail("invalid_description", "Description must be text.");
      }
      assertMaxLength(input.description, MAX_DESC_LEN, "Description");
    }

    const currentBalance = deriveBalance(world.events);
    if (input.amount > currentBalance) {
      fail(
        "insufficient_balance",
        `Cannot deduct ${input.amount} points because balance is ${currentBalance} and cannot go below 0.`
      );
    }

    const eventId = resolveNewId(input.event_id, "evt", world.events);
    const timestamp =
      typeof input.timestamp === "string" && input.timestamp.length > 0
        ? input.timestamp
        : DEFAULT_TIMESTAMP;

    const deductEvent = {
      id: eventId,
      timestamp,
      type: "deduct",
      amount: input.amount,
      categoryId: category.id,
    };
    if (typeof input.description === "string" && input.description.length > 0) {
      deductEvent.description = input.description;
    }

    world.events.push(deductEvent);
    writeWorld(world);

    const newBalance = deriveBalance(world.events);
    return {
      ...gaugeFields(newBalance),
      event: clone(deductEvent),
    };
  }

  function list_categories(input = {}) {
    const world = readWorld();
    const includeRetired = Boolean(input && input.include_retired);
    const filtered = includeRetired
      ? world.categories
      : world.categories.filter((c) => c.active === true);
    return {
      categories: clone(filtered),
    };
  }

  function create_category(input = {}) {
    const world = readWorld();
    const trimmed = typeof input.name === "string" ? input.name.trim() : "";
    if (trimmed.length === 0) {
      fail("empty_category_name", "Category name cannot be empty.");
    }
    assertMaxLength(trimmed, MAX_NAME_LEN, "Category name");

    const lower = trimmed.toLowerCase();
    if (world.categories.some((c) => c.name.trim().toLowerCase() === lower)) {
      fail("duplicate_category_name", `Category "${trimmed}" already exists.`);
    }

    const id = resolveNewId(input.category_id, "cat", world.categories);
    const category = { id, name: trimmed, active: true };
    world.categories.push(category);
    writeWorld(world);

    return {
      category: clone(category),
      categories: clone(world.categories.filter((c) => c.active === true)),
    };
  }

  function rename_category(input = {}) {
    const world = readWorld();
    const target = world.categories.find((c) => c.id === input.categoryId);
    if (!target) {
      fail("invalid_category", "Category not found.");
    }

    const trimmed = typeof input.name === "string" ? input.name.trim() : "";
    if (trimmed.length === 0) {
      fail("empty_category_name", "Category name cannot be empty.");
    }
    assertMaxLength(trimmed, MAX_NAME_LEN, "Category name");

    const lower = trimmed.toLowerCase();
    if (
      world.categories.some(
        (c) => c.id !== target.id && c.name.trim().toLowerCase() === lower
      )
    ) {
      fail("duplicate_category_name", `Category "${trimmed}" already exists.`);
    }

    target.name = trimmed;
    writeWorld(world);

    return {
      category: clone(target),
      categories: clone(world.categories.filter((c) => c.active === true)),
    };
  }

  function retire_category(input = {}) {
    const world = readWorld();
    const target = world.categories.find((c) => c.id === input.categoryId);
    if (!target) {
      fail("invalid_category", "Category not found.");
    }

    target.active = false;
    writeWorld(world);

    return {
      category: clone(target),
      categories: clone(world.categories.filter((c) => c.active === true)),
    };
  }

  function list_wishlist() {
    const world = readWorld();
    const bal = deriveBalance(world.events);
    return {
      items: enrichWishlist(world.wishlist, bal),
      balance: bal,
    };
  }

  function add_wishlist_item(input = {}) {
    const world = readWorld();
    const trimmedName = typeof input.name === "string" ? input.name.trim() : "";
    if (trimmedName.length === 0) {
      fail("empty_wishlist_name", "Wishlist item name cannot be empty.");
    }
    assertMaxLength(trimmedName, MAX_NAME_LEN, "Wishlist item name");

    let trimmedNote;
    if (input.kidNote !== undefined && input.kidNote !== null) {
      if (typeof input.kidNote !== "string") {
        fail("invalid_note", "Wishlist note must be text.");
      }
      trimmedNote = input.kidNote.trim();
      assertMaxLength(trimmedNote, MAX_DESC_LEN, "Wishlist note");
    }

    const id = resolveNewId(input.wishlist_id, "wish", world.wishlist);
    const item = {
      id,
      name: trimmedName,
      status: "pending",
    };
    if (trimmedNote && trimmedNote.length > 0) {
      item.kidNote = trimmedNote;
    }

    world.wishlist.push(item);
    writeWorld(world);

    const bal = deriveBalance(world.events);
    return {
      item: clone(item),
      items: enrichWishlist(world.wishlist, bal),
    };
  }

  function price_wishlist_item(input = {}) {
    const world = readWorld();
    const item = world.wishlist.find((w) => w.id === input.wishlistItemId);
    if (!item) {
      fail("invalid_wishlist_item", "Wishlist item not found.");
    }
    if (item.status === "redeemed") {
      fail("already_redeemed", "Redeemed wishlist items cannot be repriced.");
    }
    assertPositiveSafePoints(input.costPoints, "Wishlist cost");

    item.costPoints = input.costPoints;
    item.status = "priced";
    writeWorld(world);

    const bal = deriveBalance(world.events);
    return {
      item: clone(item),
      items: enrichWishlist(world.wishlist, bal),
    };
  }

  function redeem_wishlist_item(input = {}) {
    const world = readWorld();
    const item = world.wishlist.find((w) => w.id === input.wishlistItemId);
    if (!item) {
      fail("invalid_wishlist_item", "Wishlist item not found.");
    }
    if (item.status === "redeemed") {
      fail("already_redeemed", "This wishlist item has already been redeemed.");
    }
    if (item.status !== "priced" || typeof item.costPoints !== "number") {
      fail("not_priced", "This wishlist item is still awaiting a parent price.");
    }

    const bal = deriveBalance(world.events);
    if (bal < item.costPoints) {
      const shortfall = item.costPoints - bal;
      fail("insufficient_balance", `${shortfall} more points to go`, { shortfall });
    }

    const eventId = resolveNewId(input.event_id, "evt", world.events);
    const timestamp =
      typeof input.timestamp === "string" && input.timestamp.length > 0
        ? input.timestamp
        : DEFAULT_TIMESTAMP;

    const redeemEvent = {
      id: eventId,
      timestamp,
      type: "redeem",
      amount: item.costPoints,
      wishlistItemId: item.id,
      description: item.name,
    };

    item.status = "redeemed";
    world.events.push(redeemEvent);
    writeWorld(world);

    const newBalance = deriveBalance(world.events);
    return {
      balance: newBalance,
      event: clone(redeemEvent),
      item: clone(item),
      items: enrichWishlist(world.wishlist, newBalance),
    };
  }

  function list_notes(input = {}) {
    const today = input && typeof input.today === "string" ? input.today : "";
    if (!isValidCalendarDate(today)) {
      fail("invalid_date", "Today's date must be a valid YYYY-MM-DD calendar date.");
    }
    const world = readWorld();
    return partitionNotes(world.dailyNotes, today);
  }

  function save_daily_note(input = {}) {
    const world = readWorld();
    const today = input && typeof input.today === "string" ? input.today : "";
    const date = input && typeof input.date === "string" ? input.date : "";

    if (!isValidCalendarDate(today) || !isValidCalendarDate(date)) {
      fail("invalid_date", "Note dates must be valid YYYY-MM-DD calendar dates.");
    }

    const latestExisting = world.dailyNotes.reduce(
      (max, n) => (n.date > max ? n.date : max),
      ""
    );
    if (latestExisting && today < latestExisting) {
      fail("clock_rollback_rejected", "Cannot edit notes when date is earlier than recorded history.");
    }

    if (date !== today) {
      fail("past_note_read_only", "Past notes are read-only and cannot be edited.");
    }

    if (input.editor !== "kid" && input.editor !== "parent") {
      fail("invalid_editor", 'Editor must be "kid" or "parent".');
    }

    const trimmedText = typeof input.text === "string" ? input.text.trim() : "";
    if (trimmedText.length === 0) {
      fail("empty_note", "Daily note cannot be empty.");
    }
    assertMaxLength(trimmedText, MAX_NOTE_LEN, "Daily note");

    const existing = world.dailyNotes.find((n) => n.date === today);
    let savedNote;
    if (existing) {
      existing.text = trimmedText;
      existing.lastEditedBy = input.editor;
      savedNote = existing;
    } else {
      savedNote = {
        date: today,
        text: trimmedText,
        lastEditedBy: input.editor,
      };
      world.dailyNotes.push(savedNote);
    }

    writeWorld(world);
    return {
      note: clone(savedNote),
      ...partitionNotes(world.dailyNotes, today),
    };
  }

  return {
    balance,
    history,
    award,
    deduct,
    list_categories,
    create_category,
    rename_category,
    retire_category,
    list_wishlist,
    add_wishlist_item,
    price_wishlist_item,
    redeem_wishlist_item,
    list_notes,
    save_daily_note,
  };
}
