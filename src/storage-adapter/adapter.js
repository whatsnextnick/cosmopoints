// Prompt: prompts/storage-adapter.prompt.md

import {
  createCore,
  DEPOSIT_THRESHOLD,
  deriveBalance,
  isValidCalendarDate,
  MAX_DESC_LEN,
  MAX_NAME_LEN,
  MAX_NOTE_LEN,
  MAX_POINTS,
} from "../core/engine.js";
import { createKidScreen } from "../kid-screen/screen.js";
import { createParentScreen } from "../parent-screen/screen.js";

export const STORAGE_KEY = "cosmopoints.world.v1";

const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const EVENT_TYPES = new Set(["award", "deduct", "deposit", "redeem"]);
const WISHLIST_STATUSES = new Set(["pending", "priced", "redeemed"]);
const EDITORS = new Set(["kid", "parent"]);

export class StorageError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "StorageError";
    this.code = code;
  }
}

function defaultEnvelope() {
  return {
    schema_version: 1,
    revision: 0,
    world: {
      events: [],
      categories: [],
      wishlist: [],
      dailyNotes: [],
    },
    config: {
      parentPIN: "1234",
    },
  };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function formatLocalToday(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function assertValidWorld(world) {
  if (!world || typeof world !== "object" || Array.isArray(world)) {
    throw new StorageError("storage_corrupt", "Saved mission data is incomplete.");
  }
  const { events, categories, wishlist, dailyNotes } = world;
  if (
    !Array.isArray(events) ||
    !Array.isArray(categories) ||
    !Array.isArray(wishlist) ||
    !Array.isArray(dailyNotes)
  ) {
    throw new StorageError("storage_corrupt", "Saved mission data is incomplete.");
  }

  const seenEventIds = new Set();
  for (const ev of events) {
    if (
      !ev ||
      typeof ev !== "object" ||
      typeof ev.id !== "string" ||
      !ID_RE.test(ev.id) ||
      seenEventIds.has(ev.id) ||
      typeof ev.timestamp !== "string" ||
      ev.timestamp.length === 0 ||
      !EVENT_TYPES.has(ev.type) ||
      typeof ev.amount !== "number" ||
      !Number.isSafeInteger(ev.amount) ||
      ev.amount < 1 ||
      ev.amount > MAX_POINTS ||
      (ev.type === "deposit" && ev.amount !== DEPOSIT_THRESHOLD) ||
      (ev.description !== undefined &&
        (typeof ev.description !== "string" || ev.description.length > MAX_DESC_LEN))
    ) {
      throw new StorageError("storage_corrupt", "Saved mission events failed validation.");
    }
    seenEventIds.add(ev.id);
  }

  if (deriveBalance(events) < 0) {
    throw new StorageError("storage_corrupt", "Saved mission balance cannot be negative.");
  }

  const seenCatIds = new Set();
  for (const cat of categories) {
    if (
      !cat ||
      typeof cat !== "object" ||
      typeof cat.id !== "string" ||
      !ID_RE.test(cat.id) ||
      seenCatIds.has(cat.id) ||
      typeof cat.name !== "string" ||
      cat.name.trim().length === 0 ||
      cat.name.length > MAX_NAME_LEN ||
      typeof cat.active !== "boolean"
    ) {
      throw new StorageError("storage_corrupt", "Saved mission categories failed validation.");
    }
    seenCatIds.add(cat.id);
  }

  const seenWishIds = new Set();
  for (const w of wishlist) {
    if (
      !w ||
      typeof w !== "object" ||
      typeof w.id !== "string" ||
      !ID_RE.test(w.id) ||
      seenWishIds.has(w.id) ||
      typeof w.name !== "string" ||
      w.name.trim().length === 0 ||
      w.name.length > MAX_NAME_LEN ||
      (w.kidNote !== undefined &&
        (typeof w.kidNote !== "string" || w.kidNote.length > MAX_DESC_LEN)) ||
      !WISHLIST_STATUSES.has(w.status)
    ) {
      throw new StorageError("storage_corrupt", "Saved wishlist items failed validation.");
    }
    if (w.status === "pending" && w.costPoints !== undefined) {
      throw new StorageError("storage_corrupt", "Pending wishlist items must not include costPoints.");
    }
    if (w.status === "priced" || w.status === "redeemed") {
      if (
        typeof w.costPoints !== "number" ||
        !Number.isSafeInteger(w.costPoints) ||
        w.costPoints < 1 ||
        w.costPoints > MAX_POINTS
      ) {
        throw new StorageError("storage_corrupt", "Saved wishlist pricing failed validation.");
      }
    }
    seenWishIds.add(w.id);
  }

  const seenDates = new Set();
  for (const note of dailyNotes) {
    if (
      !note ||
      typeof note !== "object" ||
      !isValidCalendarDate(note.date) ||
      seenDates.has(note.date) ||
      typeof note.text !== "string" ||
      note.text.trim().length === 0 ||
      note.text.length > MAX_NOTE_LEN ||
      !EDITORS.has(note.lastEditedBy)
    ) {
      throw new StorageError("storage_corrupt", "Saved daily notes failed validation.");
    }
    seenDates.add(note.date);
  }
}

function assertValidConfig(config) {
  if (
    !config ||
    typeof config !== "object" ||
    Array.isArray(config) ||
    typeof config.parentPIN !== "string" ||
    config.parentPIN.trim().length === 0
  ) {
    throw new StorageError("storage_corrupt", "Saved parent configuration is incomplete.");
  }
}

function parseEnvelope(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (_err) {
    throw new StorageError("storage_corrupt", "Saved mission data could not be read.");
  }

  if (
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed) ||
    parsed.schema_version !== 1 ||
    typeof parsed.revision !== "number" ||
    !Number.isSafeInteger(parsed.revision) ||
    parsed.revision < 0 ||
    !("world" in parsed) ||
    !("config" in parsed)
  ) {
    throw new StorageError("storage_corrupt", "Saved mission data is incomplete.");
  }

  assertValidWorld(parsed.world);
  assertValidConfig(parsed.config);
  return parsed;
}

function isQuotaError(err) {
  if (!err || typeof err !== "object") return false;
  return (
    err.name === "QuotaExceededError" ||
    err.code === 22 ||
    err.code === 1014 ||
    err.name === "NS_ERROR_DOM_QUOTA_REACHED"
  );
}

export function createLocalStorageAdapter(storageBackend) {
  let lastSeenRevision = null;

  function ensureBackend() {
    if (
      !storageBackend ||
      typeof storageBackend.getItem !== "function" ||
      typeof storageBackend.setItem !== "function"
    ) {
      throw new StorageError("storage_unavailable", "Local browser storage is unavailable.");
    }
  }

  function readRaw() {
    ensureBackend();
    try {
      return storageBackend.getItem(STORAGE_KEY);
    } catch (_err) {
      throw new StorageError("storage_unavailable", "Local browser storage is unavailable.");
    }
  }

  function readEnvelopeOrDefault() {
    const raw = readRaw();
    if (raw === null || raw === undefined) {
      const fresh = defaultEnvelope();
      lastSeenRevision = fresh.revision;
      return fresh;
    }
    const env = parseEnvelope(raw);
    lastSeenRevision = env.revision;
    return env;
  }

  function writeEnvelope(mutator) {
    const raw = readRaw();
    let current;
    if (raw === null || raw === undefined) {
      current = defaultEnvelope();
      if (lastSeenRevision !== null && lastSeenRevision !== 0) {
        throw new StorageError(
          "storage_conflict",
          "Mission data changed in another tab; please refresh before saving."
        );
      }
    } else {
      current = parseEnvelope(raw);
      if (lastSeenRevision !== null && current.revision !== lastSeenRevision) {
        throw new StorageError(
          "storage_conflict",
          "Mission data changed in another tab; please refresh before saving."
        );
      }
    }

    const next = mutator(clone(current));
    next.schema_version = 1;
    next.revision = current.revision + 1;
    assertValidWorld(next.world);
    assertValidConfig(next.config);

    let serialized;
    try {
      serialized = JSON.stringify(next);
      storageBackend.setItem(STORAGE_KEY, serialized);
    } catch (err) {
      if (isQuotaError(err)) {
        throw new StorageError(
          "storage_quota_exceeded",
          "Browser storage is full; changes were not saved."
        );
      }
      throw new StorageError("storage_unavailable", "Local browser storage is unavailable.");
    }

    lastSeenRevision = next.revision;
    return next;
  }

  return {
    load_world() {
      const env = readEnvelopeOrDefault();
      return { value: clone(env.world) };
    },
    save_world({ value }) {
      const saved = writeEnvelope((env) => {
        env.world = clone(value);
        return env;
      });
      return { value: clone(saved.world) };
    },
    read_config() {
      const env = readEnvelopeOrDefault();
      return { value: clone(env.config) };
    },
    write_config({ value }) {
      const saved = writeEnvelope((env) => {
        env.config = clone(value);
        return env;
      });
      return { value: clone(saved.config) };
    },
    syncRevision() {
      readEnvelopeOrDefault();
      return lastSeenRevision;
    },
    getLastSeenRevision() {
      return lastSeenRevision;
    },
  };
}

export function createAppShell({ storageBackend, nowFn = () => new Date() } = {}) {
  const storage = createLocalStorageAdapter(storageBackend);
  const core = createCore(storage);
  const kidScreen = createKidScreen(core);
  const parentScreen = createParentScreen(core, storage);

  let activeRole = "kid";
  let pendingCelebration = "none";
  let kidState = {};
  let parentState = { unlocked: false };

  function currentToday() {
    return formatLocalToday(nowFn());
  }

  function currentTimestamp() {
    return nowFn().toISOString();
  }

  function renderCurrent() {
    const today = currentToday();
    if (activeRole === "kid") {
      const out = kidScreen.render({
        state: { ...kidState, today, celebration_level: pendingCelebration },
      });
      kidState = out.state;
      return { role: "kid", html: out.html, state: out.state };
    }
    const out = parentScreen.render({
      state: { ...parentState, today },
    });
    parentState = out.state;
    return { role: "parent", html: out.html, state: out.state };
  }

  function switchRole(role) {
    if (role === "kid") {
      // Auto-relock parent session while preserving session PIN lockout counters
      parentState = {
        ...parentState,
        unlocked: false,
      };
      activeRole = "kid";
    } else if (role === "parent") {
      if (activeRole !== "parent") {
        parentState = {
          ...parentState,
          unlocked: false,
        };
      }
      activeRole = "parent";
    }
    return renderCurrent();
  }

  function dispatch(event) {
    const today = currentToday();
    const enrichedEvent = { ...event, timestamp: event.timestamp || currentTimestamp() };
    if (activeRole === "kid") {
      const out = kidScreen.handle_event({
        state: { ...kidState, today, celebration_level: pendingCelebration },
        event: enrichedEvent,
      });
      kidState = out.state;
      pendingCelebration = out.state.celebration_level;
      return { role: "kid", html: out.html, state: out.state };
    }
    const out = parentScreen.handle_event({
      state: { ...parentState, today },
      event: enrichedEvent,
    });
    parentState = out.state;
    const level = out.state.celebration_level;
    if (level === "deposit" || (level === "award" && pendingCelebration === "none")) {
      pendingCelebration = level;
    }
    return { role: "parent", html: out.html, state: out.state };
  }

  function handleExternalStorageChange() {
    storage.syncRevision();
    return renderCurrent();
  }

  return {
    storage,
    core,
    renderCurrent,
    switchRole,
    dispatch,
    handleExternalStorageChange,
    getActiveRole: () => activeRole,
    getParentUnlocked: () => Boolean(parentState.unlocked),
  };
}
