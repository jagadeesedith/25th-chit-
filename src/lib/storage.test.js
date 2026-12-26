import test from "node:test";
import assert from "node:assert/strict";
import { loadAppData, saveAppData } from "./storage.js";

test("settings, saved months, and in-progress bidding persist through the storage adapter", () => {
  const entries = new Map();
  globalThis.localStorage = {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
  const state = {
    settings: { currentMonth: 3 },
    history: [{ month: 1, group1Bid: 120500 }],
    draft: { month: 3, groupBids: [108500, 108000] },
    bids: [108500, 108000],
    winners: ["", ""],
    page: "kasuru",
  };
  saveAppData(state);
  const restored = loadAppData();
  assert.equal(restored.settings.currentMonth, 3);
  assert.equal(restored.history[0].month, 1);
  assert.deepEqual(restored.draft.groupBids, [108500, 108000]);
  assert.equal(restored.page, "kasuru");
  delete globalThis.localStorage;
});
