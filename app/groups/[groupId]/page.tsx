"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import GroupInviteModal from "@/components/GroupInviteModal";
import { ChevronLeft, UserPlus, Users } from "lucide-react";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";

import { useAuth } from "@/context/AuthContext";
import { auth, db } from "@/src/lib/firebase";
import { markGroupMemberLastSeen } from "@/src/lib/groupMembers";
import { getDisplayName } from "@/src/lib/getDisplayName";
import {
  profileAvatarUrl,
  profileUsername,
  type UserProfileDoc,
} from "@/src/lib/userProfileFields";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type MessageRow = {
  id: string;
  groupId?: string;
  senderId?: string;
  senderUsername?: string;
  senderAvatar?: string;
  text?: string;
  sticker?: string;
  createdAt?: { seconds?: number } | null;
};

function formatTime(ts?: { seconds?: number } | null): string {
  if (!ts?.seconds) return "";
  const date = new Date(ts.seconds * 1000);
  const hh = date.getHours().toString().padStart(2, "0");
  const mm = date.getMinutes().toString().padStart(2, "0");
  return `${hh}:${mm}`;
}

export default function GroupChatPage() {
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
  const [members, setMembers] = useState<string[]>([]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [messagesReady, setMessagesReady] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [typingMap, setTypingMap] = useState<Record<string, boolean>>({});
  const [typingUsernames, setTypingUsernames] = useState<Record<string, string>>({});
  const listRef = useRef<HTMLDivElement>(null);
  const prevCount = useRef(0);
  const typingFalseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!groupId || !uid) return;
    void markGroupMemberLastSeen(uid, groupId);
  }, [groupId, uid]);

  useEffect(() => {
    if (!groupId) return;

    const unsub = onSnapshot(doc(db, "groups", groupId), (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as {
        name?: string;
        members?: string[];
        typing?: Record<string, boolean>;
      };
      setGroupName(data.name?.trim() || "Group");
      setMembers(data.members ?? []);
      setTypingMap(data.typing ?? {});
    }, handleSnapshotError);

    return () => unsub();
  }, [groupId]);

  useEffect(() => {
    const self = auth.currentUser?.uid;
    const activeTypers = Object.entries(typingMap)
      .filter(([userId, isTyping]) => Boolean(isTyping) && userId !== self)
      .map(([userId]) => userId);
    if (activeTypers.length === 0) return;

    let active = true;

    const run = async () => {
      const pairs = await Promise.all(
        activeTypers.map(async (userId) => {
          if (typingUsernames[userId]) return [userId, typingUsernames[userId]] as const;
          try {
            const snap = await getDoc(doc(db, "users", userId));
            const name = snap.exists()
              ? (snap.data() as { username?: string }).username?.trim()
              : "";
            return [userId, name || "User"] as const;
          } catch {
            return [userId, "User"] as const;
          }
        }),
      );

      if (!active) return;
      setTypingUsernames((prev) => {
        const next = { ...prev };
        pairs.forEach(([userId, name]) => {
          next[userId] = name;
        });
        return next;
      });
    };

    void run();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetch names when typers change; cache in state
  }, [typingMap]);

  const setTypingSelf = useCallback(
    async (value: boolean) => {
      const self = auth.currentUser?.uid;
      if (!self || !groupId) return;
      try {
        await updateDoc(doc(db, "groups", groupId), {
          [`typing.${self}`]: value,
        });
      } catch (e) {
        console.error("group typing:", e);
      }
    },
    [groupId],
  );

  const handleInputChange = useCallback(
    (value: string) => {
      setInput(value);
      const self = auth.currentUser?.uid;
      if (!self || !groupId) return;

      if (typingFalseTimer.current) clearTimeout(typingFalseTimer.current);

      if (value.trim().length === 0) {
        void setTypingSelf(false);
        return;
      }

      void setTypingSelf(true);
      typingFalseTimer.current = setTimeout(() => {
        typingFalseTimer.current = null;
        void setTypingSelf(false);
      }, 1200);
    },
    [groupId, setTypingSelf],
  );

  useEffect(() => {
    return () => {
      if (typingFalseTimer.current) clearTimeout(typingFalseTimer.current);
      void setTypingSelf(false);
    };
  }, [groupId, setTypingSelf]);

  useEffect(() => {
    if (!groupId) return;

    setMessagesReady(false);
    prevCount.current = 0;

    const q = query(
      collection(db, "groupMessages"),
      where("groupId", "==", groupId),
      orderBy("createdAt", "desc"),
      limit(120),
    );

    const unsub = onSnapshot(q, (snap) => {
      const mapped = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MessageRow, "id">),
      }));
      mapped.reverse();
      setMessages(mapped);
      setMessagesReady(true);
    }, handleSnapshotError);

    return () => unsub();
  }, [groupId]);

  useEffect(() => {
    const el = listRef.current;
    if (!el || !messagesReady) return;
    const prev = prevCount.current;
    prevCount.current = messages.length;
    requestAnimationFrame(() => {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: prev === 0 && messages.length > 0 ? "auto" : "smooth",
      });
    });
  }, [messages, messagesReady]);

  const send = useCallback(async () => {
    const text = input.trim();
    const self = auth.currentUser;
    if (!text || !groupId || !self || sending || !uid) return;
    if (!members.includes(self.uid)) return;

    if (typingFalseTimer.current) {
      clearTimeout(typingFalseTimer.current);
      typingFalseTimer.current = null;
    }
    void setTypingSelf(false);

    setSending(true);
    try {
      const profileSnap = await getDoc(doc(db, "users", self.uid));
      const profileDoc = profileSnap.exists()
        ? (profileSnap.data() as UserProfileDoc)
        : undefined;
      const senderUsername = getDisplayName(auth.currentUser, {
        username: profileUsername(profileDoc ?? {}) || undefined,
      });
      const senderAvatar = profileAvatarUrl(profileDoc);

      await addDoc(collection(db, "groupMessages"), {
        groupId,
        senderId: self.uid,
        senderUsername,
        senderAvatar,
        text,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, "groups", groupId), {
        lastMessage: text,
        lastMessageSenderUsername: senderUsername,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setInput("");
      void markGroupMemberLastSeen(uid, groupId);
    } catch (e) {
      console.error("send group message:", e);
    } finally {
      setSending(false);
    }
  }, [groupId, input, sending, uid, members, setTypingSelf]);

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
        Sign in to join group chats.
      </div>
    );
  }

  if (!groupId) {
    return <div className="p-6 text-gray-400">Invalid group.</div>;
  }

  const member = members.includes(uid);
  const headerInitial = (groupName.trim().charAt(0) || "G").toUpperCase();
  const activeTypers = Object.entries(typingMap)
    .filter(([userId, isTyping]) => Boolean(isTyping) && userId !== uid)
    .map(([userId]) => userId);
  const typingName = activeTypers[0] ? typingUsernames[activeTypers[0]] || "User" : "";

  if (!member) {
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
    <div className="flex h-[calc(100dvh-4rem-6.5rem)] max-h-[calc(100dvh-4rem-6.5rem)] flex-col text-white">
      <header className="flex shrink-0 items-center gap-3 border-b border-white/10 bg-black/40 px-3 py-3 backdrop-blur-xl">
        <button
          type="button"
          onClick={() => router.push("/groups")}
          aria-label="Back"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:bg-white/10 hover:text-white"
        >
          <ChevronLeft className="h-5 w-5" strokeWidth={2} />
        </button>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-linear-to-r from-purple-500 to-blue-500 text-xs font-bold text-white">
          {headerInitial}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{groupName}</h1>
          <p className="text-xs text-gray-400">{members.length} members</p>
        </div>
        <button
          type="button"
          onClick={() => setInviteModalOpen(true)}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-purple-400/30 bg-purple-500/15 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-purple-500/25"
        >
          <UserPlus className="h-3.5 w-3.5" strokeWidth={2} />
          Invite
        </button>
        <Link
          href={`/groups/${groupId}/members`}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/12 bg-white/6 px-3 py-1.5 text-xs font-medium text-white/85 transition hover:border-purple-400/35 hover:bg-white/10"
        >
          <Users className="h-3.5 w-3.5" strokeWidth={2} />
          Members
        </Link>
      </header>

      {uid ? (
        <GroupInviteModal
          open={inviteModalOpen}
          onClose={() => setInviteModalOpen(false)}
          groupId={groupId}
          groupName={groupName}
          memberIds={members}
          viewerUid={uid}
        />
      ) : null}

      <div
        ref={listRef}
        className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-3 overflow-y-auto px-3 py-4"
      >
        {!messagesReady ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-20 text-gray-500">
            <div className="h-8 w-8 animate-spin rounded-full border border-white/15 border-t-purple-400" />
            <span className="text-sm">Loading…</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto mt-14 flex max-w-[17rem] flex-col items-center gap-4 text-center">
            <p className="text-sm text-gray-500">Be the first to say hello.</p>
            <p className="text-xs text-gray-500/90">Invite people to start chatting.</p>
            <button
              type="button"
              onClick={() => setInviteModalOpen(true)}
              className="flex items-center gap-2 rounded-full border border-purple-400/35 bg-purple-500/15 px-4 py-2 text-xs font-semibold text-white transition hover:bg-purple-500/25"
            >
              <UserPlus className="h-3.5 w-3.5" strokeWidth={2} />
              Invite
            </button>
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === uid;
            const label = profileUsername({
              username: m.senderUsername,
            });
            const av = typeof m.senderAvatar === "string" ? m.senderAvatar.trim() : "";

            const body = (
              <>
                {!mine ? (
                  m.senderId ? (
                    <Link
                      href={`/user/${m.senderId}`}
                      className="mb-1 flex items-center gap-2 hover:opacity-90"
                    >
                      <Avatar username={label} src={av} size={26} />
                      <span className="truncate text-[11px] font-semibold text-gray-300">
                        @{label.replace(/^@/, "")}
                      </span>
                    </Link>
                  ) : (
                    <div className="mb-1 text-[11px] text-gray-400">Unknown</div>
                  )
                ) : null}
                {m.sticker ? (
                  <p className="text-center text-3xl">{m.sticker}</p>
                ) : (
                  <p className="wrap-break-word whitespace-pre-wrap text-[15px] leading-snug">
                    {m.text ?? ""}
                  </p>
                )}
                <p className="mt-1 text-right text-[10px] text-white/35">
                  {formatTime(m.createdAt)}
                </p>
              </>
            );

            return (
              <div key={m.id} className={mine ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={
                    mine
                      ? "max-w-[85%] rounded-2xl bg-linear-to-r from-purple-500 to-blue-500 px-3.5 py-2.5 text-white shadow-md"
                      : "max-w-[85%] rounded-2xl border border-white/10 bg-black/35 px-3.5 py-2.5 backdrop-blur-md"
                  }
                >
                  {body}
                </div>
              </div>
            );
          })
        )}
      </div>

      {activeTypers.length > 0 ? (
        <div className="shrink-0 px-3 pb-1 text-xs text-gray-400">
          @{typingName.replace(/^@/, "")} is typing…
        </div>
      ) : null}

      <div className="shrink-0 border-t border-white/10 bg-black/45 p-3 backdrop-blur-lg">
        <div className="mx-auto flex max-w-lg items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="Message the group…"
            className="min-w-0 flex-1 rounded-full border border-white/12 bg-black/40 px-4 py-2.5 text-sm text-white outline-none focus:border-purple-400/35"
          />
          <button
            type="button"
            disabled={sending || !input.trim()}
            onClick={() => void send()}
            className="shrink-0 rounded-full bg-linear-to-r from-purple-500 to-blue-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
