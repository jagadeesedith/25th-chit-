import React, { useEffect, useRef, useState } from "react";
import App from "./App.jsx";
import { supabase } from "./lib/supabase.js";
import { loadAppData } from "./lib/storage.js";
import { DEFAULT_SETTINGS, calculateStartingPrice } from "./lib/finance.js";
const fresh = () => ({
  settings: { ...DEFAULT_SETTINGS },
  history: [],
  draft: null,
  bids: Array(DEFAULT_SETTINGS.groups).fill(
    calculateStartingPrice(DEFAULT_SETTINGS),
  ),
  winners: Array(DEFAULT_SETTINGS.groups).fill(""),
  page: "bidding",
  actualInput: "",
  memberNumber: "1",
  memberPayout: "",
});
export default function CloudApp() {
  const [session, setSession] = useState(null),
    [ready, setReady] = useState(false),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [rows, setRows] = useState([]),
    [active, setActive] = useState(null),
    [name, setName] = useState(""),
    [error, setError] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const latest = useRef(null),
    revision = useRef(0),
    queue = useRef(Promise.resolve()),
    failed = useRef(false),
    pending = useRef(0);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data, error }) => {
      setSession(data.session);
      setReady(true);
      if (error) setError(error.message);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_, s) => {
      setSession(s);
      if (!s) {
        setActive(null);
        setRows([]);
      }
    });
    return () => subscription.unsubscribe();
  }, []);
  async function refresh() {
    const { data, error } = await supabase
      .from("chits")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) setError(error.message);
    else setRows(data);
  }
  useEffect(() => {
    if (session?.user.id) refresh();
  }, [session?.user.id]);
  async function create(migrate = false) {
    if (!name.trim()) return setError("Enter a chit name.");
    setBusy(true);
    const state = migrate ? loadAppData() : fresh();
    if (!state.bids)
      state.bids = Array(state.settings.groups).fill(
        calculateStartingPrice(state.settings),
      );
    const { error } = await supabase
      .from("chits")
      .insert({ owner_id: session.user.id, name: name.trim(), state });
    setBusy(false);
    if (error) setError(error.message);
    else {
      setName("");
      setError("");
      refresh();
    }
  }
  function open(row) {
    latest.current = row.state;
    revision.current = row.revision;
    failed.current = false;
    setStatus("Cloud saved");
    setError("");
    setActive(row);
  }
  function save(state) {
    if (JSON.stringify(latest.current) === JSON.stringify(state)) return;
    latest.current = state;
    enqueue(state);
  }
  function enqueue(state) {
    const id = active.id;
    pending.current++;
    setStatus("Saving…");
    queue.current = queue.current
      .then(async () => {
        if (failed.current) return;
        const rev = revision.current;
        const { data, error } = await supabase
          .from("chits")
          .update({ state, revision: rev + 1 })
          .eq("id", id)
          .eq("revision", rev)
          .select("revision")
          .maybeSingle();
        if (error || !data)
          throw new Error(
            error?.message ||
              "Another device changed this chit. Your changes were not uploaded.",
          );
        revision.current = data.revision;
      })
      .catch((e) => {
        failed.current = true;
        setError(e.message);
      })
      .finally(() => {
        pending.current--;
        setStatus(
          failed.current
            ? "NOT SAVED"
            : pending.current
              ? "Saving…"
              : "Cloud saved",
        );
      });
  }
  useEffect(() => {
    const warn = (e) => {
      if (pending.current || failed.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  async function exit() {
    await queue.current;
    if (failed.current) {
      setError(
        "Unsaved changes remain. Download recovery JSON before leaving.",
      );
      return;
    }
    setActive(null);
    refresh();
  }
  function recovery() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(latest.current, null, 2)], {
        type: "application/json",
      }),
    );
    a.download = "chitflow-recovery.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  if (!supabase)
    return (
      <main className="container">
        <h1>Configure Supabase</h1>
        <p>
          Copy .env.example to .env.local and enter your project URL and public
          key. Restart Vite.
        </p>
      </main>
    );
  if (!ready) return <main className="container">Loading…</main>;
  if (!session)
    return (
      <main className="container">
        <h1>ChitFlow Admin</h1>
        <form
          className="ledger-card"
          onSubmit={async (e) => {
            e.preventDefault();
            const { error } = await supabase.auth.signInWithPassword({
              email,
              password,
            });
            setError(error?.message || "");
          }}
        >
          <label className="field-label">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="field-label">
            Password
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button className="primary-btn">Sign in</button>
        </form>
        <p role="alert">{error}</p>
      </main>
    );
  if (active)
    return (
      <>
        <div className="container" style={{ padding: "12px 24px" }}>
          <strong>{active.name}</strong>
          {error && (
            <div className="notice error">
              {error}
              <button onClick={recovery}>Recovery JSON</button>
            </div>
          )}
          {status === "NOT SAVED" && (
            <button
              className="ghost-btn"
              onClick={() => {
                recovery();
                setActive(null);
                refresh();
              }}
            >
              Download recovery and close
            </button>
          )}
        </div>
        <App
          key={active.id}
          initialData={active.state}
          onChange={save}
          cloudStatus={status}
          onExit={exit}
        />
      </>
    );
  return (
    <main className="container">
      <div className="section-heading">
        <h1>Chit Management</h1>
        <button className="ghost-btn" onClick={() => supabase.auth.signOut()}>
          Sign out
        </button>
      </div>
      <div className="ledger-card">
        <label className="field-label">
          Chit name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button
          disabled={busy}
          className="primary-btn"
          onClick={() => create()}
        >
          Create new chit
        </button>{" "}
        <button
          disabled={busy}
          className="ghost-btn"
          onClick={() => create(true)}
        >
          Copy existing browser history
        </button>
      </div>
      <p role="alert">{error}</p>
      <div className="group-grid">
        {rows.map((row) => {
          const s = row.state.settings;
          const count = new Set(
            row.state.history
              .map((r) => Number(r.month))
              .filter((m) => m >= 1 && m <= s.totalMonths),
          ).size;
          return (
            <article className="bid-card" key={row.id}>
              <h2>{row.name}</h2>
              <p>
                {count === s.totalMonths ? "Completed" : "Active"} · {count}/
                {s.totalMonths} months · {s.totalMembers} members
              </p>
              <progress value={count} max={s.totalMonths} />
              <p>
                <button className="primary-btn" onClick={() => open(row)}>
                  Open chit / History / Excel
                </button>
              </p>
              <button
                className="ghost-btn"
                onClick={async () => {
                  const n = window.prompt("Rename chit", row.name);
                  if (!n?.trim()) return;
                  const { error } = await supabase
                    .from("chits")
                    .update({ name: n.trim() })
                    .eq("id", row.id);
                  if (error) setError(error.message);
                  else refresh();
                }}
              >
                Rename
              </button>
            </article>
          );
        })}
      </div>
    </main>
  );
}
