"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
  setDoc,
  where,
  type QuerySnapshot,
} from "firebase/firestore";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth, db } from "@/src/lib/firebase";
import PostCard, { type PostCardInput } from "@/components/PostCard";
import { toggleFollowFirestore } from "@/src/lib/toggleFollowFirestore";
import { getDisplayName } from "@/src/lib/getDisplayName";
import { COMPOSE_EVENT, COMPOSE_KEY } from "@/components/BottomNav";
import { COMMUNITY_REGIONS } from "@/src/lib/communities";
import { handleSnapshotError } from "@/src/lib/snapshotError";
import {
  rankPostsByEngagement,
  splitFeaturedAndRest,
} from "@/src/lib/feedRanking";

const INITIAL_POST_LIMIT = 50;
const LOAD_MORE_CHUNK = 50;
const RANKED_FEED_MAX = 200;

/** Primary liquid CTA — gradient + purple glow (feed). */
const btnPrimaryLiquid =
  "inline-flex items-center justify-center bg-gradient-to-r from-purple-500 to-blue-500 text-white rounded-full px-4 py-1.5 text-sm font-semibold shadow-lg shadow-purple-500/30 transition duration-200 hover:opacity-90 active:scale-[0.98]";

const NEW_POST_TAGS = [
  { value: "story", label: "📖 Story" },
  { value: "confession", label: "💔 Confession" },
  { value: "drama", label: "🔥 Drama" },
  { value: "lesson", label: "💡 Lesson" },
  { value: "love", label: "❤️ Love" },
] as const;

const FEED_CATEGORIES = [
  { id: "all", label: "All" },
  { id: "stories", label: "Stories" },
  { id: "africa", label: "Africa" },
  { id: "romance", label: "Romance" },
  { id: "growth", label: "Growth" },
  { id: "anonymous", label: "Anonymous" },
] as const;

type FeedCategoryId = (typeof FEED_CATEGORIES)[number]["id"];
type UserRole = "reader" | "writer";

function mapSnapToPosts(snapshot: QuerySnapshot): PostCardInput[] {
  return snapshot.docs.map((d) => {
    const raw = { ...(d.data() as Record<string, unknown>) };
    delete raw.user;
    const commentCount =
      typeof raw.commentCount === "number"
        ? raw.commentCount
        : typeof raw.comments === "number"
          ? raw.comments
          : 0;
    const commentsCount =
      typeof raw.commentsCount === "number"
        ? raw.commentsCount
        : commentCount;
    const likesCount =
      typeof raw.likesCount === "number"
        ? raw.likesCount
        : typeof raw.likes === "number"
          ? raw.likes
          : 0;
    const viewsCount =
      typeof raw.viewsCount === "number" ? raw.viewsCount : 0;
    return {
      id: d.id,
      ...raw,
      commentCount,
      commentsCount,
      likesCount,
      viewsCount,
      userId: (raw.userId as string | undefined) || null,
    } as PostCardInput;
  });
}

function FeedSkeleton() {
  return (
    <section className="mt-6 space-y-5 sm:space-y-6" aria-busy aria-label="Loading feed">
      {[1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="rounded-2xl border border-white/10 bg-white/5 p-4 shadow-[0_8px_40px_rgba(168,85,247,0.2)] backdrop-blur-xl"
        >
          <div className="flex items-start gap-3">
            <div className="skeleton-bar h-10 w-10 shrink-0 rounded-full bg-white/10" />
            <div className="min-w-0 flex-1 space-y-3">
              <div className="skeleton-bar h-3 max-w-[40%] rounded-full bg-white/10" />
              <div className="skeleton-bar h-5 max-w-[85%] rounded-lg bg-white/10" />
              <div className="skeleton-bar h-3 rounded-lg bg-white/10" />
              <div className="skeleton-bar h-3 max-w-[70%] rounded-lg bg-white/10" />
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}

export default function Home() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"feed" | "qa" | "community">(
    "feed",
  );
  const [activeCommunity, setActiveCommunity] = useState("stories");
  const [showCommunityMenu, setShowCommunityMenu] = useState(false);
  const [feedMode, setFeedMode] = useState<"discover" | "following">(
    "discover",
  );
  const [feedCategory, setFeedCategory] = useState<FeedCategoryId>("all");
  const [postFetchLimit, setPostFetchLimit] = useState(INITIAL_POST_LIMIT);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newPost, setNewPost] = useState({
    title: "",
    preview: "",
    tag: "story",
  });
  const [community, setCommunity] = useState("stories");
  const [postsSnapshotList, setPostsSnapshotList] = useState<PostCardInput[]>(
    [],
  );
  const [loading, setLoading] = useState(true);

  const [currentUser, setCurrentUser] = useState<{
    uid: string;
    username: string;
    role: UserRole;
    followers?: string[];
    following?: string[];
  } | null>(null);
  const [usersById, setUsersById] = useState<Record<string, string>>({});
  const [avatarsById, setAvatarsById] = useState<Record<string, string>>({});
  const [user, setUser] = useState<User | null>(null);

  const activeTabRef = useRef(activeTab);
  const activeCommunityRef = useRef(activeCommunity);
  const feedModeRef = useRef(feedMode);
  const feedCategoryRef = useRef(feedCategory);
  activeTabRef.current = activeTab;
  activeCommunityRef.current = activeCommunity;
  feedModeRef.current = feedMode;
  feedCategoryRef.current = feedCategory;

  function openCompose() {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent(COMPOSE_EVENT));
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const open = () => {
      if (activeTabRef.current === "community") {
        setCommunity(activeCommunityRef.current);
      }
      setIsModalOpen(true);
    };
    window.addEventListener(COMPOSE_EVENT, open);
    return () => window.removeEventListener(COMPOSE_EVENT, open);
  }, []);

  useEffect(() => {
    try {
      if (
        typeof sessionStorage !== "undefined" &&
        sessionStorage.getItem(COMPOSE_KEY) === "1"
      ) {
        sessionStorage.removeItem(COMPOSE_KEY);
        setIsModalOpen(true);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setCurrentUser(null);
      return;
    }
    let active = true;

    const userRef = doc(db, "users", user.uid);
    const unsubscribeUser = onSnapshot(
      userRef,
      (docSnap) => {
        if (!active) return;
        if (docSnap.exists()) {
          setCurrentUser(
            docSnap.data() as {
              uid: string;
              username: string;
              role: UserRole;
              followers?: string[];
              following?: string[];
            },
          );
        }
      },
      handleSnapshotError,
    );

    void (async () => {
      const userSnap = await getDoc(userRef);
      if (!active) return;

      if (!userSnap.exists()) {
        const userData = {
          uid: user.uid,
          username: getDisplayName(user, null),
          role: "reader" as UserRole,
          followers: [] as string[],
          following: [] as string[],
          createdAt: serverTimestamp(),
        };
        await setDoc(userRef, userData);
        if (!active) return;
        setCurrentUser({
          uid: user.uid,
          username: userData.username,
          role: "reader",
          followers: [],
          following: [],
        });
        return;
      }

      const userRow = userSnap.data() as {
        uid: string;
        username: string;
        role?: UserRole;
        followers?: string[];
        following?: string[];
      };
      setCurrentUser({
        ...userRow,
        role: userRow.role === "writer" ? "writer" : "reader",
      });
    })();

    return () => {
      active = false;
      unsubscribeUser();
    };
  }, [user]);

  useEffect(() => {
    const unsubscribeUsers = onSnapshot(
      collection(db, "users"),
      (snapshot) => {
        const next: Record<string, string> = {};
        const nextAvatars: Record<string, string> = {};
        snapshot.docs.forEach((snap) => {
          const row = snap.data() as { username?: string; avatar?: string };
          if (row.username?.trim()) {
            next[snap.id] = row.username.trim();
          }
          const av =
            typeof row.avatar === "string" && row.avatar.trim().length > 0
              ? row.avatar.trim()
              : "";
          if (av) nextAvatars[snap.id] = av;
        });
        setUsersById(next);
        setAvatarsById(nextAvatars);
      },
      handleSnapshotError,
    );

    return () => unsubscribeUsers();
  }, []);

  useEffect(() => {
    setLoading(true);

    const fetchLimit = Math.min(postFetchLimit, RANKED_FEED_MAX);

    let postsQuery;

    if (activeTab === "feed") {
      const discoverGlobalRanked =
        feedMode === "discover" &&
        (feedCategory === "all" || feedCategory === "anonymous");

      if (discoverGlobalRanked) {
        postsQuery = query(
          collection(db, "posts"),
          orderBy("createdAt", "desc"),
          limit(fetchLimit),
        );
      } else if (
        feedMode === "following" &&
        (feedCategory === "all" || feedCategory === "anonymous")
      ) {
        postsQuery = query(
          collection(db, "posts"),
          where("type", "in", ["feed", "community"]),
          orderBy("createdAt", "desc"),
          limit(fetchLimit),
        );
      } else {
        const catCommunity: Partial<Record<FeedCategoryId, string>> = {
          stories: "stories",
          africa: "africa",
          romance: "lifestyle",
          growth: "education",
        };
        const region = catCommunity[feedCategory];
        postsQuery =
          region != null
            ? query(
                collection(db, "posts"),
                where("type", "==", "community"),
                where("community", "==", region),
                orderBy("createdAt", "desc"),
                limit(fetchLimit),
              )
            : query(
                collection(db, "posts"),
                where("type", "in", ["feed", "community"]),
                orderBy("createdAt", "desc"),
                limit(fetchLimit),
              );
      }
    } else if (activeTab === "qa") {
      postsQuery = query(
        collection(db, "posts"),
        where("type", "==", "qa"),
        orderBy("createdAt", "desc"),
        limit(fetchLimit),
      );
    } else {
      postsQuery = query(
        collection(db, "posts"),
        where("type", "==", "community"),
        where("community", "==", activeCommunity),
        orderBy("createdAt", "desc"),
        limit(fetchLimit),
      );
    }

    const unsubscribe = onSnapshot(
      postsQuery,
      (snapshot) => {
        let posts = mapSnapToPosts(snapshot);
        const globalDiscover =
          activeTabRef.current === "feed" &&
          feedModeRef.current === "discover" &&
          (feedCategoryRef.current === "all" ||
            feedCategoryRef.current === "anonymous");
        if (globalDiscover) {
          posts = posts.filter(
            (p) => p.type === "feed" || p.type === "community",
          );
        }
        setPostsSnapshotList(posts);
        setLoading(false);
      },
      handleSnapshotError,
    );

    return () => unsubscribe();
  }, [
    activeTab,
    activeCommunity,
    feedCategory,
    feedMode,
    postFetchLimit,
  ]);

  /** Scope + rank: engagement score, decay, boosts, noise; split feed tab into featured + rest. */
  const { rankedFeatured, rankedMain, trendingPostIds } = useMemo(() => {
      let list = [...postsSnapshotList];

      if (activeTab === "feed") {
        if (feedCategory === "anonymous") {
          list = list.filter((p) => p.anonymous === true);
        }
        if (feedMode === "following") {
          const uid = user?.uid;
          const following = currentUser?.following ?? [];
          if (!uid) {
            list = [];
          } else {
            list = list.filter(
              (p) =>
                !!p.userId &&
                (p.userId === uid || following.includes(p.userId)),
            );
          }
        }
      }

      const ranked = rankPostsByEngagement(list);

      if (activeTab === "feed") {
        const { featured, rest } = splitFeaturedAndRest(ranked, 3);
        return {
          rankedFeatured: featured,
          rankedMain: rest,
          trendingPostIds: new Set(featured.map((p) => String(p.id))),
        };
      }

      return {
        rankedFeatured: [],
        rankedMain: ranked,
        trendingPostIds: new Set<string>(),
      };
    }, [
      activeTab,
      postsSnapshotList,
      feedCategory,
      feedMode,
      user?.uid,
      currentUser?.following,
    ]);

  async function handleCreatePost() {
    try {
      if (!auth.currentUser) return;

      const titleOk = newPost.title.trim().length > 0;
      const postText = newPost.preview.trim();
      if (!titleOk) return;
      if (activeTab !== "qa" && !postText) return;

      const uid = auth.currentUser.uid;
      const username =
        currentUser?.username?.trim() ||
        getDisplayName(auth.currentUser, currentUser ?? null);

      const typeValue =
        activeTab === "community" ? "community" : activeTab;

      const storyTag =
        activeTab === "qa" ? "lesson" : newPost.tag.trim() || "story";

      const newItem: Record<string, unknown> = {
        title: newPost.title.trim(),
        body: postText,
        preview: postText,
        content: postText,
        tag: storyTag,
        userId: uid,
        username,
        createdAt: serverTimestamp(),
        likes: 0,
        likesCount: 0,
        likedBy: [],
        commentCount: 0,
        commentsCount: 0,
        saveCount: 0,
        savedBy: [],
        type: typeValue,
      };

      if (activeTab === "community") {
        newItem.community = community;
      }

      await addDoc(collection(db, "posts"), newItem);

      console.log("POST CREATED:", auth.currentUser.uid);

      setIsModalOpen(false);
      setNewPost({ title: "", preview: "", tag: "story" });
      setCommunity(activeCommunity);
    } catch (error) {
      console.error("Error saving post:", error);
    }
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

  const postsMainList = rankedMain;

  const canLoadMore =
    !loading &&
    postsSnapshotList.length >= postFetchLimit &&
    postFetchLimit < RANKED_FEED_MAX;

  return (
    <>
      <div className="scroll-smooth antialiased">
        <div className="mx-auto w-full max-w-xl px-4 pb-24 pt-6 sm:px-6">
          <div className="relative mb-2 flex justify-center">
            <div className="mt-6 flex justify-center gap-8 text-sm font-medium">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("feed");
                  setShowCommunityMenu(false);
                  setPostFetchLimit(INITIAL_POST_LIMIT);
                }}
                className={`relative pb-2 transition duration-200 ${
                  activeTab === "feed"
                    ? "text-white"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                Feed
                {activeTab === "feed" ? (
                  <span className="absolute bottom-0 left-0 h-[2px] w-full rounded-full bg-gradient-to-r from-purple-500 to-blue-500" />
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("qa");
                  setShowCommunityMenu(false);
                  setPostFetchLimit(INITIAL_POST_LIMIT);
                }}
                className={`relative pb-2 transition duration-200 ${
                  activeTab === "qa"
                    ? "text-white"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                Q&A
                {activeTab === "qa" ? (
                  <span className="absolute bottom-0 left-0 h-[2px] w-full rounded-full bg-gradient-to-r from-purple-500 to-blue-500" />
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("community");
                  setShowCommunityMenu((v) => !v);
                  setPostFetchLimit(INITIAL_POST_LIMIT);
                }}
                className={`relative pb-2 transition duration-200 ${
                  activeTab === "community"
                    ? "text-white"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                Communities
                {activeTab === "community" ? (
                  <span className="absolute bottom-0 left-0 h-[2px] w-full rounded-full bg-gradient-to-r from-purple-500 to-blue-500" />
                ) : null}
              </button>
            </div>
            {showCommunityMenu ? (
              <div className="absolute left-1/2 top-full z-50 mt-3 w-52 -translate-x-1/2 rounded-xl border border-white/10 bg-black/90 p-3 shadow-xl backdrop-blur-xl">
                {COMMUNITY_REGIONS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveCommunity(c.id);
                      setShowCommunityMenu(false);
                      setPostFetchLimit(INITIAL_POST_LIMIT);
                    }}
                    className="block w-full rounded-lg px-3 py-2 text-left text-gray-300 transition duration-200 hover:bg-purple-500/20 hover:text-white"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {activeTab === "community" ? (
            <div className="mb-3 mt-2 flex items-center justify-between">
              <h2 className="text-sm font-medium text-purple-300">
                #{activeCommunity}
              </h2>
              <button
                type="button"
                onClick={() =>
                  router.push(`/community/${activeCommunity}/chat`)
                }
                className={`${btnPrimaryLiquid} text-xs font-semibold`}
              >
                Join chat
              </button>
            </div>
          ) : null}

          {activeTab === "feed" ? (
            <div className="mx-auto mt-4 flex w-fit gap-2 rounded-full border border-white/10 bg-white/5 p-1 backdrop-blur-xl">
              <button
                type="button"
                onClick={() => setFeedMode("discover")}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition duration-200 ${
                  feedMode === "discover"
                    ? "bg-gradient-to-r from-purple-500 to-blue-500 text-white shadow-lg shadow-purple-500/30 hover:opacity-90"
                    : "bg-white/5 text-gray-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                Discover
              </button>
              <button
                type="button"
                onClick={() => setFeedMode("following")}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition duration-200 ${
                  feedMode === "following"
                    ? "bg-gradient-to-r from-purple-500 to-blue-500 text-white shadow-lg shadow-purple-500/30 hover:opacity-90"
                    : "bg-white/5 text-gray-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                Following
              </button>
            </div>
          ) : null}

          {activeTab === "feed" ? (
            <div className="mt-4 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {FEED_CATEGORIES.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setFeedCategory(id);
                    setPostFetchLimit(INITIAL_POST_LIMIT);
                  }}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-wide transition duration-200 ${
                    feedCategory === id
                      ? "bg-gradient-to-r from-purple-500 to-blue-500 text-white shadow-lg shadow-purple-500/30 hover:opacity-90"
                      : "bg-white/5 text-gray-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          {loading ? (
            <FeedSkeleton />
          ) : (
            <>
              {activeTab === "feed" && rankedFeatured.length > 0 ? (
                <section
                  className="mt-8 space-y-5 sm:space-y-6"
                  aria-label="Trending — top picks for you"
                >
                  <h2 className="text-[13px] font-bold uppercase tracking-[0.14em] text-purple-300/95">
                    👉 Trending now
                  </h2>
                  {rankedFeatured.map((postItem) => (
                    <React.Fragment key={`feat-${postItem.id}`}>
                      <PostCard
                        {...postItem}
                        userId={postItem.userId}
                        username={
                          postItem.userId
                            ? (usersById[postItem.userId] ??
                              postItem.username)
                            : postItem.username
                        }
                        authorAvatar={
                          postItem.userId
                            ? avatarsById[postItem.userId]
                            : undefined
                        }
                        isTrending={trendingPostIds.has(String(postItem.id))}
                        currentUserFollowing={currentUser?.following}
                        toggleFollow={user ? toggleFollow : undefined}
                      />
                    </React.Fragment>
                  ))}
                </section>
              ) : null}

              <section
                className={
                  rankedFeatured.length > 0 ? "mt-10 space-y-5 sm:space-y-6" : "mt-6 space-y-5 sm:space-y-6"
                }
                aria-label={
                  activeTab === "feed" && feedMode === "following"
                    ? "Following feed"
                    : "Your feed"
                }
              >
                {postsMainList.length === 0 && rankedFeatured.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-8 text-center shadow-[0_0_30px_rgba(168,85,247,0.18)] backdrop-blur-xl">
                    <p className="text-lg font-semibold tracking-tight text-white">
                      Start your first story ✍️
                    </p>
                    <p className="mx-auto mt-2 max-w-xs text-sm text-gray-400">
                      Drop a narrative, verse, or memory — readers are waiting.
                    </p>
                    <button
                      type="button"
                      onClick={openCompose}
                      className={`${btnPrimaryLiquid} mt-6 px-8 py-3 text-base`}
                    >
                      Create post
                    </button>
                  </div>
                ) : (
                  postsMainList.map((postItem) => (
                    <React.Fragment key={postItem.id}>
                      <PostCard
                        {...postItem}
                        userId={postItem.userId}
                        username={
                          postItem.userId
                            ? (usersById[postItem.userId] ??
                              postItem.username)
                            : postItem.username
                        }
                        authorAvatar={
                          postItem.userId
                            ? avatarsById[postItem.userId]
                            : undefined
                        }
                        isTrending={trendingPostIds.has(String(postItem.id))}
                        currentUserFollowing={currentUser?.following}
                        toggleFollow={user ? toggleFollow : undefined}
                      />
                    </React.Fragment>
                  ))
                )}
              </section>

              {canLoadMore ? (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    onClick={() =>
                      setPostFetchLimit((n) => n + LOAD_MORE_CHUNK)
                    }
                    className={`${btnPrimaryLiquid} px-8 py-3`}
                  >
                    Load more
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {isModalOpen ? (
        <div
          className="fixed inset-0 z-[100] flex animate-[fadeIn_0.25s_ease-out] items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-post-title"
        >
          <div className="absolute inset-0 bg-black/70" aria-hidden />
          <div className="relative z-[101] w-full max-w-md rounded-2xl border border-white/10 bg-white/5 p-6 shadow-[0_0_40px_rgba(168,85,247,0.12)] backdrop-blur-xl">
            <h2
              id="new-post-title"
              className="mb-4 text-lg font-semibold text-white"
            >
              New post
            </h2>
            <div className="mb-3">
              <label
                htmlFor="new-post-title-input"
                className="mb-1 block text-xs text-gray-400"
              >
                Hook — one line that stops the scroll
              </label>
              <input
                id="new-post-title-input"
                type="text"
                value={newPost.title}
                onChange={(e) =>
                  setNewPost((p) => ({ ...p, title: e.target.value }))
                }
                className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-white placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder='e.g. "I told my brother the truth… and everything changed."'
              />
            </div>
            <div className="mb-3">
              <label
                htmlFor="new-post-content"
                className="mb-1 block text-xs text-gray-400"
              >
                Story body
              </label>
              <textarea
                id="new-post-content"
                value={newPost.preview}
                onChange={(e) =>
                  setNewPost((p) => ({ ...p, preview: e.target.value }))
                }
                rows={4}
                className="w-full resize-y rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-white placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder={
                  activeTab === "qa"
                    ? "Ask your question..."
                    : activeTab === "community" && community === "stories"
                      ? "Short beats, line breaks, tension…"
                      : "What's on your mind?"
                }
              />
            </div>
            {activeTab !== "qa" ? (
              <div className="mb-3">
                <label
                  htmlFor="new-post-tag"
                  className="mb-1 block text-xs text-gray-400"
                >
                  Story tag
                </label>
                <select
                  id="new-post-tag"
                  value={newPost.tag}
                  onChange={(e) =>
                    setNewPost((p) => ({ ...p, tag: e.target.value }))
                  }
                  className="w-full rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {NEW_POST_TAGS.map((t) => (
                    <option key={t.value} value={t.value} className="bg-black">
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            {activeTab === "community" ? (
              <div className="mb-5">
                <label
                  htmlFor="new-post-community"
                  className="mb-1 block text-xs text-gray-400"
                >
                  Community
                </label>
                <select
                  id="new-post-community"
                  value={community}
                  onChange={(e) => setCommunity(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {COMMUNITY_REGIONS.map((c) => (
                    <option
                      key={c.id}
                      value={c.id}
                      className="bg-black text-white"
                    >
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false);
                  setNewPost({ title: "", preview: "", tag: "story" });
                  setCommunity(activeCommunity);
                }}
                className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-gray-300 backdrop-blur-md transition duration-200 hover:border-white/25 hover:bg-white/10 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreatePost}
                className={btnPrimaryLiquid}
              >
                Post
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
