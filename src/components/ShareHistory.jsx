import React, { useEffect, useState } from "react";
import { Copy, ExternalLink, Globe, RefreshCw, Share2, ShieldCheck, X } from "lucide-react";
import {
  createShareURL,
  disableShare,
  enableShare,
  getShare,
  regenerateShare,
} from "../lib/sharing.js";
import "./ShareHistory.css";

export default function ShareHistory({ chitId }) {
  const [open, setOpen] = useState(false);
  const [share, setShare] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const link = share?.is_enabled ? createShareURL(share.share_token) : "";

  useEffect(() => {
    if (!open || !chitId) return;
    let cancelled = false;
    setBusy(true);
    setError("");
    getShare(chitId)
      .then((result) => {
        if (!cancelled) setShare(result);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, chitId]);

  async function toggle(enabled) {
    setBusy(true);
    setError("");
    try {
      if (enabled) {
        setShare(await enableShare(chitId));
      } else {
        await disableShare(chitId);
        setShare((current) => current ? { ...current, is_enabled: false } : current);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function regenerate() {
    setBusy(true);
    setError("");
    try {
      setShare(await regenerateShare(chitId));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <>
      <button type="button" className="ghost-btn cf-share-trigger" onClick={() => setOpen(true)}>
        <Share2 size={15} /> Share History
      </button>

      {open && (
        <div className="cf-share-overlay" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}>
          <section className="cf-share-modal" role="dialog" aria-modal="true">
            <div className="cf-share-modal-head">
              <div>
                <p><Globe size={15} /> Public history</p>
                <h2>Share chit history</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close"><X /></button>
            </div>

            {error && <div className="cf-share-error">{error}</div>}

            <div className="cf-share-status">
              <ShieldCheck size={24} />
              <div>
                <strong>{share?.is_enabled ? "Public sharing is on" : "Public sharing is off"}</strong>
                <small>Recipients get a read-only history page.</small>
              </div>
              <button type="button" disabled={busy} onClick={() => toggle(!share?.is_enabled)}>
                {share?.is_enabled ? "Disable" : "Enable"}
              </button>
            </div>

            {link && (
              <div className="cf-share-link">
                <input readOnly value={link} />
                <button type="button" onClick={copyLink}><Copy size={16} /> {copied ? "Copied" : "Copy"}</button>
                <a href={link} target="_blank" rel="noreferrer" aria-label="Open public history"><ExternalLink size={16} /></a>
              </div>
            )}

            {share && (
              <button type="button" className="cf-share-regenerate" disabled={busy} onClick={regenerate}>
                <RefreshCw size={16} /> Regenerate link
              </button>
            )}
          </section>
        </div>
      )}
    </>
  );
}
