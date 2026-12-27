import ExcelJS from "exceljs";
import { deriveRecord, validateRecord } from "./finance.js";

const HEADER_ALIASES = {
  month: ["month", "monthnumber"],
  startingPrice: ["startingprice", "startprice"],
  group1Bid: ["group1bid", "group1finalbid", "group1"],
  group2Bid: ["group2bid", "group2finalbid", "group2"],
  commission: ["commission"],
  totalDistributed: [
    "actualkasurudistributed",
    "actualdistribution",
    "totaldistributed",
    "totalkasurudistributed",
  ],
  actualPerPerson: [
    "actualgivenperperson",
    "actualgivenperson",
    "actualgiven",
    "actualamountperperson",
  ],
};

function normalizedHeader(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "")
    .replace(/[₹/()]/g, "");
}

function cellValue(value) {
  if (value && typeof value === "object") {
    if (value.result !== undefined) return value.result;
    if (value.text !== undefined) return value.text;
    if (Array.isArray(value.richText))
      return value.richText.map((part) => part.text).join("");
  }
  return value ?? "";
}

function numericValue(value) {
  if (typeof value === "number") return value;
  const cleaned = String(value ?? "").replace(/[₹,\s]/g, "");
  return cleaned === "" ? NaN : Number(cleaned);
}

export async function readImportFile(file, settings, history) {
  if (settings.groups !== 2) {
    throw new Error(
      "The requested import format contains Group 1 and Group 2 only. Set Number of groups to 2 before importing.",
    );
  }
  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    throw new Error(
      "ExcelJS import requires an .xlsx workbook. Save legacy .xls or CSV files as .xlsx first.",
    );
  }
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2) {
    throw new Error(
      "The workbook's first worksheet must contain a header row and at least one data row.",
    );
  }
  const headers = sheet.getRow(1).values.slice(1).map(cellValue);
  const required = [
    "month",
    "startingPrice",
    "group1Bid",
    "group2Bid",
    "commission",
  ];
  const missing = required.filter(
    (key) =>
      !headers.some((header) =>
        HEADER_ALIASES[key].includes(normalizedHeader(header)),
      ),
  );
  const hasDistribution = headers.some((header) =>
    [
      ...HEADER_ALIASES.totalDistributed,
      ...HEADER_ALIASES.actualPerPerson,
    ].includes(normalizedHeader(header)),
  );
  if (missing.length || !hasDistribution) {
    const labels = {
      month: "Month",
      startingPrice: "Starting price",
      group1Bid: "Group 1 bid",
      group2Bid: "Group 2 bid",
      commission: "Commission",
    };
    const absent = missing.map((key) => labels[key]);
    if (!hasDistribution)
      absent.push("Actual Kasuru distributed or actual given per person");
    throw new Error(
      `Missing required column${absent.length > 1 ? "s" : ""}: ${absent.join(", ")}.`,
    );
  }

  const valueFor = (row, field) => {
    const aliases = HEADER_ALIASES[field];
    const index = headers.findIndex((header) =>
      aliases.includes(normalizedHeader(header)),
    );
    return index < 0 ? undefined : cellValue(row.getCell(index + 1).value);
  };
  const seenMonths = new Set();
  const result = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    if (row.values.slice(1).every((value) => cellValue(value) === "")) continue;
    const month = numericValue(valueFor(row, "month"));
    const startingPrice = numericValue(valueFor(row, "startingPrice"));
    const group1Bid = numericValue(valueFor(row, "group1Bid"));
    const group2Bid = numericValue(valueFor(row, "group2Bid"));
    const commission = numericValue(valueFor(row, "commission"));
    const givenCell = valueFor(row, "actualPerPerson");
    const distributedCell = valueFor(row, "totalDistributed");
    const actualGivenPerPerson =
      givenCell !== undefined && givenCell !== ""
        ? numericValue(givenCell)
        : numericValue(distributedCell) / settings.totalMembers;

    const record = {
      month,
      startingPrice,
      group1Bid,
      group2Bid,
      groupBids: [group1Bid, group2Bid],
      commission,
      actualGivenPerPerson,
      group1Winner: "",
      group2Winner: "",
      groupWinners: ["", ""],
      settingsSnapshot: {
        totalMembers: settings.totalMembers,
        groups: settings.groups,
        totalMonths: settings.totalMonths,
        groupAmount: settings.groupAmount,
        monthlyPayment: settings.monthlyPayment,
      },
      importedOriginal: {
        startingPrice,
        group1Bid,
        group2Bid,
        commission,
        actualKasuruDistributed:
          distributedCell !== undefined && distributedCell !== ""
            ? numericValue(distributedCell)
            : actualGivenPerPerson * settings.totalMembers,
      },
    };
    const errors = validateRecord(record, settings);
    if (seenMonths.has(month))
      errors.push(`Month ${month} appears more than once in this workbook.`);
    seenMonths.add(month);
    result.push({
      line: rowNumber,
      record,
      errors,
      duplicate: history.some((saved) => Number(saved.month) === month),
      calculated: deriveRecord(record, settings),
    });
  }
  if (!result.length)
    throw new Error("The worksheet contains no monthly data rows.");
  return result;
}

export function createWorkbook(settings, history, memberCalculation) {
  const rows = [...history].sort((a, b) => a.month - b.month);
  const maxGroups = Math.max(
    settings.groups,
    ...rows.map(
      (record) =>
        (record.groupBids || [record.group1Bid, record.group2Bid]).length,
    ),
  );
  const groupBidHeaders = Array.from(
    { length: maxGroups },
    (_, index) => `Group ${index + 1} Bid`,
  );
  const detailRows = rows.map((record) => {
    const stats = deriveRecord(record, settings);
    const groupData = Object.fromEntries(
      stats.groupBids.flatMap((bid, index) => [
        [`Group ${index + 1} Bid`, bid],
        [
          `Group ${index + 1} Winner`,
          record.groupWinners?.[index] ||
            (index === 0 ? record.group1Winner : record.group2Winner) ||
            "",
        ],
        [`Group ${index + 1} Payout`, stats.groupPayouts[index]],
      ]),
    );
    return {
      Month: record.month,
      "Starting Price": record.startingPrice,
      ...groupData,
    };
  });
  const kasuruRows = rows.map((record) => {
    const stats = deriveRecord(record, settings);
    const bids = Object.fromEntries(
      stats.groupBids.map((bid, index) => [`Group ${index + 1} Bid`, bid]),
    );
    return {
      Month: record.month,
      ...bids,
      Commission: record.commission,
      "Total Kasuru": stats.totalKasuru,
      "Kasuru / Person": stats.kasuruPerPerson,
      "Actual Given / Person": stats.actualGivenPerPerson,
      "Total Distributed": stats.totalDistributed,
      "Remaining Kasuru": stats.remainingKasuru,
      "Monthly Payment / Person": stats.monthlyPaymentPerPerson,
    };
  });
  const monthlyRows = rows.map((record) => {
    const stats = deriveRecord(record, settings);
    const bids = Object.fromEntries(
      stats.groupBids.map((bid, index) => [`Group ${index + 1} Bid`, bid]),
    );
    return {
      Month: record.month,
      "Starting Price": record.startingPrice,
      ...bids,
      Commission: record.commission,
      "Total Kasuru": stats.totalKasuru,
      "Kasuru / Person": stats.kasuruPerPerson,
      "Actual Given / Person": stats.actualGivenPerPerson,
      "Monthly Payment / Person": stats.monthlyPaymentPerPerson,
      "Total Actual Payments": stats.totalActualPayments,
      "Total Chit Payout": stats.totalPayout,
    };
  });
  const memberRows = [
    {
      "Member Number": memberCalculation.memberNumber,
      "Total Paid": memberCalculation.totalPaid,
      "Actual Payout": memberCalculation.payout,
      Profit: memberCalculation.profit,
    },
  ];
  const settingRows = Object.entries(settings).map(([Setting, Value]) => ({
    Setting,
    Value,
  }));
  const headers = {
    "Monthly History": [
      "Month",
      "Starting Price",
      ...groupBidHeaders,
      "Commission",
      "Total Kasuru",
      "Kasuru / Person",
      "Actual Given / Person",
      "Monthly Payment / Person",
      "Total Actual Payments",
      "Total Chit Payout",
    ],
    "Bidding Details": [
      "Month",
      "Starting Price",
      ...Array.from({ length: maxGroups }, (_, index) => [
        `Group ${index + 1} Bid`,
        `Group ${index + 1} Winner`,
        `Group ${index + 1} Payout`,
      ]).flat(),
    ],
    "Kasuru Calculation": [
      "Month",
      ...groupBidHeaders,
      "Commission",
      "Total Kasuru",
      "Kasuru / Person",
      "Actual Given / Person",
      "Total Distributed",
      "Remaining Kasuru",
      "Monthly Payment / Person",
    ],
    "Individual Profit Calculation": [
      "Member Number",
      "Total Paid",
      "Actual Payout",
      "Profit",
    ],
    "Admin Settings": ["Setting", "Value"],
  };
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ChitFlow";
  workbook.subject = "Chit bidding, Kasuru, and member profit records";
  workbook.created = new Date();
  const sheets = [
    ["Monthly History", monthlyRows],
    ["Bidding Details", detailRows],
    ["Kasuru Calculation", kasuruRows],
    ["Individual Profit Calculation", memberRows],
    ["Admin Settings", settingRows],
  ];
  sheets.forEach(([name, data]) => {
    const worksheet = workbook.addWorksheet(name, {
      properties: { tabColor: { argb: "FFD3FA62" } },
    });
    const columnHeaders = headers[name];
    worksheet.columns = columnHeaders.map((header) => ({
      header,
      key: header,
      width: Math.min(34, Math.max(16, header.length + 2)),
    }));
    worksheet.views = [{ state: "frozen", ySplit: 1 }];
    worksheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: columnHeaders.length },
    };
    const headerRow = worksheet.getRow(1);
    headerRow.height = 25;
    headerRow.eachCell((cell) => {
      cell.font = {
        name: "Aptos",
        bold: true,
        color: { argb: "FFFFFFFF" },
        size: 10,
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF17221C" },
      };
      cell.alignment = { vertical: "middle", wrapText: true };
    });
    data.forEach((row) => {
      const excelRow = worksheet.addRow(row);
      excelRow.eachCell((cell) => {
        cell.font = { name: "Aptos", color: { argb: "FF17202A" }, size: 10 };
        cell.border = {
          bottom: { style: "hair", color: { argb: "FFD8DEE8" } },
        };
      });
    });
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) {
        row.eachCell((cell, columnNumber) => {
          const header = columnHeaders[columnNumber - 1];
          const settingName =
            name === "Admin Settings" && header === "Value"
              ? data[rowNumber - 2]?.Setting
              : "";
          const isCurrency =
            /bid|payout|price|commission|kasuru|distributed|payment|paid|profit|given/i.test(
              header,
            ) ||
            (header === "Value" &&
              ["groupAmount", "monthlyPayment", "commission"].includes(
                settingName,
              ));
          if (isCurrency && typeof cell.value === "number")
            cell.numFmt = '"₹"#,##0.00;[Red]-"₹"#,##0.00';
        });
      }
    });
    worksheet.views = [{ state: "frozen", ySplit: 1, xSplit: 1 }];
  });

  return workbook;
}

export async function exportWorkbook(settings, history, memberCalculation) {
  const workbook = createWorkbook(settings, history, memberCalculation);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "ChitFlow-Monthly-Records.xlsx";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
