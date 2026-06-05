/** Common Firestore `users/{uid}` fields used across the app. */
export type UserProfileDoc = {
  uid?: string;
  email?: string;
  username?: string;
  name?: string;
  avatar?: string;
  bio?: string;
  role?: string;
  online?: boolean;
  createdAt?: unknown;
};

export function profileUsername(p: UserProfileDoc | null | undefined): string {
  const u = p?.username?.trim() || p?.name?.trim();
  return u || "User";
}

export function profileAvatarUrl(p: UserProfileDoc | null | undefined): string {
  const a = typeof p?.avatar === "string" ? p.avatar.trim() : "";
  return a;
}
