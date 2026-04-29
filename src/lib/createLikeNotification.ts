import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";
import { resolveFromUsername } from "./resolveFromUsername";

/**
 * Notifies post author when someone likes their post. Skips self-likes.
 * `fromUsername` is resolved from Firestore `users/{likerUid}`.
 */
export async function createLikeNotification(opts: {
  likerUid: string;
  postAuthorUserId?: string | null;
  postId: string;
}): Promise<void> {
  const { likerUid, postAuthorUserId, postId } = opts;

  if (!postAuthorUserId || postAuthorUserId === likerUid) return;

  const fromUsername = await resolveFromUsername(likerUid);

  await addDoc(collection(db, "notifications"), {
    fromUserId: likerUid,
    fromUsername,
    toUserId: postAuthorUserId,
    postId,
    type: "like",
    createdAt: serverTimestamp(),
    read: false,
  });
}
