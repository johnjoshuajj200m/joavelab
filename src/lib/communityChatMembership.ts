import { doc, getDoc, updateDoc, arrayRemove, arrayUnion } from "firebase/firestore";

import { db } from "@/src/lib/firebase";

export async function joinCommunityChat(communityId: string, userId: string) {
  await updateDoc(doc(db, "communityChats", communityId), {
    members: arrayUnion(userId),
  });
}

export async function leaveCommunityChat(communityId: string, userId: string) {
  await updateDoc(doc(db, "communityChats", communityId), {
    members: arrayRemove(userId),
  });
}

export async function isCommunityMember(
  communityId: string,
  userId: string,
): Promise<boolean> {
  const snap = await getDoc(doc(db, "communityChats", communityId));
  if (!snap.exists()) return false;
  const members = (snap.data() as { members?: string[] }).members ?? [];
  return members.includes(userId);
}
