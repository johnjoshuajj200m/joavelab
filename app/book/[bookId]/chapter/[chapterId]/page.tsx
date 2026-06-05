"use client";

import { use, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, onSnapshot } from "firebase/firestore";

import { auth, db } from "@/src/lib/firebase";
import { recordChapterRead } from "@/src/lib/bookReadTracking";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type ChapterDoc = {
  title?: string;
  content?: string;
  body?: string;
  meta?: string;
  order?: number;
};

const THEMES = {
  dark: {
    bg: "bg-[#0b0b12]",
    text: "text-white",
  },
  light: {
    bg: "bg-white",
    text: "text-gray-900",
  },
  sepia: {
    bg: "bg-[#f4ecd8]",
    text: "text-[#5b4636]",
  },
  night: {
    bg: "bg-[#0f172a]",
    text: "text-[#e2e8f0]",
  },
} as const;

export default function ChapterPage({
  params,
}: {
  params: Promise<{ bookId: string; chapterId: string }>;
}) {
  const { bookId, chapterId } = use(params);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [chapter, setChapter] = useState<ChapterDoc | null>(null);
  const [exists, setExists] = useState(true);
  const [theme, setTheme] = useState<keyof typeof THEMES>("dark");
  const [fontSize, setFontSize] = useState(18);
  const [fontFamily, setFontFamily] = useState("font-serif");
  const [showReaderSettings, setShowReaderSettings] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [chapterOrder, setChapterOrder] = useState<string[]>([]);
  const [showHint, setShowHint] = useState(true);
  const [isNavigating, setIsNavigating] = useState(false);
  const [readerUid, setReaderUid] = useState<string | null>(null);
  const lastScrollY = useRef(0);
  const endAutoNavRef = useRef(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setReaderUid(u?.uid ?? null);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!bookId || !chapterId || !readerUid) return;
    void recordChapterRead(bookId, chapterId, readerUid).catch((err) => {
      console.error("recordChapterRead:", err);
    });
  }, [bookId, chapterId, readerUid]);

  useEffect(() => {
    const saved = localStorage.getItem("readerSettings");
    if (saved) {
      try {
        const s = JSON.parse(saved) as {
          theme?: keyof typeof THEMES;
          fontSize?: number;
          fontFamily?: string;
        };
        if (s.theme && s.theme in THEMES) {
          setTheme(s.theme);
        } else {
          setTheme("dark");
        }
        if (typeof s.fontSize === "number" && !Number.isNaN(s.fontSize)) {
          setFontSize(Math.min(28, Math.max(14, s.fontSize)));
        } else {
          setFontSize(18);
        }
        if (s.fontFamily === "font-serif" || s.fontFamily === "font-reading" || s.fontFamily === "font-clean") {
          setFontFamily(s.fontFamily);
        } else {
          setFontFamily("font-serif");
        }
      } catch {
        setTheme("dark");
        setFontSize(18);
        setFontFamily("font-serif");
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(
      "readerSettings",
      JSON.stringify({ theme, fontSize, fontFamily }),
    );
  }, [theme, fontSize, fontFamily]);

  useEffect(() => {
    if (!bookId || !chapterId) return;

    const ref = doc(db, "books", bookId, "chapters", chapterId);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        setLoading(false);
        if (!snap.exists()) {
          setExists(false);
          setChapter(null);
          return;
        }
        setExists(true);
        setChapter({ ...(snap.data() as ChapterDoc) });
      },
      handleSnapshotError,
    );
    return () => unsub();
  }, [bookId, chapterId]);

  useEffect(() => {
    const t = setTimeout(() => setShowHint(false), 3000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!bookId) return;
    const chaptersRef = collection(db, "books", bookId, "chapters");
    const unsub = onSnapshot(
      chaptersRef,
      (snap) => {
        const ordered = snap.docs
          .map((docSnap) => ({
            id: docSnap.id,
            order: Number((docSnap.data() as ChapterDoc)?.order ?? Number.MAX_SAFE_INTEGER),
          }))
          .sort((a, b) => a.order - b.order)
          .map((item) => item.id);
        setChapterOrder(ordered);
      },
      handleSnapshotError,
    );
    return () => unsub();
  }, [bookId]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const onScroll = () => {
      const scrollTop = window.scrollY;
      const height = document.documentElement.scrollHeight - window.innerHeight;
      const percent = height > 0 ? (scrollTop / height) * 100 : 0;
      setProgress(Math.min(100, Math.max(0, percent)));

      if (Math.abs(scrollTop - lastScrollY.current) > 8) {
        if (scrollTop > lastScrollY.current) {
          setShowControls(false);
        } else {
          setShowControls(true);
        }
        lastScrollY.current = scrollTop;
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const chapterSlug = chapterId;

    const handleScroll = () => {
      const denom = document.body.scrollHeight - window.innerHeight;
      let scrollProgress =
        denom !== 0 ? window.scrollY / denom : 0;
      if (!Number.isFinite(scrollProgress)) scrollProgress = 0;
      scrollProgress = Math.min(1, Math.max(0, scrollProgress));

      const chapterIdx = chapterOrder.indexOf(chapterId);
      const chapterIndex = chapterIdx >= 0 ? chapterIdx : 0;
      const totalChapters = chapterOrder.length;
      const chapterProgress =
        totalChapters > 0 ? chapterIdx >= 0 ? chapterIdx / totalChapters : 0 : 0;

      let overallProgress = 0;
      if (totalChapters <= 0) {
        overallProgress = Math.min(100, Math.round(scrollProgress * 100));
      } else {
        overallProgress = Math.min(
          100,
          Math.round(
            (chapterProgress + scrollProgress / totalChapters) * 100,
          ),
        );
      }

      const data = {
        bookId,
        chapterSlug,
        chapterIndex,
        totalChapters,
        progress: overallProgress,
        updatedAt: Date.now(),
      };

      localStorage.setItem(
        `reading-progress-${bookId}`,
        JSON.stringify(data),
      );
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [bookId, chapterId, chapterOrder]);

  useEffect(() => {
    const chapterSlug = chapterId;
    const saved = localStorage.getItem(`reading-progress-${bookId}`);
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    if (saved) {
      try {
        const data = JSON.parse(saved) as {
          chapterSlug?: string;
          scrollY?: number;
        };

        if (data.chapterSlug === chapterSlug && typeof data.scrollY === "number") {
          const y = data.scrollY;
          timeoutId = setTimeout(() => {
            window.scrollTo(0, y);
          }, 100);
        }
      } catch {
        /* ignore malformed progress */
      }
    }

    if (timeoutId === undefined) {
      const legacy = localStorage.getItem(`reading-${chapterId}`);
      if (legacy) {
        timeoutId = setTimeout(() => {
          window.scrollTo(0, parseInt(legacy, 10));
        }, 100);
      }
    }

    return () => {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    };
  }, [bookId, chapterId]);

  const currentChapterIndex = chapterOrder.indexOf(chapterId);
  const prevChapterSlug = currentChapterIndex > 0 ? chapterOrder[currentChapterIndex - 1] : null;
  const nextChapterSlug =
    currentChapterIndex >= 0 && currentChapterIndex < chapterOrder.length - 1
      ? chapterOrder[currentChapterIndex + 1]
      : null;

  useEffect(() => {
    if (!nextChapterSlug) return;
    router.prefetch(`/book/${bookId}/chapter/${nextChapterSlug}`);
  }, [bookId, nextChapterSlug, router]);

  useEffect(() => {
    endAutoNavRef.current = false;
  }, [chapterId]);

  useEffect(() => {
    const handleScroll = () => {
      const bottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 50;

      if (bottom && nextChapterSlug && !endAutoNavRef.current) {
        endAutoNavRef.current = true;
        router.push(`/book/${bookId}/chapter/${nextChapterSlug}`);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [nextChapterSlug, bookId, router]);

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[40vh] max-w-xl items-center justify-center px-4 text-gray-400">
        Loading chapter…
      </div>
    );
  }

  if (!exists || chapter == null) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-white">
        <p className="text-gray-400">Chapter not found.</p>
        <button
          type="button"
          onClick={() => router.push(`/book/${bookId}`)}
          className="mt-4 text-sm text-purple-300 underline decoration-purple-500/40 hover:text-white"
        >
          ← Back to book
        </button>
      </div>
    );
  }

  const text = chapter.content ?? chapter.body ?? "";
  const paragraphs = text
    .split(/\n\s*\n/g)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const isDarkTheme = theme === "dark" || theme === "night";
  const themeClass = `${THEMES[theme].bg} ${THEMES[theme].text}`;
  const mutedClass = isDarkTheme ? "text-gray-400" : "text-gray-600";
  const settingsClass =
    isDarkTheme ? "border-white/10 bg-white/10 text-gray-100" : "border-black/10 bg-white/10 text-gray-800";

  const goToChapter = (slug: string | null) => {
    if (!slug || isNavigating) return;

    setIsNavigating(true);
    router.push(`/book/${bookId}/chapter/${slug}`);
    setTimeout(() => setIsNavigating(false), 400);
  };

  const handleSwipe = (offsetX: number) => {
    if (offsetX < -120) {
      goToChapter(nextChapterSlug);
    }

    if (offsetX > 120) {
      goToChapter(prevChapterSlug);
    }
  };

  return (
    <div className={`min-h-screen scroll-smooth transition-all duration-300 ${themeClass}`}>
      <div className="fixed top-0 left-0 z-50 h-1 w-full bg-white/10">
        <div
          className="h-full bg-purple-500 transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div
        className={`pointer-events-none fixed inset-x-0 top-0 z-30 h-16 transition-opacity duration-300 ${isDarkTheme ? "bg-linear-to-b from-black/35 to-transparent" : "bg-linear-to-b from-white/60 to-transparent"}`}
      />
      <div
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 h-16 transition-opacity duration-300 ${isDarkTheme ? "bg-linear-to-t from-black/35 to-transparent" : "bg-linear-to-t from-white/60 to-transparent"}`}
      />
      <div className="fixed inset-x-0 top-16 bottom-[4.75rem] z-10 flex sm:bottom-20">
        <button
          type="button"
          aria-label="Previous chapter"
          className="w-1/2"
          onClick={() => goToChapter(prevChapterSlug)}
        />
        <button
          type="button"
          aria-label="Next chapter"
          className="w-1/2"
          onClick={() => goToChapter(nextChapterSlug)}
        />
      </div>
      {showHint ? (
        <div className="fixed bottom-[5.25rem] left-1/2 z-50 -translate-x-1/2 text-xs text-white/40">
          ← Swipe for previous • Swipe for next →
        </div>
      ) : null}
      <nav
        className={`fixed inset-x-0 bottom-0 z-[70] flex items-center justify-between gap-2 border-t px-3 py-3 backdrop-blur-md sm:gap-6 sm:px-6 pointer-events-none ${
          isDarkTheme ? "border-white/10 bg-black/65" : "border-black/10 bg-white/90"
        }`}
        aria-label="Chapter navigation"
      >
        <button
          type="button"
          disabled={!prevChapterSlug}
          onClick={() => goToChapter(prevChapterSlug)}
          className={`pointer-events-auto min-w-[4.75rem] rounded-full px-3 py-2 text-sm font-medium transition disabled:opacity-35 ${
            isDarkTheme ? "bg-white/10 text-white hover:bg-white/15" : "bg-black/8 text-gray-900 hover:bg-black/12"
          }`}
        >
          Previous
        </button>
        <span className={`pointer-events-auto hidden text-center text-xs sm:block ${mutedClass}`}>
          Use edges to tap or swipe chapters
        </span>
        <button
          type="button"
          disabled={!nextChapterSlug}
          onClick={() => goToChapter(nextChapterSlug)}
          className={`pointer-events-auto min-w-[4.75rem] rounded-full px-3 py-2 text-sm font-medium transition disabled:opacity-35 ${
            isDarkTheme ? "bg-white/10 text-white hover:bg-white/15" : "bg-black/8 text-gray-900 hover:bg-black/12"
          }`}
        >
          Next
        </button>
      </nav>
      <div className="mx-auto max-w-2xl px-6 pb-28 pt-12">
        <div
          className={`mb-8 flex items-center justify-between gap-3 transition-all duration-300 ${showControls ? "translate-y-0 opacity-100" : "-translate-y-6 opacity-0 pointer-events-none"}`}
        >
          <button
            type="button"
            onClick={() => router.push(`/book/${bookId}`)}
            className={`rounded-full px-3 py-1 text-sm transition ${isDarkTheme ? "hover:bg-white/10" : "hover:bg-black/10"}`}
          >
            ←
          </button>
          <h1 className="line-clamp-1 text-base font-semibold sm:text-lg">
            {chapter.title || "Untitled chapter"}
          </h1>
          <button
            type="button"
            aria-label="Reader settings"
            onClick={() => {
              setShowReaderSettings((v) => !v);
              setShowControls(true);
            }}
            className={`rounded-full px-3 py-1 text-base transition ${isDarkTheme ? "hover:bg-white/10" : "hover:bg-black/10"}`}
          >
            ⚙️
          </button>
        </div>
        {chapterOrder.length > 0 && currentChapterIndex >= 0 ? (
          <div className="mb-4 text-center text-sm opacity-50">
            {currentChapterIndex + 1} / {chapterOrder.length}
          </div>
        ) : null}

        {showReaderSettings ? (
          <>
            <button
              type="button"
              aria-label="Close reader settings"
              onClick={() => setShowReaderSettings(false)}
              className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px]"
            />
            <div
              className={`fixed inset-x-0 top-20 z-100 mx-auto w-full max-w-md rounded-xl border p-4 pb-24 backdrop-blur-md transition-all duration-300 max-h-[70vh] overflow-y-auto ${settingsClass}`}
            >
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-80">Theme</p>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {(["dark", "light", "sepia", "night"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTheme(t)}
                    className={`rounded-full px-3 py-1 text-xs ${theme === t ? "bg-purple-500 text-white" : "bg-white/10"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <p className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-80">Font Size</p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.max(14, s - 2))}
                  className="rounded-full bg-white/10 px-3 py-1.5 text-sm transition hover:bg-white/20"
                >
                  A-
                </button>
                <span className="min-w-14 text-center text-sm font-medium">{fontSize}px</span>
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.min(28, s + 2))}
                  className="rounded-full bg-white/10 px-3 py-1.5 text-sm transition hover:bg-white/20"
                >
                  A+
                </button>
              </div>

              <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide opacity-80">Font Family</p>
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { name: "Serif", value: "font-serif" },
                  { name: "Reading", value: "font-reading" },
                  { name: "Clean", value: "font-clean" },
                ].map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setFontFamily(f.value)}
                    className={`rounded-full px-3 py-1 ${fontFamily === f.value ? "bg-purple-500 text-white" : "bg-white/10"}`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : null}

        {chapter.meta ? (
          <p className={`text-xs uppercase tracking-wide ${mutedClass}`}>{chapter.meta}</p>
        ) : null}

        <motion.div
          key={chapterId}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.2}
          onDragEnd={(_, info) => {
            handleSwipe(info.offset.x);
          }}
          className="min-h-screen"
          initial={{ opacity: 0, x: 50 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -50 }}
          transition={{ duration: 0.3 }}
        >
          {chapter ? (
            <article
              style={{ fontSize: `${fontSize}px`, lineHeight: 1.8 }}
              className={`${fontFamily} mx-auto mt-4 max-w-2xl space-y-6 px-4`}
              onClick={() => setShowControls((v) => !v)}
            >
              {paragraphs.length > 0 ? (
                paragraphs.map((paragraph, index) => (
                  <p key={`${index}-${paragraph.slice(0, 24)}`} className="whitespace-pre-wrap">
                    {paragraph}
                  </p>
                ))
              ) : (
                <p>(No content yet)</p>
              )}
            </article>
          ) : (
            <div className="text-center opacity-50">Loading...</div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
