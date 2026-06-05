import { doc, serverTimestamp, setDoc } from "firebase/firestore";

import { db } from "@/src/lib/firebase";

/** Matches `users/{uid}/groupsMembership` naming style; unique per membership. */
export function groupMemberDocId(userId: string, groupId: string): string {
  return `${userId}_${groupId}`;
}

/**
 * Persist last time the user had the group chat open / marked read.
 * Document: groupMembers/{userId}_{groupId}
 */
export async function markGroupMemberLastSeen(userId: string, groupId: string) {
  await setDoc(
    doc(db, "groupMembers", groupMemberDocId(userId, groupId)),
    {
      userId,
      groupId,
      lastSeenAt: serverTimestamp(),
    },
    { merge: true },
  );
}
