"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { ChevronLeft, MoreHorizontal } from "lucide-react";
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
} from "firebase/firestore";

import { auth, db } from "@/src/lib/firebase";
import { getDisplayName } from "@/src/lib/getDisplayName";
import { getOrCreateCommunityChat } from "@/src/lib/getOrCreateCommunityChat";
import {
  joinCommunityChat,
  leaveCommunityChat,
} from "@/src/lib/communityChatMembership";
import { COMMUNITY_CHAT_META } from "@/src/lib/communities";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type MessageRow = {
  id: string;
  text?: string;
  sticker?: string;
  senderId?: string;
  username?: string;
  createdAt?: { seconds?: number } | null;
};

const STICKERS = ["😀", "😂", "😍", "😭", "😎", "🔥", "👍", "💔", "👀", "🎉", "💬", "📚", "✍️"] as const;

function formatTime(ts?: { seconds?: number } | null): string {
  if (!ts?.seconds) return "now";
  const date = new Date(ts.seconds * 1000);
  const hh = date.getHours().toString().padStart(2, "0");
  const mm = date.getMinutes().toString().padStart(2, "0");
  return `${hh}:${mm}`;
}

export default function CommunityChatPage() {
  const params = useParams();
  const router = useRouter();
  const communityId =
    typeof params?.communityId === "string"
      ? params.communityId
      : Array.isArray(params?.communityId)
        ? params.communityId[0] ?? ""
        : "";

  const [uid, setUid] = useState<string | null>(null);
  const [communityName, setCommunityName] = useState("Community");
  const [members, setMembers] = useState<string[]>([]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [messagesReady, setMessagesReady] = useState(false);
  const [input, setInput] = useState("");
  const [showStickers, setShowStickers] = useState(false);
  const [sending, setSending] = useState(false);
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [typingMap, setTypingMap] = useState<Record<string, boolean>>({});
  const [typingUsernames, setTypingUsernames] = useState<Record<string, string>>({});
  const listRef = useRef<HTMLDivElement>(null);
  const prevMessageCount = useRef(0);
  const typingFalseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!communityId) return;

    const pretty =
      COMMUNITY_CHAT_META[communityId]?.groupName ||
      (communityId.length > 0
        ? communityId.charAt(0).toUpperCase() + communityId.slice(1)
        : "Community");

    void getOrCreateCommunityChat(communityId, pretty);

    const unsub = onSnapshot(
      doc(db, "communityChats", communityId),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as {
          name?: string;
          members?: string[];
          typing?: Record<string, boolean>;
        };
        if (data.name?.trim()) setCommunityName(data.name.trim());
        setMembers(data.members ?? []);
        setTypingMap(data.typing ?? {});
      },
      handleSnapshotError,
    );

    return () => unsub();
  }, [communityId]);

  useEffect(() => {
    if (!communityId) return;

    setMessagesReady(false);
    prevMessageCount.current = 0;

    const q = query(
      collection(db, "communityChats", communityId, "messages"),
      orderBy("createdAt", "asc"),
      limit(50),
    );

    const unsub = onSnapshot(q, (snapshot) => {
      setMessages(
        snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MessageRow, "id">),
        })),
      );
      setMessagesReady(true);
    }, handleSnapshotError);

    return () => unsub();
  }, [communityId]);

  useEffect(() => {
    const el = listRef.current;
    if (!el || !messagesReady) return;

    const prev = prevMessageCount.current;
    prevMessageCount.current = messages.length;

    const behavior =
      prev === 0 && messages.length > 0 ? "auto" : "smooth";

    requestAnimationFrame(() => {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: behavior as ScrollBehavior,
      });
    });
  }, [messages, messagesReady]);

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
  }, [typingMap, typingUsernames]);

  const setTypingSelf = useCallback(
    async (value: boolean) => {
      const self = auth.currentUser?.uid;
      if (!self || !communityId) return;
      try {
        await updateDoc(doc(db, "communityChats", communityId), {
          [`typing.${self}`]: value,
        });
      } catch (e) {
        console.error("community typing:", e);
      }
    },
    [communityId],
  );

  const handleInputChange = useCallback(
    (value: string) => {
      setInput(value);
      const self = auth.currentUser?.uid;
      if (!self || !communityId) return;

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
    [communityId, setTypingSelf],
  );

  const send = useCallback(async () => {
    const text = input.trim();
    const self = auth.currentUser;
    if (!text || !self || !communityId || sending) return;

    if (typingFalseTimer.current) {
      clearTimeout(typingFalseTimer.current);
      typingFalseTimer.current = null;
    }
    void setTypingSelf(false);

    setSending(true);
    try {
      const profile = await getDoc(doc(db, "users", self.uid));
      const username = getDisplayName(
        self,
        profile.exists() ? (profile.data() as { username?: string }) : null,
      );

      await addDoc(collection(db, "communityChats", communityId, "messages"), {
        text,
        senderId: self.uid,
        username,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, "communityChats", communityId), {
        updatedAt: serverTimestamp(),
        lastMessage: text,
      });
      setInput("");
      setShowStickers(false);
    } catch (e) {
      console.error("community send:", e);
    } finally {
      setSending(false);
    }
  }, [communityId, input, sending, setTypingSelf]);

  const sendSticker = useCallback(async (sticker: string) => {
    const self = auth.currentUser;
    if (!sticker || !self || !communityId || sending) return;

    if (typingFalseTimer.current) {
      clearTimeout(typingFalseTimer.current);
      typingFalseTimer.current = null;
    }
    void setTypingSelf(false);

    setSending(true);
    try {
      const profile = await getDoc(doc(db, "users", self.uid));
      const username = getDisplayName(
        self,
        profile.exists() ? (profile.data() as { username?: string }) : null,
      );

      await addDoc(collection(db, "communityChats", communityId, "messages"), {
        sticker,
        senderId: self.uid,
        username,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, "communityChats", communityId), {
        updatedAt: serverTimestamp(),
        lastMessage: sticker,
      });
      setShowStickers(false);
    } catch (e) {
      console.error("community sticker:", e);
    } finally {
      setSending(false);
    }
  }, [communityId, sending, setTypingSelf]);

  useEffect(() => {
    return () => {
      if (typingFalseTimer.current) clearTimeout(typingFalseTimer.current);
      void setTypingSelf(false);
    };
  }, [setTypingSelf]);

  if (!communityId) {
    return <div className="p-6 text-gray-400">Invalid community.</div>;
  }

  if (!uid) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-6 text-gray-400">
        Sign in to join community chats.
      </div>
    );
  }

  const isMember = members.includes(uid);
  const communityInitial = (communityName.trim().charAt(0) || "C").toUpperCase();
  const activeTypers = Object.entries(typingMap)
    .filter(([userId, isTyping]) => Boolean(isTyping) && userId !== uid)
    .map(([userId]) => userId);
  const typingName = activeTypers[0] ? typingUsernames[activeTypers[0]] || "User" : "";

  const handleJoin = async () => {
    if (!uid || joining) return;
    setJoining(true);
    try {
      await joinCommunityChat(communityId, uid);
    } catch (e) {
      console.error("join group:", e);
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async () => {
    if (!uid || leaving) return;
    setLeaving(true);
    try {
      await leaveCommunityChat(communityId, uid);
      router.push("/communities");
    } catch (e) {
      console.error("leave group:", e);
    } finally {
      setLeaving(false);
      setMenuOpen(false);
    }
  };

  if (!isMember) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10 text-white">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-center backdrop-blur-xl">
          <h1 className="text-lg font-semibold">{communityName}</h1>
          <p className="mt-2 text-sm text-gray-400">
            Join this group to start chatting
          </p>
          <button
            type="button"
            onClick={() => void handleJoin()}
            disabled={joining}
            className="mt-5 rounded-full bg-linear-to-r from-purple-500 to-blue-500 px-4 py-2 text-sm font-medium text-white shadow-md transition hover:opacity-90 disabled:opacity-50"
          >
            {joining ? "Joining..." : "Join group"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-4rem-6.5rem)] max-h-[calc(100dvh-4rem-6.5rem)] flex-col text-white">
      <header className="flex items-center justify-between border-b border-white/10 bg-black/40 px-4 py-3 backdrop-blur-xl">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-full bg-white/10 p-2 transition hover:bg-white/20"
            aria-label="Back"
          >
            <ChevronLeft className="h-5 w-5 text-white" strokeWidth={2.2} />
          </button>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-linear-to-r from-purple-500 to-blue-500 text-sm font-bold text-white">
            {communityInitial}
          </div>
          <div className="flex min-w-0 flex-col">
            <h1 className="truncate text-sm font-semibold text-white">{communityName}</h1>
            <span className="text-xs text-gray-400">{members.length} members</span>
          </div>
        </div>
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="rounded-full p-2 transition hover:bg-white/10"
            aria-label="Group options"
          >
            <MoreHorizontal className="h-5 w-5 text-gray-300" />
          </button>
          {menuOpen ? (
            <div className="absolute right-0 top-10 z-30 min-w-[140px] rounded-xl border border-white/10 bg-black/90 p-1.5 shadow-xl backdrop-blur-xl">
              <button
                type="button"
                onClick={() => void handleLeave()}
                disabled={leaving}
                className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-400 transition hover:bg-white/10 disabled:opacity-50"
              >
                Leave group
              </button>
            </div>
          ) : null}
        </div>
      </header>

      <div
        ref={listRef}
        className="mx-auto flex w-full max-w-lg flex-1 flex-col space-y-3 overflow-y-auto p-4"
      >
        {!messagesReady ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-gray-400">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-purple-400" />
            <p className="text-sm">Loading messages…</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="mt-20 text-center text-sm text-gray-400">
            <p className="text-lg">Start the conversation 🔥</p>
            <p className="mt-2">
              Share a thought, a story, or something you're reading
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === uid;
            const text = m.text ?? "";
            return (
              <div key={m.id} className={mine ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-2 ${
                    mine
                      ? "bg-linear-to-r from-purple-500 to-blue-500 text-white"
                      : "bg-white/10 text-white"
                  }`}
                >
                  {m.senderId ? (
                    <Link
                      href={`/user/${m.senderId}`}
                      className="mb-1 block text-xs text-gray-300 transition hover:text-white"
                      onClick={(e) => e.stopPropagation()}
                    >
                      @{(m.username ?? "User").replace(/^@/, "")}
                    </Link>
                  ) : (
                    <div className="mb-1 text-xs text-gray-300">
                      @{(m.username ?? "User").replace(/^@/, "")}
                    </div>
                  )}
                  {m.sticker ? (
                    <p className="text-center text-3xl leading-none">{m.sticker}</p>
                  ) : (
                    <p className="whitespace-pre-wrap wrap-break-word">{text}</p>
                  )}
                  <div className="mt-1 text-right text-[11px] text-gray-300/80">
                    {formatTime(m.createdAt)}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {activeTypers.length > 0 ? (
        <div className="px-4 pb-2 text-xs text-gray-400">
          @{typingName.replace(/^@/, "")} is typing...
        </div>
      ) : null}

      {showStickers ? (
        <div className="grid grid-cols-6 gap-2 border-t border-white/10 bg-black/80 p-3 backdrop-blur-xl">
          {STICKERS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => void sendSticker(emoji)}
              className="rounded-lg bg-white/5 py-2 text-2xl transition hover:bg-white/10"
              aria-label={`Send ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : null}

      <div className="shrink-0 border-t border-white/10 bg-black/40 p-3 backdrop-blur-lg">
        <div className="mx-auto flex max-w-lg items-center gap-2">
          <button
            type="button"
            onClick={() => setShowStickers((v) => !v)}
            className="rounded-full bg-white/10 p-2 text-lg transition hover:bg-white/20"
            aria-label="Toggle stickers"
          >
            😊
          </button>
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
            placeholder="Message…"
            className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-2 text-white outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-purple-500/50"
          />
          <button
            type="button"
            disabled={sending || !input.trim()}
            onClick={() => void send()}
            className="shrink-0 rounded-full bg-linear-to-r from-purple-500 to-blue-500 px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
