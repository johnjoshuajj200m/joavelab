"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";

import { auth, db } from "@/src/lib/firebase";
import {
  COMMUNITY_CHAT_META,
  COMMUNITY_REGIONS,
} from "@/src/lib/communities";
import { getOrCreateCommunityChat } from "@/src/lib/getOrCreateCommunityChat";
import { joinCommunityChat } from "@/src/lib/communityChatMembership";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type CommunityChatRow = {
  name?: string;
  members?: string[];
  lastMessage?: string;
  updatedAt?: { seconds?: number } | null;
};

function timeAgo(ts?: { seconds?: number } | null): string {
  if (!ts?.seconds) return "now";
  const diff = Math.floor((Date.now() - ts.seconds * 1000) / 1000);
  if (diff < 60) return "now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

function initialsFrom(label: string): string {
  const text = label.trim();
  if (!text) return "?";
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase().slice(0, 2);
  }
  return text.slice(0, 2).toUpperCase();
}

export default function CommunitiesPage() {
  const router = useRouter();
  const [uid, setUid] = useState<string | null>(null);
  const [rows, setRows] = useState<Record<string, CommunityChatRow>>({});
  const [pendingJoinId, setPendingJoinId] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null));
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsubs: Array<() => void> = [];

    COMMUNITY_REGIONS.forEach((community) => {
      const meta = COMMUNITY_CHAT_META[community.id];
      void getOrCreateCommunityChat(
        community.id,
        meta?.groupName ?? community.name,
      );

      const unsub = onSnapshot(
        doc(db, "communityChats", community.id),
        (snap) => {
          if (!snap.exists()) return;
          setRows((prev) => ({
            ...prev,
            [community.id]: snap.data() as CommunityChatRow,
          }));
        },
        handleSnapshotError,
      );
      unsubs.push(unsub);
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, []);

  const handleJoin = async (communityId: string) => {
    if (!uid || joining) return;
    setJoining(true);
    try {
      await joinCommunityChat(communityId, uid);
      setPendingJoinId(null);
      router.push(`/community/${communityId}/chat`);
    } catch (e) {
      console.error("join community:", e);
    } finally {
      setJoining(false);
    }
  };

  const handleRowClick = (communityId: string, isMember: boolean) => {
    if (!uid) return;
    if (isMember) {
      router.push(`/community/${communityId}/chat`);
      return;
    }
    setPendingJoinId(communityId);
  };

  const joinedCount = COMMUNITY_REGIONS.filter((community) => {
    const members = rows[community.id]?.members ?? [];
    return !!uid && members.includes(uid);
  }).length;

  const pendingMeta =
    pendingJoinId != null ? COMMUNITY_CHAT_META[pendingJoinId] : null;

  return (
    <>
      <div className="mx-auto max-w-2xl px-2 py-2 text-white">
        <div className="px-3 py-3">
          <h1 className="text-lg font-semibold">Chats</h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-gray-400">
            <span>Your conversations</span>
            <Link
              href="/groups"
              className="font-medium text-purple-300 transition hover:text-white"
            >
              Custom groups →
            </Link>
          </div>
        </div>

        {uid && joinedCount === 0 ? (
          <div className="px-3 py-2 text-sm text-gray-400">
            Join a group to start chatting
          </div>
        ) : null}

        <div className="overflow-hidden rounded-xl border border-white/5 bg-black/10">
          {COMMUNITY_REGIONS.map((community) => {
            const row = rows[community.id];
            const members = row?.members ?? [];
            const isMember = !!uid && members.includes(uid);
            const meta = COMMUNITY_CHAT_META[community.id];
            const name = row?.name?.trim() || meta?.groupName || community.name;
            const preview = row?.lastMessage?.trim() || "Start a conversation";
            const time = timeAgo(row?.updatedAt);

            return (
              <div
                key={community.id}
                onClick={() => handleRowClick(community.id, isMember)}
                className="flex cursor-pointer items-center justify-between border-b border-white/5 px-3 py-3 transition hover:bg-white/5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-linear-to-r from-purple-500 to-blue-500 text-sm font-semibold text-white">
                    {initialsFrom(name)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{name}</p>
                    <p className="truncate text-xs text-gray-400">
                      {preview}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end text-xs">
                  <span className="text-gray-400">{time}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {pendingJoinId && pendingMeta ? (
        <div
          className="fixed inset-0 z-120 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="absolute inset-0 bg-black/70"
            onClick={() => setPendingJoinId(null)}
            aria-hidden
          />
          <div className="relative z-121 w-full max-w-sm rounded-2xl border border-white/10 bg-black/80 p-5 backdrop-blur-xl">
            <h2 className="text-base font-semibold text-white">
              Join this group to chat
            </h2>
            <p className="mt-2 text-sm text-gray-400">{pendingMeta.groupName}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingJoinId(null)}
                className="rounded-lg border border-white/20 px-3 py-1.5 text-sm text-gray-300 transition hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleJoin(pendingJoinId)}
                disabled={joining}
                className="rounded-lg bg-linear-to-r from-purple-500 to-blue-500 px-3 py-1.5 text-sm font-medium text-white shadow-md transition hover:opacity-90 disabled:opacity-50"
              >
                {joining ? "Joining..." : "Join"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
