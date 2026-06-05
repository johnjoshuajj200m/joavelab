"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "@/context/AuthContext";
import {
  findGroupByInviteCode,
  joinGroupWithUser,
  normalizeInviteCode,
} from "@/src/lib/groupInvite";

export default function JoinGroupPage() {
  const params = useParams();
  const router = useRouter();
  const raw =
    typeof params?.code === "string"
      ? params.code
      : Array.isArray(params?.code)
        ? params.code[0] ?? ""
        : "";
  const code = normalizeInviteCode(raw);

  const { user, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [groupName, setGroupName] = useState<string | null>(null);
  const [memberCount, setMemberCount] = useState(0);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [alreadyMember, setAlreadyMember] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const segment = raw.trim() || code;
  const joinPath = `/join/${segment}`;

  useEffect(() => {
    setGroupName(null);
    setMemberCount(0);
    setGroupId(null);
    setAlreadyMember(false);
    setNotFound(false);
    setError(null);

    if (authLoading) return;

    if (!user) return;

    if (code.length < 6) {
      setNotFound(true);
      return;
    }

    let cancelled = false;
    setLoading(true);

    void (async () => {
      try {
        const g = await findGroupByInviteCode(code);
        if (cancelled) return;
        if (!g) {
          setNotFound(true);
          return;
        }
        setGroupId(g.id);
        setGroupName(g.name);
        setMemberCount(g.members.length);
        setAlreadyMember(g.members.includes(user.uid));
      } catch (e) {
        console.error("join lookup:", e);
        if (!cancelled) setError("Could not load this invite. Try again later.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, user, code, raw]);

  async function handleJoin() {
    if (!user || !groupId || busy || alreadyMember) return;
    setBusy(true);
    setError(null);
    try {
      await joinGroupWithUser(groupId, user.uid);
      router.push(`/groups/${groupId}`);
    } catch (e) {
      console.error("join group:", e);
      setError("Could not join this group.");
    } finally {
      setBusy(false);
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-white/55">
        Loading…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-white">
        <h1 className="text-xl font-bold tracking-tight">Join a group</h1>
        <p className="mt-3 text-sm text-white/65">
          Sign in to open this invite and join the conversation.
        </p>
        <div className="mt-8 flex flex-col gap-3">
          <Link
            href={`/login?next=${encodeURIComponent(joinPath)}`}
            className="rounded-xl bg-linear-to-r from-purple-500 to-blue-500 py-3 text-center text-sm font-semibold text-white shadow-[0_0_24px_rgba(139,92,246,0.35)]"
          >
            Log in to continue
          </Link>
          <Link
            href={`/signup?next=${encodeURIComponent(joinPath)}`}
            className="rounded-xl border border-white/15 py-3 text-center text-sm font-medium text-white/85 transition hover:bg-white/8"
          >
            Create an account
          </Link>
        </div>
        {code.length >= 6 ? (
          <p className="mt-6 text-center text-xs text-white/40">Invite code: {code}</p>
        ) : (
          <p className="mt-6 text-center text-xs text-red-400/90">This invite link looks invalid.</p>
        )}
      </div>
    );
  }

  if (code.length < 6) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center text-white">
        <h1 className="text-lg font-semibold">Invalid invite</h1>
        <p className="mt-2 text-sm text-white/60">Check the link and try again.</p>
        <Link href="/groups" className="mt-6 inline-block text-sm text-purple-300 hover:text-white">
          Back to groups
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-white/55">
        <div className="h-9 w-9 animate-spin rounded-full border border-white/10 border-t-purple-400" />
        <span className="text-sm">Loading invite…</span>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center text-white">
        <h1 className="text-lg font-semibold">Group not found</h1>
        <p className="mt-2 text-sm text-white/60">This invite code is not active or was mistyped.</p>
        <Link href="/groups" className="mt-6 inline-block text-sm text-purple-300 hover:text-white">
          Browse groups
        </Link>
      </div>
    );
  }

  if (error && !groupId) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center text-white">
        <p className="text-sm text-red-300/90">{error}</p>
        <Link href="/groups" className="mt-6 inline-block text-sm text-purple-300 hover:text-white">
          Back to groups
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 text-white">
      <h1 className="text-xl font-bold tracking-tight">Join group</h1>
      <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl">
        <p className="text-lg font-semibold text-white">{groupName}</p>
        <p className="mt-2 text-sm text-white/55">
          {memberCount} {memberCount === 1 ? "member" : "members"}
        </p>
        {error ? <p className="mt-3 text-sm text-red-300/90">{error}</p> : null}
        <div className="mt-6 flex flex-col gap-2">
          {alreadyMember ? (
            <button
              type="button"
              onClick={() => router.push(`/groups/${groupId}`)}
              className="w-full rounded-xl bg-linear-to-r from-purple-500 to-blue-500 py-3 text-sm font-semibold text-white"
            >
              Open chat
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || !groupId}
              onClick={() => void handleJoin()}
              className="w-full rounded-xl bg-linear-to-r from-purple-500 to-blue-500 py-3 text-sm font-semibold text-white disabled:opacity-45"
            >
              {busy ? "Joining…" : "Join group"}
            </button>
          )}
          <Link
            href="/groups"
            className="w-full rounded-xl border border-white/12 py-2.5 text-center text-sm text-white/75 transition hover:bg-white/8"
          >
            Cancel
          </Link>
        </div>
      </div>
    </div>
  );
}
