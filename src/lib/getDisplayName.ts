import type { User } from "firebase/auth";

export type ProfileLike = {
  username?: string | null;
};

/**
 * Resolved display handle for menus and headers.
 * Profile username wins, then auth email prefix, then "User".
 */
export function getDisplayName(
  user: User | null | undefined,
  profile?: ProfileLike | null,
): string {
  if (profile?.username?.trim()) return profile.username.trim();
  if (user?.email) {
    const local = user.email.split("@")[0];
    return local?.trim() || "User";
  }
  return "User";
}
