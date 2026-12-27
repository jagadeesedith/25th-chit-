import ExcelJS from "exceljs";
import * as XLSX from "xlsx";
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

export async function readImportFile(
  file,
  settings,
  history = []
) {
  if (!file) {
    throw new Error("Please select an Excel file.");
  }

  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
    throw new Error(
      "Please select an XLSX, XLS or CSV file."
    );
  }

  let workbook;

  try {
    const buffer = await file.arrayBuffer();

    workbook = XLSX.read(buffer, {
      type: "array",
      cellDates: true,
    });
  } catch (error) {
    console.error("Excel reading error:", error);

    throw new Error(
      "Unable to read the Excel file: " + error.message
    );
  }

  if (!workbook.SheetNames?.length) {
    throw new Error("No worksheets found.");
  }

  const sheetName =
    workbook.SheetNames.find(
      (name) =>
        name.trim().toLowerCase() === "monthly history"
    ) || workbook.SheetNames[0];

  const worksheet = workbook.Sheets[sheetName];

  const rows = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: null,
    blankrows: false,
    raw: true,
  });

  if (rows.length < 2) {
    throw new Error(
      "The worksheet contains no monthly records."
    );
  }

  const headers = rows[0].map(normalizedHeader);

  function getValue(row, aliases) {
    const index = headers.findIndex(
      (header) => aliases.includes(header)
    );

    return index === -1 ? null : row[index];
  }

  function numberOrNull(value) {
    if (
      value === null ||
      value === undefined ||
      String(value).trim() === ""
    ) {
      return null;
    }

    const number = Number(
      String(value).replace(/[₹,\s]/g, "")
    );

    return Number.isFinite(number)
      ? number
      : NaN;
  }

  const seenMonths = new Set();
  const result = [];

  for (let index = 1; index < rows.length; index++) {
    const row = rows[index];

    if (
      row.every(
        (value) => value === null || value === ""
      )
    ) {
      continue;
    }

    const month = numberOrNull(
      getValue(row, ["month", "monthnumber"])
    );

    const startingPrice = numberOrNull(
      getValue(row, ["startingprice", "startprice"])
    );

    const commission = numberOrNull(
      getValue(row, ["commission"])
    );

    const groupBids = Array.from(
      { length: settings.groups },
      (_, groupIndex) =>
        numberOrNull(
          getValue(row, [
            `group${groupIndex + 1}bid`,
            `group${groupIndex + 1}finalbid`,
            `group${groupIndex + 1}`,
          ])
        )
    );

    const groupWinners = Array.from(
      { length: settings.groups },
      (_, groupIndex) =>
        String(
          getValue(row, [
            `group${groupIndex + 1}winner`,
          ]) ?? ""
        )
    );

    let actualGivenPerPerson = numberOrNull(
      getValue(row, [
        "actualgivenperperson",
        "actualgivenperson",
        "actualgiven",
        "actualamountperperson",
      ])
    );

    const paymentPerPerson = numberOrNull(
      getValue(row, [
        "paymentperson",
        "paymentperperson",
        "monthlypaymentperson",
        "monthlypaymentperperson",
      ])
    );

    const totalDistributed = numberOrNull(
      getValue(row, [
        "totaldistributed",
        "actualkasurudistributed",
        "totalkasurudistributed",
        "actualdistribution",
      ])
    );

    if (
      actualGivenPerPerson === null &&
      Number.isFinite(totalDistributed)
    ) {
      actualGivenPerPerson =
        totalDistributed / settings.totalMembers;
    }

    if (
      actualGivenPerPerson === null &&
      Number.isFinite(paymentPerPerson)
    ) {
      actualGivenPerPerson =
        settings.monthlyPayment - paymentPerPerson;
    }

    const date = getValue(row, ["date", "paymentdate"]);

    const record = {
      month,
      startingPrice,
      groupBids,
      group1Bid: groupBids[0] ?? null,
      group2Bid: groupBids[1] ?? null,

      commission,
      actualGivenPerPerson,

      groupWinners,
      group1Winner: groupWinners[0] || "",
      group2Winner: groupWinners[1] || "",

      date: date instanceof Date
        ? date.toISOString()
        : date,

      settingsSnapshot: {
        ...settings,
        currentMonth: month,
      },

      importedOriginal: {
        startingPrice,
        groupBids,
        commission,
        actualGivenPerPerson,
        paymentPerPerson,
        totalDistributed,
        actualKasuruDistributed: totalDistributed,
      },
    };

    const errors = [];

    if (
      !Number.isInteger(month) ||
      month < 1 ||
      month > settings.totalMonths
    ) {
      errors.push("Invalid month number.");
    }

    if (!Number.isFinite(startingPrice)) {
      errors.push("Starting price is missing or invalid.");
    }

    if (!Number.isFinite(commission)) {
      errors.push("Commission is missing or invalid.");
    }

    if (!Number.isFinite(actualGivenPerPerson)) {
      errors.push("Actual Kasuru amount is missing or invalid.");
    }

    if (
      groupBids.some(
        (bid) => !Number.isFinite(bid)
      )
    ) {
      errors.push(
        "One or more group bids are missing. Original bidding amounts are required."
      );
    }

    if (
      Number.isFinite(paymentPerPerson) &&
      Number.isFinite(actualGivenPerPerson) &&
      Math.abs(
        paymentPerPerson +
        actualGivenPerPerson -
        settings.monthlyPayment
      ) > 0.01
    ) {
      errors.push(
        "Monthly payment and Kasuru do not match the configured installment."
      );
    }

    if (errors.length === 0) {
      errors.push(
        ...validateRecord(record, settings)
      );
    }

    if (seenMonths.has(month)) {
      errors.push(
        `Month ${month} appears more than once.`
      );
    }

    seenMonths.add(month);

    result.push({
      line: index + 1,
      record,
      errors,

      duplicate: history.some(
        (saved) => Number(saved.month) === month
      ),

      calculated:
        errors.length === 0
          ? deriveRecord(record, settings)
          : null,
    });
  }

  if (!result.length) {
    throw new Error("No monthly records found.");
  }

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
