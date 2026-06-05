/**
 * Paths that always require Firebase Auth before showing app UI.
 */
export function isProtectedPath(pathname: string): boolean {
  if (pathname.startsWith("/library")) return true;
  if (pathname.startsWith("/settings")) return true;
  if (pathname.startsWith("/notifications")) return true;
  if (pathname.startsWith("/messages")) return true;
  if (pathname.startsWith("/create")) return true;
  if (pathname.startsWith("/chat/")) return true;
  // e.g. /community/:id/chat
  if (/^\/community\/[^/]+\/chat/.test(pathname)) return true;
  if (pathname.startsWith("/groups")) return true;
  if (/^\/user\/[^/]+\/edit/.test(pathname)) return true;
  return false;
}

export function isAuthPage(pathname: string): boolean {
  return pathname === "/login" || pathname === "/signup";
}
