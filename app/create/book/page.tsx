"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged, type User } from "firebase/auth";
import { addDoc, collection, serverTimestamp, updateDoc, doc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";

import { auth, db, storage } from "@/src/lib/firebase";
import { parseBookHashtags } from "@/src/lib/parseBookHashtags";

const COVER_MAX_BYTES = 5 * 1024 * 1024;
const GLASS =
  "rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl shadow-[0_8px_40px_rgba(168,85,247,0.16)]";
const INPUT =
  "w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-white placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500";
const BTN =
  "inline-flex items-center justify-center rounded-full bg-gradient-to-r from-purple-500 to-blue-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-purple-500/25 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";

type ProfileLike = {
  role?: "reader" | "writer";
};

function validateCoverFile(file: File): string | null {
  if (!file.type.startsWith("image/")) {
    return "Cover must be an image.";
  }
  if (file.size > COVER_MAX_BYTES) {
    return "Cover must be 5MB or smaller.";
  }
  return null;
}

export default function CreateBookPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<"reader" | "writer">("reader");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [hashtagsRaw, setHashtagsRaw] = useState("");
  const [priceStr, setPriceStr] = useState("0");

  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const coverPreviewRef = useRef<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setRole("reader");
        setLoading(false);
        return;
      }

      try {
        const { getDoc } = await import("firebase/firestore");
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

  const revokeCoverPreview = () => {
    const u = coverPreviewRef.current;
    if (u) URL.revokeObjectURL(u);
    coverPreviewRef.current = null;
    setCoverPreview(null);
  };

  useEffect(() => {
    return () => {
      revokeCoverPreview();
    };
  }, []);

  function onCoverPicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    setUploadError(null);
    revokeCoverPreview();
    setCoverFile(null);
    if (!file) return;
    const err = validateCoverFile(file);
    if (err) {
      setUploadError(err);
      return;
    }
    const url = URL.createObjectURL(file);
    coverPreviewRef.current = url;
    setCoverPreview(url);
    setCoverFile(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user?.uid || role !== "writer" || saving) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    const hashtags = parseBookHashtags(hashtagsRaw);
    const priceNum = Math.max(0, Number.parseFloat(priceStr.trim()) || 0);

    setSaving(true);
    setUploadError(null);
    try {
      const bookRefStub = await addDoc(collection(db, "books"), {
        title: trimmedTitle,
        description: description.trim(),
        coverUrl: "",
        authorId: user.uid,
        hashtags,
        price: priceNum,
        createdAt: serverTimestamp(),
        totalReads: 0,
        totalLikes: 0,
        viewsCount: 0,
        likesCount: 0,
        likedBy: [] as string[],
        libraryCount: 0,
      });

      const id = bookRefStub.id;

      if (coverFile) {
        const storageRef = ref(storage, `books/${id}/cover.jpg`);
        await uploadBytes(storageRef, coverFile, { contentType: coverFile.type });
        const coverUrl = await getDownloadURL(storageRef);
        await updateDoc(doc(db, "books", id), {
          coverUrl,
        });
      }

      router.push(`/book/${id}`);
    } catch (err) {
      console.error("create book:", err);
      setUploadError("Something went wrong. Try again.");
    } finally {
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
          <p className="text-sm text-gray-300">Sign in to create a book.</p>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="mt-4 text-sm font-medium text-purple-300 hover:text-white"
          >
            ← Home
          </button>
        </div>
      </div>
    );
  }

  if (role !== "writer") {
    return (
      <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white sm:px-6">
        <div className={GLASS}>
          <p className="text-sm text-gray-300">
            Only writers can create books. Upgrade your role in Settings.
          </p>
          <button
            type="button"
            onClick={() => router.push("/settings")}
            className="mt-4 text-sm font-medium text-purple-300 hover:text-white"
          >
            Open settings
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">Create New Book</h1>
      <p className="mt-2 text-sm text-gray-400">
        Add details and a cover image, then publish your book shell.
      </p>

      <form onSubmit={handleSubmit} className={`${GLASS} mt-6 space-y-4`}>
        <div>
          <label htmlFor="book-title" className="mb-1 block text-xs text-gray-400">
            Title
          </label>
          <input
            id="book-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={INPUT}
            placeholder="Book title"
            required
          />
        </div>

        <div>
          <label htmlFor="book-description" className="mb-1 block text-xs text-gray-400">
            Description
          </label>
          <textarea
            id="book-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            className={`${INPUT} resize-y`}
            placeholder="What is this book about?"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs text-gray-400">Cover image</label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={onCoverPicked}
          />
          <div className="flex flex-wrap items-start gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
            >
              {coverFile ? "Change cover" : "Choose file"}
            </button>
            {coverPreview ? (
              <button
                type="button"
                className="text-xs text-gray-400 underline hover:text-white"
                onClick={() => {
                  revokeCoverPreview();
                  setCoverFile(null);
                }}
              >
                Remove
              </button>
            ) : null}
          </div>
          <p className="mt-1 text-[11px] text-gray-500">Stored at books/[bookId]/cover.jpg · optional</p>
          {coverPreview ? (
            <div className="mt-3 overflow-hidden rounded-xl border border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
              <img src={coverPreview} alt="Cover preview" className="max-h-48 w-full object-cover" />
            </div>
          ) : null}
        </div>

        <div>
          <label htmlFor="book-tags" className="mb-1 block text-xs text-gray-400">
            Hashtags (comma-separated)
          </label>
          <input
            id="book-tags"
            type="text"
            value={hashtagsRaw}
            onChange={(e) => setHashtagsRaw(e.target.value)}
            className={INPUT}
            placeholder="fantasy, romance, short-story"
          />
        </div>

        <div>
          <label htmlFor="book-price" className="mb-1 block text-xs text-gray-400">
            Price (optional, default free)
          </label>
          <input
            id="book-price"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={priceStr}
            onChange={(e) => setPriceStr(e.target.value)}
            className={INPUT}
            placeholder="0"
          />
        </div>

        {uploadError ? (
          <p className="text-sm text-red-300/95" role="alert">
            {uploadError}
          </p>
        ) : null}

        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={saving} className={BTN}>
            {saving ? "Creating…" : "Create Book"}
          </button>
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-gray-300 transition hover:bg-white/10 hover:text-white"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
