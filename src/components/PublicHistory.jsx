import React, { useEffect, useState } from "react";
import { Lock, RefreshCw } from "lucide-react";
import { getPublicHistory } from "../lib/sharing.js";
import HistoryTable from "./HistoryTable.jsx";
import "./PublicHistory.css";

export default function PublicHistory({ token }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let requesting = false;

    setLoading(true);
    setData(null);
    setError("");

    async function refresh() {
      if (cancelled || requesting) return;

      requesting = true;

      try {
        const result = await getPublicHistory(token);

        if (!result) {
          throw new Error(
            "This sharing link is invalid or disabled."
          );
        }

        if (!cancelled) {
          setData(result);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setData(null);
          setError(
            err.message || "Unable to load chit history."
          );
        }
      } finally {
        requesting = false;

        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    refresh();

    const timer = setInterval(refresh, 30000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [token, retry]);

  if (loading) {
    return (
      <main className="cf-public-state">
        <RefreshCw className="cf-public-spin" />
        <h2>Loading chit history</h2>
        <p>Connecting to ChitFlow Cloud...</p>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="cf-public-state">
        <Lock />

        <h2>History unavailable</h2>

        <p>
          {error || "This sharing link is unavailable."}
        </p>

        <button
          type="button"
          onClick={() => setRetry((value) => value + 1)}
        >
          <RefreshCw size={16} />
          Try again
        </button>
      </main>
    );
  }

  return (
    <main className="container cf-public-history-page">
      <section className="page">
        <div className="section-heading">
          <div>
            <p className="eyebrow">
              MONTH-BY-MONTH RECORD
            </p>

            <h2>History &amp; profit</h2>
          </div>
        </div>

        <h3 className="cf-public-chit-name">
          {data.name}
        </h3>

        <HistoryTable
          history={data.history || []}
          settings={data.settings}
          readOnly={true}
        />
      </section>
    </main>
  );
}