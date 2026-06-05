"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import AuthLandingCard from "@/components/AuthLandingCard";
import { useAuth } from "@/context/AuthContext";
import {
  signInWithEmailPassword,
  signInWithGooglePopup,
} from "@/lib/auth";
import { mapFirebaseAuthError } from "@/lib/authErrors";

export default function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = decodeURIComponent(searchParams.get("next") || "/books");
  const safeNext =
    nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/books";

  const { user, loading: authLoading } = useAuth();
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (user) router.replace("/books");
  }, [authLoading, user, router]);

  async function handleGoogle() {
    setError(null);
    setBusy(true);
    try {
      await signInWithGooglePopup();
      router.replace(safeNext);
    } catch (e) {
      setError(mapFirebaseAuthError(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signInWithEmailPassword(email, password);
      router.replace(safeNext);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  if (authLoading || user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-white/60">
        Loading…
      </div>
    );
  }

  return (
    <AuthLandingCard
      title="Log in"
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="font-semibold text-purple-300 underline-offset-4 hover:text-white hover:underline"
          >
            Sign up
          </Link>
        </>
      }
    >
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleGoogle()}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/8 px-4 py-3.5 text-sm font-semibold text-white shadow-[0_0_24px_-4px_rgba(59,130,246,0.45)] transition hover:bg-white/12 hover:shadow-[0_0_28px_-2px_rgba(168,85,247,0.5)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden>
          <path
            fill="currentColor"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="currentColor"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="currentColor"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="currentColor"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        Continue with Google
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setShowEmailForm((v) => !v);
          setError(null);
        }}
        className="w-full rounded-2xl border border-purple-400/35 bg-linear-to-r from-purple-600/85 to-blue-600/85 px-4 py-3.5 text-sm font-semibold text-white shadow-[0_0_28px_-4px_rgba(147,51,234,0.55)] transition hover:from-purple-500 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Continue with Email
      </button>

      {showEmailForm ? (
        <form
          onSubmit={handleEmailSubmit}
          className="space-y-3 rounded-2xl border border-white/10 bg-black/25 p-4"
        >
          <div>
            <label htmlFor="login-email" className="sr-only">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full rounded-xl border border-white/15 bg-white/6 px-3 py-3 text-sm text-white placeholder:text-white/35 outline-none ring-purple-400/40 focus:border-purple-400/50 focus:ring-2"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="sr-only">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full rounded-xl border border-white/15 bg-white/6 px-3 py-3 text-sm text-white placeholder:text-white/35 outline-none ring-purple-400/40 focus:border-purple-400/50 focus:ring-2"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-2 w-full rounded-xl bg-white/12 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/18 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Log in
          </button>
        </form>
      ) : null}

      {error ? (
        <p
          className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-center text-sm text-red-200/95"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </AuthLandingCard>
  );
}
