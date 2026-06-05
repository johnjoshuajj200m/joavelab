"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";

import Avatar from "@/components/Avatar";
import UserListModal from "@/components/UserListModal";
import { useAuth } from "@/context/AuthContext";
import { getOrCreateDmChat } from "@/lib/getOrCreateDmChat";
import { db } from "@/src/lib/firebase";
import { followDocumentId } from "@/src/lib/followDocId";
import { toggleFollowFirestore } from "@/src/lib/toggleFollowFirestore";
import { getDisplayName } from "@/src/lib/getDisplayName";
import {
  profileAvatarUrl,
  profileUsername,
  type UserProfileDoc,
} from "@/src/lib/userProfileFields";
import { handleSnapshotError } from "@/src/lib/snapshotError";

export default function UserProfilePage() {
  const params = useParams();
  const router = useRouter();
  const { user: authUser, loading: authLoading } = useAuth();

  const userId = useMemo(() => {
    const raw = params?.userId;
    if (typeof raw === "string" && raw.trim()) return raw.trim();
    if (Array.isArray(raw) && raw[0]) return raw[0];
    return "";
  }, [params]);

  const viewerUid = authUser?.uid ?? null;

  const [userData, setUserData] = useState<UserProfileDoc | null>(null);
  const [posts, setPosts] = useState<
    { id: string; title?: string; preview?: string }[]
  >([]);
  const [loading, setLoading] = useState(true);

  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);
  const [listOpen, setListOpen] = useState<false | "followers" | "following">(false);

  useEffect(() => {
    if (!viewerUid) return;

    const userRef = doc(db, "users", viewerUid);
    void (async () => {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: viewerUid,
          email: authUser?.email ?? "",
          username:
            viewerUid === authUser?.uid
              ? getDisplayName(authUser, null).replace(/^@/, "")
              : "User",
          avatar: authUser?.photoURL ?? "",
          bio: "",
          role: "reader",
          followers: [] as string[],
          following: [] as string[],
          createdAt: serverTimestamp(),
        });
      }
    })();
  }, [viewerUid, authUser?.email, authUser?.photoURL, authUser]);

  useEffect(() => {
    if (!userId || !viewerUid || viewerUid === userId) {
      setIsFollowing(false);
      return;
    }

    const ref = doc(db, "follows", followDocumentId(viewerUid, userId));
    const unsub = onSnapshot(
      ref,
      (snap) => {
        setIsFollowing(snap.exists());
      },
      handleSnapshotError,
    );
    return () => unsub();
  }, [userId, viewerUid]);

  useEffect(() => {
    if (!userId) {
      setFollowersCount(0);
      setFollowingCount(0);
      return;
    }

    const qFollowers = query(
      collection(db, "follows"),
      where("followingId", "==", userId),
    );

    const qFollowing = query(
      collection(db, "follows"),
      where("followerId", "==", userId),
    );

    const unsubFollowers = onSnapshot(
      qFollowers,
      (s) => setFollowersCount(s.size),
      handleSnapshotError,
    );
    const unsubFollowing = onSnapshot(
      qFollowing,
      (s) => setFollowingCount(s.size),
      handleSnapshotError,
    );

    return () => {
      unsubFollowers();
      unsubFollowing();
    };
  }, [userId]);

  const isOwner = Boolean(userId && viewerUid && viewerUid === userId);
  const showFollow = Boolean(viewerUid && userId && !isOwner && authUser && userData);

  const bioText = typeof userData?.bio === "string" ? userData.bio.trim() : "";
  const handle = userData ? profileUsername(userData) : "User";
  const avatarUrl = userData ? profileAvatarUrl(userData) : "";

  const handleMessage = useCallback(async () => {
    if (!authUser || !userId || messageBusy) return;
    if (authUser.uid === userId) return;

    setMessageBusy(true);
    try {
      const chatId = await getOrCreateDmChat(authUser.uid, userId);
      router.push(`/chat/${chatId}`);
    } catch (e) {
      console.error("getOrCreateDmChat:", e);
    } finally {
      setMessageBusy(false);
    }
  }, [userId, messageBusy, router, authUser]);

  const handleFollowToggle = useCallback(async () => {
    if (!viewerUid || !userId || followBusy || viewerUid === userId) return;

    const prev = isFollowing;
    setIsFollowing(!prev);

    setFollowBusy(true);
    try {
      await toggleFollowFirestore(viewerUid, userId);
    } catch (e) {
      setIsFollowing(prev);
      console.error("toggleFollowFirestore:", e);
    } finally {
      setFollowBusy(false);
    }
  }, [viewerUid, userId, followBusy, isFollowing]);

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
        setUserData(snap.data() as UserProfileDoc);
      } else {
        setUserData(null);
      }
    })();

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

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-white/55">
        Loading profile…
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-gray-400">
        Invalid profile URL.
      </div>
    );
  }

  if (!userData) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-gray-400">
        <p>User not found.</p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-4 text-purple-300 hover:text-white"
        >
          ← Home
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 pb-20 pt-6 text-white">
      <button
        type="button"
        onClick={() => router.back()}
        className="mb-5 text-sm text-white/55 transition hover:text-white"
      >
        ← Back
      </button>

      <div className="overflow-hidden rounded-3xl border border-white/10 bg-linear-to-b from-white/[0.08] to-white/[0.03] shadow-[0_0_48px_-12px_rgba(139,92,246,0.42)] backdrop-blur-xl">
        <div className="bg-[radial-gradient(circle_at_50%_-20%,rgba(168,85,247,0.35),transparent_58%)] px-6 pb-7 pt-8">
          <div className="flex flex-col items-center text-center">
            <Avatar username={handle} src={avatarUrl} size={112} className="ring-4 ring-white/15 shadow-[0_12px_40px_rgba(139,92,246,0.35)]" />

            <h1 className="mt-5 text-2xl font-bold tracking-tight text-white">
              @{handle.replace(/^@/, "")}
            </h1>

            {bioText ? (
              <p className="mt-3 max-w-md text-[15px] leading-relaxed text-white/75">{bioText}</p>
            ) : (
              <p className="mt-3 text-sm italic text-white/38">No bio yet.</p>
            )}

            {/* Stats */}
            <div className="mt-6 grid w-full max-w-sm grid-cols-3 divide-x divide-white/10 rounded-2xl border border-white/10 bg-black/22 py-4">
              <button
                type="button"
                onClick={() => setListOpen("followers")}
                className="group flex flex-col items-center px-2 transition hover:text-purple-100"
              >
                <span className="text-lg font-bold tabular-nums text-white">{followersCount}</span>
                <span className="mt-1 text-[11px] font-medium uppercase tracking-wider text-white/45 group-hover:text-white/70">
                  Followers
                </span>
              </button>
              <button
                type="button"
                onClick={() => setListOpen("following")}
                className="group flex flex-col items-center px-2 transition hover:text-purple-100"
              >
                <span className="text-lg font-bold tabular-nums text-white">{followingCount}</span>
                <span className="mt-1 text-[11px] font-medium uppercase tracking-wider text-white/45 group-hover:text-white/70">
                  Following
                </span>
              </button>
              <div className="flex flex-col items-center px-2">
                <span className="text-lg font-bold tabular-nums text-white">{posts.length}</span>
                <span className="mt-1 text-[11px] font-medium uppercase tracking-wider text-white/45">
                  Posts
                </span>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {isOwner ? (
                <Link
                  href={`/user/${userId}/edit`}
                  className="rounded-full border border-white/18 bg-white/10 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-white/16"
                >
                  Edit Profile
                </Link>
              ) : (
                <>
                  {showFollow ? (
                    <button
                      type="button"
                      disabled={followBusy}
                      onClick={() => void handleFollowToggle()}
                      className={`min-w-[8.5rem] rounded-full px-6 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                        isFollowing
                          ? "border border-white/22 bg-transparent text-white hover:bg-white/8"
                          : "bg-linear-to-r from-purple-500 to-blue-500 text-white shadow-lg shadow-purple-500/30 hover:opacity-92"
                      }`}
                    >
                      {followBusy ? "…" : isFollowing ? "Following" : "Follow"}
                    </button>
                  ) : null}
                  {authUser && !isOwner ? (
                    <button
                      type="button"
                      disabled={messageBusy}
                      onClick={() => void handleMessage()}
                      className="rounded-full border border-purple-400/35 bg-purple-500/14 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-500/22 disabled:opacity-50"
                    >
                      {messageBusy ? "…" : "Message"}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {listOpen ? (
        <UserListModal
          open
          onClose={() => setListOpen(false)}
          profileUserId={userId}
          variant={listOpen}
          title={listOpen === "followers" ? "Followers" : "Following"}
        />
      ) : null}

      <section className="mt-10">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-white/38">
          Posts
        </h2>
        <div className="space-y-3">
          {posts.length === 0 ? (
            <p className="rounded-2xl border border-white/8 bg-white/4 px-4 py-10 text-center text-sm text-white/45">
              No posts yet
            </p>
          ) : (
            posts.map((post) => (
              <Link
                key={post.id}
                href={`/post/${post.id}`}
                className="block rounded-2xl border border-white/10 bg-white/5 p-4 transition hover:border-purple-400/28 hover:bg-white/8"
              >
                <p className="font-semibold text-white">{post.title ?? "Untitled"}</p>
                <p className="mt-1 line-clamp-2 text-sm text-white/52">{post.preview ?? ""}</p>
              </Link>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
