import type { Timestamp } from "firebase/firestore";

/**
 * Relative time label for Firestore `Timestamp`-like values (`toMillis()`).
 */
export function formatTime(timestamp: Timestamp | null | undefined): string {
  if (!timestamp || typeof timestamp.toMillis !== "function") {
    return "";
  }

  const now = Date.now();
  const diff = now - timestamp.toMillis();

  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (hours < 1) return "just now";
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}
