"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { addDoc, collection, onSnapshot, orderBy, query, serverTimestamp, where } from "firebase/firestore";

import { useAuth } from "@/context/AuthContext";
import { db } from "@/src/lib/firebase";
import {
  allocateUniqueInviteCode,
  findGroupByInviteCode,
  joinGroupWithUser,
  normalizeInviteCode,
} from "@/src/lib/groupInvite";
import { useGroupUnreadCount } from "@/src/lib/useGroupUnreadCount";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type GroupDoc = {
  id: string;
  name?: string;
  members?: string[];
  lastMessage?: string;
  lastMessageSenderUsername?: string;
  lastMessageAt?: { seconds?: number } | null;
  updatedAt?: { seconds?: number } | null;
};

function previewTime(ts?: { seconds?: number } | null): string {
  if (!ts?.seconds) return "";
  const now = Date.now();
  const diff = Math.floor((now - ts.seconds * 1000) / 1000);
  if (diff < 60) return "now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

function GroupListRow({
  g,
  uid,
  previewTimeStr,
}: {
  g: GroupDoc;
  uid: string;
  previewTimeStr: (ts?: { seconds?: number } | null) => string;
}) {
  const unread = useGroupUnreadCount(uid, g.id);
  const initial = (g.name?.trim().charAt(0) || "G").toUpperCase();
  const senderDisplay = (g.lastMessageSenderUsername?.trim() || "").replace(/^@/, "");
  const last = g.lastMessage?.trim();
  const preview =
    last && senderDisplay ? `${senderDisplay}: ${last}` : last || "No messages yet";
  const timeLbl = previewTimeStr(g.lastMessageAt ?? g.updatedAt);
  const badgeLabel = unread >= 100 ? "99+" : String(unread);

  return (
    <li>
      <Link
        href={`/groups/${g.id}`}
        className={
          unread > 0
            ? "relative flex items-center gap-3 rounded-2xl border border-purple-400/35 bg-purple-500/10 p-4 shadow-[0_0_22px_rgba(139,92,246,0.12)] transition hover:border-purple-400/50 hover:bg-purple-500/[0.14]"
            : "relative flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-purple-400/30 hover:bg-white/[0.07]"
        }
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-purple-500 to-blue-600 text-sm font-bold text-white shadow-[0_0_18px_rgba(139,92,246,0.35)]">
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-white">{g.name?.trim() || "Untitled group"}</p>
          <p className="mt-1 truncate text-sm text-gray-400">{preview}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {unread > 0 ? (
            <span className="inline-flex min-w-[1.375rem] animate-pulse rounded-full bg-linear-to-r from-purple-500 to-blue-500 px-1.5 py-0.5 text-center text-[11px] font-bold text-white shadow-[0_0_10px_rgba(139,92,246,0.45)]">
              {badgeLabel}
            </span>
          ) : last ? (
            <span className="text-[10px] font-medium tracking-wide text-gray-500">Seen</span>
          ) : null}
          {timeLbl ? <span className="text-[11px] text-gray-500">{timeLbl}</span> : null}
        </div>
      </Link>
    </li>
  );
}

export default function GroupsListPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const uid = user?.uid ?? null;

  const [groups, setGroups] = useState<GroupDoc[]>([]);
  const [ready, setReady] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!uid) {
      setGroups([]);
      setReady(false);
      return;
    }

    const q = query(
      collection(db, "groups"),
      where("members", "array-contains", uid),
      orderBy("updatedAt", "desc"),
    );

    let active = true;
    const unsub = onSnapshot(q, (snap) => {
      if (!active) return;
      setGroups(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GroupDoc, "id">),
        })),
      );
      setReady(true);
    }, handleSnapshotError);

    return () => {
      active = false;
      unsub();
    };
  }, [uid]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!uid || !trimmed || busy) return;

    setBusy(true);
    try {
      const inviteCode = await allocateUniqueInviteCode();
      await addDoc(collection(db, "groups"), {
        name: trimmed,
        members: [uid],
        createdBy: uid,
        inviteCode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastMessage: "",
        lastMessageSenderUsername: "",
        lastMessageAt: null,
      });
      setNewName("");
      setCreateOpen(false);
    } catch (err) {
      console.error("create group:", err);
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinExisting(e: React.FormEvent) {
    e.preventDefault();
    const code = normalizeInviteCode(joinCode);
    if (!uid || code.length < 6 || busy) return;

    setBusy(true);
    try {
      const g = await findGroupByInviteCode(code);
      if (!g) {
        window.alert("No group matches that invite code.");
        return;
      }
      if (g.members.includes(uid)) {
        setJoinCode("");
        router.push(`/groups/${g.id}`);
        return;
      }
      await joinGroupWithUser(g.id, uid);
      setJoinCode("");
      router.push(`/groups/${g.id}`);
    } catch (err) {
      console.error("join group:", err);
    } finally {
      setBusy(false);
    }
  }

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
        <p>Sign in to see group chats.</p>
        <Link href="/login" className="mt-4 inline-block text-purple-300 hover:text-white">
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-3 pb-6 pt-6 text-white">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">Groups</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => router.push("/messages")}
            className="rounded-xl border border-white/15 px-3 py-2 text-sm text-white/80 transition hover:bg-white/8"
          >
            Direct messages
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen((v) => !v)}
            className="rounded-xl bg-linear-to-r from-purple-500 to-blue-500 px-3 py-2 text-sm font-semibold text-white shadow-[0_0_20px_rgba(139,92,246,0.35)] transition hover:opacity-90"
          >
            New group
          </button>
        </div>
      </div>

      {createOpen ? (
        <form
          onSubmit={handleCreate}
          className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xl"
        >
          <label className="text-xs uppercase tracking-wide text-white/55">Group name</label>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Readers circle"
            className="mt-2 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-3 text-sm text-white outline-none focus:border-purple-400/45"
          />
          <button
            type="submit"
            disabled={busy || !newName.trim()}
            className="mt-3 w-full rounded-xl border border-purple-400/35 bg-purple-500/20 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
          >
            Create
          </button>
        </form>
      ) : null}

      <form
        onSubmit={handleJoinExisting}
        className="mb-6 flex flex-wrap items-end gap-2 rounded-2xl border border-white/8 bg-black/25 p-3"
      >
        <div className="min-w-0 flex-1">
          <label className="text-xs text-white/50">Enter invite code</label>
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="ABC12XYZ…"
            className="mt-1 w-full rounded-lg border border-white/12 bg-white/6 px-2 py-2 text-xs uppercase tracking-wide text-white outline-none focus:border-purple-400/35"
          />
        </div>
        <button
          type="submit"
          disabled={busy || normalizeInviteCode(joinCode).length < 6}
          className="shrink-0 rounded-lg bg-white/10 px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          Join
        </button>
      </form>

      {!ready ? (
        <div className="flex flex-col items-center gap-2 py-20 text-gray-400">
          <div className="h-9 w-9 animate-spin rounded-full border border-white/10 border-t-purple-400" />
          <span className="text-sm">Loading groups…</span>
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/4 px-4 py-12 text-center text-sm text-gray-400">
          <p>You&apos;re not in any groups yet.</p>
          <p className="mt-2">
            Create one above or enter an invite code. You can also open a shared link like{" "}
            <span className="text-white/70">/join/CODE</span>.
          </p>
        </div>
      ) : (
        <ul className="space-y-2" role="list">
          {groups.map((g) => (
            <GroupListRow key={g.id} g={g} uid={uid} previewTimeStr={previewTime} />
          ))}
        </ul>
      )}
    </div>
  );
}
