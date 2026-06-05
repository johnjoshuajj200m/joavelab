"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link2, MessageCircle, Send, Users, X } from "lucide-react";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";

import Avatar from "@/components/Avatar";
import { db } from "@/src/lib/firebase";
import { ensureGroupInviteFields } from "@/src/lib/groupInvite";
import { resolveFromUsername } from "@/src/lib/resolveFromUsername";
import {
  profileAvatarUrl,
  profileUsername,
  type UserProfileDoc,
} from "@/src/lib/userProfileFields";
import { handleSnapshotError } from "@/src/lib/snapshotError";

export type GroupInviteModalProps = {
  open: boolean;
  onClose: () => void;
  groupId: string;
  groupName: string;
  memberIds: string[];
  viewerUid: string;
};

type FollowRow = {
  uid: string;
  username: string;
  avatar: string;
};

export default function GroupInviteModal({
  open,
  onClose,
  groupId,
  groupName,
  memberIds,
  viewerUid,
}: GroupInviteModalProps) {
  const [baseUrl, setBaseUrl] = useState("");
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [ensuring, setEnsuring] = useState(false);
  const [followers, setFollowers] = useState<FollowRow[]>([]);
  const [followersLoading, setFollowersLoading] = useState(false);
  const [invited, setInvited] = useState<Set<string>>(() => new Set());
  const [inviteBusy, setInviteBusy] = useState<string | null>(null);
  const [copyDone, setCopyDone] = useState(false);

  const membersKey = useMemo(() => [...memberIds].sort().join(","), [memberIds]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setBaseUrl(window.location.origin);
  }, []);

  useEffect(() => {
    if (!open || !groupId) return;
    let cancelled = false;
    setEnsuring(true);
    void (async () => {
      try {
        const meta = await ensureGroupInviteFields(groupId, viewerUid);
        if (!cancelled && meta?.inviteCode) setInviteCode(meta.inviteCode);
      } catch (e) {
        console.error("ensure invite:", e);
      } finally {
        if (!cancelled) setEnsuring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, groupId, viewerUid]);

  useEffect(() => {
    if (!open || !viewerUid) {
      setFollowers([]);
      return;
    }

    setFollowersLoading(true);
    const q = query(collection(db, "follows"), where("followerId", "==", viewerUid));

    const unsub = onSnapshot(
      q,
      async (snap) => {
        const ids = snap.docs
          .map((d) => {
            const data = d.data() as { followingId?: string };
            return data.followingId?.trim() ?? "";
          })
          .filter(Boolean)
          .filter((id) => id !== viewerUid && !memberIds.includes(id));

        ids.sort();

        const loaded = await Promise.all(
          ids.map(async (fid) => {
            try {
              const rs = await getDoc(doc(db, "users", fid));
              const data = rs.exists() ? (rs.data() as UserProfileDoc) : {};
              return {
                uid: fid,
                username: profileUsername(data).replace(/^@/, ""),
                avatar: profileAvatarUrl(data),
              } satisfies FollowRow;
            } catch {
              return {
                uid: fid,
                username: "User",
                avatar: "",
              } satisfies FollowRow;
            }
          }),
        );

        setFollowers(loaded);
        setFollowersLoading(false);
      },
      (err) => {
        handleSnapshotError(err);
        setFollowers([]);
        setFollowersLoading(false);
      },
    );

    return () => unsub();
  }, [open, viewerUid, membersKey]);

  const fullLink =
    inviteCode && baseUrl ? `${baseUrl}/join/${encodeURIComponent(inviteCode)}` : "";

  const copyLink = useCallback(async () => {
    if (!fullLink) return;
    try {
      await navigator.clipboard.writeText(fullLink);
      setCopyDone(true);
      setTimeout(() => setCopyDone(false), 2000);
    } catch (e) {
      console.error("clipboard:", e);
    }
  }, [fullLink]);

  const shareText = `Join "${groupName}" on Joave — ${fullLink}`;

  const openWhatsApp = useCallback(() => {
    if (!fullLink) return;
    const u = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    window.open(u, "_blank", "noopener,noreferrer");
  }, [fullLink, shareText]);

  const openTelegram = useCallback(() => {
    if (!fullLink) return;
    const u = `https://t.me/share/url?url=${encodeURIComponent(fullLink)}&text=${encodeURIComponent(`Join ${groupName}`)}`;
    window.open(u, "_blank", "noopener,noreferrer");
  }, [fullLink, groupName]);

  const inviteFollower = useCallback(
    async (toUserId: string) => {
      if (!inviteCode || inviteBusy || invited.has(toUserId)) return;
      setInviteBusy(toUserId);
      try {
        const fromUsername = await resolveFromUsername(viewerUid);
        await addDoc(collection(db, "notifications"), {
          type: "group_invite",
          fromUserId: viewerUid,
          fromUsername,
          toUserId,
          groupId,
          groupName: groupName.trim() || "Group",
          inviteCode,
          createdAt: serverTimestamp(),
          read: false,
        });
        setInvited((prev) => new Set(prev).add(toUserId));
      } catch (e) {
        console.error("invite follower:", e);
      } finally {
        setInviteBusy(null);
      }
    },
    [inviteCode, inviteBusy, invited, viewerUid, groupId, groupName],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-10 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-invite-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[min(90dvh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-white/12 bg-[#12121c] shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-purple-300" strokeWidth={2} />
            <h2 id="group-invite-title" className="text-sm font-semibold text-white">
              Invite people
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-gray-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <p className="text-xs text-white/50">
            Share your link or invite people you follow. They&apos;ll get a notification with a join
            button.
          </p>

          <section className="mt-5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-white/45">Invite link</p>
            <div className="mt-2 flex gap-2">
              <input
                readOnly
                value={ensuring ? "Preparing link…" : fullLink || "—"}
                className="min-w-0 flex-1 rounded-xl border border-white/12 bg-black/40 px-3 py-2.5 text-xs text-white/90 outline-none"
              />
              <button
                type="button"
                disabled={!fullLink}
                onClick={() => void copyLink()}
                className="shrink-0 rounded-xl border border-purple-400/35 bg-purple-500/15 px-3 py-2 text-xs font-semibold text-white transition hover:bg-purple-500/25 disabled:opacity-40"
              >
                {copyDone ? "Copied" : "Copy"}
              </button>
            </div>
          </section>

          <section className="mt-6">
            <p className="text-[11px] font-medium uppercase tracking-wide text-white/45">Share</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!fullLink}
                onClick={openWhatsApp}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/6 px-3 py-2 text-xs font-medium text-white transition hover:bg-white/10 disabled:opacity-40"
              >
                <MessageCircle className="h-3.5 w-3.5" strokeWidth={2} />
                WhatsApp
              </button>
              <button
                type="button"
                disabled={!fullLink}
                onClick={openTelegram}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/6 px-3 py-2 text-xs font-medium text-white transition hover:bg-white/10 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={2} />
                Telegram
              </button>
              <button
                type="button"
                disabled={!fullLink}
                onClick={() => void copyLink()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/6 px-3 py-2 text-xs font-medium text-white transition hover:bg-white/10 disabled:opacity-40"
              >
                <Link2 className="h-3.5 w-3.5" strokeWidth={2} />
                Copy link
              </button>
            </div>
          </section>

          <section className="mt-8">
            <p className="text-[11px] font-medium uppercase tracking-wide text-white/45">
              Invite followers
            </p>
            {followersLoading ? (
              <p className="mt-3 text-sm text-white/45">Loading people you follow…</p>
            ) : followers.length === 0 ? (
              <p className="mt-3 text-sm text-white/45">
                You&apos;re not following anyone who isn&apos;t already in this group.
              </p>
            ) : (
              <ul className="mt-3 space-y-2" role="list">
                {followers.map((f) => {
                  const sent = invited.has(f.uid);
                  const busyRow = inviteBusy === f.uid;
                  return (
                    <li
                      key={f.uid}
                      className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/4 px-3 py-2"
                    >
                      <Avatar username={f.username} src={f.avatar} size={36} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">@{f.username}</p>
                      </div>
                      <button
                        type="button"
                        disabled={!inviteCode || busyRow || sent}
                        onClick={() => void inviteFollower(f.uid)}
                        className="shrink-0 rounded-full border border-purple-400/40 bg-purple-500/20 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-purple-500/30 disabled:opacity-45"
                      >
                        {sent ? "Invited" : busyRow ? "…" : "Invite"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
