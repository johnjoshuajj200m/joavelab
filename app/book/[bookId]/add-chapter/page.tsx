"use client";

import { FormEvent, use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged, type User } from "firebase/auth";
import Link from "next/link";
import { addDoc, collection, doc, getDoc, getDocs, serverTimestamp } from "firebase/firestore";

import { auth, db } from "@/src/lib/firebase";
const GLASS =
  "rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl shadow-[0_8px_40px_rgba(168,85,247,0.16)]";
const INPUT =
  "w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-white placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500";
const BTN =
  "inline-flex items-center justify-center rounded-full bg-gradient-to-r from-purple-500 to-blue-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-purple-500/25 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";

type ProfileLike = {
  role?: "reader" | "writer";
};

type BookMinimal = {
  title?: string;
  authorId?: string;
};

export default function AddChapterPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const { bookId } = use(params);
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<"reader" | "writer">("reader");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [book, setBook] = useState<BookMinimal | null>(null);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setRole("reader");
        setLoading(false);
        return;
      }

      try {
        const snap = await getDoc(doc(db, "users", u.uid));
        const profile = snap.exists() ? (snap.data() as ProfileLike) : null;
        setRole(profile?.role === "writer" ? "writer" : "reader");
      } catch {
        setRole("reader");
      } finally {
        setLoading(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!bookId) return;
    let cancelled = false;

    void (async () => {
      try {
        const snap = await getDoc(doc(db, "books", bookId));
        if (cancelled) return;
        if (!snap.exists()) setBook(null);
        else setBook(snap.data() as BookMinimal);
      } catch (e) {
        console.error(e);
        if (!cancelled) setBook(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [bookId]);

  const canEdit =
    user?.uid &&
    role === "writer" &&
    book?.authorId &&
    book.authorId === user.uid;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user?.uid || !canEdit || saving || !bookId) return;

    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle || !trimmedContent) return;

    setSaving(true);
    try {
      const snap = await getDocs(collection(db, "books", bookId, "chapters"));
      let maxOrder = 0;
      snap.forEach((d) => {
        const o = (d.data() as { order?: number }).order;
        if (typeof o === "number" && !Number.isNaN(o)) {
          maxOrder = Math.max(maxOrder, o);
        }
      });
      const order = maxOrder + 1;

      await addDoc(collection(db, "books", bookId, "chapters"), {
        title: trimmedTitle,
        content: trimmedContent,
        order,
        createdAt: serverTimestamp(),
      });
      router.push(`/book/${bookId}`);
    } catch (err) {
      console.error("add chapter:", err);
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[40vh] max-w-xl items-center justify-center px-4 text-gray-400">
        Loading…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white sm:px-6">
        <div className={GLASS}>
          <p className="text-sm text-gray-300">Sign in to add chapters.</p>
          <Link href="/login" className="mt-4 inline-block text-sm font-medium text-purple-300 hover:text-white">
            Log in
          </Link>
        </div>
      </div>
    );
  }

  if (!book) {
    return (
      <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white sm:px-6">
        <p className="text-sm text-gray-400">Book not found.</p>
        <Link href="/books" className="mt-4 inline-block text-sm text-purple-300 hover:text-white">
          ← Books
        </Link>
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white sm:px-6">
        <div className={GLASS}>
          <p className="text-sm text-gray-300">You can&apos;t edit this book.</p>
          <Link
            href={`/book/${bookId}`}
            className="mt-4 inline-block text-sm font-medium text-purple-300 hover:text-white"
          >
            Back to book
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">Add chapter</h1>
      <p className="mt-2 text-sm text-gray-400">
        {book.title?.trim() || "Untitled book"} · order auto-incremented
      </p>

      <form onSubmit={handleSubmit} className={`${GLASS} mt-6 space-y-4`}>
        <div>
          <label htmlFor="chapter-title" className="mb-1 block text-xs text-gray-400">
            Chapter title
          </label>
          <input
            id="chapter-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={INPUT}
            placeholder="Chapter title"
            required
          />
        </div>

        <div>
          <label htmlFor="chapter-content" className="mb-1 block text-xs text-gray-400">
            Content
          </label>
          <textarea
            id="chapter-content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={12}
            className={`${INPUT} resize-y`}
            placeholder="Write chapter content..."
            required
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={saving} className={BTN}>
            {saving ? "Publishing…" : "Publish chapter"}
          </button>
          <button
            type="button"
            onClick={() => router.push(`/book/${bookId}`)}
            className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-gray-300 transition hover:bg-white/10 hover:text-white"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
