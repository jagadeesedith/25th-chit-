import React, { useState } from "react";
import {
  IndianRupee,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Wallet,
  TrendingUp,
  History,
  LoaderCircle,
} from "lucide-react";

import { supabase } from "../lib/supabase";
import "./Login.css";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;
    } catch (err) {
      setError(err.message || "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError("");
    setGoogleLoading(true);

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin,
        },
      });

      if (error) throw error;
    } catch (err) {
      setError(err.message || "Google sign-in failed.");
      setGoogleLoading(false);
    }
  }

  return (
    <div className="cf-login-page">
      <div className="cf-login-container">
        {/* LEFT BRAND PANEL */}
        <section className="cf-brand-panel">
          <div className="cf-decoration cf-decoration-one" />
          <div className="cf-decoration cf-decoration-two" />

          <div className="cf-brand">
            <div className="cf-logo">
              <IndianRupee size={30} />
            </div>

            <div>
              <h2>ChitFlow</h2>
              <span>SMART CHIT MANAGEMENT</span>
            </div>
          </div>

          <div className="cf-brand-content">
            <div className="cf-badge">
              <ShieldCheck size={16} />
              Secure Financial Workspace
            </div>

            <h1>
              Manage your chits.
              <br />
              <em>Master your finances.</em>
            </h1>

            <p>
              One powerful workspace for bidding, Kasuru, monthly records and
              financial management.
            </p>

            <div className="cf-features">
              <div className="cf-feature">
                <div className="cf-feature-icon">
                  <Wallet size={22} />
                </div>
                <div>
                  <strong>Smart Bidding</strong>
                  <p>Manage multiple chit groups effortlessly.</p>
                </div>
              </div>

              <div className="cf-feature">
                <div className="cf-feature-icon">
                  <TrendingUp size={22} />
                </div>
                <div>
                  <strong>Financial Insights</strong>
                  <p>Calculate Kasuru, payouts and profits.</p>
                </div>
              </div>

              <div className="cf-feature">
                <div className="cf-feature-icon">
                  <History size={22} />
                </div>
                <div>
                  <strong>Cloud History</strong>
                  <p>Access your saved records across devices.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="cf-brand-footer">
            <ShieldCheck size={17} />
            Protected by Supabase Authentication
          </div>
        </section>

        {/* RIGHT LOGIN PANEL */}
        <section className="cf-form-panel">
          <div className="cf-form-content">
            <div className="cf-mobile-logo">
              <IndianRupee size={26} />
            </div>

            <span className="cf-admin-label">ADMIN WORKSPACE</span>

            <h2>Welcome back.</h2>

            <p className="cf-subtitle">
              Sign in to manage your chit collections.
            </p>

            <button
              type="button"
              className="cf-google-button"
              onClick={handleGoogleLogin}
              disabled={loading || googleLoading}
            >
              {googleLoading ? (
                <LoaderCircle size={21} className="cf-spinner" />
              ) : (
                <svg width="22" height="22" viewBox="0 0 48 48">
                  <path
                    fill="#4285F4"
                    d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.42h11a9.4 9.4 0 0 1-4.08 6.17v5.13h6.6c3.86-3.55 6.09-8.78 6.09-14.8z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 44c5.51 0 10.13-1.83 13.51-4.74l-6.6-5.13c-1.83 1.23-4.17 1.96-6.91 1.96-5.32 0-9.83-3.59-11.44-8.42H5.75v5.29A20 20 0 0 0 24 44z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12.56 27.67A12 12 0 0 1 11.93 24c0-1.27.22-2.5.63-3.67v-5.29H5.75A20 20 0 0 0 4 24c0 3.23.77 6.29 2.14 9.04z"
                  />
                  <path
                    fill="#EA4335"
                    d="M24 11.91c3 0 5.69 1.03 7.81 3.05l5.86-5.86C34.12 5.79 29.5 4 24 4A20 20 0 0 0 5.75 15.04l6.81 5.29c1.61-4.83 6.12-8.42 11.44-8.42z"
                  />
                </svg>
              )}
              Continue with Google
            </button>

            <div className="cf-divider">
              <span />
              OR SIGN IN WITH EMAIL
              <span />
            </div>

            {error && (
              <div className="cf-login-error" role="alert">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin}>
              <label className="cf-input-label">Email address</label>

              <div className="cf-input-wrapper">
                <Mail size={19} />

                <input
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>

              <label className="cf-input-label">Password</label>

              <div className="cf-input-wrapper">
                <LockKeyhole size={19} />

                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  className="cf-password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>

              <button
                type="submit"
                className="cf-signin-button"
                disabled={loading || googleLoading}
              >
                {loading ? (
                  <>
                    <LoaderCircle size={20} className="cf-spinner" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign In
                    <ArrowRight size={20} />
                  </>
                )}
              </button>
            </form>

            <div className="cf-security-note">
              <ShieldCheck size={18} />
              Your financial records are protected by secure authentication.
            </div>
          </div>

          <footer className="cf-login-footer">
            © {new Date().getFullYear()} ChitFlow
            <span>Private Admin Workspace</span>
          </footer>
        </section>
      </div>
    </div>
  );
}
