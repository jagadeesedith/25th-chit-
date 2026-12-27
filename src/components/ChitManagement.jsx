import React, { useMemo, useState } from "react";

import {
  IndianRupee,
  LayoutDashboard,
  Plus,
  Search,
  Wallet,
  Users,
  CheckCircle2,
  Clock3,
  ArrowUpRight,
  CalendarDays,
  Database,
  LogOut,
  Pencil,
  X,
  FolderOpen,
  ShieldCheck,
  LoaderCircle,
  Cloud,
  ChevronRight,
  Layers3,
} from "lucide-react";

import "./ChitManagement.css";

const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

function getProgress(row) {
  const settings = row.state.settings;

  const total = Number(settings.totalMonths);

  const completed = new Set(
    (row.state.history || [])
      .map((record) => Number(record.month))
      .filter((month) => month >= 1 && month <= total)
  ).size;

  return {
    completed,
    total,
    percentage: total
      ? Math.min(100, Math.round((completed / total) * 100))
      : 0,
    isCompleted: total > 0 && completed >= total,
  };
}

export default function ChitManagement({
  rows = [],
  session,
  name,
  setName,
  busy,
  error,
  onCreate,
  onOpen,
  onRename,
  onSignOut,
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [showCreate, setShowCreate] = useState(false);
  const [renameRow, setRenameRow] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [modalError, setModalError] = useState("");

  const email = session?.user?.email || "Administrator";

  const avatar =
    session?.user?.user_metadata?.avatar_url;

  const displayName =
    session?.user?.user_metadata?.full_name ||
    email.split("@")[0];

  const stats = useMemo(() => {
    return rows.reduce(
      (result, row) => {
        const progress = getProgress(row);

        result.total += 1;

        if (progress.isCompleted) {
          result.completed += 1;
        } else {
          result.active += 1;
        }

        result.members += Number(
          row.state.settings.totalMembers || 0
        );

        return result;
      },
      {
        total: 0,
        active: 0,
        completed: 0,
        members: 0,
      }
    );
  }, [rows]);

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      const progress = getProgress(row);

      const matchesSearch = row.name
        .toLowerCase()
        .includes(search.toLowerCase().trim());

      const matchesFilter =
        filter === "all" ||
        (filter === "active" && !progress.isCompleted) ||
        (filter === "completed" && progress.isCompleted);

      return matchesSearch && matchesFilter;
    });
  }, [rows, search, filter]);

  function openCreateModal() {
    setName("");
    setModalError("");
    setShowCreate(true);
  }

  async function handleCreate(migrate = false) {
    if (!name.trim()) {
      setModalError("Please enter a chit name.");
      return;
    }

    setModalError("");

    try {
      const success = await onCreate(migrate);

      if (success) {
        setShowCreate(false);
      }
    } catch (err) {
      setModalError(err.message || "Unable to create chit.");
    }
  }

  function openRenameModal(row) {
    setRenameRow(row);
    setRenameValue(row.name);
    setModalError("");
  }

  async function handleRename() {
    if (!renameValue.trim()) {
      setModalError("Please enter a valid chit name.");
      return;
    }

    setRenaming(true);
    setModalError("");

    try {
      const success = await onRename(
        renameRow.id,
        renameValue.trim()
      );

      if (success) {
        setRenameRow(null);
      }
    } catch (err) {
      setModalError(err.message || "Unable to rename chit.");
    } finally {
      setRenaming(false);
    }
  }

  return (
    <div className="cm-page">

      {/* NAVIGATION HEADER */}

      <header className="cm-header">
        <div className="cm-header-inner">

          <div className="cm-brand">
            <div className="cm-brand-logo">
              <IndianRupee size={25} />
            </div>

            <div>
              <h2>ChitFlow</h2>
              <span>SMART CHIT MANAGEMENT</span>
            </div>
          </div>

          <div className="cm-header-actions">

            <div className="cm-cloud-status">
              <Cloud size={17} />
              Cloud Connected
            </div>

            <div className="cm-profile">

              {avatar ? (
                <img
                  className="cm-avatar"
                  src={avatar}
                  alt="Profile"
                />
              ) : (
                <div className="cm-avatar cm-avatar-fallback">
                  {displayName.charAt(0).toUpperCase()}
                </div>
              )}

              <div className="cm-profile-text">
                <strong>{displayName}</strong>
                <span>Administrator</span>
              </div>
            </div>

            <button
              className="cm-logout"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={19} />
            </button>

          </div>
        </div>
      </header>

      <main className="cm-main">

        {/* WELCOME BANNER */}

        <section className="cm-hero">

          <div className="cm-hero-decoration" />

          <div className="cm-hero-content">

            <div className="cm-hero-badge">
              <ShieldCheck size={15} />
              PRIVATE FINANCIAL WORKSPACE
            </div>

            <h1>
              Welcome back,
              <br />
              <em>{displayName}.</em>
            </h1>

            <p>
              Manage your chit collections, monitor monthly
              progress and keep your financial records organized
              in one place.
            </p>

            <button
              className="cm-create-primary"
              onClick={openCreateModal}
            >
              <Plus size={20} />
              Create New Chit
              <ArrowUpRight size={17} />
            </button>

          </div>

          <div className="cm-hero-art">

            <div className="cm-orbit cm-orbit-one" />
            <div className="cm-orbit cm-orbit-two" />
            <div className="cm-orbit cm-orbit-three" />

            <div className="cm-floating-icon cm-floating-one">
              <Wallet size={27} />
            </div>

            <div className="cm-floating-icon cm-floating-two">
              <Database size={26} />
            </div>

            <div className="cm-floating-icon cm-floating-three">
              <CheckCircle2 size={26} />
            </div>

            <div className="cm-hero-coin">
              <IndianRupee size={76} strokeWidth={1.5} />
            </div>

          </div>

        </section>

        {/* STATISTICS */}

        <section className="cm-stats-grid">

          <StatCard
            icon={<Layers3 size={23} />}
            label="Total Chits"
            value={stats.total}
            note="All chit collections"
            color="green"
          />

          <StatCard
            icon={<Clock3 size={23} />}
            label="Active Chits"
            value={stats.active}
            note="Currently in progress"
            color="gold"
          />

          <StatCard
            icon={<CheckCircle2 size={23} />}
            label="Completed Chits"
            value={stats.completed}
            note="Successfully completed"
            color="blue"
          />

          <StatCard
            icon={<Users size={23} />}
            label="Total Members"
            value={stats.members}
            note="Across all chit collections"
            color="purple"
          />

        </section>

        {/* COLLECTION HEADER */}

        <section className="cm-collections">

          <div className="cm-section-heading">

            <div>
              <div className="cm-eyebrow">
                <LayoutDashboard size={14} />
                YOUR WORKSPACE
              </div>

              <h2>Chit Collections</h2>

              <p>
                View, manage and access your chit records.
              </p>
            </div>

            <button
              className="cm-primary-button"
              onClick={openCreateModal}
            >
              <Plus size={18} />
              New Chit
            </button>

          </div>

          {/* SEARCH AND FILTER */}

          <div className="cm-toolbar">

            <div className="cm-search">
              <Search size={19} />

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search chit collections..."
              />

              {search && (
                <button
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                >
                  <X size={17} />
                </button>
              )}
            </div>

            <div className="cm-filters">

              {[
                ["all", "All Chits"],
                ["active", "Active"],
                ["completed", "Completed"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setFilter(value)}
                  className={
                    filter === value ? "cm-filter-active" : ""
                  }
                >
                  {label}
                </button>
              ))}

            </div>
          </div>

          {error && !showCreate && !renameRow && (
            <div className="cm-error" role="alert">
              {error}
            </div>
          )}

          {/* CHIT CARDS */}

          <div className="cm-card-grid">

            {filteredRows.map((row) => {
              const settings = row.state.settings;
              const progress = getProgress(row);

              return (
                <article className="cm-chit-card" key={row.id}>

                  <div className="cm-card-top">

                    <div className="cm-card-icon">
                      <Wallet size={25} />
                    </div>

                    <span
                      className={`cm-status ${
                        progress.isCompleted
                          ? "cm-completed"
                          : "cm-active"
                      }`}
                    >
                      <span />

                      {progress.isCompleted
                        ? "Completed"
                        : "Active"}
                    </span>

                  </div>

                  <h3>{row.name}</h3>

                  <p className="cm-card-date">
                    <CalendarDays size={14} />

                    Created{" "}
                    {new Date(
                      row.created_at
                    ).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>

                  <div className="cm-chit-amount">

                    <span>CHIT AMOUNT / GROUP</span>

                    <strong>
                      {money(settings.groupAmount)}
                    </strong>

                  </div>

                  <div className="cm-card-details">

                    <div>
                      <Users size={16} />
                      <span>Members</span>
                      <strong>{settings.totalMembers}</strong>
                    </div>

                    <div>
                      <Layers3 size={16} />
                      <span>Groups</span>
                      <strong>{settings.groups}</strong>
                    </div>

                    <div>
                      <CalendarDays size={16} />
                      <span>Duration</span>
                      <strong>{settings.totalMonths}M</strong>
                    </div>

                  </div>

                  <div className="cm-progress-section">

                    <div className="cm-progress-heading">

                      <span>Chit Progress</span>

                      <strong>
                        {progress.completed}/{progress.total} Months
                      </strong>

                    </div>

                    <div
                      className="cm-progress-track"
                      role="progressbar"
                      aria-label="Chit progress"
                      aria-valuenow={progress.percentage}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="cm-progress-fill"
                        style={{
                          width: `${progress.percentage}%`,
                        }}
                      />
                    </div>

                    <small>
                      {progress.percentage}% completed
                    </small>

                  </div>

                  <div className="cm-card-actions">

                    <button
                      className="cm-open-button"
                      onClick={() => onOpen(row)}
                    >
                      Open Chit
                      <ChevronRight size={18} />
                    </button>

                    <button
                      className="cm-icon-button"
                      title="Rename chit"
                      aria-label={`Rename ${row.name}`}
                      onClick={() => openRenameModal(row)}
                    >
                      <Pencil size={18} />
                    </button>

                  </div>

                </article>
              );
            })}

            {/* CREATE CARD */}

            {filter === "all" && !search && (
              <button
                className="cm-add-card"
                onClick={openCreateModal}
              >
                <div className="cm-add-icon">
                  <Plus size={32} />
                </div>

                <h3>Create New Chit</h3>

                <p>
                  Start a new collection with independent
                  settings and monthly records.
                </p>

                <span>Get Started <ArrowUpRight size={16} /></span>

              </button>
            )}

          </div>

          {/* EMPTY STATE */}

          {filteredRows.length === 0 && (
            <div className="cm-empty-state">

              <FolderOpen size={42} />

              <h3>
                {rows.length === 0
                  ? "Your workspace is ready"
                  : "No matching chits"}
              </h3>

              <p>
                {rows.length === 0
                  ? "Create your first chit or import your existing browser history."
                  : "Try changing your search or selected filter."}
              </p>

            </div>
          )}

        </section>

        {/* FOOTER */}

        <footer className="cm-footer">

          <div>
            <ShieldCheck size={17} />
            ChitFlow — Private Financial Workspace
          </div>

          <span>
            Powered by Supabase
          </span>

        </footer>

      </main>

      {/* CREATE MODAL */}

      {showCreate && (
        <div
          className="cm-modal-overlay"
          onClick={() => !busy && setShowCreate(false)}
        >

          <section
            className="cm-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Create new chit"
            onClick={(e) => e.stopPropagation()}
          >

            <button
              className="cm-modal-close"
              onClick={() => setShowCreate(false)}
              disabled={busy}
              aria-label="Close"
            >
              <X size={22} />
            </button>

            <div className="cm-modal-icon">
              <Wallet size={30} />
            </div>

            <h2>Create New Chit</h2>

            <p>
              Give your new chit collection a unique name.
              You can configure its financial settings after opening it.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreate(false);
              }}
            >

              <label htmlFor="cm-chit-name">Chit Name</label>

              <input
                id="cm-chit-name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. September 2025 Chit"
                disabled={busy}
              />

              {(modalError || error) && (
                <div className="cm-error">
                  {modalError || error}
                </div>
              )}

              <button
                type="submit"
                className="cm-primary-button cm-full-button"
                disabled={busy}
              >
                {busy ? (
                  <LoaderCircle
                    size={19}
                    className="cm-spinner"
                  />
                ) : (
                  <Plus size={19} />
                )}

                {busy ? "Creating..." : "Create Collection"}
              </button>

            </form>

            <div className="cm-modal-divider">
              <span />
              OR
              <span />
            </div>

            <button
              className="cm-import-button"
              disabled={busy}
              onClick={() => handleCreate(true)}
            >
              <Database size={19} />
              Copy Existing Browser History
            </button>

            <small className="cm-modal-note">
              Your existing browser data will not be deleted.
            </small>

          </section>
        </div>
      )}

      {/* RENAME MODAL */}

      {renameRow && (
        <div
          className="cm-modal-overlay"
          onClick={() => !renaming && setRenameRow(null)}
        >

          <section
            className="cm-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Rename chit"
            onClick={(e) => e.stopPropagation()}
          >

            <button
              className="cm-modal-close"
              onClick={() => setRenameRow(null)}
              disabled={renaming}
              aria-label="Close"
            >
              <X size={22} />
            </button>

            <div className="cm-modal-icon">
              <Pencil size={28} />
            </div>

            <h2>Rename Collection</h2>

            <p>
              Change the name without modifying any financial records.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRename();
              }}
            >

              <label htmlFor="cm-rename">Collection Name</label>

              <input
                id="cm-rename"
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
              />

              {(modalError || error) && (
                <div className="cm-error">
                  {modalError || error}
                </div>
              )}

              <button
                className="cm-primary-button cm-full-button"
                disabled={renaming}
              >
                {renaming ? "Saving..." : "Save Changes"}
              </button>

            </form>

          </section>
        </div>
      )}

    </div>
  );
}

function StatCard({ icon, label, value, note, color }) {
  return (
    <article className="cm-stat-card">

      <div className={`cm-stat-icon cm-color-${color}`}>
        {icon}
      </div>

      <span className="cm-stat-label">{label}</span>

      <strong className="cm-stat-value">
        {value.toLocaleString("en-IN")}
      </strong>

      <small>{note}</small>

    </article>
  );
}