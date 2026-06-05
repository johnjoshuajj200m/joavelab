/**
 * Single follow edge: one doc per (follower, following) pair.
 * Firestore doc id — prevents duplicate follow records.
 */
export function followDocumentId(followerId: string, followingId: string): string {
  return `${followerId}_${followingId}`;
}
