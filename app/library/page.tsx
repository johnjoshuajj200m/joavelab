"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";

import { auth, db } from "@/src/lib/firebase";
import { getContinueReading } from "@/src/lib/getContinueReading";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type LibraryDoc = {
  bookId?: string;
  addedAt?: { seconds?: number } | null;
};

type LibraryBook = {
  id: string;
  title: string;
  coverUrl?: string;
  addedAt?: { seconds?: number } | null;
};

const GLASS =
  "rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl shadow-[0_8px_40px_rgba(168,85,247,0.14)]";

function ContinueReadingCard({
  book,
  progressData,
}: {
  book: LibraryBook;
  progressData: NonNullable<ReturnType<typeof getContinueReading>>;
}) {
  const router = useRouter();

  if (
    !progressData ||
    typeof progressData.chapterSlug !== "string" ||
    (progressData.bookId != null && progressData.bookId !== book.id)
  ) {
    return null;
  }

  const goResume = () => {
    router.push(`/book/${book.id}/chapter/${progressData.chapterSlug}`);
  };

  const chapterDisplay =
    typeof progressData.chapterIndex === "number" ? progressData.chapterIndex + 1 : 1;
  const totalDisplay =
    typeof progressData.totalChapters === "number" && progressData.totalChapters > 0
      ? progressData.totalChapters
      : "—";
  const pct = Math.min(100, Math.max(0, progressData.progress ?? 0));

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={goResume}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          goResume();
        }
      }}
      className={`${GLASS} relative shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-4`}
    >
      <div className="flex gap-4">
        <div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-linear-to-br from-purple-500 to-blue-500">
          {book.coverUrl ? (
            <img
              src={book.coverUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-white">{book.title}</h3>

          <p className="mt-1 text-xs text-gray-400">
            Chapter {chapterDisplay} of {totalDisplay}
          </p>

          <div className="mt-3 h-1 w-full bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full bg-linear-to-r from-purple-500 to-blue-500"
              style={{ width: `${progressData.progress || 0}%` }}
            />
          </div>

          <p className="text-xs text-gray-400">{pct}% completed</p>
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          goResume();
        }}
        className="mt-4 w-full rounded-lg bg-linear-to-r from-purple-500 to-blue-500 py-2 text-sm font-medium text-white"
      >
        Continue Reading
      </button>
    </div>
  );
}

export default function LibraryPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [books, setBooks] = useState<LibraryBook[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!uid) {
      setBooks([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(
      collection(db, "users", uid, "library"),
      orderBy("addedAt", "desc"),
    );

    const unsub = onSnapshot(
      q,
      async (snap) => {
        const rows = snap.docs.map((d) => {
          const row = d.data() as LibraryDoc;
          return {
            id: d.id,
            bookId: row.bookId || d.id,
            addedAt: row.addedAt ?? null,
          };
        });

        const hydrated = await Promise.all(
          rows.map(async (row) => {
            const bookId = row.bookId;
            if (!bookId) return null;

            const bookSnap = await getDoc(doc(db, "books", bookId));
            if (!bookSnap.exists()) return null;

            const book = bookSnap.data() as {
              title?: string;
              coverUrl?: string;
            };

            return {
              id: bookId,
              title: book.title?.trim() || "Untitled",
              coverUrl: book.coverUrl,
              addedAt: row.addedAt,
            } as LibraryBook;
          }),
        );

        setBooks(hydrated.filter((b): b is LibraryBook => b !== null));
        setLoading(false);
      },
      handleSnapshotError,
    );

    return () => unsub();
  }, [uid]);

  const continueReading = useMemo(() => books.slice(0, 8), [books]);

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[40vh] max-w-xl items-center justify-center px-4 text-gray-400">
        Loading your library…
      </div>
    );
  }

  if (!uid) {
    return (
      <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white sm:px-6">
        <div className={`${GLASS} p-8 text-center`}>
          <p className="text-gray-300">Sign in to view your library.</p>
          <Link
            href="/"
            className="mt-4 inline-block text-sm text-purple-300 hover:text-white"
          >
            ← Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white sm:px-6">
      <h1 className="text-xl font-bold text-white">Library</h1>

      <section className="mt-6">
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-purple-300">
          Continue Reading
        </h2>
        {continueReading.length === 0 ? (
          <div className={`${GLASS} p-6 text-sm text-gray-400`}>No books yet</div>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {continueReading.map((book) => {
              const progressData = getContinueReading(book.id);
              const hasResume =
                progressData &&
                typeof progressData.chapterSlug === "string" &&
                (!progressData.bookId || progressData.bookId === book.id);

              if (hasResume && progressData) {
                return (
                  <div key={`continue-${book.id}`} className="w-[min(100%,22rem)] shrink-0">
                    <ContinueReadingCard book={book} progressData={progressData} />
                  </div>
                );
              }

              return (
                <Link
                  key={`continue-${book.id}`}
                  href={`/book/${book.id}`}
                  className={`${GLASS} block w-36 shrink-0 p-2 transition duration-200 hover:scale-[1.02] hover:border-purple-400/30`}
                >
                  <div className="overflow-hidden rounded-lg">
                    {book.coverUrl ? (
                      <img
                        src={book.coverUrl}
                        alt=""
                        className="aspect-[3/4] w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[3/4] w-full items-center justify-center bg-linear-to-br from-purple-900/80 to-blue-950/90 text-xs text-gray-300">
                        No cover
                      </div>
                    )}
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm font-medium text-white">
                    {book.title}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-purple-300">
          My Library
        </h2>

        {books.length === 0 ? (
          <div className={`${GLASS} p-8 text-center text-gray-400`}>No books yet</div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {books.map((book) => (
              <Link
                key={book.id}
                href={`/book/${book.id}`}
                className={`${GLASS} block p-2 transition duration-200 hover:scale-[1.02] hover:border-purple-400/30`}
              >
                <div className="overflow-hidden rounded-xl">
                  {book.coverUrl ? (
                    <img
                      src={book.coverUrl}
                      alt=""
                      className="aspect-[3/4] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[3/4] w-full items-center justify-center bg-linear-to-br from-purple-900/80 to-blue-950/90 text-xs text-gray-300">
                      No cover
                    </div>
                  )}
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-semibold text-white">
                  {book.title}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
