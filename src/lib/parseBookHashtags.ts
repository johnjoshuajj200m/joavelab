/** Normalize hashtag strings from comma-separated user input. */
export function parseBookHashtags(raw: string): string[] {
  const parts = raw.split(/[,#\s]+/g).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const tag = p.replace(/^#/, "");
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= 24) break;
  }
  return out;
}
