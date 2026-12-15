"use client";

export const dynamic = "force-dynamic";

import { useState, Suspense } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import PasswordInput from "@/components/PasswordInput";

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [usePassword, setUsePassword] = useState(false);
  const [linkSentTo, setLinkSentTo] = useState("");
  const searchParams = useSearchParams();
  const urlError = searchParams.get("error");
  const urlErrorMessage =
    urlError === "profile_setup"
      ? "Account setup failed. Please try signing up again or contact support."
      : urlError === "auth"
      ? "That link is invalid or has expired. Request a new one below, and open it in the same browser you requested it from."
      : null;

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handlePasswordSignIn() {
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      router.push("/dashboard");
    }
  }

  async function handleSendLink() {
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        // Existing accounts only: new accounts need a username, so they go through /signup.
        shouldCreateUser: false,
        emailRedirectTo: `${location.origin}/api/auth/callback?next=${encodeURIComponent("/dashboard")}`,
      },
    });
    setLoading(false);
    if (error) {
      setError(
        /signups not allowed/i.test(error.message)
          ? "No account found for that email."
          : error.message
      );
    } else {
      setLinkSentTo(email);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    if (usePassword) {
      await handlePasswordSignIn();
    } else {
      await handleSendLink();
    }
  }

  if (linkSentTo) {
    return (
      <div className="auth-container">
        <h1>Check your email</h1>
        <p className="subtitle">
          We sent a sign-in link to <strong>{linkSentTo}</strong>. Open it in this browser to sign in.
        </p>
        <p className="auth-footer">
          Didn&apos;t get it?{" "}
          <button type="button" className="auth-link-btn" onClick={() => setLinkSentTo("")}>
            Try again
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="auth-container">
      <h1>Sign in</h1>
      {urlErrorMessage && <p className="auth-error">{urlErrorMessage}</p>}
      <form onSubmit={handleSubmit} className="auth-form">
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoFocus
          />
        </label>
        {usePassword && (
          <label>
            Password
            <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
        )}
        {error && <p className="auth-error">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary">
          {usePassword
            ? loading ? "Signing in..." : "Sign in"
            : loading ? "Sending..." : "Email me a sign-in link"}
        </button>
      </form>
      <p className="auth-footer">
        <button
          type="button"
          className="auth-link-btn"
          onClick={() => {
            setUsePassword(!usePassword);
            setError("");
          }}
        >
          {usePassword ? "Email me a sign-in link instead" : "Sign in with a password instead"}
        </button>
      </p>
      <p className="auth-footer">
        No account? <Link href="/signup">Sign up</Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
