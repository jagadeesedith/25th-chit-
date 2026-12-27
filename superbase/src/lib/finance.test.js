import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateIndividualProfit,
  calculateStartingPrice,
  DEFAULT_SETTINGS,
  deriveRecord,
  validateRecord,
  validateSettings,
} from "./finance.js";

test("starting price follows the configured month formula", () => {
  assert.equal(calculateStartingPrice(DEFAULT_SETTINGS, 1), 120000);
  assert.equal(calculateStartingPrice(DEFAULT_SETTINGS, 2), 114000);
  assert.equal(calculateStartingPrice(DEFAULT_SETTINGS, 3), 108000);
  assert.equal(calculateStartingPrice(DEFAULT_SETTINGS, 5), 96000);
});

test("two-group Kasuru and payout totals use the configured commission", () => {
  const record = {
    groupBids: [110000, 111000],
    commission: 2000,
    actualGivenPerPerson: 5400,
    settingsSnapshot: { ...DEFAULT_SETTINGS },
  };
  const result = deriveRecord(record);
  assert.equal(result.totalKasuru, 219000);
  assert.equal(result.kasuruPerPerson, 5475);
  assert.equal(result.totalDistributed, 216000);
  assert.equal(result.remainingKasuru, 3000);
  assert.equal(result.monthlyPaymentPerPerson, 14600);
  assert.equal(result.totalPayout, 579000);
});

test("group count changes recalculate equal membership, Kasuru, and payout", () => {
  const settings = { ...DEFAULT_SETTINGS, totalMembers: 60, groups: 3 };
  assert.deepEqual(validateSettings(settings), []);
  const result = deriveRecord({
    groupBids: [100000, 101000, 102000],
    commission: 2000,
    actualGivenPerPerson: 0,
    settingsSnapshot: { ...settings },
  });
  assert.equal(result.totalKasuru, 301000);
  assert.equal(result.kasuruPerPerson, 301000 / 60);
  assert.equal(result.totalPayout, 897000);
});

test("settings reject uneven group divisions and months outside the formula range", () => {
  assert.ok(
    validateSettings({ ...DEFAULT_SETTINGS, totalMembers: 41 }).some((error) =>
      error.includes("divide equally"),
    ),
  );
  assert.ok(
    validateSettings({ ...DEFAULT_SETTINGS, totalMonths: 21 }).some((error) =>
      error.includes("members per group"),
    ),
  );
});

test("record validation rejects below-start, at-limit, and excessive distributions", () => {
  const settings = { ...DEFAULT_SETTINGS };
  const record = {
    month: 3,
    startingPrice: 108000,
    groupBids: [108000, 108000],
    commission: 2000,
    actualGivenPerPerson: 0,
  };
  assert.deepEqual(validateRecord(record, settings), []);
  assert.ok(
    validateRecord({ ...record, groupBids: [107999, 108000] }, settings).some(
      (error) => error.includes("below"),
    ),
  );
  assert.ok(
    validateRecord({ ...record, groupBids: [400000, 108000] }, settings).some(
      (error) => error.includes("less than"),
    ),
  );
  assert.ok(
    validateRecord({ ...record, actualGivenPerPerson: 6000 }, settings).some(
      (error) => error.includes("cannot exceed"),
    ),
  );
});

test("individual profit uses actual per-person payments across the saved months", () => {
  const history = Array.from({ length: 20 }, (_, index) => ({
    month: index + 1,
    groupBids: [150000, 150000],
    commission: 2000,
    actualGivenPerPerson: 6900,
    settingsSnapshot: { ...DEFAULT_SETTINGS },
  }));
  const result = calculateIndividualProfit(history, 324000, DEFAULT_SETTINGS);
  assert.equal(result.totalPaid, 262000);
  assert.equal(result.profit, 62000);
});
