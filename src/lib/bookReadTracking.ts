import { doc, increment, runTransaction, serverTimestamp } from "firebase/firestore";

import { db } from "@/src/lib/firebase";

export function bookReadDocId(userId: string, bookId: string): string {
  return `${userId}_${bookId}`;
}

/**
 * First time this user opens any chapter of the book: create bookReads doc + increment books.totalReads.
 * Later opens: update lastChapterId only.
 */
export async function recordChapterRead(
  bookId: string,
  chapterId: string,
  userId: string,
): Promise<void> {
  const readRef = doc(db, "bookReads", bookReadDocId(userId, bookId));
  const bookRef = doc(db, "books", bookId);

  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(readRef);
    if (!snap.exists()) {
      transaction.set(readRef, {
        userId,
        bookId,
        firstChapterId: chapterId,
        lastChapterId: chapterId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      transaction.update(bookRef, {
        totalReads: increment(1),
      });
      return;
    }
    transaction.update(readRef, {
      lastChapterId: chapterId,
      updatedAt: serverTimestamp(),
    });
  });
}
