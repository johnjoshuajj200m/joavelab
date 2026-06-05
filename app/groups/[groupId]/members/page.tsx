"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, MessageCircle } from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";

import Avatar from "@/components/Avatar";
import { useAuth } from "@/context/AuthContext";
import { getOrCreateDmChat } from "@/lib/getOrCreateDmChat";
import { auth, db } from "@/src/lib/firebase";
import {
  profileAvatarUrl,
  profileUsername,
  type UserProfileDoc,
} from "@/src/lib/userProfileFields";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type MemberRow = {
  uid: string;
  username: string;
  avatar: string;
  online: boolean;
};

export default function GroupMembersPage() {
  const params = useParams();
  const router = useRouter();
  const groupId =
    typeof params?.groupId === "string"
      ? params.groupId
      : Array.isArray(params?.groupId)
        ? params.groupId[0] ?? ""
        : "";

  const { user, loading: authLoading } = useAuth();
  const uid = user?.uid ?? null;

  const [groupName, setGroupName] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [profiles, setProfiles] = useState<Record<string, UserProfileDoc>>({});
  const [dmBusy, setDmBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!groupId) return;

    const unsub = onSnapshot(doc(db, "groups", groupId), (snap) => {
      if (!snap.exists()) {
        setGroupName("");
        setMemberIds([]);
        return;
      }
      const data = snap.data() as { name?: string; members?: string[] };
      setGroupName(data.name?.trim() || "Group");
      const m = [...(data.members ?? [])];
      m.sort();
      setMemberIds(m);
    }, handleSnapshotError);

    return () => unsub();
  }, [groupId]);

  const membersKey = memberIds.join(",");

  useEffect(() => {
    if (memberIds.length === 0) {
      setProfiles({});
      return;
    }

    const unsubs = memberIds.map((mid) =>
      onSnapshot(
        doc(db, "users", mid),
        (snap) => {
          const data = snap.exists() ? (snap.data() as UserProfileDoc) : {};
          setProfiles((prev) => ({ ...prev, [mid]: { ...data, uid: mid } }));
        },
        handleSnapshotError,
      ),
    );

    return () => {
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- member list identity via sorted key
  }, [membersKey]);

  const rows: MemberRow[] = useMemo(
    () =>
      memberIds.map((id) => {
        const docRow = profiles[id] ?? {};
        const uname = profileUsername(docRow).replace(/^@/, "");
        return {
          uid: id,
          username: uname,
          avatar: profileAvatarUrl(docRow),
          online: docRow.online === true,
        };
      }),
    [memberIds, profiles],
  );

  const openDm = useCallback(
    async (otherId: string) => {
      const self = auth.currentUser;
      if (!self || otherId === self.uid || dmBusy) return;
      setDmBusy(otherId);
      try {
        const convId = await getOrCreateDmChat(self.uid, otherId);
        router.push(`/chat/${convId}`);
      } catch (e) {
        console.error("group member DM:", e);
      } finally {
        setDmBusy(null);
      }
    },
    [dmBusy, router],
  );

  if (authLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-white/55">
        Loading…
      </div>
    );
  }

  if (!uid) {
    return (
      <div className="p-6 text-center text-gray-400">
        Sign in to view group members.
      </div>
    );
  }

  if (!groupId) {
    return <div className="p-6 text-gray-400">Invalid group.</div>;
  }

  const isMember = memberIds.includes(uid);

  if (!isMember && memberIds.length > 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center text-gray-300">
        <p>You&apos;re not in this group.</p>
        <button
          type="button"
          onClick={() => router.push("/groups")}
          className="mt-6 rounded-full bg-linear-to-r from-purple-500 to-blue-500 px-5 py-2 text-sm font-semibold text-white"
        >
          Browse groups
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col px-3 pb-10 pt-4 text-white">
      <header className="mb-6 flex shrink-0 items-center gap-3 border-b border-white/10 pb-4">
        <button
          type="button"
          onClick={() => router.push(`/groups/${groupId}`)}
          aria-label="Back"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:bg-white/10 hover:text-white"
        >
          <ChevronLeft className="h-5 w-5" strokeWidth={2} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold">Members</h1>
          <p className="truncate text-sm text-gray-400">{groupName}</p>
        </div>
      </header>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-12 text-center text-sm text-gray-400">
          No members loaded yet…
        </div>
      ) : (
        <ul className="space-y-2" role="list">
          {rows.map((row) => {
            const isSelf = row.uid === uid;
            return (
              <li
                key={row.uid}
                className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-purple-400/25 hover:bg-white/[0.06]"
              >
                <div className="flex items-center gap-3">
                  <Link href={`/user/${row.uid}`} className="relative shrink-0">
                    <Avatar username={row.username} src={row.avatar} size={44} />
                    {row.online ? (
                      <span
                        className="absolute bottom-0 right-0 block h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-black"
                        title="Online"
                      />
                    ) : null}
                  </Link>
                  <Link href={`/user/${row.uid}`} className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">@{row.username}</p>
                    <p className="text-[11px] text-gray-500">
                      {isSelf ? "You" : row.online ? "Online" : "Offline"}
                    </p>
                  </Link>
                  {isSelf ? null : (
                    <button
                      type="button"
                      disabled={dmBusy === row.uid}
                      onClick={() => void openDm(row.uid)}
                      className="flex shrink-0 items-center gap-1.5 rounded-full bg-linear-to-r from-purple-500 to-blue-500 px-3 py-2 text-xs font-semibold text-white shadow-[0_0_14px_rgba(139,92,246,0.35)] transition hover:opacity-90 disabled:opacity-45"
                    >
                      <MessageCircle className="h-3.5 w-3.5" strokeWidth={2} />
                      Message
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
