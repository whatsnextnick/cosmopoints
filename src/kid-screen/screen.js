// Prompt: prompts/kid-screen.prompt.md

const DEFAULT_TODAY = "2026-12-10";
const VALID_CELEBRATIONS = new Set(["none", "award", "deposit"]);

export function escapeHtml(raw) {
  if (raw === undefined || raw === null) return "";
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeCelebration(level) {
  return VALID_CELEBRATIONS.has(level) ? level : "none";
}

function renderCelebrationBanner(level) {
  const safeLevel = escapeHtml(level);
  let headline = "";
  let detail = "";
  if (level === "deposit") {
    headline = "+$5 Deposit Milestone Unlocked!";
    detail = "Blast off! You hit 30 mission points — +$5 logged and remainder carried forward.";
  } else if (level === "award") {
    headline = "Mission Fuel Boost!";
    detail = "Awesome work! New mission points added to your fuel gauge.";
  }
  const hiddenAttr = level === "none" ? ' hidden="true"' : "";
  return `<div id="celebration-banner" class="celebration celebration--${safeLevel}" data-celebration="${safeLevel}"${hiddenAttr}>
    <div class="celebration__copy">
      <strong>${escapeHtml(headline)}</strong>
      <p>${escapeHtml(detail)}</p>
    </div>
    <button id="dismiss-celebration" type="button" class="btn btn--ghost">Dismiss</button>
  </div>`;
}

function renderMissionLog(events) {
  if (events.length === 0) {
    return `<p id="empty-history" class="empty-state">No missions logged yet — complete your first act of kindness to launch your fuel gauge!</p>`;
  }
  const rows = events
    .map((ev) => {
      const safeType = escapeHtml(ev.type);
      const safeAmount = escapeHtml(ev.signed_amount);
      const safeCategory = ev.categoryName ? `<span class="log-row__cat">${escapeHtml(ev.categoryName)}</span>` : "";
      const safeDesc = ev.description ? `<p class="log-row__desc">${escapeHtml(ev.description)}</p>` : "";
      const safeTime = escapeHtml(ev.timestamp);
      return `<li class="log-row log-row--${safeType}" data-event-type="${safeType}">
        <div class="log-row__top">
          <span class="log-row__amount">${safeAmount}</span>
          <span class="log-row__type">${safeType}</span>
          ${safeCategory}
          <span class="log-row__time">${safeTime}</span>
        </div>
        ${safeDesc}
      </li>`;
    })
    .join("\n");
  return `<ul id="mission-log" class="mission-log">${rows}</ul>`;
}

function renderWishlist(wishlist, balance) {
  if (wishlist.length === 0) {
    return `<p id="empty-wishlist" class="empty-state">Your space wishlist is empty — add a dream reward for your parent to price!</p>`;
  }
  const rows = wishlist
    .map((item) => {
      const safeId = escapeHtml(item.id);
      const safeName = escapeHtml(item.name);
      const safeNote = item.kidNote ? `<p class="wish-row__note">${escapeHtml(item.kidNote)}</p>` : "";
      let badgeHtml = "";
      let actionHtml = "";

      if (item.status === "pending") {
        badgeHtml = `<span class="badge badge--pending">awaiting price</span>`;
      } else if (item.status === "priced") {
        const needed = Math.max(0, item.costPoints - balance);
        const canRedeem = balance >= item.costPoints;
        badgeHtml = `<span class="badge badge--priced">${escapeHtml(item.costPoints)} pts</span>`;
        if (canRedeem) {
          actionHtml = `<button id="redeem-${safeId}" type="button" class="btn btn--mint" data-action="redeem" data-id="${safeId}">Redeem</button>`;
        } else {
          actionHtml = `<span class="wish-row__shortfall">${escapeHtml(needed)} more points to go</span>
            <button id="redeem-${safeId}" type="button" class="btn btn--disabled" disabled="true" data-action="redeem" data-id="${safeId}">Redeem</button>`;
        }
      } else if (item.status === "redeemed") {
        badgeHtml = `<span class="badge badge--redeemed">Redeemed</span>`;
      }

      return `<li class="wish-row wish-row--${escapeHtml(item.status)}" data-status="${escapeHtml(item.status)}">
        <div class="wish-row__main">
          <strong class="wish-row__name">${safeName}</strong>
          ${badgeHtml}
          ${safeNote}
        </div>
        <div class="wish-row__actions">${actionHtml}</div>
      </li>`;
    })
    .join("\n");
  return `<ul id="wishlist-list" class="wishlist-list">${rows}</ul>`;
}

function renderDailyNoteSection(today, todayNote, pastNotes, noteError) {
  const safeToday = escapeHtml(today);
  const emptyPrompt = todayNote
    ? ""
    : `<p id="empty-note" class="empty-state">No note saved for today yet — write what you are mastering and who you are becoming!</p>`;
  const currentText = todayNote ? escapeHtml(todayNote.text) : "";
  const editorMeta = todayNote
    ? `<p class="note-meta">Last edited by <strong>${escapeHtml(todayNote.lastEditedBy)}</strong> on ${escapeHtml(todayNote.date)}</p>`
    : "";
  const errorHtml = noteError
    ? `<p id="daily-note-error" class="form-error" role="alert">${escapeHtml(noteError)}</p>`
    : `<p id="daily-note-error" class="form-error" hidden="true"></p>`;

  const pastItems = pastNotes
    .map(
      (n) => `<li class="past-note" data-date="${escapeHtml(n.date)}">
        <div class="past-note__head">
          <span>${escapeHtml(n.date)}</span>
          <span>by ${escapeHtml(n.lastEditedBy)} (read-only)</span>
        </div>
        <p class="past-note__text">${escapeHtml(n.text)}</p>
      </li>`
    )
    .join("\n");

  const pastList = `<ul id="past-notes" class="past-notes">${pastItems}</ul>`;

  return `<section class="card card--note" aria-label="Shared daily note">
    <h2>Shared Daily Note (${safeToday})</h2>
    ${emptyPrompt}
    ${editorMeta}
    <form id="daily-note-form" class="stack-form">
      <input type="hidden" name="date" value="${safeToday}"/>
      <label class="field">
        <span>Today's reflection</span>
        <textarea name="text" rows="3" placeholder="What are we mastering today?">${currentText}</textarea>
      </label>
      <button type="submit" class="btn btn--mint">Save Note</button>
    </form>
    ${errorHtml}
    <div class="past-notes-block">
      <h3>Past Notes (Read-Only)</h3>
      ${pastList}
    </div>
  </section>`;
}

function renderHtml(state) {
  const pct = Math.min(100, Math.round((state.balance / 30) * 100));
  const wishlistErrorHtml = state.wishlist_error
    ? `<p id="wishlist-error" class="form-error" role="alert">${escapeHtml(state.wishlist_error)}</p>`
    : `<p id="wishlist-error" class="form-error" hidden="true"></p>`;

  return `<div id="kid-dashboard" class="screen screen--kid" data-theme="neon-space">
  <header class="hero-bar">
    <div>
      <span class="eyebrow">COSMOPOINTS · KID MISSION DASHBOARD</span>
      <h1>Mission Fuel Gauge</h1>
    </div>
    <span id="parent-lock-badge" class="lock-pill">Parent controls locked</span>
  </header>

  ${renderCelebrationBanner(state.celebration_level)}

  <section class="card card--gauge" aria-label="Mission fuel gauge">
    <div class="gauge-stats">
      <div class="balance-readout">
        <span id="balance" class="balance-number">${escapeHtml(state.balance)}</span>
        <span class="balance-unit">pts</span>
      </div>
      <div class="gauge-labels">
        <span id="gauge-progress" class="gauge-ratio">${escapeHtml(state.gauge_progress)}</span>
        <span id="points-to-go" class="gauge-remaining">${escapeHtml(state.points_to_go)} points to go</span>
      </div>
    </div>
    <div class="fuel-track" role="progressbar" aria-valuenow="${escapeHtml(state.balance)}" aria-valuemin="0" aria-valuemax="30">
      <div class="fuel-fill" style="width: ${escapeHtml(pct)}%"></div>
    </div>
    <p class="gauge-caption">Reach 30 points for an automatic +$5 deposit celebration and remainder carry.</p>
  </section>

  <div class="dashboard-grid">
    <section class="card card--history" aria-label="Mission log history">
      <h2>Mission Log</h2>
      ${renderMissionLog(state.events)}
    </section>

    <div class="right-column">
      <section class="card card--wishlist" aria-label="Space wishlist">
        <h2>Space Wishlist</h2>
        ${renderWishlist(state.wishlist, state.balance)}
        <form id="wishlist-add-form" class="stack-form">
          <label class="field">
            <span>Reward name</span>
            <input type="text" name="name" maxlength="100" placeholder="Add a dream reward..."/>
          </label>
          <label class="field">
            <span>Why I want it (optional)</span>
            <input type="text" name="kidNote" maxlength="300" placeholder="Optional note..."/>
          </label>
          <button type="submit" class="btn btn--cyan">Add Wishlist Item</button>
        </form>
        ${wishlistErrorHtml}
      </section>

      ${renderDailyNoteSection(state.today, state.today_note, state.past_notes, state.note_error)}
    </div>
  </div>
</div>`;
}

export function createKidScreen(core) {
  function loadState(prevState = {}, overrides = {}) {
    const today =
      typeof overrides.today === "string" && overrides.today.length > 0
        ? overrides.today
        : typeof prevState.today === "string" && prevState.today.length > 0
          ? prevState.today
          : DEFAULT_TODAY;

    const bal = core.balance();
    const hist = core.history();
    const cats = core.list_categories();
    const wish = core.list_wishlist();
    const notes = core.list_notes({ today });

    const celebrationLevel = normalizeCelebration(
      overrides.celebration_level !== undefined
        ? overrides.celebration_level
        : prevState.celebration_level
    );

    const nextState = {
      theme: "neon-space",
      balance: bal.balance,
      points_to_go: bal.points_to_go,
      gauge_progress: bal.gauge_progress,
      celebration_level: celebrationLevel,
      events: hist.events,
      categories: cats.categories,
      wishlist: wish.items,
      today,
      today_note: notes.today_note,
      past_notes: notes.past_notes,
      wishlist_error: overrides.wishlist_error !== undefined ? overrides.wishlist_error : null,
      note_error: overrides.note_error !== undefined ? overrides.note_error : null,
      empty_history: hist.events.length === 0,
      empty_wishlist: wish.items.length === 0,
      empty_note: notes.today_note === null,
    };

    return {
      html: renderHtml(nextState),
      state: nextState,
    };
  }

  function render({ state = {} } = {}) {
    return loadState(state, {
      wishlist_error: null,
      note_error: null,
    });
  }

  function handle_event({ state = {}, event = {} } = {}) {
    const today =
      typeof state.today === "string" && state.today.length > 0
        ? state.today
        : DEFAULT_TODAY;
    const fields = event.fields && typeof event.fields === "object" ? event.fields : {};

    if (event.kind === "button" && event.target === "dismiss-celebration") {
      return loadState(state, {
        celebration_level: "none",
        wishlist_error: state.wishlist_error ?? null,
        note_error: state.note_error ?? null,
      });
    }

    if (event.kind === "submit" && event.target === "wishlist-add-form") {
      try {
        core.add_wishlist_item({
          name: fields.name,
          kidNote: fields.kidNote,
        });
        return loadState(state, { wishlist_error: null, note_error: null });
      } catch (err) {
        return loadState(state, {
          wishlist_error: err && err.message ? err.message : "Could not add wishlist item.",
          note_error: state.note_error ?? null,
        });
      }
    }

    if (
      event.kind === "button" &&
      typeof event.target === "string" &&
      event.target.startsWith("redeem-")
    ) {
      const wishlistItemId = event.target.slice("redeem-".length);
      try {
        core.redeem_wishlist_item({
          wishlistItemId,
          timestamp: event.timestamp,
        });
        return loadState(state, { wishlist_error: null, note_error: null });
      } catch (err) {
        return loadState(state, {
          wishlist_error: err && err.message ? err.message : "Could not redeem wishlist item.",
          note_error: state.note_error ?? null,
        });
      }
    }

    if (event.kind === "submit" && event.target === "daily-note-form") {
      const targetDate =
        typeof fields.date === "string" && fields.date.length > 0 ? fields.date : today;
      try {
        // Hardcode editor: "kid" — ignore any caller-supplied fields.editor
        core.save_daily_note({
          date: targetDate,
          today,
          text: fields.text,
          editor: "kid",
        });
        return loadState(state, { note_error: null, wishlist_error: null });
      } catch (err) {
        return loadState(state, {
          note_error: err && err.message ? err.message : "Could not save daily note.",
          wishlist_error: state.wishlist_error ?? null,
        });
      }
    }

    return loadState(state, {
      wishlist_error: state.wishlist_error ?? null,
      note_error: state.note_error ?? null,
    });
  }

  return {
    render,
    handle_event,
  };
}
