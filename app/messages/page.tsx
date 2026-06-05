"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";

import Avatar from "@/components/Avatar";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/src/lib/firebase";
import {
  profileAvatarUrl,
  profileUsername,
  type UserProfileDoc,
} from "@/src/lib/userProfileFields";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type ConversationListItem = {
  id: string;
  members?: string[];
  lastMessage?: string;
  lastMessageAt?: { seconds?: number } | null;
  updatedAt?: { seconds?: number } | null;
  lastMessageSeenBy?: string[];
  peerLabel?: string;
  peerAvatar?: string;
};

function timeAgo(ts?: { seconds?: number } | null): string {
  if (!ts?.seconds) return "—";
  const now = Date.now();
  const diff = Math.floor((now - ts.seconds * 1000) / 1000);
  if (diff < 60) return "now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
  return `${Math.floor(diff / 604800)}w`;
}

export default function MessagesListPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const uid = user?.uid ?? null;
  const [chats, setChats] = useState<ConversationListItem[]>([]);
  const [listReady, setListReady] = useState(false);

  useEffect(() => {
    if (!uid) {
      setChats([]);
      setListReady(false);
      return;
    }

    setListReady(false);

    const q = query(
      collection(db, "conversations"),
      where("members", "array-contains", uid),
      orderBy("updatedAt", "desc"),
    );

    let active = true;
    let runId = 0;

    const unsub = onSnapshot(q, async (snapshot) => {
      const currentRun = ++runId;
      const rows: ConversationListItem[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ConversationListItem, "id" | "peerLabel" | "peerAvatar">),
      }));

      const withLabels = await Promise.all(
        rows.map(async (row) => {
          const members = row.members ?? [];
          const peerId = members.find((m) => m !== uid);
          if (!peerId) return { ...row, peerLabel: "Chat", peerAvatar: "" };
          try {
            const userSnap = await getDoc(doc(db, "users", peerId));
            const data = userSnap.exists() ? (userSnap.data() as UserProfileDoc) : {};
            return {
              ...row,
              peerLabel: profileUsername(data),
              peerAvatar: profileAvatarUrl(data),
            };
          } catch {
            return { ...row, peerLabel: "User", peerAvatar: "" };
          }
        }),
      );

      if (!active || currentRun !== runId) return;
      setChats(withLabels);
      setListReady(true);
    }, handleSnapshotError);

    return () => {
      active = false;
      unsub();
    };
  }, [uid]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10 text-center text-sm text-white/55">
        Loading…
      </div>
    );
  }

  if (!uid) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10 text-gray-400">
        <p>Sign in to see your messages.</p>
        <Link
          href="/"
          className="mt-4 inline-block text-purple-300 hover:text-white"
        >
          ← Home
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-3 pb-4 pt-5 text-white">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-1">
        <h1 className="text-xl font-semibold tracking-tight">Messages</h1>
        <div className="flex items-center gap-3 text-sm">
          <Link
            href="/groups"
            className="rounded-full border border-white/15 bg-white/6 px-3 py-1.5 font-medium text-white/85 transition hover:border-purple-400/35 hover:bg-white/10"
          >
            Group chats
          </Link>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="text-gray-400 transition hover:text-white"
          >
            Home
          </button>
        </div>
      </div>

      {!listReady ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-gray-400">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/10 border-t-purple-400" />
          <p className="text-sm">Loading conversations…</p>
        </div>
      ) : chats.length === 0 ? (
        <div className="mt-20 text-center text-gray-400">
          <p className="text-lg">No messages yet</p>
          <p className="mt-2 text-sm">Open someone&apos;s profile and tap Message.</p>
        </div>
      ) : (
        <ul className="space-y-1" role="list">
          {chats.map((c) => {
            const peers = (c.members ?? []).filter((m) => m !== uid);
            const peerUserId = peers[0];
            const handle = c.peerLabel ?? "User";
            const isUnread = !!uid && !(c.lastMessageSeenBy ?? []).includes(uid);

            const avatarUi = (
              <Avatar username={handle} src={c.peerAvatar} size={48} className="ring-2 ring-white/10" />
            );

            return (
              <li key={c.id}>
                <div className="flex items-stretch rounded-xl transition hover:bg-white/5">
                  {peerUserId ? (
                    <Link
                      href={`/user/${peerUserId}`}
                      className="flex shrink-0 items-center py-3 pl-3 pr-1"
                      aria-label="Profile"
                    >
                      {avatarUi}
                    </Link>
                  ) : (
                    <div className="flex shrink-0 items-center py-3 pl-3 pr-1">{avatarUi}</div>
                  )}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => router.push(`/chat/${c.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        router.push(`/chat/${c.id}`);
                      }
                    }}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-3 pr-3 text-left outline-none ring-purple-400/40 focus-visible:ring-2"
                  >
                    <div className="min-w-0 flex-1">
                      {peerUserId ? (
                        <Link
                          href={`/user/${peerUserId}`}
                          className="block truncate font-medium text-white hover:text-purple-200"
                          onClick={(e) => e.stopPropagation()}
                        >
                          @{handle.replace(/^@/, "")}
                        </Link>
                      ) : (
                        <p className="truncate font-medium text-white">
                          @{handle.replace(/^@/, "")}
                        </p>
                      )}
                      <p className="truncate text-sm text-gray-400">
                        {c.lastMessage?.trim() || "Start a conversation"}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <div className="text-xs text-gray-500">
                        {timeAgo(c.lastMessageAt ?? c.updatedAt)}
                      </div>
                      {isUnread ? (
                        <div className="h-2.5 w-2.5 rounded-full bg-purple-500" />
                      ) : null}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
