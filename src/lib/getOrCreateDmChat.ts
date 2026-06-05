import {
  addDoc,
  collection,
  getDocs,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";

import { db } from "@/src/lib/firebase";

/**
 * Find an existing 1:1 conversation or create one.
 * Collections: `conversations` + top-level `messages` (see `conversationId` field).
 */
export async function getOrCreateConversation(
  currentUserId: string,
  otherUserId: string,
): Promise<string> {
  if (currentUserId === otherUserId) {
    throw new Error("Cannot start a DM with yourself");
  }

  const q = query(
    collection(db, "conversations"),
    where("members", "array-contains", currentUserId),
  );
  const snap = await getDocs(q);

  for (const d of snap.docs) {
    const data = d.data() as { members?: string[] };
    const members = data.members ?? [];
    if (
      members.length === 2 &&
      members.includes(otherUserId) &&
      members.includes(currentUserId)
    ) {
      return d.id;
    }
  }

  const members = [currentUserId, otherUserId].sort();

  const docRef = await addDoc(collection(db, "conversations"), {
    members,
    type: "dm",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastMessageSeenBy: [] as string[],
  });

  return docRef.id;
}

/** @deprecated Use getOrCreateConversation — kept for imports */
export const getOrCreateDmChat = getOrCreateConversation;
