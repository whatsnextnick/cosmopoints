import test from "node:test";
import assert from "node:assert/strict";
import {
  createCore,
  deriveBalance,
  DEPOSIT_THRESHOLD,
} from "../src/core/engine.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePort(seedWorld) {
  let stored = JSON.parse(JSON.stringify(seedWorld));
  let saves = 0;
  return {
    getWorld: () => JSON.parse(JSON.stringify(stored)),
    getSaves: () => saves,
    resetSaves() {
      saves = 0;
    },
    load_world() {
      return { value: JSON.parse(JSON.stringify(stored)) };
    },
    save_world({ value }) {
      saves += 1;
      stored = JSON.parse(JSON.stringify(value));
      return { value };
    },
  };
}

test("Formal Tier 1 (Finite Exhaustive Grid): floor-at-zero & unchanged-state guard over balances 0..65 x deduct 1..70", () => {
  for (let bal = 0; bal <= 65; bal += 1) {
    for (let amt = 1; amt <= 70; amt += 1) {
      const initialEvents =
        bal > 0
          ? [{ id: "evt-001", timestamp: "2026-12-09T12:00:00Z", type: "award", amount: bal, categoryId: "cat-1" }]
          : [];
      const port = makePort({
        events: initialEvents,
        categories: [{ id: "cat-1", name: "Kindness", active: true }],
        wishlist: [],
        dailyNotes: [],
      });
      const core = createCore(port);

      if (amt > bal) {
        assert.throws(
          () => core.deduct({ amount: amt, categoryId: "cat-1" }),
          (err) => err.code === "insufficient_balance"
        );
        assert.equal(port.getSaves(), 0, `Rejected deduct (${bal} - ${amt}) must make 0 saves`);
        assert.equal(deriveBalance(port.getWorld().events), bal);
      } else {
        const res = core.deduct({ amount: amt, categoryId: "cat-1" });
        assert.equal(res.balance, bal - amt);
        assert.ok(res.balance >= 0);
        assert.equal(port.getSaves(), 1);
        assert.equal(deriveBalance(port.getWorld().events), res.balance);
      }
    }
  }
});

test("Formal Tier 1 (Finite Exhaustive Grid): single-fire 30-pt deposit crossing & conservation over balances 0..65 x award 1..40", () => {
  for (let bal = 0; bal <= 65; bal += 1) {
    for (let amt = 1; amt <= 40; amt += 1) {
      const initialEvents =
        bal > 0
          ? [{ id: "evt-001", timestamp: "2026-12-09T12:00:00Z", type: "award", amount: bal, categoryId: "cat-1" }]
          : [];
      const port = makePort({
        events: initialEvents,
        categories: [{ id: "cat-1", name: "Kindness", active: true }],
        wishlist: [],
        dailyNotes: [],
      });
      const core = createCore(port);
      const res = core.award({ amount: amt, categoryId: "cat-1" });
      const events = port.getWorld().events;
      const deposits = events.filter((e) => e.type === "deposit");

      assert.equal(port.getSaves(), 1);
      assert.equal(deriveBalance(events), res.balance);
      assert.ok(res.balance >= 0);

      if (bal + amt >= DEPOSIT_THRESHOLD) {
        assert.equal(res.deposit_triggered, true);
        assert.equal(res.deposit_bonus_label, "+$5");
        assert.equal(deposits.length, 1, `Expected single-fire deposit for ${bal} + ${amt}`);
        assert.equal(res.balance, bal + amt - DEPOSIT_THRESHOLD);
      } else {
        assert.equal(res.deposit_triggered, false);
        assert.equal(res.deposit_event, null);
        assert.equal(deposits.length, 0);
        assert.equal(res.balance, bal + amt);
      }
    }
  }
});

test("Formal Tier 1 (Seeded PRNG Fuzz): 300 randomized multi-step worlds preserve conservation, append-only history, affordability, and 0-save refusals", () => {
  const rng = mulberry32(0xc05a0001);

  for (let w = 0; w < 300; w += 1) {
    const port = makePort({
      events: [],
      categories: [{ id: "cat-1", name: "Kindness", active: true }],
      wishlist: [],
      dailyNotes: [{ date: "2026-12-09", text: "Seeded past note", lastEditedBy: "parent" }],
    });
    const core = createCore(port);
    let prevEventSnapshot = [];

    for (let step = 0; step < 25; step += 1) {
      const beforeWorld = port.getWorld();
      const beforeBal = deriveBalance(beforeWorld.events);
      port.resetSaves();

      const roll = Math.floor(rng() * 6);
      let mutated = false;

      try {
        if (roll === 0) {
          const amt = Math.floor(rng() * 45) - 2; // includes invalid <= 0
          core.award({ amount: amt, categoryId: "cat-1" });
          mutated = true;
        } else if (roll === 1) {
          const amt = Math.floor(rng() * (beforeBal + 12)) - 1; // includes > balance and <= 0
          core.deduct({ amount: amt, categoryId: "cat-1" });
          mutated = true;
        } else if (roll === 2) {
          core.add_wishlist_item({ name: `Item ${step}` });
          mutated = true;
        } else if (roll === 3 && beforeWorld.wishlist.length > 0) {
          const idx = Math.floor(rng() * beforeWorld.wishlist.length);
          const cost = Math.floor(rng() * 40) - 2;
          core.price_wishlist_item({ wishlistItemId: beforeWorld.wishlist[idx].id, costPoints: cost });
          mutated = true;
        } else if (roll === 4 && beforeWorld.wishlist.length > 0) {
          const idx = Math.floor(rng() * beforeWorld.wishlist.length);
          const target = beforeWorld.wishlist[idx];
          const res = core.redeem_wishlist_item({ wishlistItemId: target.id });
          assert.equal(res.balance, beforeBal - target.costPoints);
          mutated = true;
        } else if (roll === 5) {
          const date = rng() < 0.5 ? "2026-12-10" : "2026-12-09";
          core.save_daily_note({
            date,
            today: "2026-12-10",
            text: `Reflection ${step}`,
            editor: rng() < 0.5 ? "kid" : "parent",
          });
          mutated = true;
        }
      } catch (_err) {
        // Rejected operation must perform 0 saves and leave world byte-identical
        assert.equal(port.getSaves(), 0);
        assert.deepEqual(port.getWorld(), beforeWorld);
      }

      const afterWorld = port.getWorld();
      const afterBal = deriveBalance(afterWorld.events);

      // Invariant 1: Balance non-negative & matches core.balance()
      assert.ok(afterBal >= 0, `Balance went negative: ${afterBal}`);
      assert.equal(core.balance().balance, afterBal);

      // Invariant 2: Events strictly append-only with unique IDs
      assert.ok(afterWorld.events.length >= prevEventSnapshot.length);
      for (let i = 0; i < prevEventSnapshot.length; i += 1) {
        assert.deepEqual(afterWorld.events[i], prevEventSnapshot[i]);
      }
      const ids = new Set(afterWorld.events.map((e) => e.id));
      assert.equal(ids.size, afterWorld.events.length);

      // Invariant 3: Past daily note (2026-12-09) never altered
      const pastNote = afterWorld.dailyNotes.find((n) => n.date === "2026-12-09");
      assert.equal(pastNote.text, "Seeded past note");

      if (mutated) {
        assert.equal(port.getSaves(), 1);
      }
      prevEventSnapshot = afterWorld.events;
    }
  }
});
