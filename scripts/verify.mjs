import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createStaticServer } from "./dev-server.mjs";
import { createAppShell, STORAGE_KEY } from "../src/storage-adapter/adapter.js";

function createDiskStorage(filePath) {
  return {
    getItem(key) {
      if (!fs.existsSync(filePath)) return null;
      const bag = JSON.parse(fs.readFileSync(filePath, "utf8"));
      return key in bag ? bag[key] : null;
    },
    setItem(key, value) {
      const bag = fs.existsSync(filePath) ? JSON.parse(fs.readFileSync(filePath, "utf8")) : {};
      bag[key] = String(value);
      fs.writeFileSync(filePath, JSON.stringify(bag), "utf8");
    },
  };
}

async function verifyRealHttpServer() {
  const server = createStaticServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200, "GET / must return 200");
    const html = await htmlRes.text();
    assert.ok(html.includes('id="app-root"'), "index.html must mount #app-root");
    assert.ok(!html.includes("https://"), "Zero external network/CDN scripts allowed");

    for (const asset of [
      "/styles.css",
      "/app.js",
      "/src/core/engine.js",
      "/src/kid-screen/screen.js",
      "/src/parent-screen/screen.js",
      "/src/storage-adapter/adapter.js",
    ]) {
      const res = await fetch(`${baseUrl}${asset}`);
      assert.equal(res.status, 200, `Expected 200 for ${asset}`);
    }

    const traversal = await fetch(`${baseUrl}/src/../../package.json`);
    assert.equal(traversal.status, 404, "Path traversal must return 404");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function verifyEndToEndJourneysOnDisk() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cosmopoints-verify-"));
  const storeFile = path.join(tmpDir, "localstorage.json");

  try {
    const diskStorage = createDiskStorage(storeFile);
    const liveNow = () => new Date();

    // Journey J4: Parent unlocks with PIN, creates category
    const shell = createAppShell({ storageBackend: diskStorage, nowFn: liveNow });
    const freshKid = shell.renderCurrent();
    assert.equal(freshKid.state.empty_history, true);
    assert.equal(freshKid.state.empty_wishlist, true);
    assert.equal(freshKid.state.empty_note, true);

    shell.switchRole("parent");
    assert.equal(shell.getParentUnlocked(), false);
    shell.dispatch({ kind: "submit", target: "pin-form", fields: { pin: "9999" } });
    assert.equal(shell.getParentUnlocked(), false);
    shell.dispatch({ kind: "submit", target: "pin-form", fields: { pin: "1234" } });
    assert.equal(shell.getParentUnlocked(), true);

    shell.dispatch({
      kind: "submit",
      target: "category-create-form",
      fields: { name: "Act of Kindness" },
    });

    // Journey J1: Award 28, then award 5 -> deposit +$5, balance 3, celebration forwarded to kid
    shell.dispatch({
      kind: "submit",
      target: "award-form",
      fields: { amount: "28", categoryId: "cat-001", description: "Week of kindness" },
    });
    const depositRes = shell.dispatch({
      kind: "submit",
      target: "award-form",
      fields: { amount: "5", categoryId: "cat-001", description: "<script>alert(1)</script>" },
    });
    assert.equal(depositRes.state.balance, 3);
    assert.equal(depositRes.state.celebration_level, "deposit");
    assert.ok(!depositRes.html.includes("<script>alert(1)</script>"));

    // Auto-relock on switch to kid + celebration handoff
    const kidView = shell.switchRole("kid");
    assert.equal(shell.getParentUnlocked(), false);
    assert.equal(kidView.state.balance, 3);
    assert.equal(kidView.state.celebration_level, "deposit");

    // Journey J2: Wishlist add -> parent price -> kid redeem after earning enough
    shell.dispatch({
      kind: "submit",
      target: "wishlist-add-form",
      fields: { name: "Lego rocket", kidNote: "Mars launchpad" },
    });
    shell.switchRole("parent");
    shell.dispatch({ kind: "submit", target: "pin-form", fields: { pin: "1234" } });
    shell.dispatch({
      kind: "submit",
      target: "wishlist-price-form",
      fields: { wishlistItemId: "wish-001", costPoints: "20" },
    });
    shell.dispatch({
      kind: "submit",
      target: "award-form",
      fields: { amount: "22", categoryId: "cat-001", description: "Bonus chores" },
    });
    shell.switchRole("kid");
    const afterRedeem = shell.dispatch({
      kind: "button",
      target: "redeem-wish-001",
      value: null,
    });
    assert.equal(afterRedeem.state.balance, 5);
    assert.equal(afterRedeem.state.wishlist[0].status, "redeemed");

    // Journey J3: Daily note saved with live host date
    const afterNote = shell.dispatch({
      kind: "submit",
      target: "daily-note-form",
      fields: { text: "Mastering space math today" },
    });
    assert.equal(afterNote.state.today_note.lastEditedBy, "kid");

    // Cold reload from disk verifies persistence
    const reloadedShell = createAppShell({ storageBackend: diskStorage, nowFn: liveNow });
    const reloaded = reloadedShell.renderCurrent();
    assert.equal(reloaded.state.balance, 5);
    assert.equal(reloaded.state.wishlist[0].status, "redeemed");
    assert.equal(reloaded.state.today_note.text, "Mastering space math today");
    assert.ok(diskStorage.getItem(STORAGE_KEY).includes("cosmopoints") || diskStorage.getItem(STORAGE_KEY).includes("Lego rocket"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await verifyRealHttpServer();
verifyEndToEndJourneysOnDisk();
console.log("VERIFY OK: real HTTP server + unmocked J1-J4 disk-backed journeys passed.");
