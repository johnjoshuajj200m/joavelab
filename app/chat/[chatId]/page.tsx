"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { ChevronLeft } from "lucide-react";
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

import Avatar from "@/components/Avatar";
import { auth, db } from "@/src/lib/firebase";
import { getDisplayName } from "@/src/lib/getDisplayName";
import { formatLastSeen } from "@/src/lib/presence";
import {
  profileAvatarUrl,
  profileUsername,
  type UserProfileDoc,
} from "@/src/lib/userProfileFields";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type MessageRow = {
  id: string;
  conversationId?: string;
  text?: string;
  sticker?: string;
  senderId?: string;
  senderUsername?: string;
  senderAvatar?: string;
  createdAt?: { seconds?: number } | null;
  seenBy?: string[];
};

const OPTIONAL_EMOJIS = ["📚", "✨", "☕", "💭"] as const;

export default function ChatPage() {
  const params = useParams();
  const router = useRouter();
  const chatId =
    typeof params?.chatId === "string"
      ? params.chatId
      : Array.isArray(params?.chatId)
        ? params.chatId[0] ?? ""
        : "";

  const [uid, setUid] = useState<string | null>(null);
  const [peerId, setPeerId] = useState<string | null>(null);
  const [peerUsername, setPeerUsername] = useState<string>("");
  const [peerAvatar, setPeerAvatar] = useState<string>("");
  const [peerPresence, setPeerPresence] = useState<{
    online: boolean;
    lastSeen: unknown;
  }>({ online: false, lastSeen: null });
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [messagesReady, setMessagesReady] = useState(false);
  const [input, setInput] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [markingSeen, setMarkingSeen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const prevMessageCount = useRef(0);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!chatId || !uid) return;
    void updateDoc(doc(db, "conversations", chatId), {
      lastMessageSeenBy: arrayUnion(uid),
    }).catch(() => {});
  }, [chatId, uid]);

  useEffect(() => {
    if (!chatId) return;
    let active = true;

    const unsub = onSnapshot(
      doc(db, "conversations", chatId),
      async (snap) => {
        if (!snap.exists()) {
          if (!active) return;
          setChatError("Conversation not found.");
          return;
        }

        const data = snap.data() as { members?: string[] };
        setChatError(null);

        const members = data.members ?? [];
        const self = auth.currentUser?.uid;
        if (!self || !members.includes(self)) {
          if (!active) return;
          setChatError("You are not a member of this chat.");
          return;
        }

        const peer = members.find((m) => m !== self) ?? null;
        if (!active) return;
        setPeerId(peer);

        if (peer) {
          const userSnap = await getDoc(doc(db, "users", peer));
          if (!active) return;
          if (userSnap.exists()) {
            const d = userSnap.data() as UserProfileDoc;
            setPeerUsername(profileUsername(d));
            setPeerAvatar(profileAvatarUrl(d));
          } else {
            setPeerUsername("User");
            setPeerAvatar("");
          }
        } else {
          setPeerUsername("Chat");
          setPeerAvatar("");
        }
      },
      handleSnapshotError,
    );

    return () => {
      active = false;
      unsub();
    };
  }, [chatId]);

  useEffect(() => {
    if (!chatId || !uid) return;
    if (!messagesReady || markingSeen) return;

    const unseen = messages
      .filter((m) => m.senderId && m.senderId !== uid)
      .filter((m) => !(m.seenBy ?? []).includes(uid))
      .slice(0, 25);

    if (unseen.length === 0) {
      void updateDoc(doc(db, "conversations", chatId), {
        lastMessageSeenBy: arrayUnion(uid),
      }).catch(() => {});
      return;
    }

    setMarkingSeen(true);

    const run = async () => {
      try {
        const batch = writeBatch(db);
        unseen.forEach((m) => {
          const ref = doc(db, "messages", m.id);
          batch.update(ref, { seenBy: arrayUnion(uid) });
        });
        batch.update(doc(db, "conversations", chatId), {
          lastMessageSeenBy: arrayUnion(uid),
        });
        await batch.commit();
      } catch (e) {
        console.error("mark seen:", e);
      } finally {
        setMarkingSeen(false);
      }
    };

    void run();
  }, [chatId, uid, messages, messagesReady, markingSeen]);

  useEffect(() => {
    if (!peerId) {
      setPeerPresence({ online: false, lastSeen: null });
      return;
    }

    const unsub = onSnapshot(doc(db, "users", peerId), (snap) => {
      if (!snap.exists()) {
        setPeerPresence({ online: false, lastSeen: null });
        return;
      }
      const p = snap.data() as {
        online?: boolean;
        lastSeen?: unknown;
      };
      setPeerPresence({
        online: p.online === true,
        lastSeen: p.lastSeen ?? null,
      });
    }, handleSnapshotError);

    return () => unsub();
  }, [peerId]);

  useEffect(() => {
    if (!chatId) return;

    setMessagesReady(false);
    prevMessageCount.current = 0;

    const q = query(
      collection(db, "messages"),
      where("conversationId", "==", chatId),
      orderBy("createdAt", "asc"),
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
  }, [chatId]);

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

  const send = useCallback(async () => {
    const text = input.trim();
    const self = auth.currentUser?.uid;
    if (!text || !chatId || !self || sending) return;

    setSending(true);
    try {
      const profileSnap = await getDoc(doc(db, "users", self));
      const profileDoc = profileSnap.exists()
        ? (profileSnap.data() as UserProfileDoc)
        : undefined;
      const senderUsername = getDisplayName(auth.currentUser, {
        username: profileUsername(profileDoc ?? {}) || undefined,
      });
      const senderAvatar = profileAvatarUrl(profileDoc);

      await addDoc(collection(db, "messages"), {
        conversationId: chatId,
        text,
        senderId: self,
        senderUsername,
        senderAvatar,
        createdAt: serverTimestamp(),
        seenBy: [self],
      });
      await updateDoc(doc(db, "conversations", chatId), {
        lastMessage: text,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastMessageSeenBy: [self],
      });
      setInput("");
      setEmojiOpen(false);
    } catch (e) {
      console.error("send message:", e);
    } finally {
      setSending(false);
    }
  }, [chatId, input, sending]);

  const appendEmoji = useCallback((emoji: string) => {
    setInput((prev) => (prev ? `${prev}${emoji}` : emoji));
    setEmojiOpen(false);
  }, []);

  if (!chatId) {
    return <div className="p-6 text-gray-400">Invalid chat.</div>;
  }

  if (!uid) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-6 text-gray-400">
        Sign in to open chats.
      </div>
    );
  }

  if (chatError) {
    return (
      <div className="p-6 text-gray-400">
        <p>{chatError}</p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-4 text-purple-300 underline hover:text-white"
        >
          Back home
        </button>
      </div>
    );
  }

  const handle = peerUsername.replace(/^@/, "").trim() || "…";
  const chatTitle = `@${handle}`;
  const statusLine = formatLastSeen(peerPresence);

  return (
    <div className="flex h-[calc(100dvh-4rem-6.5rem)] max-h-[calc(100dvh-4rem-6.5rem)] flex-col text-white">
      <header className="flex shrink-0 items-center gap-3 border-b border-white/6 bg-black/30 px-3 py-3 backdrop-blur-md">
        <button
          type="button"
          onClick={() => router.push("/messages")}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:bg-white/10 hover:text-white"
          aria-label="Back"
        >
          <ChevronLeft className="h-5 w-5" strokeWidth={2} />
        </button>

        {peerId ? (
          <Link
            href={`/user/${peerId}`}
            className="flex min-w-0 flex-1 items-center gap-3 transition hover:opacity-90"
          >
            <Avatar username={peerUsername} src={peerAvatar} size={36} />
            <div className="min-w-0 flex-1 text-left">
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-white">
                {chatTitle}
              </h1>
              <p className="truncate text-xs text-gray-400">{statusLine}</p>
            </div>
          </Link>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar username={chatTitle} src="" size={36} />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[15px] font-semibold tracking-tight">{chatTitle}</h1>
              <p className="truncate text-xs text-gray-400">{statusLine}</p>
            </div>
          </div>
        )}
      </header>

      <div
        ref={listRef}
        className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-2.5 overflow-y-auto px-4 py-5"
      >
        {!messagesReady ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-gray-500">
            <div className="h-7 w-7 animate-spin rounded-full border border-white/10 border-t-purple-400/80" />
            <p className="text-xs">Loading…</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="mt-16 px-4 text-center text-sm text-gray-500">
            <p className="font-medium text-gray-400">Quiet here</p>
            <p className="mt-2 text-xs leading-relaxed">
              Share a line about what you&apos;re reading.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === uid;
            const text = m.text ?? "";
            const label = profileUsername({
              username: m.senderUsername,
            });
            const sAvatar =
              typeof m.senderAvatar === "string" ? m.senderAvatar.trim() : "";

            const body = m.sticker ? (
              <span className="text-2xl leading-none">{m.sticker}</span>
            ) : (
              <span className="wrap-break-word whitespace-pre-wrap text-[15px] leading-snug text-white/95">
                {text}
              </span>
            );

            const metaRow =
              !mine && m.senderId ? (
                <Link
                  href={`/user/${m.senderId}`}
                  className="mb-1 flex items-center gap-2 hover:opacity-90"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Avatar username={label} src={sAvatar} size={26} />
                  <span className="truncate text-[11px] font-medium text-gray-400">
                    @{label.replace(/^@/, "")}
                  </span>
                </Link>
              ) : null;

            if (mine) {
              return (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[82%] rounded-[1.125rem] bg-linear-to-br from-purple-500/85 to-blue-600/85 px-3.5 py-2.5 shadow-sm ring-1 ring-white/10">
                    {body}
                  </div>
                </div>
              );
            }
            return (
              <div key={m.id} className="flex justify-start">
                <div className="max-w-[82%] rounded-[1.125rem] border border-white/8 bg-black/35 px-3.5 py-2.5 text-white backdrop-blur-sm">
                  {metaRow}
                  {body}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="shrink-0 border-t border-white/6 bg-black/35 px-3 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-xl items-center gap-2">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[15px] text-gray-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Emoji"
              aria-expanded={emojiOpen}
            >
              🙂
            </button>
            {emojiOpen ? (
              <div className="absolute bottom-11 left-0 z-20 flex gap-1 rounded-xl border border-white/10 bg-black/85 p-1.5 shadow-lg backdrop-blur-md">
                {OPTIONAL_EMOJIS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => appendEmoji(e)}
                    className="rounded-lg px-2 py-1 text-lg hover:bg-white/10"
                  >
                    {e}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="Message"
            className="min-w-0 flex-1 rounded-full border border-white/10 bg-black/40 px-4 py-2.5 text-[15px] text-white/95 shadow-[0_0_0_1px_rgba(139,92,246,0.12)] outline-none ring-0 transition placeholder:text-gray-500 focus:border-purple-500/35 focus:shadow-[0_0_0_2px_rgba(139,92,246,0.2)]"
          />
          <button
            type="button"
            disabled={sending || !input.trim()}
            onClick={() => void send()}
            className="shrink-0 rounded-full border border-white/15 bg-white/6 px-4 py-2 text-sm font-medium text-white/90 transition hover:bg-white/12 disabled:opacity-35"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
