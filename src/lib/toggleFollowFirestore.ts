import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import { followDocumentId } from "./followDocId";
import { resolveFromUsername } from "./resolveFromUsername";

/**
 * Toggle follow edge in `follows/{followerId_followingId}` and keep `users` arrays
 * in sync so existing feeds that read `following` continue to work.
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
  const followRef = doc(db, "follows", followDocumentId(currentUserId, targetUserId));

  const targetSnap = await getDoc(targetUserRef);
  if (!targetSnap.exists()) {
    await setDoc(targetUserRef, {
      uid: targetUserId,
      username: "User",
      avatar: "",
      bio: "",
      followers: [] as string[],
      following: [] as string[],
      createdAt: serverTimestamp(),
    });
  }

  const currentSnap = await getDoc(currentUserRef);
  if (!currentSnap.exists()) {
    throw new Error("Current user profile missing");
  }

  const snap = await getDoc(followRef);
  const exists = snap.exists();

  if (exists) {
    await deleteDoc(followRef);
    await updateDoc(currentUserRef, {
      following: arrayRemove(targetUserId),
    }).catch(() => {});
    await updateDoc(targetUserRef, {
      followers: arrayRemove(currentUserId),
    }).catch(() => {});
    return false;
  }

  await setDoc(followRef, {
    followerId: currentUserId,
    followingId: targetUserId,
    createdAt: serverTimestamp(),
  });

  await updateDoc(currentUserRef, {
    following: arrayUnion(targetUserId),
  }).catch(() => {});
  await updateDoc(targetUserRef, {
    followers: arrayUnion(currentUserId),
  }).catch(() => {});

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
