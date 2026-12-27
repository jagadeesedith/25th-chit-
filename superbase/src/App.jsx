import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeIndianRupee,
  CalendarDays,
  Check,
  ChevronRight,
  CircleHelp,
  Eye,
  FileSpreadsheet,
  Gavel,
  History,
  IndianRupee,
  Pencil,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Upload,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  calculateIndividualProfit,
  calculateStartingPrice,
  deriveRecord,
  formatCurrency,
  membersPerGroup,
  nextUnrecordedMonth,
  validateRecord,
  validateSettings,
} from "./lib/finance.js";
import { loadAppData, saveAppData } from "./lib/storage.js";

const money = formatCurrency;

function makeDefaultData() {
  const saved = loadAppData();
  const start = calculateStartingPrice(
    saved.settings,
    saved.settings.currentMonth,
  );
  const savedBids = Array.isArray(saved.bids) ? saved.bids : [];
  return {
    ...saved,
    bids:
      savedBids.length === saved.settings.groups
        ? savedBids
        : Array(saved.settings.groups).fill(start),
    winners: Array.from(
      { length: saved.settings.groups },
      (_, index) => saved.winners[index] || "",
    ),
    page: ["bidding", "kasuru", "history"].includes(saved.page)
      ? saved.page
      : "bidding",
  };
}

export default function App({ initialData, onChange, cloudStatus, onExit }) {
  const [data, setData] = useState(() => initialData || makeDefaultData());
  const [notice, setNotice] = useState(null);
  const [modal, setModal] = useState("");
  const [editingRecord, setEditingRecord] = useState(null);
  const [viewingRecord, setViewingRecord] = useState(null);
  const [importRows, setImportRows] = useState(null);
  const [replaceDuplicates, setReplaceDuplicates] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const fileInput = useRef(null);
  const { settings, history, draft, bids, winners } = data;
  const month = Number(settings.currentMonth);
  const startPrice = calculateStartingPrice(settings, month);
  const draftSettings = draft?.settingsSnapshot || settings;
  const draftStats = draft ? deriveRecord(draft, draftSettings) : null;

  useEffect(() => {
    try {
      if (onChange) onChange(data);
      else saveAppData(data);
    } catch (error) {
      setNotice({ type: "error", text: error.message });
    }
  }, [data]);

  const orderedHistory = useMemo(
    () => [...history].sort((a, b) => Number(a.month) - Number(b.month)),
    [history],
  );
  const visibleGroupCount = Math.max(
    settings.groups,
    ...orderedHistory.map(
      (record) =>
        (record.groupBids || [record.group1Bid, record.group2Bid]).length,
    ),
  );
  const summary = useMemo(
    () =>
      orderedHistory.reduce(
        (result, record) => {
          const stats = deriveRecord(record, settings);
          result.actualPayments += stats.totalActualPayments;
          result.distributed += stats.totalDistributed;
          result.payouts += stats.totalPayout;
          return result;
        },
        { actualPayments: 0, distributed: 0, payouts: 0 },
      ),
    [orderedHistory, settings],
  );
  const groupDifference = summary.payouts - summary.actualPayments;
  const memberProfitCalculation = calculateIndividualProfit(
    orderedHistory,
    data.memberPayout,
    settings,
  );
  const memberTotalPaid = memberProfitCalculation.totalPaid;
  const memberPayout = memberProfitCalculation.payout ?? 0;
  const memberNumber = Number(data.memberNumber);
  const memberSelectedValid =
    Number.isInteger(memberNumber) &&
    memberNumber >= 1 &&
    memberNumber <= settings.totalMembers;
  const memberPayoutValid = memberProfitCalculation.payout !== null;
  const memberProfit =
    memberPayoutValid && memberSelectedValid
      ? memberProfitCalculation.profit
      : null;
  const monthComplete = history.some(
    (record) => Number(record.month) === month,
  );
  const allMonthsComplete = history.length >= settings.totalMonths;

  function update(patch) {
    setData((current) => ({
      ...current,
      ...((patch.bids || patch.winners || patch.settings) && !("draft" in patch)
        ? {
            draft: null,
            actualInput: "",
            ...(current.page === "kasuru" ? { page: "bidding" } : {}),
          }
        : {}),
      ...patch,
    }));
  }

  function setNoticeText(text, type = "success") {
    setNotice({ text, type });
  }

  function changeBid(groupIndex, amount) {
    const updated = [...bids];
    const next = Number(updated[groupIndex]) + amount;
    if (next >= settings.groupAmount) {
      setNoticeText(
        `A bid must remain below ${money(settings.groupAmount)}.`,
        "error",
      );
      return;
    }
    updated[groupIndex] = next;
    update({ bids: updated });
    setNotice(null);
  }

  function resetBid(groupIndex) {
    const updated = [...bids];
    updated[groupIndex] = startPrice;
    const updatedWinners = [...winners];
    updatedWinners[groupIndex] = "";
    update({ bids: updated, winners: updatedWinners });
    setNotice(null);
  }

  function finishBidding() {
    const combinedBids = bids.reduce((sum, bid) => sum + Number(bid), 0);
    if (combinedBids < Number(settings.commission)) {
      setNoticeText(
        "Combined bids cannot be less than the configured commission.",
        "error",
      );
      return;
    }
    const errors = validateRecord(
      {
        month,
        startingPrice: startPrice,
        groupBids: bids,
        commission: settings.commission,
        actualGivenPerPerson: 0,
      },
      settings,
    );
    if (errors.length) {
      setNoticeText(errors.join(" "), "error");
      return;
    }
    const nextDraft = {
      month,
      startingPrice: startPrice,
      groupBids: bids.map(Number),
      group1Bid: Number(bids[0]),
      group2Bid: bids[1] === undefined ? null : Number(bids[1]),
      groupWinners: winners.map((winner) => winner.trim()),
      group1Winner: winners[0].trim(),
      group2Winner: (winners[1] || "").trim(),
      commission: Number(settings.commission),
      actualGivenPerPerson: Number(data.actualInput || 0),
      settingsSnapshot: { ...settings },
    };
    update({ draft: nextDraft, actualInput: "", page: "kasuru" });
    setNotice(null);
  }

  function updateDraft(patch) {
    update({ draft: { ...draft, ...patch } });
  }

  function saveMonth() {
    const record = {
      ...draft,
      actualGivenPerPerson: Number(data.actualInput),
    };
    const validation = validateRecord(record, draftSettings);
    if (data.actualInput === "" || validation.length) {
      setNoticeText(
        data.actualInput === ""
          ? "Enter the actual amount given per person before saving."
          : validation.join(" "),
        "error",
      );
      return;
    }
    const duplicate = history.some(
      (saved) => Number(saved.month) === Number(record.month),
    );
    if (
      duplicate &&
      !window.confirm(`Replace the saved record for Month ${record.month}?`)
    )
      return;
    const nextHistory = [
      ...history.filter(
        (saved) => Number(saved.month) !== Number(record.month),
      ),
      record,
    ].sort((a, b) => Number(a.month) - Number(b.month));
    const nextMonth = nextUnrecordedMonth(nextHistory, settings.totalMonths);
    update({
      history: nextHistory,
      draft: null,
      actualInput: "",
      page: "history",
      settings: { ...settings, currentMonth: nextMonth },
      bids: Array(settings.groups).fill(
        calculateStartingPrice(settings, nextMonth),
      ),
      winners: Array(settings.groups).fill(""),
    });
    setNoticeText(`Month ${record.month} saved.`);
  }

  function beginMonth() {
    if (allMonthsComplete) {
      setNoticeText("All configured months have already been saved.", "error");
      return;
    }
    const nextMonth = nextUnrecordedMonth(history, settings.totalMonths);
    const nextStart = calculateStartingPrice(settings, nextMonth);
    update({
      page: "bidding",
      draft: null,
      actualInput: "",
      settings: { ...settings, currentMonth: nextMonth },
      bids: Array(settings.groups).fill(nextStart),
      winners: Array(settings.groups).fill(""),
    });
    setNotice(null);
  }

  function saveSettings(nextSettings) {
    const errors = validateSettings(nextSettings);
    if (errors.length) return errors;
    const nextStart = calculateStartingPrice(
      nextSettings,
      nextSettings.currentMonth,
    );
    const hasActiveBidding =
      data.page === "bidding" &&
      (bids.some((bid) => Number(bid) !== startPrice) || winners.some(Boolean));
    if (
      hasActiveBidding &&
      !window.confirm(
        "Saving these settings will reset in-progress bids and winner names to the new starting price. Continue?",
      )
    ) {
      return ["Settings were not changed; in-progress bids were preserved."];
    }
    update({
      settings: nextSettings,
      bids: Array(nextSettings.groups).fill(nextStart),
      winners: Array(nextSettings.groups).fill(""),
    });
    setModal("");
    setNoticeText("Settings saved. Starting price has been recalculated.");
    return [];
  }

  function deleteMonth(recordMonth) {
    if (!window.confirm(`Delete Month ${recordMonth}? This cannot be undone.`))
      return;
    const nextHistory = history.filter(
      (record) => Number(record.month) !== Number(recordMonth),
    );
    const currentMonth = nextUnrecordedMonth(nextHistory, settings.totalMonths);
    update({
      history: nextHistory,
      settings: { ...settings, currentMonth },
      bids: Array(settings.groups).fill(
        calculateStartingPrice(settings, currentMonth),
      ),
      winners: Array(settings.groups).fill(""),
    });
    setNoticeText(`Month ${recordMonth} deleted.`);
  }

  function applyRecordEdit(record) {
    const settingsForRecord = record.settingsSnapshot || settings;
    const errors = validateRecord(record, settingsForRecord);
    if (errors.length) return errors;
    update({
      history: history
        .map((saved) =>
          Number(saved.month) === Number(record.month) ? record : saved,
        )
        .sort((a, b) => Number(a.month) - Number(b.month)),
    });
    setEditingRecord(null);
    setNoticeText(
      `Month ${record.month} updated and dependent amounts recalculated.`,
    );
    return [];
  }

  async function handleImport(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImportBusy(true);
    try {
      const { readImportFile } = await import("./lib/excel.js");
      const rows = await readImportFile(file, settings, history);
      setImportRows(rows);
      setReplaceDuplicates(false);
      setModal("import");
      setNotice(null);
    } catch (error) {
      setNoticeText(
        error.message || "Could not read the selected workbook.",
        "error",
      );
    } finally {
      setImportBusy(false);
    }
  }

  async function handleExport() {
    setExportBusy(true);
    try {
      const { exportWorkbook } = await import("./lib/excel.js");
      await exportWorkbook(settings, history, {
        memberNumber: data.memberNumber,
        totalPaid: memberTotalPaid,
        payout: memberPayoutValid ? memberPayout : "",
        profit: memberProfit,
      });
    } catch (error) {
      setNoticeText(
        error.message || "Could not create the Excel workbook.",
        "error",
      );
    } finally {
      setExportBusy(false);
    }
  }

  function commitImport() {
    const usable = importRows.filter(
      (row) => row.errors.length === 0 && (!row.duplicate || replaceDuplicates),
    );
    if (!usable.length) return;
    const importedMonths = new Set(
      usable.map((row) => Number(row.record.month)),
    );
    const nextHistory = [
      ...history.filter((record) => !importedMonths.has(Number(record.month))),
      ...usable.map((row) => row.record),
    ].sort((a, b) => Number(a.month) - Number(b.month));
    const nextMonth = nextUnrecordedMonth(nextHistory, settings.totalMonths);
    update({
      history: nextHistory,
      settings: { ...settings, currentMonth: nextMonth },
      bids: Array(settings.groups).fill(
        calculateStartingPrice(settings, nextMonth),
      ),
      winners: Array(settings.groups).fill(""),
    });
    setModal("");
    setImportRows(null);
    setNoticeText(
      `${usable.length} monthly record${usable.length === 1 ? "" : "s"} imported.`,
    );
  }

  const importableRows = (importRows || []).filter(
    (row) => row.errors.length === 0 && (!row.duplicate || replaceDuplicates),
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <a
          className="brand"
          href="#"
          onClick={(event) => event.preventDefault()}
        >
          <span className="brand-icon">
            <IndianRupee size={21} />
          </span>
          <span className="brand-copy">
            <strong>ChitFlow</strong>
            <small>CHIT BIDDING & KASURU</small>
          </span>
        </a>
        <div className="top-actions">
          {onExit && (
            <button className="admin-button" onClick={onExit}>
              All chits
            </button>
          )}
          <span className="saved-status">
            <span className="live-dot" /> {cloudStatus || "LOCAL DATA SAVED"}
          </span>
          <button className="admin-button" onClick={() => setModal("settings")}>
            <Settings size={16} /> Admin
          </button>
        </div>
      </header>

      <main className="container">
        <section className="intro">
          <div>
            <p className="eyebrow">Chit fund management</p>
            <h1>
              Chit <em>Calculator</em>
            </h1>
            <p className="sub">
              Bidding, Kasuru distribution, monthly records and individual
              profit — one focused workspace for the whole group.
            </p>
            <div className="intro-meta">
              <span>
                <Users size={14} /> {settings.totalMembers} members
              </span>
              <span>
                <Gavel size={14} /> {settings.groups} groups
              </span>
              <span>
                <CalendarDays size={14} /> {settings.totalMonths} months
              </span>
            </div>
          </div>
          <div className="intro-side">
            <p className="intro-caption">Current session</p>
            <div className="month-pill">
              MONTH <strong>{String(month).padStart(2, "0")}</strong>
              <span>/ {settings.totalMonths}</span>
            </div>
          </div>
        </section>

        <nav className="tabs" aria-label="Main pages">
          <button
            type="button"
            className={data.page === "bidding" ? "active" : ""}
            aria-current={data.page === "bidding" ? "page" : undefined}
            onClick={() => {
              update({ page: "bidding" });
              setNotice(null);
            }}
          >
            <Gavel size={17} /> Bidding
          </button>
          <button
            type="button"
            className={data.page === "kasuru" ? "active" : ""}
            onClick={() => draft && update({ page: "kasuru" })}
            disabled={!draft}
            title={!draft ? "Finish bidding to calculate Kasuru" : ""}
            aria-current={data.page === "kasuru" ? "page" : undefined}
          >
            <BadgeIndianRupee size={17} /> Kasuru
          </button>
          <button
            type="button"
            className={data.page === "history" ? "active" : ""}
            title="History & profit"
            aria-current={data.page === "history" ? "page" : undefined}
            onClick={() => {
              update({ page: "history" });
              setNotice(null);
            }}
          >
            <History size={17} /> History
          </button>
        </nav>

        {notice && (
          <div className={`notice ${notice.type}`} role="status">
            {notice.text}
            <button onClick={() => setNotice(null)} aria-label="Dismiss">
              <X size={15} />
            </button>
          </div>
        )}

        {data.page === "bidding" && (
          <section className="page">
            <div className="starting-card">
              <div>
                <span className="label">STARTING PRICE · ALL GROUPS</span>
                <div className="big-money">{money(startPrice)}</div>
                <p>
                  Month {month} / {settings.totalMonths} ·{" "}
                  {membersPerGroup(settings)} members per group
                </p>
              </div>
              <div className="start-side">
                <span>FORMULA</span>
                <strong>
                  {membersPerGroup(settings) - month + 1} ×{" "}
                  {money((settings.groupAmount * settings.interestRate) / 100)}
                </strong>
                <small>Members remaining × group interest</small>
              </div>
            </div>

            <div className="group-grid">
              {Array.from({ length: settings.groups }, (_, index) => (
                <BidCard
                  key={index}
                  group={index + 1}
                  amount={settings.groupAmount}
                  bid={bids[index]}
                  startingPrice={startPrice}
                  winner={winners[index] || ""}
                  onWinner={(value) => {
                    const next = [...winners];
                    next[index] = value;
                    update({ winners: next });
                  }}
                  onAdd={(amount) => changeBid(index, amount)}
                  onReset={() => resetBid(index)}
                />
              ))}
            </div>

            <div className="bottom-action">
              <div>
                <strong>
                  {money(bids.reduce((sum, bid) => sum + Number(bid), 0))}
                </strong>
                <span>Combined final bids</span>
              </div>
              <button className="primary-btn" onClick={finishBidding}>
                FINISH BIDDING <ChevronRight size={18} />
              </button>
            </div>
            {monthComplete && (
              <p className="warning-note">
                Month {month} already has a saved record. Saving this session
                will ask before replacing it.
              </p>
            )}
          </section>
        )}

        {data.page === "kasuru" && draft && draftStats && (
          <section className="page">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Month {draft.month} result</p>
                <h2>Kasuru calculation</h2>
              </div>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => {
                  update({ page: "bidding" });
                  setNotice(null);
                }}
              >
                <ArrowLeft size={16} /> Back to bidding
              </button>
            </div>
            <div className="calc-grid">
              {(draft.groupBids || [draft.group1Bid, draft.group2Bid]).map(
                (bid, index) => (
                  <div className="calc-card" key={index}>
                    <span>Group {index + 1} final bid</span>
                    <strong>{money(bid)}</strong>
                    <small>
                      Starting {money(draft.startingPrice)} · Increase{" "}
                      {money(bid - draft.startingPrice)}
                    </small>
                  </div>
                ),
              )}
            </div>
            <div className="kasuru-grid">
              <div className="ledger-card">
                <div className="ledger-head">
                  <span>Bid to Kasuru</span>
                  <strong>Breakdown</strong>
                </div>
                <div className="breakdown">
                  {(draft.groupBids || [draft.group1Bid, draft.group2Bid]).map(
                    (bid, index) => (
                      <React.Fragment key={index}>
                        <BreakRow
                          key={`start-${index}`}
                          label={`Group ${index + 1} starting price`}
                          value={money(draft.startingPrice)}
                        />
                        <BreakRow
                          key={`increase-${index}`}
                          label={`Group ${index + 1} bid increase`}
                          value={money(bid - draft.startingPrice)}
                        />
                        <BreakRow
                          key={`bid-${index}`}
                          label={`Group ${index + 1} final bid`}
                          value={money(bid)}
                        />
                      </React.Fragment>
                    ),
                  )}
                  <BreakRow
                    label="Combined bids"
                    value={money(draftStats.bidTotal)}
                  />
                  <BreakRow
                    label="Commission"
                    value={`− ${money(draft.commission)}`}
                    negative
                  />
                  <BreakRow
                    label="Total Kasuru"
                    value={money(draftStats.totalKasuru)}
                    total
                  />
                </div>
              </div>
              <div className="kasuru-side">
                <div className="per-person">
                  <div>
                    <span>Calculated Kasuru / person</span>
                    <strong>{money(draftStats.kasuruPerPerson)}</strong>
                  </div>
                  <div className="member-count">
                    <Users size={18} /> {draftSettings.totalMembers} MEMBERS
                  </div>
                </div>
                <div className="actual-card">
                  <div>
                    <p className="eyebrow">Your distribution decision</p>
                    <h3>Actual amount given per person</h3>
                    <p>
                      The amount is not rounded automatically. Enter the amount
                      you decide to distribute.
                    </p>
                  </div>
                  <label className="amount-input">
                    <span>Actual given / person</span>
                    <div>
                      <span>₹</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={data.actualInput}
                        onChange={(event) =>
                          update({ actualInput: event.target.value })
                        }
                        placeholder="Enter amount"
                      />
                    </div>
                  </label>
                </div>
                {data.actualInput !== "" && (
                  <DistributionResults
                    amount={Number(data.actualInput)}
                    stats={draftStats}
                    settings={draftSettings}
                  />
                )}
                <button
                  type="button"
                  className="primary-btn full-btn"
                  onClick={saveMonth}
                >
                  <Check size={18} /> Save month {draft.month}
                </button>
              </div>
            </div>
          </section>
        )}

        {data.page === "kasuru" && !draft && (
          <EmptyState
            title="No bidding session to calculate"
            text="Start a bidding session and finish both group bids to continue."
            action="Go to bidding"
            onClick={() => update({ page: "bidding" })}
          />
        )}

        {data.page === "history" && (
          <section className="page">
            <div className="section-heading">
              <div>
                <p className="eyebrow">MONTH-BY-MONTH RECORD</p>
                <h2>History & profit</h2>
              </div>
              <div className="history-actions">
                <button
                  className="ghost-btn"
                  onClick={() => fileInput.current?.click()}
                  disabled={importBusy}
                >
                  <Upload size={15} />{" "}
                  {importBusy ? "Reading…" : "Import Excel"}
                </button>
                <input
                  ref={fileInput}
                  className="visually-hidden"
                  type="file"
                  accept=".xlsx"
                  onChange={handleImport}
                />
                <button
                  className="ghost-btn"
                  onClick={handleExport}
                  disabled={exportBusy}
                >
                  <ArrowDownToLine size={15} />{" "}
                  {exportBusy ? "Preparing…" : "Export Excel"}
                </button>
                <button
                  className="primary-btn small"
                  onClick={beginMonth}
                  disabled={allMonthsComplete}
                >
                  <Gavel size={16} />{" "}
                  {allMonthsComplete ? "ALL MONTHS SAVED" : "NEW MONTH"}
                </button>
              </div>
            </div>
            <div className="stats-grid">
              <Stat
                icon={<Wallet />}
                label="TOTAL ACTUAL PAYMENTS"
                value={money(summary.actualPayments)}
                note="Adjusted payment / person × members, saved months"
              />
              <Stat
                icon={<TrendingUp />}
                label="TOTAL KASURU DISTRIBUTED"
                value={money(summary.distributed)}
                note="Actual amount given × members"
              />
              <Stat
                icon={<IndianRupee />}
                label="TOTAL CHIT PAYOUTS"
                value={money(summary.payouts)}
                note="Group chit amount − each group's final bid"
              />
              <Stat
                icon={<CircleHelp />}
                label="GROUP-LEVEL DIFFERENCE"
                value={money(groupDifference)}
                note="Payouts − member payments; not personal profit"
              />
            </div>

            <section className="individual-card">
              <div className="individual-title">
                <span className="stat-icon">
                  <Users size={19} />
                </span>
                <div>
                  <h3>Individual member profit</h3>
                  <p>
                    Personal calculation, separate from group collections and
                    payouts.
                  </p>
                </div>
              </div>
              <div className="individual-grid">
                <div className="individual-fields">
                  <label>
                    Member number
                    <input
                      type="number"
                      min="1"
                      max={settings.totalMembers}
                      step="1"
                      value={data.memberNumber}
                      onChange={(event) =>
                        update({
                          memberNumber: event.target.value,
                          memberPayout: "",
                        })
                      }
                    />
                  </label>
                  <label>
                    Actual member payout
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={data.memberPayout}
                      onChange={(event) =>
                        update({ memberPayout: event.target.value })
                      }
                      placeholder="Enter payout"
                    />
                  </label>
                </div>
                <div className="individual-results">
                  <div className="individual-total">
                    <span>Total paid · saved months</span>
                    <strong>{money(memberTotalPaid)}</strong>
                  </div>
                  <div className="individual-profit">
                    <span>Profit / (loss)</span>
                    <strong>
                      {memberProfit === null ? "—" : money(memberProfit)}
                    </strong>
                    <small>
                      {!memberSelectedValid
                        ? `Choose a member from 1 to ${settings.totalMembers}`
                        : data.memberPayout !== "" && !memberPayoutValid
                          ? "Enter a valid non-negative payout"
                          : "Actual payout − total paid"}
                    </small>
                  </div>
                </div>
              </div>
              <p className="individual-footnote">
                Total paid sums the adjusted monthly payment per person for each
                saved month. Enter the selected member's actual payout; no group
                payout is substituted for it.
              </p>
            </section>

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
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {orderedHistory.map((record) => {
                    const stats = deriveRecord(record, settings);
                    return (
                      <tr key={record.month}>
                        <td>
                          <span className="month-cell">
                            <b>{record.month}</b>
                            <span>Month</span>
                          </span>
                        </td>
                        <td>{money(record.startingPrice)}</td>
                        {Array.from(
                          { length: visibleGroupCount },
                          (_, index) => {
                            const bidsForRecord = record.groupBids || [
                              record.group1Bid,
                              record.group2Bid,
                            ];
                            return (
                              <td key={index}>
                                {bidsForRecord[index] === undefined
                                  ? "—"
                                  : money(bidsForRecord[index])}
                              </td>
                            );
                          },
                        )}
                        <td>{money(stats.totalKasuru)}</td>
                        <td>{money(stats.kasuruPerPerson)}</td>
                        <td>{money(record.actualGivenPerPerson)}</td>
                        <td className="green">
                          {money(stats.monthlyPaymentPerPerson)}
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setViewingRecord(record)}
                              title="View month"
                              aria-label={`View Month ${record.month}`}
                            >
                              <Eye size={16} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setEditingRecord({ ...record })}
                              title="Edit month"
                              aria-label={`Edit Month ${record.month}`}
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn danger"
                              onClick={() => deleteMonth(record.month)}
                              title="Delete month"
                              aria-label={`Delete Month ${record.month}`}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!orderedHistory.length && (
                    <tr>
                      <td colSpan={7 + settings.groups} className="empty">
                        No saved months yet. Start bidding or import an existing
                        Excel workbook.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="data-note">
              <ShieldCheck size={15} /> Export a workbook regularly as a backup.
            </p>
          </section>
        )}

        <footer>
          ChitFlow <span>•</span> Local-first chit management <span>•</span>{" "}
          {settings.totalMembers} members <span>•</span> {settings.totalMonths}{" "}
          months
        </footer>
      </main>

      {modal === "settings" && (
        <SettingsModal
          settings={settings}
          onClose={() => setModal("")}
          onSave={saveSettings}
        />
      )}
      {modal === "import" && importRows && (
        <ImportModal
          rows={importRows}
          settings={settings}
          replaceDuplicates={replaceDuplicates}
          onReplaceChange={setReplaceDuplicates}
          importableCount={importableRows.length}
          onClose={() => {
            setModal("");
            setImportRows(null);
          }}
          onImport={commitImport}
        />
      )}
      {editingRecord && (
        <RecordModal
          record={editingRecord}
          settings={settings}
          mode="edit"
          onClose={() => setEditingRecord(null)}
          onSave={applyRecordEdit}
        />
      )}
      {viewingRecord && (
        <RecordModal
          record={viewingRecord}
          settings={settings}
          mode="view"
          onClose={() => setViewingRecord(null)}
          onEdit={() => {
            setEditingRecord({ ...viewingRecord });
            setViewingRecord(null);
          }}
        />
      )}
    </div>
  );
}

function BidCard({
  group,
  amount,
  bid,
  startingPrice,
  winner,
  onWinner,
  onAdd,
  onReset,
}) {
  const progress = Math.min(100, (Number(bid) / Math.max(1, amount)) * 100);
  return (
    <div className="bid-card">
      <div className="bid-head">
        <span className="group-name">Group {group}</span>
        <span className="group-tag">{money(amount)} CHIT</span>
      </div>
      <div className="bid-start">
        <span>Starting bid</span>
        <strong>{money(startingPrice)}</strong>
      </div>
      <div className="bid-value">{money(bid)}</div>
      <div className="bid-meta">
        <span>Current bid</span>
        <span className="delta">
          <ArrowUpRight size={13} /> Increase{" "}
          {money(Number(bid) - startingPrice)}
        </span>
      </div>
      <div className="bid-meter" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>
      <label className="winner-label">
        Winner name (optional)
        <input
          value={winner}
          onChange={(event) => onWinner(event.target.value)}
          placeholder="Enter winner name"
        />
      </label>
      <div className="bid-buttons">
        <button type="button" onClick={() => onAdd(500)}>
          <Plus size={15} /> ₹500
        </button>
        <button type="button" onClick={() => onAdd(1000)}>
          <Plus size={15} /> ₹1,000
        </button>
      </div>
      <button type="button" className="reset-bid" onClick={onReset}>
        <RotateCcw size={13} /> Reset to starting price
      </button>
    </div>
  );
}

function BreakRow({ label, value, negative = false, total = false }) {
  return (
    <div
      className={`break-row${negative ? " minus" : ""}${total ? " total" : ""}`}
    >
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function DistributionResults({ amount, stats, settings }) {
  const isValid =
    Number.isFinite(amount) &&
    amount >= 0 &&
    amount <= stats.kasuruPerPerson &&
    amount <= settings.monthlyPayment;
  const distributed = isValid ? amount * settings.totalMembers : 0;
  const remaining = isValid ? stats.totalKasuru - distributed : 0;
  return (
    <div className={`result-strip${isValid ? "" : " invalid"}`}>
      <div>
        <span>Total distributed</span>
        <strong>{money(distributed)}</strong>
      </div>
      <div>
        <span>Remaining Kasuru · total</span>
        <strong>{money(remaining)}</strong>
      </div>
      <div>
        <span>Monthly payment / person</span>
        <strong>
          {money(
            settings.monthlyPayment - (Number.isFinite(amount) ? amount : 0),
          )}
        </strong>
      </div>
    </div>
  );
}

function Stat({ icon, label, value, note }) {
  return (
    <div className="stat-card">
      <div className="stat-icon">{icon}</div>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

function EmptyState({ title, text, action, onClick }) {
  return (
    <div className="empty-state">
      <FileSpreadsheet size={28} />
      <h2>{title}</h2>
      <p>{text}</p>
      <button className="primary-btn" onClick={onClick}>
        {action} <ArrowRight size={16} />
      </button>
    </div>
  );
}

function ModalFrame({ title, subtitle, onClose, children, wide = false }) {
  useEffect(() => {
    const onKeyDown = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        className={`modal${wide ? " wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-header">
          <div>
            <p className="eyebrow">CHITFLOW</p>
            <h2>{title}</h2>
            {subtitle && <p className="modal-subtitle">{subtitle}</p>}
          </div>
          <button
            className="icon-btn close-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

const SETTING_FIELDS = [
  ["totalMembers", "Total members", "number", 1],
  ["groups", "Number of groups", "number", 1],
  ["totalMonths", "Total months", "number", 1],
  ["currentMonth", "Current month", "number", 1],
  ["groupAmount", "Chit amount per group (₹)", "number", 0.01],
  ["interestRate", "Interest rate (%)", "number", 0.01],
  ["monthlyPayment", "Monthly payment per person (₹)", "number", 0.01],
  ["commission", "Commission (₹)", "number", 0.01],
];

function SettingsModal({ settings, onClose, onSave }) {
  const [form, setForm] = useState({ ...settings });
  const [error, setError] = useState("");
  const liveSettings = Object.fromEntries(
    Object.entries(form).map(([key, value]) => [key, Number(value)]),
  );
  const previewStart =
    Number.isFinite(liveSettings.currentMonth) &&
    liveSettings.currentMonth >= 1 &&
    liveSettings.currentMonth <= liveSettings.totalMonths
      ? calculateStartingPrice(liveSettings, liveSettings.currentMonth)
      : null;
  function submit(event) {
    event.preventDefault();
    const numericSettings = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [key, Number(value)]),
    );
    const errors = onSave(numericSettings);
    setError(errors.join(" "));
  }
  return (
    <ModalFrame
      title="Admin settings"
      subtitle="Changes apply to new sessions; each saved month keeps its settings snapshot."
      onClose={onClose}
    >
      <form className="modal-body" onSubmit={submit}>
        <div className="settings-grid">
          {SETTING_FIELDS.map(([key, label, type, step]) => (
            <label key={key} className="field-label">
              {label}
              <input
                required
                type={type}
                min={key === "interestRate" || key === "commission" ? "0" : "1"}
                step={step}
                value={form[key]}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    [key]: event.target.value,
                  }))
                }
              />
            </label>
          ))}
        </div>
        <div className="settings-preview">
          <div>
            <span>MEMBERS PER GROUP</span>
            <strong>
              {Number.isInteger(liveSettings.totalMembers / liveSettings.groups)
                ? liveSettings.totalMembers / liveSettings.groups
                : "Must divide equally"}
            </strong>
          </div>
          <div>
            <span>TOTAL COLLECTION</span>
            <strong>
              {money(liveSettings.groupAmount * liveSettings.groups)}
            </strong>
          </div>
          <div>
            <span>STARTING PRICE · MONTH {liveSettings.currentMonth}</span>
            <strong>{previewStart === null ? "—" : money(previewStart)}</strong>
          </div>
        </div>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="ghost-btn" onClick={onClose}>
            Cancel
          </button>
          <button className="primary-btn" type="submit">
            <Check size={16} /> Save settings
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

function RecordModal({ record, settings, mode, onClose, onSave, onEdit }) {
  const readOnly = mode === "view";
  const snapshot = record.settingsSnapshot || settings;
  const [form, setForm] = useState({ ...record });
  const [error, setError] = useState("");
  const formBids = form.groupBids || [form.group1Bid, form.group2Bid];
  const formWinners = form.groupWinners || [
    form.group1Winner || "",
    form.group2Winner || "",
  ];
  const numericBids = formBids.map(Number);
  const numeric = {
    ...form,
    month: Number(form.month),
    startingPrice: Number(form.startingPrice),
    groupBids: numericBids,
    group1Bid: numericBids[0],
    group2Bid: numericBids[1],
    commission: Number(form.commission),
    actualGivenPerPerson: Number(form.actualGivenPerPerson),
  };
  const stats = deriveRecord(numeric, snapshot);

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  function updateGroupBid(index, value) {
    const updatedBids = [...formBids];
    updatedBids[index] = value;
    setForm((current) => ({
      ...current,
      groupBids: updatedBids,
      group1Bid: updatedBids[0],
      group2Bid: updatedBids[1],
    }));
  }
  function updateGroupWinner(index, value) {
    const updatedWinners = [...formWinners];
    updatedWinners[index] = value;
    setForm((current) => ({
      ...current,
      groupWinners: updatedWinners,
      group1Winner: updatedWinners[0] || "",
      group2Winner: updatedWinners[1] || "",
    }));
  }
  function submit(event) {
    event.preventDefault();
    if (readOnly) return;
    const errors = onSave({
      ...numeric,
      groupWinners: formWinners,
      group1Winner: formWinners[0] || "",
      group2Winner: formWinners[1] || "",
    });
    setError(errors.join(" "));
  }
  const content = (
    <>
      <div className="settings-grid record-fields">
        {[
          ["month", "Month", 1],
          ["startingPrice", "Starting price (₹)", 0.01],
          ["commission", "Commission (₹)", 0.01],
          ["actualGivenPerPerson", "Actual given / person (₹)", 0.01],
        ].map(([key, label, step]) => (
          <label key={key} className="field-label">
            {label}
            <input
              disabled={readOnly || key === "month"}
              type="number"
              min="0"
              step={step}
              value={form[key] ?? ""}
              onChange={(event) => updateField(key, event.target.value)}
            />
          </label>
        ))}
        {formBids.map((bid, index) => (
          <label key={`bid-${index}`} className="field-label">
            Group {index + 1} final bid (₹)
            <input
              disabled={readOnly}
              type="number"
              min="0"
              step="0.01"
              value={bid ?? ""}
              onChange={(event) => updateGroupBid(index, event.target.value)}
            />
          </label>
        ))}
        {formWinners.map((winner, index) => (
          <label key={`winner-${index}`} className="field-label">
            Group {index + 1} winner
            <input
              disabled={readOnly}
              value={winner}
              onChange={(event) => updateGroupWinner(index, event.target.value)}
            />
          </label>
        ))}
      </div>
      <div className="record-derived">
        <div>
          <span>TOTAL KASURU</span>
          <strong>{money(stats.totalKasuru)}</strong>
        </div>
        <div>
          <span>KASURU / PERSON</span>
          <strong>{money(stats.kasuruPerPerson)}</strong>
        </div>
        <div>
          <span>TOTAL DISTRIBUTED</span>
          <strong>{money(stats.totalDistributed)}</strong>
        </div>
        <div>
          <span>MONTHLY PAYMENT / PERSON</span>
          <strong>{money(stats.monthlyPaymentPerPerson)}</strong>
        </div>
      </div>
    </>
  );
  return (
    <ModalFrame
      title={
        readOnly
          ? `Month ${record.month} details`
          : `Edit Month ${record.month}`
      }
      subtitle={
        readOnly
          ? "Saved inputs and recalculated values."
          : "Dependent calculations update from the edited inputs."
      }
      onClose={onClose}
      wide
    >
      {readOnly ? (
        <div className="modal-body">
          {content}
          <div className="modal-actions">
            <button className="ghost-btn" onClick={onClose}>
              Close
            </button>
            <button className="primary-btn" onClick={onEdit}>
              <Pencil size={15} /> Edit month
            </button>
          </div>
        </div>
      ) : (
        <form className="modal-body" onSubmit={submit}>
          {content}
          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-btn" type="submit">
              <Check size={16} /> Save changes
            </button>
          </div>
        </form>
      )}
    </ModalFrame>
  );
}

function ImportModal({
  rows,
  settings,
  replaceDuplicates,
  onReplaceChange,
  importableCount,
  onClose,
  onImport,
}) {
  const hasDuplicates = rows.some(
    (row) => row.duplicate && row.errors.length === 0,
  );
  const invalidCount = rows.filter((row) => row.errors.length).length;
  return (
    <ModalFrame
      title="Review Excel import"
      subtitle={`${rows.length} row${rows.length === 1 ? "" : "s"} found. Nothing is saved until you confirm.`}
      onClose={onClose}
      wide
    >
      <div className="modal-body import-body">
        {(invalidCount > 0 || hasDuplicates) && (
          <div className="import-notes">
            {invalidCount > 0 && (
              <p className="form-error">
                {invalidCount} invalid row{invalidCount === 1 ? "" : "s"} will
                be skipped. Review the row errors below.
              </p>
            )}
            {hasDuplicates && (
              <label className="replace-choice">
                <input
                  type="checkbox"
                  checked={replaceDuplicates}
                  onChange={(event) => onReplaceChange(event.target.checked)}
                />{" "}
                Replace saved records for duplicate months
              </label>
            )}
          </div>
        )}
        <div className="table-wrap import-table">
          <table>
            <thead>
              <tr>
                <th>ROW</th>
                <th>MONTH</th>
                <th>START PRICE</th>
                <th>GROUP 1 BID</th>
                <th>GROUP 2 BID</th>
                <th>COMMISSION</th>
                <th>ACTUAL / PERSON</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.line}-${row.record.month}`}>
                  <td>{row.line}</td>
                  <td>{String(row.record.month)}</td>
                  <td>{money(row.record.startingPrice)}</td>
                  <td>{money(row.record.group1Bid)}</td>
                  <td>{money(row.record.group2Bid)}</td>
                  <td>{money(row.record.commission)}</td>
                  <td>{money(row.record.actualGivenPerPerson)}</td>
                  <td>
                    {row.errors.length ? (
                      <span className="status-error">
                        {row.errors.join(" ")}
                      </span>
                    ) : row.duplicate ? (
                      <span className="status-warning">
                        {replaceDuplicates
                          ? "Will replace"
                          : "Duplicate · skipped"}
                      </span>
                    ) : (
                      <span className="status-ok">Ready</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="import-help">
          Column “Actual Kasuru distributed” is treated as the total amount
          distributed to all members and divided by {settings.totalMembers}. A
          “Actual Given / Person” column can be used instead. Imported starting
          prices and input values are preserved.
        </p>
        <div className="modal-actions">
          <button className="ghost-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="primary-btn"
            onClick={onImport}
            disabled={!importableCount}
          >
            <Upload size={16} /> Import {importableCount} valid row
            {importableCount === 1 ? "" : "s"}
          </button>
        </div>
      </div>
    </ModalFrame>
  );
}
