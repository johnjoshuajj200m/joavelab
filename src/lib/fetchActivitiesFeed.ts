import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
} from "firebase/firestore";

import { db } from "@/src/lib/firebase";
import type { ActivityDocument } from "@/src/lib/activities";

export type ActivityFeedItem = ActivityDocument & { id: string };

/**
 * Loads the social activities feed (newest first).
 */
export async function fetchActivitiesFeed(
  pageSize = 20,
): Promise<ActivityFeedItem[]> {
  const q = query(
    collection(db, "activities"),
    orderBy("createdAt", "desc"),
    limit(pageSize),
  );

  const snapshot = await getDocs(q);

  return snapshot.docs.map((docSnap) => ({
    ...docSnap.data(),
    id: docSnap.id,
  })) as ActivityFeedItem[];
}
