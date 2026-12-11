import test from "node:test";
import assert from "node:assert/strict";
import { createCore, MAX_POINTS } from "../../src/core/engine.js";
import { createKidScreen } from "../../src/kid-screen/screen.js";
import { createParentScreen } from "../../src/parent-screen/screen.js";
import {
  createLocalStorageAdapter,
  createAppShell,
  STORAGE_KEY,
} from "../../src/storage-adapter/adapter.js";

function makeMemoryBackend(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    rawMap: map,
  };
}

function makeTrackedPort(initialWorld = null, initialConfig = { parentPIN: "1234" }) {
  const kv = {
    world: initialWorld || {
      events: [
        {
          id: "evt-001",
          timestamp: "2026-12-09T15:00:00Z",
          type: "award",
          amount: 12,
          categoryId: "cat-kindness",
        },
      ],
      categories: [{ id: "cat-kindness", name: "Act of Kindness", active: true }],
      wishlist: [],
      dailyNotes: [
        { date: "2026-12-09", text: "Yesterday note", lastEditedBy: "parent" },
      ],
    },
    config: initialConfig,
  };
  let saveCalls = 0;
  let configWrites = 0;
  return {
    kv,
    getSaveCalls: () => saveCalls,
    getConfigWrites: () => configWrites,
    reset() {
      saveCalls = 0;
      configWrites = 0;
    },
    load_world({ key }) {
      return { value: JSON.parse(JSON.stringify(kv[key])) };
    },
    save_world({ key, value }) {
      saveCalls += 1;
      kv[key] = JSON.parse(JSON.stringify(value));
      return { value };
    },
    read_config({ key }) {
      return { value: JSON.parse(JSON.stringify(kv[key])) };
    },
    write_config({ key, value }) {
      configWrites += 1;
      kv[key] = JSON.parse(JSON.stringify(value));
      return { value };
    },
  };
}

test("Adversarial #1: safe integer bounds reject unsafe, scientific, boolean, and huge values with 0 saves", () => {
  const port = makeTrackedPort();
  const core = createCore(port);
  const parent = createParentScreen(core, port);

  const badCoreAmounts = [0, -1, 1.5, NaN, Infinity, true, false, "5", MAX_POINTS + 1, Number.MAX_SAFE_INTEGER + 1];
  for (const bad of badCoreAmounts) {
    port.reset();
    assert.throws(
      () => core.award({ amount: bad, categoryId: "cat-kindness" }),
      (err) => err.code === "invalid_amount"
    );
    assert.equal(port.getSaveCalls(), 0);
  }

  const rendered = parent.render({ state: { unlocked: true, today: "2026-12-10" } });
  const badFormAmounts = ["0", "-5", "2.5", "1e2", "10001", "999999999999999999999999999999", ""];
  for (const raw of badFormAmounts) {
    port.reset();
    const res = parent.handle_event({
      state: rendered.state,
      event: {
        kind: "submit",
        target: "award-form",
        fields: { amount: raw, categoryId: "cat-kindness" },
      },
    });
    assert.ok(res.state.award_error, `Expected error for raw amount "${raw}"`);
    assert.equal(port.getSaveCalls(), 0);
  }
});

test("Adversarial #2: duplicate IDs and invalid ID characters fail closed with 0 saves", () => {
  const port = makeTrackedPort();
  const core = createCore(port);

  assert.throws(
    () => core.award({ amount: 5, categoryId: "cat-kindness", event_id: "evt-001" }),
    (err) => err.code === "duplicate_id"
  );
  assert.equal(port.getSaveCalls(), 0);

  assert.throws(
    () =>
      core.award({
        amount: 25,
        categoryId: "cat-kindness",
        event_id: "evt-dup",
        deposit_event_id: "evt-dup",
      }),
    (err) => err.code === "duplicate_id"
  );
  assert.equal(port.getSaveCalls(), 0);

  assert.throws(
    () => core.award({ amount: 5, categoryId: "cat-kindness", event_id: "evt<script>" }),
    (err) => err.code === "invalid_id"
  );
  assert.equal(port.getSaveCalls(), 0);
});

test("Adversarial #3: kid-screen hardcodes editor='kid' and rejects parent spoofing & clock rollback", () => {
  const port = makeTrackedPort();
  const core = createCore(port);
  const kid = createKidScreen(core);

  const open = kid.render({ state: { today: "2026-12-10" } });
  const spoofAttempt = kid.handle_event({
    state: open.state,
    event: {
      kind: "submit",
      target: "daily-note-form",
      fields: { date: "2026-12-10", text: "Spoof try", editor: "parent" },
    },
  });
  assert.equal(spoofAttempt.state.today_note.lastEditedBy, "kid");

  // Clock rollback below existing 2026-12-10 note must fail closed
  port.reset();
  assert.throws(
    () =>
      core.save_daily_note({
        date: "2026-12-09",
        today: "2026-12-09",
        text: "Overwrite past",
        editor: "parent",
      }),
    (err) => err.code === "clock_rollback_rejected"
  );
  assert.equal(port.getSaveCalls(), 0);

  // Invalid calendar date rejected
  assert.throws(
    () =>
      core.save_daily_note({
        date: "2026-02-30",
        today: "2026-02-30",
        text: "Fake date",
        editor: "kid",
      }),
    (err) => err.code === "invalid_date"
  );
  assert.equal(port.getSaveCalls(), 0);
});

test("Adversarial #4: attribute breakout, textarea breakout, and string length caps", () => {
  const port = makeTrackedPort();
  const core = createCore(port);
  const kid = createKidScreen(core);
  const parent = createParentScreen(core, port);

  // String length caps fail closed with 0 saves
  port.reset();
  assert.throws(
    () => core.create_category({ name: "a".repeat(101) }),
    (err) => err.code === "text_too_long"
  );
  assert.throws(
    () => core.award({ amount: 1, categoryId: "cat-kindness", description: "x".repeat(301) }),
    (err) => err.code === "text_too_long"
  );
  assert.throws(
    () =>
      core.save_daily_note({
        date: "2026-12-10",
        today: "2026-12-10",
        text: "z".repeat(2001),
        editor: "kid",
      }),
    (err) => err.code === "text_too_long"
  );
  assert.equal(port.getSaveCalls(), 0);

  // Attribute & textarea breakout payloads render strictly escaped
  const payload = `"></textarea><script>alert(1)</script><img src=x onerror="alert(1)">`;
  const openKid = kid.render({ state: { today: "2026-12-10" } });
  const afterNote = kid.handle_event({
    state: openKid.state,
    event: {
      kind: "submit",
      target: "daily-note-form",
      fields: { date: "2026-12-10", text: payload },
    },
  });
  assert.ok(!afterNote.html.includes("<script>alert(1)</script>"));
  assert.ok(!afterNote.html.includes(`"></textarea>`));
  assert.ok(afterNote.html.includes("&lt;/textarea&gt;&lt;script&gt;alert(1)&lt;/script&gt;"));

  // Locked parent action attempt fails closed with 0 saves
  port.reset();
  const lockedParent = parent.render({ state: { today: "2026-12-10" } });
  const bypass = parent.handle_event({
    state: lockedParent.state,
    event: {
      kind: "submit",
      target: "award-form",
      fields: { amount: "5", categoryId: "cat-kindness" },
    },
  });
  assert.equal(bypass.state.unlocked, false);
  assert.ok(bypass.state.pin_error);
  assert.equal(port.getSaveCalls(), 0);
});

test("Storage Adapter real-host boundary: reload persistence, >4 KiB payload, corrupt JSON, quota, CAS conflict, auto-relock & celebration handoff", () => {
  const backend = makeMemoryBackend();

  // 1. Cross-reload persistence + celebration handoff + auto-relock on switch to kid
  const fixedNow = () => new Date("2026-12-15T14:30:00Z");
  const shellA = createAppShell({ storageBackend: backend, nowFn: fixedNow });
  const initialKid = shellA.renderCurrent();
  assert.equal(initialKid.state.today, "2026-12-15");

  shellA.switchRole("parent");
  assert.equal(shellA.getParentUnlocked(), false);
  shellA.dispatch({ kind: "submit", target: "pin-form", fields: { pin: "1234" } });
  assert.equal(shellA.getParentUnlocked(), true);

  shellA.dispatch({
    kind: "submit",
    target: "category-create-form",
    fields: { name: "Act of Kindness" },
  });
  const afterAward = shellA.dispatch({
    kind: "submit",
    target: "award-form",
    fields: { amount: "32", categoryId: "cat-001", description: "Huge mission" },
  });
  assert.equal(afterAward.state.balance, 2);
  assert.equal(afterAward.state.celebration_level, "deposit");

  // Switching back to kid auto-relocks parent AND forwards deposit celebration!
  const kidAfterSwitch = shellA.switchRole("kid");
  assert.equal(shellA.getParentUnlocked(), false);
  assert.equal(kidAfterSwitch.state.balance, 2);
  assert.equal(kidAfterSwitch.state.celebration_level, "deposit");

  // Reload in a brand-new shell instance reads real persisted localStorage
  const shellReload = createAppShell({ storageBackend: backend, nowFn: fixedNow });
  const reloadedKid = shellReload.renderCurrent();
  assert.equal(reloadedKid.state.balance, 2);
  assert.equal(reloadedKid.state.events.length, 2);

  // 2. Large payload (> 4 KiB) round-trip
  const adapter = createLocalStorageAdapter(backend);
  const core = createCore(adapter);
  for (let i = 0; i < 65; i += 1) {
    core.award({
      amount: 1,
      categoryId: "cat-001",
      description: `Large payload verification mission number ${i} with extra details`,
    });
  }
  const serialized = backend.getItem(STORAGE_KEY);
  assert.ok(serialized.length > 4096, `Expected >4 KiB payload, got ${serialized.length} bytes`);
  const freshAdapter = createLocalStorageAdapter(backend);
  const freshCore = createCore(freshAdapter);
  assert.ok(freshCore.balance().balance >= 0);
  assert.ok(freshCore.history().events.length >= 67);

  // 3. Cross-tab CAS revision conflict fails closed
  const tab1 = createLocalStorageAdapter(backend);
  const tab2 = createLocalStorageAdapter(backend);
  tab1.load_world();
  tab2.load_world();
  tab1.write_config({ value: { parentPIN: "4321" } });
  assert.throws(
    () => tab2.write_config({ value: { parentPIN: "9999" } }),
    (err) => err.code === "storage_conflict"
  );
  assert.equal(tab1.read_config().value.parentPIN, "4321");

  // 4. Corrupt JSON fails closed without overwriting raw key
  const corruptBackend = makeMemoryBackend({ [STORAGE_KEY]: "{bad-json" });
  const corruptAdapter = createLocalStorageAdapter(corruptBackend);
  assert.throws(
    () => corruptAdapter.load_world(),
    (err) => err.code === "storage_corrupt"
  );
  assert.throws(
    () =>
      corruptAdapter.save_world({
        value: { events: [], categories: [], wishlist: [], dailyNotes: [] },
      }),
    (err) => err.code === "storage_corrupt"
  );
  assert.equal(corruptBackend.getItem(STORAGE_KEY), "{bad-json");

  // 5. QuotaExceededError fails closed preserving previous snapshot
  const quotaBackend = makeMemoryBackend();
  const baseAdapter = createLocalStorageAdapter(quotaBackend);
  baseAdapter.write_config({ value: { parentPIN: "2468" } });
  const beforeSnapshot = quotaBackend.getItem(STORAGE_KEY);
  const throwingBackend = {
    getItem: (k) => quotaBackend.getItem(k),
    setItem() {
      const err = new Error("Quota exceeded");
      err.name = "QuotaExceededError";
      throw err;
    },
  };
  const quotaAdapter = createLocalStorageAdapter(throwingBackend);
  quotaAdapter.load_world();
  assert.throws(
    () => quotaAdapter.write_config({ value: { parentPIN: "9999" } }),
    (err) => err.code === "storage_quota_exceeded"
  );
  assert.equal(quotaBackend.getItem(STORAGE_KEY), beforeSnapshot);

  // 6. Unavailable localStorage fails closed
  const brokenAdapter = createLocalStorageAdapter(null);
  assert.throws(
    () => brokenAdapter.load_world(),
    (err) => err.code === "storage_unavailable"
  );
});

import { createStaticServer } from "../../scripts/dev-server.mjs";

test("Phase 6.3 Regression #1: switchRole preserves 3-strike PIN lockout and keeps active parent unlocked", () => {
  const backend = makeMemoryBackend();
  const shell = createAppShell({
    storageBackend: backend,
    nowFn: () => new Date("2026-12-10T12:00:00Z"),
  });

  shell.switchRole("parent");
  for (let i = 0; i < 3; i += 1) {
    shell.dispatch({ kind: "submit", target: "pin-form", fields: { pin: "0000" } });
  }
  const lockedOut = shell.dispatch({ kind: "submit", target: "pin-form", fields: { pin: "1234" } });
  assert.equal(lockedOut.state.unlocked, false);
  assert.equal(lockedOut.state.pin_locked_out, true);

  // Clicking Parent tab or Kid -> Parent must NOT bypass session lockout
  const afterParentClick = shell.switchRole("parent");
  assert.equal(afterParentClick.state.pin_locked_out, true);
  assert.equal(afterParentClick.state.failed_pin_attempts, 3);
  const afterKidThenParent = (shell.switchRole("kid"), shell.switchRole("parent"));
  assert.equal(afterKidThenParent.state.pin_locked_out, true);
  const stillBlocked = shell.dispatch({ kind: "submit", target: "pin-form", fields: { pin: "1234" } });
  assert.equal(stillBlocked.state.unlocked, false);
  assert.equal(stillBlocked.state.pin_locked_out, true);

  // Fresh shell: clicking already-active Parent tab while unlocked must NOT re-lock
  const shell2 = createAppShell({
    storageBackend: makeMemoryBackend(),
    nowFn: () => new Date("2026-12-10T12:00:00Z"),
  });
  shell2.switchRole("parent");
  shell2.dispatch({ kind: "submit", target: "pin-form", fields: { pin: "1234" } });
  assert.equal(shell2.getParentUnlocked(), true);
  shell2.switchRole("parent");
  assert.equal(shell2.getParentUnlocked(), true);
});

test("Phase 6.3 Regression #2: deposit celebration precedence, MAX_SAFE_INTEGER IDs, parent deduct-form, strict validation & malformed URL 400", async () => {
  // 1. Deposit celebration is not downgraded by a smaller follow-up award before switching to Kid
  const backend = makeMemoryBackend();
  const shell = createAppShell({
    storageBackend: backend,
    nowFn: () => new Date("2026-12-10T12:00:00Z"),
  });
  shell.switchRole("parent");
  shell.dispatch({ kind: "submit", target: "pin-form", fields: { pin: "1234" } });
  shell.dispatch({ kind: "submit", target: "category-create-form", fields: { name: "Kindness" } });
  shell.dispatch({
    kind: "submit",
    target: "award-form",
    fields: { amount: "32", categoryId: "cat-001", description: "Cross 30" },
  });
  shell.dispatch({
    kind: "submit",
    target: "award-form",
    fields: { amount: "2", categoryId: "cat-001", description: "Small follow-up" },
  });
  const kidView = shell.switchRole("kid");
  assert.equal(kidView.state.celebration_level, "deposit");
  assert.equal(kidView.state.balance, 4);

  // 2. Parent deduct-form valid deduct, floor-at-zero rejection, and fractional rejection
  const port = makeTrackedPort();
  const core = createCore(port);
  const parent = createParentScreen(core, port);
  const open = parent.render({ state: { unlocked: true, today: "2026-12-10" } });
  const deducted = parent.handle_event({
    state: open.state,
    event: {
      kind: "submit",
      target: "deduct-form",
      fields: { amount: "4", categoryId: "cat-kindness", description: "Skipped reading" },
    },
  });
  assert.equal(deducted.state.balance, 8);
  assert.equal(deducted.state.deduct_error, null);

  port.reset();
  const floorRejected = parent.handle_event({
    state: deducted.state,
    event: {
      kind: "submit",
      target: "deduct-form",
      fields: { amount: "99", categoryId: "cat-kindness" },
    },
  });
  assert.ok(floorRejected.state.deduct_error);
  assert.equal(floorRejected.state.balance, 8);
  assert.equal(port.getSaveCalls(), 0);

  port.reset();
  const fracRejected = parent.handle_event({
    state: floorRejected.state,
    event: {
      kind: "submit",
      target: "deduct-form",
      fields: { amount: "1.5", categoryId: "cat-kindness" },
    },
  });
  assert.ok(fracRejected.state.deduct_error);
  assert.equal(port.getSaveCalls(), 0);

  // 3. MAX_SAFE_INTEGER IDs never infinite-loop in nextSequentialId
  const bigPort = makeTrackedPort({
    events: [
      { id: "evt-9007199254740991", timestamp: "2026-12-09T12:00:00Z", type: "award", amount: 5, categoryId: "cat-kindness" },
      { id: "evt-9007199254740992", timestamp: "2026-12-09T12:00:01Z", type: "award", amount: 5, categoryId: "cat-kindness" },
    ],
    categories: [{ id: "cat-kindness", name: "Act of Kindness", active: true }],
    wishlist: [],
    dailyNotes: [],
  });
  const bigCore = createCore(bigPort);
  const res = bigCore.award({ amount: 1, categoryId: "cat-kindness" });
  assert.equal(res.event.id, "evt-9007199254740993");

  // 4. Strict storage validation rejects tampered deposit amount !== 30 and pending item with costPoints
  const badDepositBackend = makeMemoryBackend({
    [STORAGE_KEY]: JSON.stringify({
      schema_version: 1,
      revision: 1,
      world: {
        events: [
          { id: "evt-1", timestamp: "2026-12-09T12:00:00Z", type: "award", amount: 60 },
          { id: "evt-2", timestamp: "2026-12-09T12:00:01Z", type: "deposit", amount: 50 },
        ],
        categories: [],
        wishlist: [],
        dailyNotes: [],
      },
      config: { parentPIN: "1234" },
    }),
  });
  assert.throws(
    () => createLocalStorageAdapter(badDepositBackend).load_world(),
    (err) => err.code === "storage_corrupt"
  );

  const badPendingBackend = makeMemoryBackend({
    [STORAGE_KEY]: JSON.stringify({
      schema_version: 1,
      revision: 1,
      world: {
        events: [],
        categories: [],
        wishlist: [{ id: "wish-1", name: "Rocket", status: "pending", costPoints: 10 }],
        dailyNotes: [],
      },
      config: { parentPIN: "1234" },
    }),
  });
  assert.throws(
    () => createLocalStorageAdapter(badPendingBackend).load_world(),
    (err) => err.code === "storage_corrupt"
  );

  // 5. Malformed percent-encoded URL returns HTTP 400 without crashing server
  const server = createStaticServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port: srvPort } = server.address();
  try {
    const resp = await fetch(`http://127.0.0.1:${srvPort}/%E0%A4%A`);
    assert.equal(resp.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
