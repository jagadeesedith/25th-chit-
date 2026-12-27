import React from "react";
import { Eye, Pencil, Trash2 } from "lucide-react";
import { deriveRecord, formatCurrency } from "../lib/finance.js";

const money = formatCurrency;

export default function HistoryTable({
  history,
  settings,
  readOnly = false,
  onView,
  onEdit,
  onDelete,
}) {
  const orderedHistory = [...history].sort(
    (a, b) => Number(a.month) - Number(b.month),
  );
  const visibleGroupCount = Math.max(
    settings.groups,
    ...orderedHistory.map((record) =>
      (record.groupBids || [record.group1Bid, record.group2Bid]).length,
    ),
  );
  const totalActualGiven = orderedHistory.reduce(
    (sum, record) => sum + Number(record.actualGivenPerPerson ?? 0),
    0,
  );
  const totalPaymentPerPerson = orderedHistory.reduce(
    (sum, record) =>
      sum + deriveRecord(record, settings).monthlyPaymentPerPerson,
    0,
  );

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>MONTH</th>
            <th>STARTING PRICE</th>
            {Array.from({ length: visibleGroupCount }, (_, index) => (
              <th key={index}>GROUP {index + 1} BID</th>
            ))}
            <th>TOTAL KASURU</th>
            <th>KASURU / PERSON</th>
            <th>ACTUAL GIVEN</th>
            <th>PAYMENT / PERSON</th>
            {!readOnly && <th>ACTIONS</th>}
          </tr>
        </thead>
        <tbody>
          {orderedHistory.map((record) => {
            const stats = deriveRecord(record, settings);
            const bidsForRecord =
              record.groupBids || [record.group1Bid, record.group2Bid];
            return (
              <tr key={record.month}>
                <td>
                  <span className="month-cell">
                    <b>{record.month}</b>
                    <span>Month</span>
                  </span>
                </td>
                <td>{money(record.startingPrice)}</td>
                {Array.from({ length: visibleGroupCount }, (_, index) => (
                  <td key={index}>
                    {bidsForRecord[index] === undefined
                      ? "—"
                      : money(bidsForRecord[index])}
                  </td>
                ))}
                <td>{money(stats.totalKasuru)}</td>
                <td>{money(stats.kasuruPerPerson)}</td>
                <td>{money(record.actualGivenPerPerson)}</td>
                <td className="green">
                  {money(stats.monthlyPaymentPerPerson)}
                </td>
                {!readOnly && (
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onView?.(record)}
                        title="View month"
                        aria-label={`View Month ${record.month}`}
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onEdit?.({ ...record })}
                        title="Edit month"
                        aria-label={`Edit Month ${record.month}`}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => onDelete?.(record.month)}
                        title="Delete month"
                        aria-label={`Delete Month ${record.month}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
          {!orderedHistory.length && (
            <tr>
              <td
                colSpan={
                  6 + visibleGroupCount + (readOnly ? 0 : 1)
                }
                className="empty"
              >
                No saved months yet. Start bidding or import an existing Excel
                workbook.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="history-total-row">
            <th scope="row" colSpan={visibleGroupCount + 4}>
              <strong>TOTAL</strong>
              <small>
                {orderedHistory.length} / {settings.totalMonths} months saved ·
                Per person
              </small>
            </th>
            <td>{money(totalActualGiven)}</td>
            <td>{money(totalPaymentPerPerson)}</td>
            {!readOnly && <td aria-hidden="true">—</td>}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
