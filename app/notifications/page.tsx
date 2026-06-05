"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "firebase/auth";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  writeBatch,
} from "firebase/firestore";

import Avatar from "@/components/Avatar";
import { auth, db } from "@/src/lib/firebase";
import { normalizeInviteCode } from "@/src/lib/groupInvite";
import type { ActivityFeedItem } from "@/src/lib/fetchActivitiesFeed";
import type { ActivityType } from "@/src/lib/activities";
import { formatTime } from "@/src/lib/formatTime";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type TabId = "feed" | "notifications" | "messages";

type NotificationRow = {
  id: string;
  fromUserId?: string;
  fromUsername?: string;
  toUserId?: string;
  type?: string;
  postId?: string;
  groupId?: string;
  groupName?: string;
  inviteCode?: string;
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

function actorHandle(n: NotificationRow): string {
  const raw = n.fromUsername?.trim() || (n.fromUserId ? "User" : "Someone");
  return String(raw).replace(/^@/, "");
}

function actionLine(type?: string, n?: NotificationRow): string {
  switch (type) {
    case "like":
      return "liked your post";
    case "comment":
      return "commented on your post";
    case "follow":
      return "started following you";
    case "group_invite":
      return `invited you to join ${n?.groupName?.trim() || "a group"}`;
    default:
      return "sent you an update";
  }
}

function activityVerbLine(type: ActivityType): string {
  switch (type) {
    case "reading_list_add":
      return "added a new story to a reading list";
    case "like":
      return "liked a book";
    case "follow":
      return "started following someone";
    case "comment":
      return "commented on a story";
  }
}

const tabBtn =
  "rounded-full px-3 py-1.5 text-xs font-medium transition sm:text-sm";
const tabActive =
  "bg-linear-to-r from-purple-500 to-blue-500 text-white shadow-lg shadow-purple-500/25";
const tabIdle = "bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white";

export default function NotificationsPage() {
  const [tab, setTab] = useState<TabId>("feed");
  const [user, setUser] = useState<User | null>(null);

  const [activities, setActivities] = useState<ActivityFeedItem[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(true);

  const [notifItems, setNotifItems] = useState<NotificationRow[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, setUser);
    return () => unsub();
  }, []);

  useEffect(() => {
    if (tab !== "feed") {
      return;
    }

    setActivitiesLoading(true);

    const q = query(
      collection(db, "activities"),
      orderBy("createdAt", "desc"),
      limit(20),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const data = snapshot.docs.map((docSnap) => ({
          ...docSnap.data(),
          id: docSnap.id,
        })) as ActivityFeedItem[];
        setActivities(data);
        setActivitiesLoading(false);
      },
      (err) => {
        handleSnapshotError(err);
        setActivities([]);
        setActivitiesLoading(false);
      },
    );

    return () => unsubscribe();
  }, [tab]);

  useEffect(() => {
    if (tab !== "notifications" || !user) {
      setNotifItems([]);
      setNotifLoading(false);
      return;
    }

    setNotifLoading(true);
    const notificationsQuery = query(
      collection(db, "notifications"),
      where("toUserId", "==", user.uid),
      orderBy("createdAt", "desc"),
    );

    const unsubscribe = onSnapshot(
      notificationsQuery,
      (snapshot) => {
        setNotifItems(
          snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationRow, "id">),
          })),
        );
        setNotifLoading(false);
      },
      (err) => {
        handleSnapshotError(err);
        setNotifItems([]);
        setNotifLoading(false);
      },
    );

    return () => unsubscribe();
  }, [tab, user]);

  useEffect(() => {
    if (tab !== "notifications" || !user) return;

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
  }, [tab, user]);

  return (
    <main className="min-h-screen scroll-smooth px-4 py-8 text-white antialiased sm:px-6">
      <div className="mx-auto w-full max-w-lg">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight">Inbox</h1>
          <Link
            href="/"
            className="rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition hover:bg-white/6 hover:text-white"
          >
            Feed
          </Link>
        </div>

        <div className="mb-6 flex flex-wrap gap-2 border-b border-white/10 pb-4">
          <button
            type="button"
            onClick={() => setTab("feed")}
            className={`${tabBtn} ${tab === "feed" ? tabActive : tabIdle}`}
          >
            Feed
          </button>
          <button
            type="button"
            onClick={() => setTab("notifications")}
            className={`${tabBtn} ${tab === "notifications" ? tabActive : tabIdle}`}
          >
            Notifications
          </button>
          <button
            type="button"
            onClick={() => setTab("messages")}
            className={`${tabBtn} ${tab === "messages" ? tabActive : tabIdle}`}
          >
            Messages
          </button>
        </div>

        {/* Public activities stream */}
        {tab === "feed" && (
          <div>
            {activitiesLoading ? (
              <p className="text-sm text-white/55">Loading…</p>
            ) : activities.length === 0 ? (
              <p className="rounded-2xl border border-white/8 bg-white/4 px-4 py-10 text-center text-sm text-white/55">
                No activity yet.
              </p>
            ) : (
              <div className="space-y-0" role="list">
                {activities.map((item) => {
                  const avatarSrc = item.userAvatar?.trim();
                  const coverSrc = item.bookCover?.trim();

                  const bookBlock = (
                    <div className="mt-3 flex gap-3">
                      <div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-linear-to-br from-purple-900/80 to-blue-950/90">
                        {coverSrc ? (
                          <img
                            alt=""
                            src={coverSrc}
                            className="h-full w-full object-cover"
                            onError={(ev) => {
                              ev.currentTarget.remove();
                            }}
                          />
                        ) : null}
                      </div>

                      <div className="min-w-0">
                        <p className="font-medium text-white">
                          {item.bookTitle?.trim() || "Untitled"}
                        </p>

                        <p className="text-xs text-gray-400">Tap to open</p>
                      </div>
                    </div>
                  );

                  return (
                    <div
                      key={item.id}
                      role="listitem"
                      className="border-b border-white/10 py-4"
                    >
                      <div className="flex items-center gap-2 text-sm text-gray-300">
                        <Avatar username={item.username} src={avatarSrc} size={28} />
                        <span className="min-w-0 leading-snug">
                          <b className="text-gray-100">{item.username}</b>{" "}
                          {activityVerbLine(item.type)}
                        </span>

                        <span className="ml-auto shrink-0 text-xs text-gray-500">
                          {formatTime(item.createdAt)}
                        </span>
                      </div>

                      {item.listName ? (
                        <h3 className="mt-2 font-semibold text-white">{item.listName}</h3>
                      ) : null}

                      {item.bookId ? (
                        <Link
                          href={`/book/${item.bookId}`}
                          className="mt-3 block rounded-lg transition hover:bg-white/5"
                        >
                          {bookBlock}
                        </Link>
                      ) : (
                        bookBlock
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Like / follow / comment notifications collection */}
        {tab === "notifications" && (
          <div>
            {!user ? (
              <p className="text-sm text-white/55">Sign in to see notifications.</p>
            ) : notifLoading ? (
              <p className="text-sm text-white/55">Loading…</p>
            ) : notifItems.length === 0 ? (
              <p className="rounded-2xl border border-white/8 bg-white/4 px-4 py-10 text-center text-sm text-white/55">
                No notifications yet.
              </p>
            ) : (
              <ul className="space-y-3" role="list">
                {notifItems.map((n) => {
                  const time = formatNotifTime(n.createdAt);
                  const handle = actorHandle(n);
                  const action = actionLine(n.type, n);
                  const isUnread = n.read === false;

                  const inviteNorm = n.inviteCode ? normalizeInviteCode(String(n.inviteCode)) : "";
                  const groupInviteHref =
                    n.type === "group_invite" && inviteNorm.length >= 6
                      ? `/join/${inviteNorm}`
                      : n.type === "group_invite" && n.groupId
                        ? `/groups/${n.groupId}`
                        : null;
                  const postHref =
                    n.postId && (n.type === "like" || n.type === "comment")
                      ? `/post/${n.postId}`
                      : null;
                  const profileHref =
                    !postHref &&
                    !groupInviteHref &&
                    n.type === "follow" &&
                    n.fromUserId
                      ? `/user/${n.fromUserId}`
                      : null;
                  const navHref = groupInviteHref ?? postHref ?? profileHref;

                  const cardClass = `flex w-full rounded-2xl border px-4 py-4 text-left backdrop-blur-xl transition hover:bg-white/6 ${
                    isUnread
                      ? "border-purple-400/35 bg-white/6 shadow-[0_0_20px_rgba(139,92,246,0.2)]"
                      : "border-white/10 bg-white/5"
                  }`;

                  const body = (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="wrap-break-word text-[15px] leading-snug text-white/95">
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
        )}

        {/* Future chat — link to dedicated messages route */}
        {tab === "messages" && (
          <div className="rounded-2xl border border-white/8 bg-white/4 px-4 py-10 text-center text-sm text-white/55">
            <p>Chat isn’t wired here yet.</p>
            <p className="mt-2">
              Go to{" "}
              <Link href="/messages" className="text-purple-300 hover:text-white">
                Messages
              </Link>{" "}
              to open chats.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
