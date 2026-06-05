"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot, updateDoc } from "firebase/firestore";

import { signOutEverywhere } from "@/lib/auth";
import { auth, db } from "@/src/lib/firebase";
import { getDisplayName } from "@/src/lib/getDisplayName";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type ProfileLike = {
  username?: string | null;
  role?: "reader" | "writer";
};

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileLike | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, setUser);
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      setProfile(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, "users", user.uid),
      (snap) => {
        setProfile(snap.exists() ? (snap.data() as ProfileLike) : null);
      },
      handleSnapshotError,
    );
    return () => unsub();
  }, [user?.uid]);

  async function handleSignOut() {
    try {
      await signOutEverywhere();
      router.push("/login");
      router.refresh();
    } catch (e) {
      console.error("Sign out:", e);
    }
  }

  async function handleRename() {
    const u = auth.currentUser;
    if (!u) return;
    const next = window.prompt(
      "New display name",
      getDisplayName(u, profile),
    );
    const trimmed = next?.trim();
    if (!trimmed) return;
    try {
      await updateDoc(doc(db, "users", u.uid), {
        username: trimmed,
      });
    } catch (e) {
      console.error("update username:", e);
    }
    router.refresh();
  }

  async function handleUpgradeRole() {
    const u = auth.currentUser;
    if (!u) return;
    try {
      await updateDoc(doc(db, "users", u.uid), {
        role: "writer",
      });
    } catch (e) {
      console.error("upgrade role:", e);
    }
  }

  const role =
    profile?.role === "writer" ? "writer" : "reader";

  const displayName =
    user != null ? getDisplayName(user, profile) : "Guest";

  return (
    <div className="min-h-screen px-5 pb-20 pt-20 text-white">
      <div className="mx-auto max-w-md">
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-6 text-sm text-white/65 transition hover:text-white"
        >
          ← Back
        </button>
        <h1 className="mb-8 text-xl font-semibold tracking-tight">Settings</h1>

        {user ? (
          <div className="space-y-6 rounded-2xl border border-white/10 bg-white/[0.05] p-6 backdrop-blur">
            <div>
              <p className="text-xs uppercase tracking-[0.12em] text-white/45">
                Signed in as
              </p>
              <p className="mt-1 text-lg font-medium text-white">{displayName}</p>
              {user.email ? (
                <p className="mt-2 text-sm text-white/55">{user.email}</p>
              ) : null}
              <p className="mt-2 text-sm text-white/65">
                Role: <span className="font-medium text-white">{role}</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void handleRename()}
                className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
              >
                Edit display name
              </button>
              <button
                type="button"
                onClick={() => void handleUpgradeRole()}
                disabled={role === "writer"}
                className="rounded-xl border border-purple-400/35 px-4 py-2 text-sm font-medium text-purple-200 transition hover:bg-purple-500/15 disabled:cursor-default disabled:opacity-45"
              >
                {role === "writer" ? "Writer role active" : "Upgrade to writer"}
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="rounded-xl bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/15"
              >
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-6 text-white/70">
            <p className="mb-4">Sign in from the menu to manage your account.</p>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="text-purple-300 underline underline-offset-2 transition hover:text-blue-200"
            >
              Go to home
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
