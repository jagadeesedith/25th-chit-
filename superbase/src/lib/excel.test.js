import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { DEFAULT_SETTINGS } from "./finance.js";
import { createWorkbook, readImportFile } from "./excel.js";

async function workbookFile(rows) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Monthly");
  rows.forEach((row) => sheet.addRow(row));
  const buffer = await workbook.xlsx.writeBuffer();
  return {
    name: "monthly-records.xlsx",
    arrayBuffer: async () =>
      buffer.buffer.slice(
        buffer.byteOffset,
        buffer.byteOffset + buffer.byteLength,
      ),
  };
}

test("Excel import derives per-person distribution from imported total and keeps original inputs", async () => {
  const file = await workbookFile([
    [
      "Month",
      "Starting Price",
      "Group 1 Bid",
      "Group 2 Bid",
      "Commission",
      "Actual Kasuru distributed",
    ],
    [3, 108000, 110000, 111000, 2000, 216000],
  ]);
  const [row] = await readImportFile(file, DEFAULT_SETTINGS, []);
  assert.deepEqual(row.errors, []);
  assert.equal(row.record.actualGivenPerPerson, 5400);
  assert.equal(row.record.importedOriginal.actualKasuruDistributed, 216000);
  assert.equal(row.calculated.totalKasuru, 219000);
  assert.equal(row.calculated.remainingKasuru, 3000);
});

test("Excel import reports invalid and repeated months before any rows are saved", async () => {
  const file = await workbookFile([
    [
      "Month",
      "Starting Price",
      "Group 1 Bid",
      "Group 2 Bid",
      "Commission",
      "Actual Given / Person",
    ],
    [3, 108000, 110000, 111000, 2000, 5400],
    [3, 108000, 107000, 111000, 2000, 5400],
  ]);
  const rows = await readImportFile(file, DEFAULT_SETTINGS, [{ month: 3 }]);
  assert.equal(rows[0].duplicate, true);
  assert.equal(rows[0].errors.length, 0);
  assert.ok(
    rows[1].errors.some((error) => error.includes("below the starting price")),
  );
  assert.ok(
    rows[1].errors.some((error) => error.includes("appears more than once")),
  );
});

test("Excel export includes all five formatted worksheets and calculated values", async () => {
  const record = {
    month: 3,
    startingPrice: 108000,
    groupBids: [110000, 111000],
    commission: 2000,
    actualGivenPerPerson: 5400,
    settingsSnapshot: { ...DEFAULT_SETTINGS },
  };
  const workbook = createWorkbook(DEFAULT_SETTINGS, [record], {
    memberNumber: 7,
    totalPaid: 14600,
    payout: 324000,
    profit: 309400,
  });
  assert.deepEqual(
    workbook.worksheets.map((sheet) => sheet.name),
    [
      "Monthly History",
      "Bidding Details",
      "Kasuru Calculation",
      "Individual Profit Calculation",
      "Admin Settings",
    ],
  );
  const history = workbook.getWorksheet("Monthly History");
  assert.equal(history.getRow(2).getCell(6).value, 219000);
  assert.equal(history.getRow(2).getCell(11).value, 579000);
  assert.equal(
    history.getRow(2).getCell(2).numFmt,
    '"₹"#,##0.00;[Red]-"₹"#,##0.00',
  );
  assert.equal(history.views[0].ySplit, 1);
  const buffer = await workbook.xlsx.writeBuffer();
  const reloaded = new ExcelJS.Workbook();
  await reloaded.xlsx.load(buffer);
  assert.equal(reloaded.worksheets.length, 5);
  assert.equal(
    reloaded.getWorksheet("Monthly History").getRow(2).getCell(6).value,
    219000,
  );
});
