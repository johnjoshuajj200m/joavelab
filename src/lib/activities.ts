import {
  collection,
  doc,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from "firebase/firestore";

import { db } from "@/src/lib/firebase";

export type ActivityType =
  | "reading_list_add"
  | "like"
  | "follow"
  | "comment";

/** Shape of an `activities/{activityId}` document (after read, `createdAt` is a Timestamp). */
export type ActivityDocument = {
  id: string;
  type: ActivityType;
  userId: string;
  username: string;
  userAvatar: string;
  bookId?: string;
  bookTitle?: string;
  bookCover?: string;
  listName?: string;
  createdAt: Timestamp | null;
};

/** Fields to write when creating an activity (no `id` / `createdAt`; those are set server-side). */
export type CreateActivityInput = Omit<ActivityDocument, "id" | "createdAt">;

/**
 * Creates `activities/{id}` with `id` stored in the document body (same as the doc id).
 */
export async function createActivity(
  input: CreateActivityInput,
): Promise<string> {
  const ref = doc(collection(db, "activities"));
  await setDoc(ref, {
    id: ref.id,
    type: input.type,
    userId: input.userId,
    username: input.username,
    userAvatar: input.userAvatar,
    ...(input.bookId != null && { bookId: input.bookId }),
    ...(input.bookTitle != null && { bookTitle: input.bookTitle }),
    ...(input.bookCover != null && { bookCover: input.bookCover }),
    ...(input.listName != null && { listName: input.listName }),
    createdAt: serverTimestamp(),
  });
  return ref.id;
}
