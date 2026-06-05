"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  setDoc,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";

import { auth, db } from "@/src/lib/firebase";
import { getContinueReading } from "@/src/lib/getContinueReading";
import { handleSnapshotError } from "@/src/lib/snapshotError";

const BTN_PRIMARY =
  "inline-flex shrink-0 items-center justify-center bg-gradient-to-r from-purple-500 to-blue-500 rounded-full px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-purple-500/25 transition hover:opacity-92 active:scale-[0.98]";
const GLASS =
  "rounded-2xl border border-white/10 bg-white/5 p-5 shadow-[0_8px_40px_rgba(168,85,247,0.15)] backdrop-blur-xl";

type BookDoc = {
  title?: string;
  authorId?: string;
  coverUrl?: string;
  description?: string;
  hashtags?: string[];
  price?: number;
  totalReads?: number;
  totalLikes?: number;
  viewsCount?: number;
  likesCount?: number;
  libraryCount?: number;
  likedBy?: string[];
};

type ChapterListItem = {
  id: string;
  title: string;
  meta?: string;
  order?: number;
};

export default function BookDetailsPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const { bookId } = use(params);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [book, setBook] = useState<BookDoc | null>(null);
  const [exists, setExists] = useState(true);
  const [authorUsername, setAuthorUsername] = useState<string | null>(null);
  const [chapters, setChapters] = useState<ChapterListItem[]>([]);
  const [descExpanded, setDescExpanded] = useState(false);
  const [authUid, setAuthUid] = useState<string | null>(null);
  const [inLibrary, setInLibrary] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) =>
      setAuthUid(u?.uid ?? null),
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!bookId) return;

    let cancelled = false;
    const ref = doc(db, "books", bookId);
    const unsub = onSnapshot(
      ref,
      async (snap) => {
        if (cancelled) return;
        if (!snap.exists()) {
          setExists(false);
          setBook(null);
          setLoading(false);
          return;
        }
        setExists(true);
        const data = snap.data() as BookDoc;
        setBook(data);
        setLoading(false);

        const aid = data.authorId?.trim();
        if (aid) {
          const uSnap = await getDoc(doc(db, "users", aid));
          if (!cancelled && uSnap.exists()) {
            const u = uSnap.data() as { username?: string };
            setAuthorUsername(u.username?.trim() || null);
          } else if (!cancelled) setAuthorUsername(null);
        } else if (!cancelled) setAuthorUsername(null);
      },
      handleSnapshotError,
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }, [bookId]);

  useEffect(() => {
    if (!bookId) return;

    const q = query(collection(db, "books", bookId, "chapters"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: ChapterListItem[] = snap.docs.map((d) => {
          const row = d.data() as Record<string, unknown>;
          const title =
            typeof row.title === "string" ? row.title : "Untitled chapter";
          const meta =
            typeof row.meta === "string"
              ? row.meta
              : typeof row.subtitle === "string"
                ? row.subtitle
                : undefined;
          const order =
            typeof row.order === "number"
              ? row.order
              : typeof row.index === "number"
                ? row.index
                : undefined;
          return { id: d.id, title, meta, order };
        });
        rows.sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9));
        setChapters(rows);
      },
      handleSnapshotError,
    );
    return () => unsub();
  }, [bookId]);

  useEffect(() => {
    if (!authUid || !bookId) {
      setInLibrary(false);
      return;
    }

    const libRef = doc(db, "users", authUid, "library", bookId);
    const unsub = onSnapshot(
      libRef,
      (snap) => {
        setInLibrary(snap.exists());
      },
      handleSnapshotError,
    );
    return () => unsub();
  }, [authUid, bookId]);

  const descriptionHint = book?.description?.trim() ?? "";
  const truncatedDesc = useMemo(() => {
    if (descExpanded || descriptionHint.length <= 120) return descriptionHint;
    return `${descriptionHint.slice(0, 120).trim()}…`;
  }, [descExpanded, descriptionHint]);

  const readsCount = book?.totalReads ?? book?.viewsCount ?? 0;
  const likesCount = book?.totalLikes ?? book?.likesCount ?? 0;
  const hashtags = Array.isArray(book?.hashtags) ? book!.hashtags : [];
  const priceVal = typeof book?.price === "number" ? book.price : 0;
  const isAuthor = !!(authUid && book?.authorId && authUid === book.authorId);
  const chaptersCount = chapters.length;

  const hasLiked = !!(
    authUid && Array.isArray(book?.likedBy) && book!.likedBy.includes(authUid)
  );

  async function handleLikeToggle() {
    const user = auth.currentUser;
    if (!user?.uid || !bookId || !book) return;

    const ref = doc(db, "books", bookId);
    const uid = user.uid;

    try {
      if (hasLiked) {
        await updateDoc(ref, {
          totalLikes: increment(-1),
          likesCount: increment(-1),
          likedBy: arrayRemove(uid),
        });
      } else {
        await updateDoc(ref, {
          totalLikes: increment(1),
          likesCount: increment(1),
          likedBy: arrayUnion(uid),
        });
      }
    } catch (e) {
      console.error("book like:", e);
    }
  }

  async function handleLibraryToggle() {
    const user = auth.currentUser;
    if (!user?.uid || !bookId) return;

    const uid = user.uid;
    const libRef = doc(db, "users", uid, "library", bookId);
    const bookRef = doc(db, "books", bookId);
    const wasInLibrary = inLibrary;

    // Optimistic UI for instant feedback.
    setInLibrary(!wasInLibrary);

    try {
      if (wasInLibrary) {
        await deleteDoc(libRef);
        await updateDoc(bookRef, {
          libraryCount: increment(-1),
        });
        return;
      }
      await setDoc(libRef, {
        bookId,
        addedAt: serverTimestamp(),
      });
      await updateDoc(bookRef, {
        libraryCount: increment(1),
      });

      try {
        const username =
          user.displayName?.trim() ||
          user.email?.split("@")[0]?.trim() ||
          user.uid;
        await addDoc(collection(db, "activities"), {
          type: "reading_list_add",
          userId: user.uid,
          username,
          userAvatar: user.photoURL ?? "",
          bookId,
          bookTitle: book?.title?.trim() || "Untitled",
          bookCover: book?.coverUrl ?? "",
          listName: "Favorites",
          createdAt: serverTimestamp(),
        });
      } catch (activityErr) {
        console.error("activities reading_list_add:", activityErr);
      }
    } catch (e) {
      setInLibrary(wasInLibrary);
      console.error("library toggle:", e);
    }
  }

  const firstChapterSlug = chapters.length > 0 ? chapters[0].id : null;

  const handleContinueReading = () => {
    const data = getContinueReading(bookId);

    if (data) {
      if (data.bookId && data.bookId !== bookId) {
        /* wrong book entry → fall through */
      } else if (typeof data.chapterSlug === "string") {
        router.push(`/book/${bookId}/chapter/${data.chapterSlug}`);
        return;
      }
    }

    if (firstChapterSlug) {
      router.push(`/book/${bookId}/chapter/${firstChapterSlug}`);
    }
  };

  function getSavedChapterSlug(): string | null {
    const data = getContinueReading(bookId);
    if (!data) return null;
    if (data.bookId && data.bookId !== bookId) return null;
    return typeof data.chapterSlug === "string" ? data.chapterSlug : null;
  }

  const continueReadingLabel = getSavedChapterSlug() ? "Continue Reading" : "Start Reading";

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center px-4 text-gray-400">
        Loading book…
      </div>
    );
  }

  if (!exists || book == null) {
    return (
      <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white">
        <p className="text-gray-400">Book not found.</p>
        <Link
          href="/books"
          className="mt-4 inline-block text-sm text-purple-300 hover:text-white"
        >
          ← Books
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white sm:px-6">
      <button
        type="button"
        onClick={() => router.back()}
        className="mb-6 text-left text-sm text-purple-300 transition hover:text-white"
      >
        ← Back
      </button>

      <section className={GLASS}>
        <div className="overflow-hidden rounded-xl border border-white/10 shadow-[0_8px_32px_rgba(168,85,247,0.2)]">
          {book.coverUrl ? (
            <img
              src={book.coverUrl}
              alt=""
              className="aspect-[3/4] w-full object-cover object-center max-h-[22rem]"
            />
          ) : (
            <div className="flex aspect-[3/4] max-h-[22rem] w-full items-center justify-center bg-linear-to-br from-purple-900/80 to-blue-950/90 text-gray-400">
              No cover
            </div>
          )}
        </div>

        <h1 className="mt-5 text-xl font-bold leading-snug text-white">
          {book.title ?? "Untitled"}
        </h1>
        <p className="mt-2 text-sm text-gray-400">
          {authorUsername ? (
            <>
              by <span className="text-gray-300">@{authorUsername}</span>
            </>
          ) : (
            <span className="italic text-gray-500">Unknown author</span>
          )}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-gray-400">
          <span title="Reads">
            👁 <span className="tabular-nums text-gray-200">{readsCount}</span>
          </span>
          <span title="Likes">
            ❤️ <span className="tabular-nums text-gray-200">{likesCount}</span>
          </span>
          <span title="Chapters">
            📚{" "}
            <span className="tabular-nums text-gray-200">{chaptersCount}</span>
            <span className="sr-only"> chapters</span>
          </span>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={() => handleContinueReading()} className={BTN_PRIMARY}>
            {continueReadingLabel}
          </button>
          {isAuthor ? (
            <Link
              href={`/book/${bookId}/add-chapter`}
              className="inline-flex shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/8 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/12 active:scale-[0.98]"
            >
              Add chapter
            </Link>
          ) : null}
          <button
            type="button"
            disabled={!authUid}
            onClick={() => void handleLibraryToggle()}
            className={`${BTN_PRIMARY} disabled:opacity-40`}
          >
            {inLibrary ? "In Library ✓" : "Add to Library"}
          </button>
          <button
            type="button"
            disabled={!authUid}
            onClick={() => void handleLikeToggle()}
            className={`${BTN_PRIMARY} ${hasLiked ? "opacity-95 ring-2 ring-purple-400/60" : ""} disabled:opacity-40`}
          >
            {hasLiked ? "Liked" : "Like"}
          </button>
        </div>

        {priceVal > 0 ? (
          <p className="mt-4 text-sm text-amber-200/95">
            ${priceVal.toFixed(2)} <span className="text-xs text-gray-400">USD</span>
          </p>
        ) : null}

        {hashtags.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {hashtags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-purple-400/25 bg-purple-500/10 px-2.5 py-0.5 text-xs font-medium text-purple-200"
              >
                #{tag}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-8 border-t border-white/10 pt-6">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-purple-300/90">
            About this book
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-300">
            {truncatedDesc || "No description yet."}
          </p>
          {descriptionHint.length > 120 ? (
            <button
              type="button"
              onClick={() => setDescExpanded((v) => !v)}
              className="mt-2 text-sm font-semibold text-purple-300 underline decoration-purple-500/35 underline-offset-4 hover:text-purple-200"
            >
              {descExpanded ? "Read less" : "Read more"}
            </button>
          ) : null}
        </div>
      </section>

      <section className={`mt-8 ${GLASS}`}>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-purple-300/90">
          Chapters
        </h2>
        <ul className="mt-3 space-y-2">
          {chapters.length === 0 ? (
            <li className="rounded-xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-gray-500">
              No chapters published yet.
            </li>
          ) : (
            chapters.map((ch) => (
              <li key={ch.id}>
                <Link
                  href={`/book/${bookId}/chapter/${ch.id}`}
                  className="block rounded-xl border border-white/5 bg-white/[0.03] px-4 py-3 transition hover:border-purple-400/35 hover:bg-white/[0.06]"
                >
                  <div className="font-medium text-white">{ch.title}</div>
                  {ch.meta ? (
                    <div className="mt-1 text-xs text-gray-400">{ch.meta}</div>
                  ) : typeof ch.order === "number" ? (
                    <div className="mt-1 text-xs text-gray-400">
                      Chapter {ch.order}
                    </div>
                  ) : null}
                </Link>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
