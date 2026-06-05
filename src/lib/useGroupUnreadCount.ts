"use client";

import { useEffect, useState } from "react";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  where,
} from "firebase/firestore";

import { db } from "@/src/lib/firebase";
import { groupMemberDocId } from "@/src/lib/groupMembers";
import { handleSnapshotError } from "@/src/lib/snapshotError";

/**
 * Count of group messages from others with createdAt strictly after this user's lastSeenAt.
 */
export function useGroupUnreadCount(
  userId: string | null | undefined,
  groupId: string,
): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!userId || !groupId) {
      setCount(0);
      return;
    }

    let unsubMessages: null | (() => void) = null;

    const unsubMember = onSnapshot(
      doc(db, "groupMembers", groupMemberDocId(userId, groupId)),
      (snap) => {
        unsubMessages?.();
        unsubMessages = null;

        const data = snap.data() as { lastSeenAt?: Timestamp } | undefined;
        const lr = data?.lastSeenAt;
        const threshold = lr ?? Timestamp.fromMillis(0);

        const mq = query(
          collection(db, "groupMessages"),
          where("groupId", "==", groupId),
          where("createdAt", ">", threshold),
          orderBy("createdAt", "desc"),
          limit(100),
        );

        unsubMessages = onSnapshot(
          mq,
          (ms) => {
            let n = ms.docs.filter((d) => {
              const row = d.data() as { senderId?: string };
              return row.senderId && row.senderId !== userId;
            }).length;
            if (n >= 100) n = 100;
            setCount(n);
          },
          handleSnapshotError,
        );
      },
      handleSnapshotError,
    );

    return () => {
      unsubMember();
      unsubMessages?.();
    };
  }, [userId, groupId]);

  return count;
}
