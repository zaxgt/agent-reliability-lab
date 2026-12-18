import { useState } from "react";
import { Brand } from "./Hero";
const key = import.meta.env.VITE_FIREBASE_API_KEY;
export const hosted =
  !!key || !["localhost", "127.0.0.1"].includes(location.hostname);
export const signed = () => !!sessionStorage.labSession;
function save(idToken: string, refreshToken: string, expiresIn: string) {
  sessionStorage.labSession = JSON.stringify({
    idToken,
    refreshToken,
    until: Date.now() + Number(expiresIn) * 1000 - 90000,
  });
}
export function logout() {
  sessionStorage.removeItem("labSession");
  location.replace(location.pathname);
  location.reload();
}
let refreshing: Promise<string> | undefined;
export async function token(): Promise<string> {
  if (!hosted) return "";
  if (!signed()) throw Error("Sign in to continue");
  const s = JSON.parse(sessionStorage.labSession);
  if (Date.now() < s.until) return s.idToken;
  if (!refreshing)
    refreshing = (async () => {
      const r = await fetch(
        "https://securetoken.googleapis.com/v1/token?key=" + key,
        {
          method: "POST",
          body: new URLSearchParams({
            grant_type: "refresh_token",
            refresh_token: s.refreshToken,
          }),
        },
      );
      if (!r.ok) {
        logout();
        throw Error("Session expired");
      }
      const d = await r.json();
      save(d.id_token, d.refresh_token, d.expires_in);
      return d.id_token as string;
    })().finally(() => (refreshing = undefined));
  return refreshing;
}
export function Login() {
  const [mode, set] = useState("Sign in"),
    [msg, show] = useState(""),
    [busy, wait] = useState(false);
  return (
    <div className="login">
      <Brand />
      <article>
        <h2>{mode}</h2>
        <p>Access your experiments from this browser.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            wait(true);
            show("");
            const form = new FormData(e.currentTarget),
              email = form.get("email"),
              password = form.get("password");
            try {
              if (!key)
                throw Error(
                  "Firebase is not configured for this installation.",
                );
              const reset = mode === "Reset password";
              const path = reset
                ? "sendOobCode"
                : mode === "Sign in"
                  ? "signInWithPassword"
                  : "signUp";
              const r = await fetch(
                "https://identitytoolkit.googleapis.com/v1/accounts:" +
                  path +
                  "?key=" +
                  key,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(
                    reset
                      ? { email, requestType: "PASSWORD_RESET" }
                      : { email, password, returnSecureToken: true },
                  ),
                },
              );
              const d = await r.json();
              if (!r.ok)
                throw Error(d.error.message.replaceAll("_", " ").toLowerCase());
              if (reset) {
                show("Check your email for a password reset link.");
                return;
              }
              save(d.idToken, d.refreshToken, d.expiresIn);
              location.hash = "experiments";
              location.reload();
            } catch (err) {
              show(String(err));
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            Email
            <input name="email" type="email" required autoComplete="email" />
          </label>
          {mode !== "Reset password" && (
            <label>
              Password
              <input
                name="password"
                type="password"
                minLength={8}
                required
                autoComplete={
                  mode === "Sign in" ? "current-password" : "new-password"
                }
              />
            </label>
          )}
          <button disabled={busy} className="primary">
            {busy ? "Connecting…" : mode}
          </button>
          <small role="alert">{msg}</small>
        </form>
        {["Sign in", "Create account", "Reset password"]
          .filter((x) => x !== mode)
          .map((x) => (
            <button
              key={x}
              className="link"
              onClick={() => {
                set(x);
                show("");
              }}
            >
              {x}
            </button>
          ))}
      </article>
      <a href="#privacy">Privacy and contact</a>
    </div>
  );
}
