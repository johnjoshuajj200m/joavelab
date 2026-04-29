"use client";

import React, { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addDoc,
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
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { auth, db } from "@/src/lib/firebase";
import { toggleFollowFirestore } from "@/src/lib/toggleFollowFirestore";
import PostCard, { type PostCardInput } from "@/components/PostCard";

const tabs = [
  { id: "feed", label: "Feed" },
  { id: "qa", label: "Q&A" },
  { id: "africa", label: "Africa" },
] as const;

const initialFeedPosts: PostCardInput[] = [
  {
    id: "1",
    userId: "demo-feed-1",
    username: "river_lane",
    timeAgo: "2 hours ago",
    title: "I Came Out To My Brother",
    preview:
      "It went better than I expected. He just hugged me and said he was proud of me for being honest. Still processing, but I feel lighter...",
    likes: 128,
    comments: 34,
    saves: 19,
  },
  {
    id: "2",
    userId: "demo-feed-2",
    username: "Anonymous",
    timeAgo: "5 hours ago",
    title: "Can you find love as bisexual man?",
    preview:
      "Some days I wonder if people take bi men seriously in dating. How do you navigate that without feeling like you have to perform identity for anyone?",
    likes: 256,
    comments: 89,
    saves: 42,
  },
];

const initialQaPosts: PostCardInput[] = [
  {
    id: 3,
    userId: "demo-qa-1",
    username: "Anonymous",
    time: "3 hours ago",
    title: "How do I come out safely?",
    preview: "I live in a strict environment and I'm scared...",
  },
];

const initialAfricaPosts: PostCardInput[] = [
  {
    id: 4,
    userId: "demo-africa-1",
    username: "Kenya",
    time: "4 hours ago",
    title: "Can you find love as bisexual man?",
    preview: "I fear people will always see me as...",
  },
];

const trendingItems = [
  { title: "The Glass Closet", author: "Sue Sanders" },
  { title: "Bi: Notes for a Bisexual Revolution", author: "Shiri Eisner" },
  { title: "Queer: A Graphic History", author: "Meg-John Barker" },
] as const;

function TrendingCard({
  title,
  author,
}: {
  title: string;
  author: string;
}) {
  return (
    <div className="h-[100px] w-[140px] shrink-0 rounded-xl border border-white/[0.08] bg-white/[0.04] p-3 backdrop-blur-lg shadow-[0_12px_36px_-10px_rgba(0,0,0,0.5)] ring-1 ring-white/[0.05] transition duration-300 hover:border-purple-400/25 hover:bg-white/[0.07] hover:shadow-[0_16px_40px_-12px_rgba(139,92,246,0.25)]">
      <p className="line-clamp-2 text-sm font-semibold leading-snug tracking-tight text-white/95">{title}</p>
      <p className="mt-2 line-clamp-2 text-xs leading-relaxed tracking-wide text-white/50">{author}</p>
    </div>
  );
}

function TabList({
  activeTab,
  setActiveTab,
}: {
  activeTab: string;
  setActiveTab: (id: string) => void;
}): ReactNode {
  return (
    <div
      className="flex gap-0.5 overflow-x-auto border-b border-white/[0.08] pb-px [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="tablist"
      aria-label="Feed sections"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => setActiveTab(tab.id)}
            className={`shrink-0 cursor-pointer rounded-t-lg px-4 py-3 text-sm font-semibold tracking-wide transition-all duration-200 ${
              isActive
                ? "border-b-2 border-fuchsia-400/90 bg-white/[0.06] text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
                : "border-b-2 border-transparent text-white/45 hover:bg-white/[0.04] hover:text-white/90"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export default function Home() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("feed");
  const [feedMode, setFeedMode] = useState<"discover" | "following">(
    "discover",
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newPost, setNewPost] = useState({
    title: "",
    preview: "",
    type: "feed" as "feed" | "qa",
  });
  const [postsSnapshotList, setPostsSnapshotList] = useState<PostCardInput[]>([]);
  const [africaPosts, setAfricaPosts] = useState<PostCardInput[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{
    uid: string;
    username: string;
    followers?: string[];
    following?: string[];
  } | null>(null);
  const [usersById, setUsersById] = useState<Record<string, string>>({});
  const [unreadCount, setUnreadCount] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const provider = new GoogleAuthProvider();

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) {
      setCurrentUser(null);
      return;
    }

    const userRef = doc(db, "users", user.uid);
    const unsubscribeUser = onSnapshot(userRef, (docSnap) => {
      if (docSnap.exists()) {
        setCurrentUser(
          docSnap.data() as {
            uid: string;
            username: string;
            followers?: string[];
            following?: string[];
          },
        );
      }
    });

    void (async () => {
      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        const userData = {
          uid: user.uid,
          username: "user_" + user.uid.slice(0, 6),
          followers: [] as string[],
          following: [] as string[],
          createdAt: serverTimestamp(),
        };
        await setDoc(userRef, userData);
        setCurrentUser({
          uid: user.uid,
          username: userData.username,
          followers: [],
          following: [],
        });
        return;
      }

      setCurrentUser(
        userSnap.data() as {
          uid: string;
          username: string;
          followers?: string[];
          following?: string[];
        },
      );
    })();

    return () => unsubscribeUser();
  }, [user]);

  useEffect(() => {
    const unsubscribeUsers = onSnapshot(collection(db, "users"), (snapshot) => {
      const next: Record<string, string> = {};
      snapshot.docs.forEach((snap) => {
        const row = snap.data() as { username?: string };
        if (row.username?.trim()) {
          next[snap.id] = row.username.trim();
        }
      });
      setUsersById(next);
    });

    return () => unsubscribeUsers();
  }, []);

  useEffect(() => {
    const postsQuery = query(collection(db, "posts"), orderBy("createdAt", "desc"));

    const unsubscribe = onSnapshot(postsQuery, (snapshot) => {
      const posts: PostCardInput[] = snapshot.docs.map((d) => {
        const raw = { ...(d.data() as Record<string, unknown>) };
        delete raw.user;
        return {
          id: d.id,
          ...raw,
          userId: (raw.userId as string | undefined) || null,
        } as PostCardInput;
      });

      setPostsSnapshotList(posts);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const feedPosts = useMemo(
    () => postsSnapshotList.filter((p) => p.type === "feed"),
    [postsSnapshotList],
  );

  /** Optional filter — default shows everything (discover). */
  const visiblePosts = useMemo(() => {
    if (feedMode !== "following") return feedPosts;

    const uid = user?.uid;
    const following = currentUser?.following ?? [];

    if (!uid) return feedPosts;

    return feedPosts.filter(
      (p) =>
        !!p.userId &&
        (p.userId === uid || following.includes(p.userId)),
    );
  }, [feedPosts, feedMode, user?.uid, currentUser?.following]);

  const qaPosts = useMemo(
    () => postsSnapshotList.filter((p) => p.type === "qa"),
    [postsSnapshotList],
  );

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }

    const unreadQuery = query(
      collection(db, "notifications"),
      where("toUserId", "==", user.uid),
      where("read", "==", false),
    );

    const unsubscribeUnread = onSnapshot(unreadQuery, (snapshot) => {
      setUnreadCount(snapshot.size);
    });

    return () => unsubscribeUnread();
  }, [user]);

  const handleLogin = async () => {
    await signInWithPopup(auth, provider);
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  async function handleCreatePost() {
    try {
      if (!auth.currentUser) return;
      if (!newPost.title || !newPost.preview) return;

      const uid = auth.currentUser.uid;
      const postText = newPost.preview.trim();
      const username =
        (currentUser?.username?.trim()) ||
        `user_${uid.slice(0, 5)}`;

      const newItem = {
        userId: uid,
        username,
        title: newPost.title,
        preview: postText,
        createdAt: serverTimestamp(),
        likes: 0,
        likedBy: [],
        saves: 0,
        type: newPost.type,
      };

      await addDoc(collection(db, "posts"), newItem);

      console.log("POST CREATED:", auth.currentUser.uid);

      setIsModalOpen(false);
      setNewPost({ title: "", preview: "", type: "feed" });
    } catch (error) {
      console.error("Error saving post:", error);
    }
  }

  async function updateUsername(newUsername: string) {
    if (!auth.currentUser) return;

    const userRef = doc(db, "users", auth.currentUser.uid);

    await updateDoc(userRef, {
      username: newUsername
    });

    setCurrentUser((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        username: newUsername
      };
    });
  }

  async function toggleFollow(targetUserId: string) {
    if (!auth.currentUser) return;

    const currentUserId = auth.currentUser.uid;
    if (currentUserId === targetUserId) return;

    try {
      const nowFollowing = await toggleFollowFirestore(
        currentUserId,
        targetUserId,
      );
      setCurrentUser((prev) => {
        if (!prev) return prev;
        const next = [...(prev.following || [])];
        if (nowFollowing) {
          if (!next.includes(targetUserId)) next.push(targetUserId);
        } else {
          const i = next.indexOf(targetUserId);
          if (i !== -1) next.splice(i, 1);
        }
        return { ...prev, following: next };
      });
    } catch (e) {
      console.error("toggleFollow:", e);
    }
  }

  let postsToRender: PostCardInput[] = visiblePosts;
  if (activeTab === "qa") postsToRender = qaPosts;
  if (activeTab === "africa") postsToRender = africaPosts;
  if (!postsToRender) {
    return null;
  }
  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center bg-gradient-to-br from-[#05010a] via-[#0a0220] to-[#140033] px-6 text-sm font-medium tracking-wide text-white/50">
        Loading feed…
      </div>
    );
  }

  return (
    <>
    <div className="min-h-screen scroll-smooth bg-gradient-to-br from-[#05010a] via-[#0a0220] to-[#140033] text-white antialiased">
      <div className="mx-auto w-full max-w-lg px-4 pb-28 pt-8 sm:px-6">
        <header className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight text-white drop-shadow-[0_0_12px_rgba(168,85,247,0.45)] sm:text-[1.35rem]">
            Joave
          </h1>
          <div className="flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-2 text-sm text-white/80">
                <span className="max-w-40 truncate font-medium">
                  {currentUser?.username ?? "…"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="rounded-lg px-2 py-1 hover:text-white"
                >
                  Logout
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleLogin()}
                className="text-sm text-white/80 hover:text-white"
              >
                Login
              </button>
            )}
            <button
              type="button"
              aria-label="Open profile"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 shadow-inner backdrop-blur-sm"
            >
              <span className="h-4 w-4 rounded-full bg-white/40" aria-hidden />
            </button>
          </div>
        </header>
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              const name = prompt("Enter new username");
              if (name) void updateUsername(name);
            }}
            className="rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition hover:bg-white/[0.06] hover:text-white"
          >
            Edit Username
          </button>
          <button
            type="button"
            onClick={() => router.push("/notifications")}
            className="relative rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition hover:bg-white/[0.06] hover:text-white"
          >
            Notifications
            {unreadCount > 0 ? (
              <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-xs text-white">
                {unreadCount}
              </span>
            ) : null}
          </button>
        </div>

        <div className="mb-6">
          <TabList activeTab={activeTab} setActiveTab={setActiveTab} />
        </div>

        {activeTab === "feed" ? (
          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFeedMode("discover")}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                feedMode === "discover"
                  ? "border-fuchsia-400/80 bg-white/[0.08] text-white"
                  : "border-white/12 bg-white/[0.03] text-white/60 hover:border-white/20 hover:text-white/90"
              }`}
            >
              Discover
            </button>
            <button
              type="button"
              onClick={() => setFeedMode("following")}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                feedMode === "following"
                  ? "border-fuchsia-400/80 bg-white/[0.08] text-white"
                  : "border-white/12 bg-white/[0.03] text-white/60 hover:border-white/20 hover:text-white/90"
              }`}
            >
              Following
            </button>
          </div>
        ) : null}

        <section
          className="space-y-5 sm:space-y-6"
          aria-label={
            activeTab === "feed" && feedMode === "following"
              ? "Following feed"
              : "Your feed"
          }
        >
          {postsToRender.map((post) => (
            <React.Fragment key={post.id}>
              <PostCard
                {...post}
                userId={post.userId}
                username={
                  post.userId
                    ? usersById[post.userId] ?? post.username
                    : post.username
                }
                currentUserFollowing={currentUser?.following}
                toggleFollow={user ? toggleFollow : undefined}
              />
            </React.Fragment>
          ))}
        </section>

        <section className="mt-12" aria-label="Trending">
          <h2 className="mb-4 text-[15px] font-bold uppercase tracking-[0.14em] text-white/55">
            Trending
          </h2>
          <div
            className="flex gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="list"
          >
            {trendingItems.map((item) => (
              <div key={item.title} role="listitem">
                <TrendingCard title={item.title} author={item.author} />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>

    <button
      type="button"
      aria-label="Create new post"
      onClick={() => setIsModalOpen(true)}
      className="fixed bottom-20 left-1/2 z-40 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full border border-white/20 bg-gradient-to-r from-purple-500 to-pink-500 text-2xl font-light text-white shadow-[0_0_25px_rgba(168,85,247,0.6)] hover:scale-110 active:scale-90 hover:shadow-[0_0_40px_rgba(168,85,247,0.8)] transition-all duration-300"
    >
      +
    </button>

    {isModalOpen ? (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-[fadeIn_0.25s_ease-out]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-post-title"
      >
        <div
          className="absolute inset-0 bg-black/70"
          aria-hidden
        />
        <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-white/10 p-5 backdrop-blur-xl shadow-[0_0_40px_rgba(168,85,247,0.25)]">
          <h2
            id="new-post-title"
            className="mb-4 text-lg font-bold text-white"
          >
            New post
          </h2>
          <div className="mb-3">
            <label
              htmlFor="new-post-title-input"
              className="mb-1 block text-xs text-white/60"
            >
              Title
            </label>
            <input
              id="new-post-title-input"
              type="text"
              value={newPost.title}
              onChange={(e) =>
                setNewPost((p) => ({ ...p, title: e.target.value }))
              }
              className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-white/40 outline-none focus:outline-none focus:border-purple-400 focus:ring-1 focus:ring-purple-400"
              placeholder="Title"
            />
          </div>
          <div className="mb-3">
            <label
              htmlFor="new-post-content"
              className="mb-1 block text-xs text-white/60"
            >
              Content
            </label>
            <textarea
              id="new-post-content"
              value={newPost.preview}
              onChange={(e) =>
                setNewPost((p) => ({ ...p, preview: e.target.value }))
              }
              rows={4}
              className="w-full resize-y rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-white/40 outline-none focus:outline-none focus:border-purple-400 focus:ring-1 focus:ring-purple-400"
              placeholder="What's on your mind?"
            />
          </div>
          <div className="mb-5">
            <label
              htmlFor="new-post-type"
              className="mb-1 block text-xs text-white/60"
            >
              Type
            </label>
            <select
              id="new-post-type"
              value={newPost.type}
              onChange={(e) =>
                setNewPost((p) => ({
                  ...p,
                  type: e.target.value as "feed" | "qa",
                }))
              }
              className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-white/40 outline-none focus:outline-none focus:border-purple-400 focus:ring-1 focus:ring-purple-400"
            >
              <option value="feed">Feed</option>
              <option value="qa">Q&A</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setNewPost({ title: "", preview: "", type: "feed" });
              }}
              className="rounded-lg border border-white/20 bg-transparent px-4 py-2 text-sm font-medium text-white/80 transition hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCreatePost}
              className="rounded-lg border border-cyan-400/40 bg-cyan-500/20 px-4 py-2 text-sm font-medium text-white transition hover:bg-cyan-500/30"
            >
              Post
            </button>
          </div>
        </div>
      </div>
    ) : null}
    <style jsx global>{`
      @keyframes fadeIn {
        from {
          opacity: 0;
          transform: translateY(6px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
    `}</style>
    </>
  );
}
