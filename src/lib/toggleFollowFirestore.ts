import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import { resolveFromUsername } from "./resolveFromUsername";

/**
 * Ensures follower/following arrays via ArrayUnion/remove on both users.
 * Creates a minimal target user doc if missing.
 * Sends a notification on new follow only.
 *
 * @returns true if now following, false if unfollowed
 */
export async function toggleFollowFirestore(
  currentUserId: string,
  targetUserId: string,
): Promise<boolean> {
  if (currentUserId === targetUserId) {
    throw new Error("Cannot follow yourself");
  }

  const currentUserRef = doc(db, "users", currentUserId);
  const targetUserRef = doc(db, "users", targetUserId);

  const targetSnap = await getDoc(targetUserRef);
  if (!targetSnap.exists()) {
    await setDoc(targetUserRef, {
      uid: targetUserId,
      username: `user_${targetUserId.slice(0, 6)}`,
      followers: [],
      following: [],
      createdAt: serverTimestamp(),
    });
  }

  const currentSnap = await getDoc(currentUserRef);
  if (!currentSnap.exists()) {
    throw new Error("Current user profile missing");
  }

  const cur = currentSnap.data() as { following?: string[] };
  const following = cur.following ?? [];
  const isFollowing = following.includes(targetUserId);

  if (isFollowing) {
    await updateDoc(currentUserRef, {
      following: arrayRemove(targetUserId),
    });
    await updateDoc(targetUserRef, {
      followers: arrayRemove(currentUserId),
    });
    return false;
  }

  await updateDoc(currentUserRef, {
    following: arrayUnion(targetUserId),
  });
  await updateDoc(targetUserRef, {
    followers: arrayUnion(currentUserId),
  });

  const fromUsername = await resolveFromUsername(currentUserId);
  await addDoc(collection(db, "notifications"), {
    fromUserId: currentUserId,
    fromUsername,
    toUserId: targetUserId,
    type: "follow",
    createdAt: serverTimestamp(),
    read: false,
  });
  return true;
}
