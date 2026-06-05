"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";

import { db } from "@/src/lib/firebase";
import { profileAvatarUrl, profileUsername, type UserProfileDoc } from "@/src/lib/userProfileFields";
import { handleSnapshotError } from "@/src/lib/snapshotError";

import Avatar from "@/components/Avatar";

export type UserListModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  profileUserId: string;
  variant: "followers" | "following";
};

type RowUser = {
  uid: string;
  username: string;
  avatar: string;
};

export default function UserListModal({
  open,
  onClose,
  title,
  profileUserId,
  variant,
}: UserListModalProps) {
  const router = useRouter();
  const [rows, setRows] = useState<RowUser[]>([]);
  const [loading, setLoading] = useState(true);

  const field = variant === "followers" ? ("followingId" as const) : ("followerId" as const);
  const opposite = variant === "followers" ? ("followerId" as const) : ("followingId" as const);

  useEffect(() => {
    if (!open || !profileUserId) {
      setRows([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(collection(db, "follows"), where(field, "==", profileUserId));

    const unsub = onSnapshot(
      q,
      async (snap) => {
        const nextIds = snap.docs
          .map((d) => {
            const data = d.data() as Record<string, string>;
            const id = data[opposite]?.trim();
            return id ?? "";
          })
          .filter(Boolean);
        nextIds.sort();

        if (nextIds.length === 0) {
          setRows([]);
          setLoading(false);
          return;
        }

        try {
          const loaded = await Promise.all(
            nextIds.map(async (uid) => {
              const rs = await getDoc(doc(db, "users", uid));
              const data = rs.exists() ? (rs.data() as UserProfileDoc) : {};
              return {
                uid,
                username: profileUsername(data),
                avatar: profileAvatarUrl(data),
              };
            }),
          );
          setRows(loaded);
        } catch (e) {
          console.error("UserListModal profiles:", e);
          setRows(nextIds.map((uid) => ({ uid, username: "User", avatar: "" })));
        }
        setLoading(false);
      },
      (err) => {
        handleSnapshotError(err);
        setRows([]);
        setLoading(false);
      },
    );

    return () => unsub();
  }, [open, profileUserId, field, opposite]);

  const goProfile = useCallback(
    (uid: string) => {
      onClose();
      router.push(`/user/${uid}`);
    },
    [onClose, router],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center p-0 pt-24 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-list-modal-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/72 backdrop-blur-sm"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative z-[91] flex max-h-[min(85vh,560px)] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-white/12 bg-[#12121c] shadow-[0_0_48px_-8px_rgba(139,92,246,0.45)] sm:rounded-3xl">
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 id="user-list-modal-title" className="text-lg font-semibold text-white">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1 text-sm text-white/60 transition hover:bg-white/10 hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {loading ? (
            <div className="flex flex-col items-center gap-3 py-16 text-sm text-white/45">
              <div className="h-9 w-9 animate-spin rounded-full border border-white/10 border-t-purple-400" />
              Loading…
            </div>
          ) : rows.length === 0 ? (
            <p className="py-16 text-center text-sm text-white/45">Nobody here yet.</p>
          ) : (
            <ul className="space-y-0.5 pb-6" role="list">
              {rows.map((r) => (
                <li key={r.uid}>
                  <button
                    type="button"
                    className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-white/8"
                    onClick={() => goProfile(r.uid)}
                  >
                    <Avatar username={r.username} src={r.avatar} size={44} />
                    <span className="min-w-0 flex-1 truncate font-medium text-white">
                      @{r.username.replace(/^@/, "")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
