"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged, type User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";

import { auth, db } from "@/src/lib/firebase";
import { COMPOSE_KEY } from "@/components/BottomNav";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type UserRole = "reader" | "writer";

type ProfileLike = {
  role?: UserRole;
};

const CARD =
  "rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl shadow-[0_8px_40px_rgba(168,85,247,0.16)]";

const BIG_BTN =
  "w-full rounded-xl border border-white/10 bg-linear-to-r from-purple-500/90 to-blue-500/90 px-5 py-4 text-left text-base font-semibold text-white shadow-lg shadow-purple-500/20 transition duration-200 hover:scale-[1.01] hover:opacity-95";

export default function CreatePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>("reader");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) {
        setRole("reader");
        setLoading(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user?.uid) return;

    const unsub = onSnapshot(
      doc(db, "users", user.uid),
      (snap) => {
        const profile = snap.exists() ? (snap.data() as ProfileLike) : null;
        setRole(profile?.role === "writer" ? "writer" : "reader");
        setLoading(false);
      },
      handleSnapshotError,
    );
    return () => unsub();
  }, [user?.uid]);

  function openComposerHome() {
    try {
      sessionStorage.setItem(COMPOSE_KEY, "1");
    } catch {
      /* ignore */
    }
    router.push("/");
  }

  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">Create</h1>
      <p className="mt-2 text-sm text-gray-400">
        {loading
          ? "Loading role..."
          : `Role: ${role === "writer" ? "Writer" : "Reader"}`}
      </p>

      {!user ? (
        <div className={`${CARD} mt-6`}>
          <p className="text-sm text-gray-300">
            Sign in to access create actions.
          </p>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="mt-4 text-sm font-medium text-purple-300 transition hover:text-white"
          >
            ← Go home
          </button>
        </div>
      ) : role === "writer" ? (
        <section className={`${CARD} mt-6 space-y-3`} aria-label="Writer actions">
          <button
            type="button"
            className={BIG_BTN}
            onClick={() => router.push("/create/book")}
          >
            Create new book
          </button>
          <button
            type="button"
            className={BIG_BTN}
            onClick={() => router.push("/books?create=chapter")}
          >
            Add chapter
          </button>
          <button
            type="button"
            className={BIG_BTN}
            onClick={() => router.push("/books?view=manage")}
          >
            Manage books
          </button>
        </section>
      ) : (
        <section className={`${CARD} mt-6 space-y-3`} aria-label="Reader actions">
          <button type="button" className={BIG_BTN} onClick={openComposerHome}>
            Create post
          </button>
          <button
            type="button"
            className={BIG_BTN}
            onClick={() => router.push("/communities")}
          >
            Share story
          </button>
          <button type="button" className={BIG_BTN} onClick={openComposerHome}>
            Ask question
          </button>
        </section>
      )}
    </div>
  );
}
