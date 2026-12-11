// Prompt: prompts/parent-screen.prompt.md

const DEFAULT_TODAY = "2026-12-10";
const MAX_PIN_ATTEMPTS = 3;
const MAX_POINTS = 10000;
const POSITIVE_INT_RE = /^[1-9]\d{0,4}$/;
const VALID_CELEBRATIONS = new Set(["none", "award", "deposit"]);

function escapeHtml(raw) {
  if (raw === undefined || raw === null) return "";
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseStrictPoints(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!POSITIVE_INT_RE.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_POINTS) return null;
  return parsed;
}

function normalizeCelebration(level) {
  return VALID_CELEBRATIONS.has(level) ? level : "none";
}

function renderError(id, msg) {
  const safeId = escapeHtml(id);
  if (msg) {
    return `<p id="${safeId}" class="form-error" role="alert">${escapeHtml(msg)}</p>`;
  }
  return `<p id="${safeId}" class="form-error" hidden="true"></p>`;
}

function renderLockedHtml(state) {
  const lockoutNotice = state.pin_locked_out
    ? `<p class="lockout-note">Session locked after ${MAX_PIN_ATTEMPTS} failed PIN attempts.</p>`
    : "";
  return `<div id="parent-control" class="screen screen--parent screen--locked" data-theme="neon-space" data-locked="true">
  <section class="card card--pin-gate" aria-label="Parent PIN Gate">
    <span class="eyebrow">COSMOPOINTS · PARENT MISSION CONTROL</span>
    <h1>Enter Parent PIN</h1>
    <p class="gate-copy">Parent-only controls are locked. Enter your demo PIN to manage points, categories, and wishlist prices.</p>
    <form id="pin-form" class="stack-form">
      <label class="field">
        <span>Parent PIN</span>
        <input type="password" name="pin" autocomplete="off" placeholder="Enter PIN"/>
      </label>
      <button type="submit" class="btn btn--magenta">Unlock Mission Control</button>
    </form>
    ${lockoutNotice}
    ${renderError("pin-error", state.pin_error)}
  </section>
</div>`;
}

function renderCategoryOptions(activeCategories) {
  if (activeCategories.length === 0) {
    return `<option value="">No active categories</option>`;
  }
  return activeCategories
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
    .join("\n");
}

function renderMissionLog(events) {
  if (events.length === 0) {
    return `<p id="empty-history" class="empty-state">No mission events logged yet.</p>`;
  }
  const rows = events
    .map((ev) => {
      const safeType = escapeHtml(ev.type);
      const safeAmount = escapeHtml(ev.signed_amount);
      const safeCat = ev.categoryName ? `<span class="log-row__cat">${escapeHtml(ev.categoryName)}</span>` : "";
      const safeDesc = ev.description ? `<p class="log-row__desc">${escapeHtml(ev.description)}</p>` : "";
      const safeTime = escapeHtml(ev.timestamp);
      return `<li class="log-row log-row--${safeType}" data-event-type="${safeType}">
        <div class="log-row__top">
          <span class="log-row__amount">${safeAmount}</span>
          <span class="log-row__type">${safeType}</span>
          ${safeCat}
          <span class="log-row__time">${safeTime}</span>
        </div>
        ${safeDesc}
      </li>`;
    })
    .join("\n");
  return `<ul id="mission-log" class="mission-log">${rows}</ul>`;
}

function renderWishlist(wishlist) {
  if (wishlist.length === 0) {
    return `<p id="empty-wishlist" class="empty-state">No wishlist items yet.</p>`;
  }
  const rows = wishlist
    .map((item) => {
      const safeName = escapeHtml(item.name);
      const safeNote = item.kidNote ? `<p class="wish-row__note">${escapeHtml(item.kidNote)}</p>` : "";
      let badge = `<span class="badge badge--pending">awaiting price</span>`;
      if (item.status === "priced") {
        badge = `<span class="badge badge--priced">${escapeHtml(item.costPoints)} pts</span>`;
      } else if (item.status === "redeemed") {
        badge = `<span class="badge badge--redeemed">Redeemed</span>`;
      }
      return `<li class="wish-row wish-row--${escapeHtml(item.status)}" data-id="${escapeHtml(item.id)}" data-status="${escapeHtml(item.status)}">
        <div class="wish-row__main">
          <strong>${safeName}</strong>
          ${badge}
          ${safeNote}
        </div>
      </li>`;
    })
    .join("\n");
  return `<ul id="wishlist-list" class="wishlist-list">${rows}</ul>`;
}

function renderWishlistOptions(wishlist) {
  const priceable = wishlist.filter((w) => w.status !== "redeemed");
  if (priceable.length === 0) {
    return `<option value="">No items awaiting price</option>`;
  }
  return priceable
    .map((w) => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)}</option>`)
    .join("\n");
}

function renderUnlockedHtml(state) {
  const catOptions = renderCategoryOptions(state.active_categories);
  const wishOptions = renderWishlistOptions(state.wishlist);
  const todayText = state.today_note ? escapeHtml(state.today_note.text) : "";
  const safeToday = escapeHtml(state.today);
  const pinUpdatedBanner = state.pin_updated
    ? `<p class="form-success">Parent PIN updated.</p>`
    : "";

  return `<div id="parent-control" class="screen screen--parent screen--unlocked" data-theme="neon-space" data-locked="false">
  <header class="hero-bar">
    <div>
      <span class="eyebrow">COSMOPOINTS · PARENT MISSION CONTROL</span>
      <h1>Mission Control · <span id="balance">${escapeHtml(state.balance)}</span> pts</h1>
    </div>
    <button id="lock-parent" type="button" class="btn btn--magenta">Lock Session</button>
  </header>

  <div class="parent-grid">
    <section class="card card--award" aria-label="Award points">
      <h2>Award Points</h2>
      <form id="award-form" class="stack-form">
        <label class="field">
          <span>Points (1–${MAX_POINTS})</span>
          <input type="text" inputmode="numeric" name="amount" placeholder="5"/>
        </label>
        <label class="field">
          <span>Category</span>
          <select id="award-category" name="categoryId">${catOptions}</select>
        </label>
        <label class="field">
          <span>Description (optional)</span>
          <input type="text" name="description" maxlength="300" placeholder="Shared toys with sister"/>
        </label>
        <button type="submit" class="btn btn--mint">Award Points</button>
      </form>
      ${renderError("award-error", state.award_error)}
    </section>

    <section class="card card--deduct" aria-label="Deduct points">
      <h2>Deduct Points</h2>
      <form id="deduct-form" class="stack-form">
        <label class="field">
          <span>Points (floor at 0)</span>
          <input type="text" inputmode="numeric" name="amount" placeholder="4"/>
        </label>
        <label class="field">
          <span>Category</span>
          <select id="deduct-category" name="categoryId">${catOptions}</select>
        </label>
        <label class="field">
          <span>Description (optional)</span>
          <input type="text" name="description" maxlength="300" placeholder="Skipped reading"/>
        </label>
        <button type="submit" class="btn btn--coral">Deduct Points</button>
      </form>
      ${renderError("deduct-error", state.deduct_error)}
    </section>

    <section class="card card--categories" aria-label="Manage categories">
      <h2>Manage Categories</h2>
      <form id="category-create-form" class="inline-form">
        <input type="text" name="name" maxlength="100" placeholder="New category name"/>
        <button type="submit" class="btn btn--cyan">Create</button>
      </form>
      <form id="category-rename-form" class="inline-form">
        <select name="categoryId">${catOptions}</select>
        <input type="text" name="name" maxlength="100" placeholder="Renamed label"/>
        <button type="submit" class="btn btn--ghost">Rename</button>
      </form>
      <form id="category-retire-form" class="inline-form">
        <select name="categoryId">${catOptions}</select>
        <button type="submit" class="btn btn--coral">Retire</button>
      </form>
      ${renderError("category-error", state.category_error)}
    </section>

    <section class="card card--pricing" aria-label="Wishlist pricing">
      <h2>Wishlist Pricing</h2>
      ${renderWishlist(state.wishlist)}
      <form id="wishlist-price-form" class="inline-form">
        <select name="wishlistItemId">${wishOptions}</select>
        <input type="text" inputmode="numeric" name="costPoints" placeholder="20"/>
        <button type="submit" class="btn btn--gold">Set Cost</button>
      </form>
      ${renderError("price-error", state.price_error)}
    </section>

    <section class="card card--note" aria-label="Parent daily note">
      <h2>Shared Daily Note (${safeToday})</h2>
      <form id="daily-note-form" class="stack-form">
        <input type="hidden" name="date" value="${safeToday}"/>
        <label class="field">
          <span>Today's reflection (as parent)</span>
          <textarea name="text" rows="3" placeholder="Proud of your focus today...">${todayText}</textarea>
        </label>
        <button type="submit" class="btn btn--mint">Save Note</button>
      </form>
      ${renderError("daily-note-error", state.note_error)}
    </section>

    <section class="card card--pin-settings" aria-label="Parent PIN settings">
      <h2>Parent PIN (Demo Role Gate)</h2>
      <form id="pin-change-form" class="inline-form">
        <input type="password" name="newPin" autocomplete="off" placeholder="New PIN"/>
        <button type="submit" class="btn btn--magenta">Update PIN</button>
      </form>
      ${pinUpdatedBanner}
      ${renderError("pin-change-error", state.pin_change_error)}
    </section>
  </div>

  <section class="card card--history" aria-label="Mission log history">
    <h2>Mission Log</h2>
    ${renderMissionLog(state.events)}
  </section>
</div>`;
}

function renderHtml(state) {
  return state.unlocked ? renderUnlockedHtml(state) : renderLockedHtml(state);
}

export function createParentScreen(core, storage) {
  function buildState(prevState = {}, overrides = {}) {
    const today =
      typeof overrides.today === "string" && overrides.today.length > 0
        ? overrides.today
        : typeof prevState.today === "string" && prevState.today.length > 0
          ? prevState.today
          : DEFAULT_TODAY;

    const unlocked =
      overrides.unlocked !== undefined ? Boolean(overrides.unlocked) : Boolean(prevState.unlocked);
    const failedPinAttempts =
      overrides.failed_pin_attempts !== undefined
        ? overrides.failed_pin_attempts
        : Number.isInteger(prevState.failed_pin_attempts)
          ? prevState.failed_pin_attempts
          : 0;
    const pinLockedOut =
      overrides.pin_locked_out !== undefined
        ? Boolean(overrides.pin_locked_out)
        : Boolean(prevState.pin_locked_out) || failedPinAttempts >= MAX_PIN_ATTEMPTS;

    let balance = 0;
    let activeCategories = [];
    let events = [];
    let wishlist = [];
    let todayNote = null;
    let pastNotes = [];

    if (unlocked) {
      const bal = core.balance();
      const hist = core.history();
      const cats = core.list_categories();
      const wish = core.list_wishlist();
      const notes = core.list_notes({ today });
      balance = bal.balance;
      events = hist.events;
      activeCategories = cats.categories;
      wishlist = wish.items;
      todayNote = notes.today_note;
      pastNotes = notes.past_notes;
    }

    const nextState = {
      theme: "neon-space",
      unlocked,
      failed_pin_attempts: failedPinAttempts,
      pin_locked_out: pinLockedOut,
      balance,
      celebration_level: normalizeCelebration(
        overrides.celebration_level !== undefined
          ? overrides.celebration_level
          : prevState.celebration_level
      ),
      active_categories: activeCategories,
      events,
      wishlist,
      today,
      today_note: todayNote,
      past_notes: pastNotes,
      pin_updated:
        overrides.pin_updated !== undefined ? Boolean(overrides.pin_updated) : false,
      pin_error: overrides.pin_error !== undefined ? overrides.pin_error : null,
      pin_change_error:
        overrides.pin_change_error !== undefined ? overrides.pin_change_error : null,
      award_error: overrides.award_error !== undefined ? overrides.award_error : null,
      deduct_error: overrides.deduct_error !== undefined ? overrides.deduct_error : null,
      category_error:
        overrides.category_error !== undefined ? overrides.category_error : null,
      price_error: overrides.price_error !== undefined ? overrides.price_error : null,
      note_error: overrides.note_error !== undefined ? overrides.note_error : null,
    };

    return {
      html: renderHtml(nextState),
      state: nextState,
    };
  }

  function render({ state = {} } = {}) {
    return buildState(state, {
      unlocked: state.unlocked === true,
      failed_pin_attempts: Number.isInteger(state.failed_pin_attempts)
        ? state.failed_pin_attempts
        : 0,
      pin_locked_out: Boolean(state.pin_locked_out),
      pin_updated: false,
      pin_error: null,
      pin_change_error: null,
      award_error: null,
      deduct_error: null,
      category_error: null,
      price_error: null,
      note_error: null,
    });
  }

  function handle_event({ state = {}, event = {} } = {}) {
    const today =
      typeof state.today === "string" && state.today.length > 0
        ? state.today
        : DEFAULT_TODAY;
    const fields = event.fields && typeof event.fields === "object" ? event.fields : {};

    // PIN verification (allowed when locked)
    if (event.kind === "submit" && event.target === "pin-form") {
      const currentAttempts = Number.isInteger(state.failed_pin_attempts)
        ? state.failed_pin_attempts
        : 0;
      const lockedOut = Boolean(state.pin_locked_out) || currentAttempts >= MAX_PIN_ATTEMPTS;

      if (lockedOut) {
        return buildState(state, {
          unlocked: false,
          failed_pin_attempts: currentAttempts,
          pin_locked_out: true,
          pin_error: "Too many wrong PIN attempts. Parent controls are locked for this session.",
        });
      }

      const enteredPin = typeof fields.pin === "string" ? fields.pin.trim() : "";
      let configuredPin = null;
      try {
        const res = storage.read_config({ key: "config" });
        const cfg = res ? res.value : null;
        if (cfg && typeof cfg.parentPIN === "string" && cfg.parentPIN.trim().length > 0) {
          configuredPin = cfg.parentPIN.trim();
        }
      } catch (_err) {
        const nextAttempts = currentAttempts + 1;
        return buildState(state, {
          unlocked: false,
          failed_pin_attempts: nextAttempts,
          pin_locked_out: nextAttempts >= MAX_PIN_ATTEMPTS,
          pin_error: "Could not verify parent PIN. Controls remain locked.",
        });
      }

      if (!configuredPin || enteredPin !== configuredPin) {
        const nextAttempts = currentAttempts + 1;
        const nowLockedOut = nextAttempts >= MAX_PIN_ATTEMPTS;
        return buildState(state, {
          unlocked: false,
          failed_pin_attempts: nextAttempts,
          pin_locked_out: nowLockedOut,
          pin_error: nowLockedOut
            ? "Too many wrong PIN attempts. Parent controls are locked for this session."
            : "That PIN did not match. Please try again.",
        });
      }

      return buildState(state, {
        unlocked: true,
        failed_pin_attempts: 0,
        pin_locked_out: false,
        pin_error: null,
        pin_updated: false,
      });
    }

    // Reject all other actions while locked
    if (state.unlocked !== true) {
      return buildState(state, {
        unlocked: false,
        pin_error: "Parent PIN required.",
      });
    }

    if (event.kind === "button" && event.target === "lock-parent") {
      return buildState(state, {
        unlocked: false,
        pin_updated: false,
        pin_error: null,
        failed_pin_attempts: 0,
        pin_locked_out: false,
      });
    }

    if (event.kind === "submit" && event.target === "award-form") {
      const amount = parseStrictPoints(fields.amount);
      if (amount === null) {
        return buildState(state, {
          unlocked: true,
          award_error: `Please enter a whole number between 1 and ${MAX_POINTS}.`,
        });
      }
      try {
        const res = core.award({
          amount,
          categoryId: fields.categoryId,
          description: fields.description,
          timestamp: event.timestamp,
        });
        return buildState(state, {
          unlocked: true,
          celebration_level: res.deposit_triggered ? "deposit" : "award",
          award_error: null,
        });
      } catch (err) {
        return buildState(state, {
          unlocked: true,
          award_error: err && err.message ? err.message : "Could not award points.",
        });
      }
    }

    if (event.kind === "submit" && event.target === "deduct-form") {
      const amount = parseStrictPoints(fields.amount);
      if (amount === null) {
        return buildState(state, {
          unlocked: true,
          deduct_error: `Please enter a whole number between 1 and ${MAX_POINTS}.`,
        });
      }
      try {
        core.deduct({
          amount,
          categoryId: fields.categoryId,
          description: fields.description,
          timestamp: event.timestamp,
        });
        return buildState(state, {
          unlocked: true,
          deduct_error: null,
        });
      } catch (err) {
        return buildState(state, {
          unlocked: true,
          deduct_error: err && err.message ? err.message : "Could not deduct points.",
        });
      }
    }

    if (event.kind === "submit" && event.target === "category-create-form") {
      try {
        core.create_category({ name: fields.name });
        return buildState(state, { unlocked: true, category_error: null });
      } catch (err) {
        return buildState(state, {
          unlocked: true,
          category_error: err && err.message ? err.message : "Could not create category.",
        });
      }
    }

    if (event.kind === "submit" && event.target === "category-rename-form") {
      try {
        core.rename_category({ categoryId: fields.categoryId, name: fields.name });
        return buildState(state, { unlocked: true, category_error: null });
      } catch (err) {
        return buildState(state, {
          unlocked: true,
          category_error: err && err.message ? err.message : "Could not rename category.",
        });
      }
    }

    if (event.kind === "submit" && event.target === "category-retire-form") {
      try {
        core.retire_category({ categoryId: fields.categoryId });
        return buildState(state, { unlocked: true, category_error: null });
      } catch (err) {
        return buildState(state, {
          unlocked: true,
          category_error: err && err.message ? err.message : "Could not retire category.",
        });
      }
    }

    if (event.kind === "submit" && event.target === "wishlist-price-form") {
      const costPoints = parseStrictPoints(fields.costPoints);
      if (costPoints === null) {
        return buildState(state, {
          unlocked: true,
          price_error: `Point cost must be a whole number between 1 and ${MAX_POINTS}.`,
        });
      }
      try {
        core.price_wishlist_item({
          wishlistItemId: fields.wishlistItemId,
          costPoints,
        });
        return buildState(state, { unlocked: true, price_error: null });
      } catch (err) {
        return buildState(state, {
          unlocked: true,
          price_error: err && err.message ? err.message : "Could not set wishlist cost.",
        });
      }
    }

    if (event.kind === "submit" && event.target === "daily-note-form") {
      const targetDate =
        typeof fields.date === "string" && fields.date.length > 0 ? fields.date : today;
      try {
        core.save_daily_note({
          date: targetDate,
          today,
          text: fields.text,
          editor: "parent",
        });
        return buildState(state, { unlocked: true, note_error: null });
      } catch (err) {
        return buildState(state, {
          unlocked: true,
          note_error: err && err.message ? err.message : "Could not save daily note.",
        });
      }
    }

    if (event.kind === "submit" && event.target === "pin-change-form") {
      const newPin = typeof fields.newPin === "string" ? fields.newPin.trim() : "";
      if (newPin.length === 0) {
        return buildState(state, {
          unlocked: true,
          pin_updated: false,
          pin_change_error: "New PIN cannot be empty.",
        });
      }
      try {
        storage.write_config({ key: "config", value: { parentPIN: newPin } });
        return buildState(state, {
          unlocked: true,
          pin_updated: true,
          pin_change_error: null,
        });
      } catch (err) {
        return buildState(state, {
          unlocked: true,
          pin_updated: false,
          pin_change_error: err && err.message ? err.message : "Could not update PIN.",
        });
      }
    }

    return buildState(state, { unlocked: true });
  }

  return {
    render,
    handle_event,
  };
}
