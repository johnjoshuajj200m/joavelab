"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";

import { auth, db } from "@/src/lib/firebase";
import { getOrCreateDmChat } from "@/lib/getOrCreateDmChat";
import { toggleFollowFirestore } from "@/src/lib/toggleFollowFirestore";
import { getDisplayName } from "@/src/lib/getDisplayName";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type UserRow = {
  username?: string;
  role?: "reader" | "writer";
};

export default function UserProfilePage() {
  const params = useParams();
  const router = useRouter();

  const userId = useMemo(() => {
    const raw = params?.userId;
    if (typeof raw === "string" && raw.trim()) return raw.trim();
    if (Array.isArray(raw) && raw[0]) return raw[0];
    return "";
  }, [params]);

  const [userData, setUserData] = useState<UserRow | null>(null);
  const [posts, setPosts] = useState<
    { id: string; title?: string; preview?: string }[]
  >([]);
  const [loading, setLoading] = useState(true);

  const [viewerUid, setViewerUid] = useState<string | null>(null);
  const [viewerFollowing, setViewerFollowing] = useState<string[]>([]);
  const [followBusy, setFollowBusy] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) =>
      setViewerUid(u?.uid ?? null),
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!viewerUid) {
      setViewerFollowing([]);
      return;
    }

    const userRef = doc(db, "users", viewerUid);
    const unsub = onSnapshot(
      userRef,
      (snap) => {
        const raw = snap.data()?.following as string[] | undefined;
        setViewerFollowing(raw ?? []);
      },
      handleSnapshotError,
    );

    void (async () => {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: viewerUid,
          username:
            auth.currentUser != null
              ? getDisplayName(auth.currentUser, null)
              : "User",
          role: "reader",
          followers: [] as string[],
          following: [] as string[],
          createdAt: serverTimestamp(),
        });
      }
    })();

    return () => unsub();
  }, [viewerUid]);

  const isOwner =
    !!userId && !!auth.currentUser?.uid && auth.currentUser.uid === userId;

  const showFollow = Boolean(viewerUid && userId && !isOwner && auth.currentUser);

  const isFollowing = userId ? viewerFollowing.includes(userId) : false;

  const goToEditUsername = useCallback(async () => {
    if (
      !auth.currentUser?.uid ||
      !viewerUid ||
      viewerUid !== userId ||
      editBusy
    ) {
      return;
    }

    const next = window.prompt("New username");
    const trimmed = next?.trim();
    if (!trimmed) return;

    setEditBusy(true);
    try {
      await updateDoc(doc(db, "users", viewerUid), { username: trimmed });
      setUserData((prev) =>
        prev ? { ...prev, username: trimmed } : { username: trimmed },
      );
    } catch (e) {
      console.error("updateUsername:", e);
    } finally {
      setEditBusy(false);
    }
  }, [viewerUid, userId, editBusy]);

  const handleMessage = useCallback(async () => {
    if (!auth.currentUser || !userId || messageBusy) return;
    if (auth.currentUser.uid === userId) return;

    setMessageBusy(true);
    try {
      const chatId = await getOrCreateDmChat(
        auth.currentUser.uid,
        userId,
      );
      router.push(`/chat/${chatId}`);
    } catch (e) {
      console.error("getOrCreateDmChat:", e);
    } finally {
      setMessageBusy(false);
    }
  }, [userId, messageBusy, router]);

  const handleFollowToggle = useCallback(async () => {
    if (!viewerUid || !userId || followBusy || viewerUid === userId) return;

    const rolledBackFrom = viewerFollowing.slice();
    const wasFollowing = viewerFollowing.includes(userId);

    setViewerFollowing((list) => {
      const next = [...list];
      if (wasFollowing) {
        const i = next.indexOf(userId);
        if (i !== -1) next.splice(i, 1);
      } else if (!next.includes(userId)) {
        next.push(userId);
      }
      return next;
    });

    setFollowBusy(true);
    try {
      await toggleFollowFirestore(viewerUid, userId);
    } catch (e) {
      setViewerFollowing(rolledBackFrom);
      console.error("toggleFollowFirestore:", e);
    } finally {
      setFollowBusy(false);
    }
  }, [viewerUid, userId, followBusy, viewerFollowing]);

  useEffect(() => {
    if (!userId) {
      setUserData(null);
      setPosts([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    void (async () => {
      const ref = doc(db, "users", userId);
      const snap = await getDoc(ref);

      if (cancelled) return;

      if (snap.exists()) {
        setUserData(snap.data() as UserRow);
      } else {
        console.log("User not found in Firestore");
        setUserData(null);
      }
    })();

    console.log("PROFILE QUERY:", userId);

    const q = query(
      collection(db, "posts"),
      where("userId", "==", userId),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        if (cancelled) return;
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as { title?: string; preview?: string }),
        }));
        setPosts(list);
        setLoading(false);
      },
      (err) => {
        handleSnapshotError(err);
        if (!cancelled) {
          setPosts([]);
          setLoading(false);
        }
      },
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [userId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#05010a] via-[#0a0220] to-[#140033] p-6 text-white/70">
        Loading profile…
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#05010a] via-[#0a0220] to-[#140033] p-6 text-white/70">
        Invalid profile URL.
      </div>
    );
  }

  const handle = userData?.username?.trim() || "User";

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#05010a] via-[#0a0220] to-[#140033] p-6 text-white">
      <button
        type="button"
        onClick={() => router.push("/")}
        className="mb-4 cursor-pointer text-left opacity-70 transition hover:opacity-100"
      >
        ← Back
      </button>

      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">@{handle}</h1>
        {isOwner ? (
          <button
            type="button"
            disabled={editBusy}
            onClick={() => void goToEditUsername()}
            className="shrink-0 rounded-full border border-purple-400/35 bg-purple-500/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-white/95 shadow-sm transition hover:border-purple-400/55 hover:bg-purple-500/25 disabled:opacity-50 sm:text-sm"
          >
            Edit Profile
          </button>
        ) : (
          <>
            {showFollow ? (
              <button
                type="button"
                disabled={followBusy}
                onClick={() => void handleFollowToggle()}
                className="shrink-0 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-xs font-semibold tracking-wide text-white/90 shadow-sm transition hover:border-purple-400/35 hover:bg-purple-500/15 disabled:opacity-50 sm:text-sm"
              >
                {isFollowing ? "Following" : "Follow"}
              </button>
            ) : null}
            {auth.currentUser && userId && !isOwner ? (
              <button
                type="button"
                disabled={messageBusy}
                onClick={() => void handleMessage()}
                className="shrink-0 rounded-full border border-white/20 px-4 py-1.5 text-sm text-gray-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                {messageBusy ? "…" : "Message"}
              </button>
            ) : null}
          </>
        )}
      </div>

      <p className="mb-6 opacity-70">
        {posts.length} post{posts.length === 1 ? "" : "s"}
      </p>

      <div className="space-y-4">
        {posts.length === 0 ? <p className="opacity-70">No posts yet</p> : null}

        {posts.map((post) => (
          <div
            key={post.id}
            className="rounded-xl border border-white/10 p-4"
          >
            <p className="font-semibold">{post.title ?? "Untitled"}</p>
            <p className="opacity-70">{post.preview ?? ""}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
