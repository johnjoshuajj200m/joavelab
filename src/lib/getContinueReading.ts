export type ContinueReadingData = {
  bookId?: string;
  chapterSlug?: string;
  chapterIndex?: number;
  totalChapters?: number;
  progress?: number;
  scrollY?: number;
  updatedAt?: number;
};

export function getContinueReading(bookId: string): ContinueReadingData | null {
  if (typeof window === "undefined") return null;

  const saved = localStorage.getItem(`reading-progress-${bookId}`);
  if (!saved) return null;

  try {
    return JSON.parse(saved) as ContinueReadingData;
  } catch {
    return null;
  }
}
