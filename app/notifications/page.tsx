"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "firebase/auth";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "@/src/lib/firebase";
import { handleSnapshotError } from "@/src/lib/snapshotError";
import {
  collection,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  where,
  writeBatch,
} from "firebase/firestore";

type NotificationRow = {
  id: string;
  fromUserId?: string;
  fromUsername?: string;
  toUserId?: string;
  type?: string;
  postId?: string;
  createdAt?: { seconds?: number } | null;
  read?: boolean;
};

function formatNotifTime(timestamp?: { seconds?: number } | null) {
  if (!timestamp?.seconds) return "—";

  const now = Date.now();
  const t = timestamp.seconds * 1000;
  const diff = Math.floor((now - t) / 1000);

  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

/** Display handle without leading @ — we prefix in UI */
function actorHandle(n: NotificationRow): string {
  const raw =
    n.fromUsername?.trim() ||
    (n.fromUserId ? "User" : "Someone");
  return String(raw).replace(/^@/, "");
}

function actionLine(type?: string): string {
  switch (type) {
    case "like":
      return "liked your post";
    case "comment":
      return "commented on your post";
    case "follow":
      return "started following you";
    default:
      return "sent you an update";
  }
}

export default function NotificationsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<NotificationRow[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, setUser);
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) {
      setItems([]);
      return;
    }

    const notificationsQuery = query(
      collection(db, "notifications"),
      where("toUserId", "==", user.uid),
      orderBy("createdAt", "desc"),
    );

    const unsubscribe = onSnapshot(
      notificationsQuery,
      (snapshot) => {
        setItems(
          snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationRow, "id">),
          })),
        );
      },
      handleSnapshotError,
    );

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user) return;

    let cancelled = false;

    const markOpenedAsRead = async () => {
      try {
        const unreadQuery = query(
          collection(db, "notifications"),
          where("toUserId", "==", user.uid),
          where("read", "==", false),
        );
        const snapshot = await getDocs(unreadQuery);
        if (cancelled || snapshot.empty) return;

        const batch = writeBatch(db);
        snapshot.docs.forEach((d) => {
          batch.update(d.ref, { read: true });
        });
        await batch.commit();
      } catch (err) {
        console.error("Mark notifications read:", err);
      }
    };

    void markOpenedAsRead();

    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  return (
    <main className="min-h-screen scroll-smooth px-4 py-8 text-white antialiased sm:px-6">
      <div className="mx-auto w-full max-w-lg">
        <div className="mb-8 flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight">Notifications</h1>
          <Link
            href="/"
            className="rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition hover:bg-white/[0.06] hover:text-white"
          >
            Feed
          </Link>
        </div>

        {!user ? (
          <p className="text-sm text-white/55">Sign in to see notifications.</p>
        ) : items.length === 0 ? (
          <p className="rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-10 text-center text-sm text-white/55">
            No notifications yet.
          </p>
        ) : (
          <ul className="space-y-3" role="list">
            {items.map((n) => {
              const time = formatNotifTime(n.createdAt);
              const handle = actorHandle(n);
              const action = actionLine(n.type);
              const isUnread = n.read === false;

              const postHref =
                n.postId && (n.type === "like" || n.type === "comment")
                  ? `/post/${n.postId}`
                  : null;
              const profileHref =
                !postHref && n.type === "follow" && n.fromUserId
                  ? `/user/${n.fromUserId}`
                  : null;
              const navHref = postHref ?? profileHref;

              const cardClass = `flex w-full rounded-2xl border px-4 py-4 text-left backdrop-blur-xl transition hover:bg-white/[0.06] ${
                isUnread
                  ? "border-purple-400/35 bg-white/[0.06] shadow-[0_0_20px_rgba(139,92,246,0.2)]"
                  : "border-white/10 bg-white/5"
              }`;

              const body = (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[15px] leading-snug text-white/95">
                        <span className="font-semibold text-purple-200/95">
                          @{handle}
                        </span>{" "}
                        <span className="text-white/80">{action}</span>
                      </p>
                    </div>
                    <span className="shrink-0 pt-0.5 text-[11px] tabular-nums text-white/45">
                      {time}
                    </span>
                  </div>
                </>
              );

              if (navHref) {
                return (
                  <li key={n.id}>
                    <Link href={navHref} className={`${cardClass} block`}>
                      {body}
                    </Link>
                  </li>
                );
              }

              return (
                <li key={n.id}>
                  <div className={`${cardClass} opacity-95`}>{body}</div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
