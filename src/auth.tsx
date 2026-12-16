import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { SESSION_EXPIRED_EVENT } from "./api";
import {
  acceptInvite,
  getUser,
  handleAuthCallback,
  login,
  logout,
  onAuthChange,
  requestPasswordRecovery,
  updateUser,
} from "@netlify/identity";

// Local testing only (VITE_DEV_NO_AUTH=1): skip the login screen.
const DEV_NO_AUTH = import.meta.env.DEV && import.meta.env.VITE_DEV_NO_AUTH === "1";

type Mode =
  | { kind: "loading" }
  | { kind: "login" }
  | { kind: "forgot" }
  | { kind: "invite"; token: string }
  | { kind: "recovery" }
  | { kind: "in"; email: string };

export function AuthGate({ children }: { children: (email: string, signOut: () => void) => ReactNode }) {
  const [mode, setMode] = useState<Mode>(DEV_NO_AUTH ? { kind: "in", email: "local tester" } : { kind: "loading" });
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (DEV_NO_AUTH) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await handleAuthCallback();
        if (cancelled) return;
        if (result?.type === "invite" && result.token) return setMode({ kind: "invite", token: result.token });
        if (result?.type === "recovery") return setMode({ kind: "recovery" });
      } catch (e) {
        setError(messageOf(e, "That link has expired or was already used."));
      }
      const user = await getUser();
      if (!cancelled) setMode(user ? { kind: "in", email: user.email ?? "" } : { kind: "login" });
    })();
    const unsubscribe = onAuthChange((event, user) => {
      if (event === "logout") setMode({ kind: "login" });
      else if (event === "login" && user) setMode({ kind: "in", email: user.email ?? "" });
    });
    const onExpired = () => {
      void logout().catch(() => {});
      setInfo("Your sign-in expired. Please sign in again.");
      setMode({ kind: "login" });
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
    };
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(messageOf(e, "Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const signOut = () => {
    if (DEV_NO_AUTH) return;
    void logout().finally(() => setMode({ kind: "login" }));
  };

  if (mode.kind === "in") return <>{children(mode.email, signOut)}</>;
  if (mode.kind === "loading") return <div className="auth-page"><div className="auth-card">Loading…</div></div>;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    if (mode.kind === "login") {
      return run(async () => {
        const user = await login(email, password);
        setMode({ kind: "in", email: user.email ?? email });
      });
    }
    if (mode.kind === "forgot") {
      return run(async () => {
        await requestPasswordRecovery(email);
        setInfo("If that email has an account, a reset link is on its way.");
        setMode({ kind: "login" });
      });
    }
    if (password.length < 8) return setError("Please use at least 8 characters.");
    if (mode.kind === "invite") {
      return run(async () => {
        const user = await acceptInvite(mode.token, password);
        setMode({ kind: "in", email: user.email ?? "" });
      });
    }
    return run(async () => {
      const user = await updateUser({ password });
      setMode({ kind: "in", email: user.email ?? "" });
    });
  };

  const needsEmail = mode.kind === "login" || mode.kind === "forgot";
  const needsPassword = mode.kind !== "forgot";
  const title = {
    login: "Sign in",
    forgot: "Reset your password",
    invite: "Welcome! Choose a password",
    recovery: "Choose a new password",
  }[mode.kind];

  return (
    <div className="auth-page">
    <div className="auth-card">
      <img className="auth-logo" src="/e4e-logo.png" alt="Echoes for Excellence logo" />
      <h1>E4E Program Tracker</h1>
      <h2>{title}</h2>
      {info && <p className="notice">{info}</p>}
      {error && <p className="error">{error}</p>}
      <form onSubmit={submit}>
        {needsEmail && (
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
        )}
        {needsPassword && (
          <label>
            {mode.kind === "login" ? "Password" : "New password"}
            <input
              name="password"
              type="password"
              autoComplete={mode.kind === "login" ? "current-password" : "new-password"}
              required
            />
          </label>
        )}
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : mode.kind === "forgot" ? "Send reset link" : "Continue"}
        </button>
      </form>
      {mode.kind === "login" && (
        <button className="link" onClick={() => { setError(""); setMode({ kind: "forgot" }); }}>
          Forgot password?
        </button>
      )}
      {mode.kind === "forgot" && (
        <button className="link" onClick={() => setMode({ kind: "login" })}>Back to sign in</button>
      )}
      <p className="muted small">Access is by invitation only.</p>
    </div>
    </div>
  );
}

function messageOf(e: unknown, fallback: string) {
  const m = (e as { message?: string })?.message;
  return m && m.length < 200 ? m : fallback;
}
