/**
 * Relative label for a past instant (Firestore-safe).
 *
 * - `< 60s` → "just now"
 * - `< 60m` → "Xm ago"
 * - `< 24h` → "Xh ago"
 * - `< 7d` → "Xd ago"
 * - else → `toLocaleDateString()`
 *
 * Returns "" if the value is missing or unusable (callers should show e.g. "Offline").
 */
export function formatTimeAgo(
  timestamp?: { toDate?: () => Date; seconds?: number } | null,
): string {
  if (timestamp == null) return "";

  let date: Date | null = null;

  if (typeof timestamp.toDate === "function") {
    try {
      date = timestamp.toDate();
    } catch {
      return "";
    }
  } else if (typeof timestamp.seconds === "number") {
    date = new Date(timestamp.seconds * 1000);
  }

  if (!date || Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const diff = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;

  return date.toLocaleDateString();
}
