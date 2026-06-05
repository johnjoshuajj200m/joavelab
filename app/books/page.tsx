"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";

import { db } from "@/src/lib/firebase";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type BookCard = {
  id: string;
  title: string;
  description?: string;
  coverUrl?: string;
  totalLikes?: number;
  likesCount?: number;
  totalReads?: number;
  viewsCount?: number;
};

const FALLBACK_COVER =
  "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=900&q=80";

function toShortDescription(value: string | undefined): string {
  const text = (value ?? "").trim();
  if (!text) return "No description yet.";
  return text.length > 88 ? `${text.slice(0, 88)}...` : text;
}

function engagementScore(book: BookCard): number {
  const likes = book.totalLikes ?? book.likesCount ?? 0;
  const reads = book.totalReads ?? book.viewsCount ?? 0;
  return likes + reads;
}

export default function BooksPage() {
  const [books, setBooks] = useState<BookCard[]>([]);
  const [loading, setLoading] = useState(true);

  const trendingBooks = useMemo(() => {
    return [...books].sort((a, b) => engagementScore(b) - engagementScore(a)).slice(0, 5);
  }, [books]);

  useEffect(() => {
    const booksQuery = query(collection(db, "books"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(
      booksQuery,
      (snap) => {
        const next = snap.docs.map((docSnap) => {
          const data = docSnap.data() as Omit<BookCard, "id">;
          return { id: docSnap.id, ...data };
        });
        setBooks(next);
        setLoading(false);
      },
      (error) => {
        handleSnapshotError(error);
        setBooks([]);
        setLoading(false);
      },
    );
    return () => unsub();
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 text-white">
      <h1 className="text-xl font-semibold">Books</h1>

      {loading ? (
        <p className="mt-3 text-sm text-gray-400">Loading books...</p>
      ) : books.length === 0 ? (
        <p className="mt-5 text-sm text-gray-300">No stories yet — be the first to write one ✨</p>
      ) : (
        <>
          <section className="mt-5">
            <h2 className="mb-3 text-sm font-semibold text-gray-200">🔥 Trending Stories</h2>
            <div className="flex gap-4 overflow-x-auto pb-2">
              {trendingBooks.map((book) => (
                <Link
                  key={`trending-${book.id}`}
                  href={`/book/${book.id}`}
                  className="group relative h-[280px] min-w-[220px] overflow-hidden rounded-xl border border-white/10 bg-white/5 backdrop-blur-md transition-all duration-300 hover:scale-[1.02]"
                >
                  <Image
                    src={book.coverUrl || FALLBACK_COVER}
                    alt={book.title || "Book cover"}
                    fill
                    className="object-cover transition duration-300 group-hover:scale-105"
                    sizes="220px"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/30 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 border-t border-white/10 bg-white/5 p-3 backdrop-blur-md">
                    <h3 className="line-clamp-2 text-sm font-bold text-white">{book.title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs text-gray-300">
                      {toShortDescription(book.description)}
                    </p>
                    <p className="mt-2 text-xs text-gray-200">
                      ❤️ {book.totalLikes ?? book.likesCount ?? 0} · 👁{" "}
                      {book.totalReads ?? book.viewsCount ?? 0}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <div className="mt-6 grid grid-cols-2 gap-4">
            {books.map((book) => (
              <Link
                key={book.id}
                href={`/book/${book.id}`}
                className="group relative h-[260px] overflow-hidden rounded-xl border border-white/10 bg-white/5 backdrop-blur-md transition-all duration-300 hover:scale-[1.02]"
              >
                <Image
                  src={book.coverUrl || FALLBACK_COVER}
                  alt={book.title || "Book cover"}
                  fill
                  className="object-cover transition duration-300 group-hover:scale-105"
                  sizes="(max-width: 768px) 50vw, 25vw"
                />
                <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 border-t border-white/10 bg-white/5 p-3 backdrop-blur-md">
                  <h2 className="line-clamp-2 text-sm font-bold text-white">{book.title}</h2>
                  <p className="mt-1 line-clamp-2 text-xs text-gray-300">
                    {toShortDescription(book.description)}
                  </p>
                  <p className="mt-2 text-xs text-gray-200">
                    ❤️ {book.totalLikes ?? book.likesCount ?? 0} · 👁{" "}
                    {book.totalReads ?? book.viewsCount ?? 0}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
