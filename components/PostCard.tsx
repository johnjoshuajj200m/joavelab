"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { User } from "firebase/auth";
import { onAuthStateChanged } from "firebase/auth";
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  increment,
  onSnapshot,
  query,
  updateDoc,
  where,
} from "firebase/firestore";

import Avatar from "@/components/Avatar";
import { auth, db } from "@/src/lib/firebase";
import { handleSnapshotError } from "@/src/lib/snapshotError";

const FALLBACK_AUTHOR = "User";
import { createLikeNotification } from "@/src/lib/createLikeNotification";

const STORY_TAGS: Record<string, { emoji: string; label: string }> = {
  confession: { emoji: "💔", label: "Confession" },
  drama: { emoji: "🔥", label: "Drama" },
  lesson: { emoji: "💡", label: "Lesson" },
  story: { emoji: "📖", label: "Story" },
  love: { emoji: "❤️", label: "Love" },
};

function storyChipFromPost(props: PostCardInput) {
  const raw = props.tag?.trim().toLowerCase();
  if (raw && STORY_TAGS[raw]) {
    const e = STORY_TAGS[raw];
    return `${e.emoji} ${e.label}`;
  }
  if (props.type === "qa" || props.community === "qa") {
    return "💡 Lesson";
  }
  if (
    props.type === "community" &&
    (props.community === "stories" || props.community === "africa")
  ) {
    return "📖 Story";
  }
  return "📖 Story";
}

export type PostCardInput = {
  id: string | number;
  userId?: string;
  username?: string;
  timeAgo?: string;
  time?: string;
  title: string;
  /** Hook line (kept for legacy); prefer title as hook. */
  preview: string;
  /** Story body (preferred). */
  body?: string;
  /** Full story body when different from preview. */
  content?: string;
  /** Story mood tag id, e.g. confession, drama, lesson, story, love */
  tag?: string;
  createdAt?: { seconds?: number } | null;
  likes?: number;
  /** Preferred like count (mirrors likes when present). */
  likesCount?: number;
  likedBy?: string[];
  comments?: number;
  commentCount?: number;
  /** Preferred comment count on document. */
  commentsCount?: number;
  saveCount?: number;
  savedBy?: string[];
  saves?: number;
  type?: string;
  community?: string;
  imageUrl?: string;
  /** Author avatar URL (from user profile when available). */
  authorAvatar?: string;
  anonymous?: boolean;
  /** True when this post is in the current trending top set. */
  isTrending?: boolean;
  viewsCount?: number;
  currentUserFollowing?: string[];
  toggleFollow?: (targetUserId: string) => Promise<void>;
};

function formatTime(timestamp?: { seconds?: number } | null) {
  if (!timestamp?.seconds) return "Just now";

  const now = Date.now();
  const postTime = timestamp.seconds * 1000;
  const diff = Math.floor((now - postTime) / 1000);

  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;

  return `${Math.floor(diff / 86400)}d ago`;
}

const actionBtnClass =
  "flex touch-manipulation items-center gap-1 rounded-full px-2 py-1 transition duration-200 hover:bg-white/10 active:scale-90";

export default function PostCard(props: PostCardInput) {
  const router = useRouter();
  const post = props;
  const [commentCountLive, setCommentCountLive] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [likePulse, setLikePulse] = useState(false);
  const [storyImgBroken, setStoryImgBroken] = useState(false);

  useEffect(() => {
    setStoryImgBroken(false);
  }, [props.imageUrl]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, setUser);
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = query(
      collection(db, "comments"),
      where("postId", "==", String(post.id)),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setCommentCountLive(snapshot.size);
      },
      handleSnapshotError,
    );

    return () => unsubscribe();
  }, [post.id]);

  if (!props.userId) return null;

  const anon = props.anonymous === true;
  const rawName = anon ? "anonymous" : props.username?.trim() || FALLBACK_AUTHOR;
  const displayHandle = `@${String(rawName).replace(/^@/, "")}`;
  const when = formatTime(props.createdAt);

  const likesShown = props.likesCount ?? props.likes ?? 0;
  const commentsShown = Math.max(
    commentCountLive,
    props.commentsCount ?? props.commentCount ?? props.comments ?? 0,
  );
  const savesShown = (props.saveCount ?? props.saves) || 0;

  const saved = !!(user?.uid && (props.savedBy || []).includes(user.uid));

  let postType = props.type;
  if (!postType) {
    if (props.community === "qa") postType = "qa";
    else if (props.community && props.community !== "feed")
      postType = "community";
    else postType = "feed";
  }

  const hashtag =
    postType === "community" && props.community
      ? props.community
      : postType === "qa"
        ? "qa"
        : "feed";

  const showQaBadge = postType === "qa";
  const isStoryPost =
    postType === "community" &&
    (props.community === "stories" || props.community === "africa");

  const isFollowing =
    !!props.userId && !!props.currentUserFollowing?.includes(props.userId);
  const currentUserId = auth.currentUser?.uid;
  const hasLiked = currentUserId
    ? props.likedBy?.includes(currentUserId)
    : false;

  const rawBody = (props.body ?? props.content ?? props.preview ?? "").trim();
  const titleTrim = (props.title || "").trim();

  let hook: string;
  let storyBody: string;

  if (titleTrim) {
    hook = titleTrim;
    if (!rawBody || rawBody === hook) {
      storyBody = "";
    } else if (
      rawBody.startsWith(`${hook}\n`) ||
      rawBody.startsWith(`${hook}\r\n`)
    ) {
      storyBody = rawBody.slice(hook.length).trim();
    } else {
      storyBody = rawBody;
    }
  } else {
    const nl = rawBody.indexOf("\n");
    if (nl === -1) {
      hook = rawBody || "Untitled";
      storyBody = "";
    } else {
      hook = rawBody.slice(0, nl).trim() || "Untitled";
      storyBody = rawBody.slice(nl + 1).trim();
    }
  }

  const needsTruncation = storyBody.length > 120;

  const longText = (props.body ?? props.content ?? props.preview ?? "").trim();

  async function handleLike(postItem: PostCardInput) {
    try {
      if (!auth.currentUser) {
        return;
      }

      const ref = doc(db, "posts", String(postItem.id));
      const likerId = auth.currentUser.uid;
      const alreadyLiked = postItem.likedBy?.includes(likerId) ?? false;

      if (alreadyLiked) {
        await updateDoc(ref, {
          likes: increment(-1),
          likesCount: increment(-1),
          likedBy: (postItem.likedBy || []).filter((uid) => uid !== likerId),
        });
      } else {
        setLikePulse(true);
        setTimeout(() => setLikePulse(false), 220);
        await updateDoc(ref, {
          likes: increment(1),
          likesCount: increment(1),
          likedBy: [...(postItem.likedBy || []), likerId],
        });

        await createLikeNotification({
          likerUid: likerId,
          postAuthorUserId: postItem.userId,
          postId: String(postItem.id),
        });
      }
    } catch (err) {
      console.error("Error toggling like:", err);
    }
  }

  const handleSave = async () => {
    const uid = user?.uid;
    if (!uid) return;

    const ref = doc(db, "posts", String(post.id));
    const ids = props.savedBy || [];
    const already = ids.includes(uid);

    try {
      if (already) {
        await updateDoc(ref, {
          savedBy: arrayRemove(uid),
          saveCount: increment(-1),
        });
      } else {
        await updateDoc(ref, {
          savedBy: arrayUnion(uid),
          saveCount: increment(1),
        });
      }
    } catch (err) {
      console.error("save/unsave post:", err);
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/post/${String(post.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: props.title,
          text: longText.slice(0, 280),
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
    } catch (err) {
      console.error("share post:", err);
    }
  };

  const btnPrimary =
    "inline-flex items-center justify-center bg-gradient-to-r from-purple-500 to-blue-500 text-white rounded-full px-4 py-1.5 text-sm font-semibold shadow-lg shadow-purple-500/30 transition duration-200 hover:opacity-90";

  const chipClass =
    "inline-flex items-center rounded-full bg-white/10 px-2 py-1 text-xs text-gray-300";

  const trendingGlow = props.isTrending
    ? "shadow-[0_10px_50px_rgba(168,85,247,0.4)] ring-1 ring-purple-400/25"
    : "shadow-[0_8px_40px_rgba(168,85,247,0.25)]";

  return (
    <article
      className={`group relative cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xl transition-all duration-300 animate-[fadeIn_0.35s_ease-out] hover:scale-[1.02] ${trendingGlow}`}
      aria-label={`Post: ${props.title}`}
      onClick={() => router.push(`/post/${String(props.id)}`)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          router.push(`/post/${String(props.id)}`);
        }
      }}
      tabIndex={0}
    >
      <div className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br from-purple-500/10 to-blue-500/10" />

      <div className="relative z-10 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {props.isTrending ? (
            <span className={chipClass}>
              <span className="font-medium text-purple-200">🔥 Trending</span>
            </span>
          ) : null}
          <span className={chipClass}>{storyChipFromPost(props)}</span>
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {anon ? (
              <div className="shrink-0">
                <Avatar username="?" src={null} size={40} />
              </div>
            ) : (
              <Link
                href={`/user/${props.userId}`}
                onClick={(e) => e.stopPropagation()}
                className="shrink-0 transition hover:opacity-90"
              >
                <Avatar username={rawName} src={props.authorAvatar} size={40} />
              </Link>
            )}
            <div className="min-w-0 space-y-0.5">
              {anon ? (
                <span className="block truncate text-lg font-semibold leading-snug text-white">
                  Anonymous
                </span>
              ) : (
                <Link
                  href={`/user/${props.userId}`}
                  prefetch
                  onClick={(e) => e.stopPropagation()}
                  className="block w-full truncate text-left text-lg font-semibold leading-snug text-white transition hover:text-blue-200/90"
                >
                  <span className="hover:underline">{displayHandle}</span>
                </Link>
              )}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-xs text-gray-400">{when}</span>
                {showQaBadge ? (
                  <span className="rounded-full border border-purple-400/35 bg-purple-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-purple-200">
                    Q&amp;A
                  </span>
                ) : null}
                {isStoryPost ? (
                  <span className="rounded-full border border-fuchsia-500/25 bg-fuchsia-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-fuchsia-200/90">
                    Story
                  </span>
                ) : null}
                <span className="rounded-full bg-white/8 px-2 py-0.5 text-[10px] text-purple-200">
                  #{hashtag}
                </span>
              </div>
            </div>
          </div>
          {!anon &&
          auth.currentUser &&
          props.userId &&
          props.userId !== auth.currentUser.uid &&
          props.toggleFollow ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const id = props.userId;
                const follow = props.toggleFollow;
                if (id && follow) void follow(id);
              }}
              className={
                isFollowing
                  ? "shrink-0 rounded-full border border-white/20 bg-white/5 px-4 py-1.5 text-xs font-semibold text-white transition duration-200 hover:bg-white/10"
                  : `${btnPrimary} shrink-0 text-xs font-semibold`
              }
            >
              {isFollowing ? "Following" : "Follow"}
            </button>
          ) : null}
        </div>

        <div>
          <h2 className="text-lg font-semibold leading-snug text-white">
            {hook}
          </h2>
          {storyBody ? (
            <div className="relative mt-1">
              <p
                className={`whitespace-pre-line text-sm leading-relaxed text-gray-300 ${
                  needsTruncation ? "line-clamp-4" : ""
                }`}
              >
                {storyBody}
              </p>
              {needsTruncation ? (
                <>
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-linear-to-t from-[#090910]/95 via-[#090910]/55 to-transparent"
                    aria-hidden
                  />
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-5 backdrop-blur-[3px]"
                    aria-hidden
                  />
                </>
              ) : null}
              {needsTruncation ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    router.push(`/post/${String(props.id)}`);
                  }}
                  className="relative z-[1] mt-2 text-sm font-semibold text-purple-300 underline decoration-purple-500/40 underline-offset-4 transition hover:text-purple-200"
                >
                  See more…
                </button>
              ) : null}
            </div>
          ) : (
            <p className="mt-1 text-sm italic text-gray-500">
              Tap to open this story →
            </p>
          )}
        </div>

        {props.imageUrl && !storyImgBroken ? (
          <div className="overflow-hidden rounded-xl border border-white/10 shadow-[0_8px_32px_rgba(168,85,247,0.2)]">
            <img
              src={props.imageUrl}
              alt={props.title || "Story image"}
              className="aspect-video w-full object-cover transition duration-300 group-hover:brightness-105"
              loading="lazy"
              onError={() => setStoryImgBroken(true)}
            />
          </div>
        ) : null}

        <p className="mt-3 text-xs text-gray-400">What would you do?</p>

        <div className="flex flex-wrap items-center gap-x-7 gap-y-2 border-t border-white/10 pt-3 text-sm text-gray-300">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleLike(props);
            }}
            className={`${actionBtnClass} ${
              hasLiked ? "text-pink-400" : ""
            } ${likePulse ? "scale-110" : ""}`}
            aria-label="Like"
          >
            <span aria-hidden>❤️</span>
            <span className="tabular-nums text-gray-100">{likesShown}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              router.push(`/post/${String(props.id)}`);
            }}
            className={actionBtnClass}
            aria-label="Comments"
          >
            <span aria-hidden>💬</span>
            <span className="tabular-nums text-gray-100">{commentsShown}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleSave();
            }}
            disabled={!user?.uid}
            className={`${actionBtnClass} disabled:cursor-not-allowed disabled:opacity-35 ${
              saved ? "text-purple-300" : ""
            }`}
            aria-label={saved ? "Unsave post" : "Save post"}
          >
            <span aria-hidden className={saved ? "" : "opacity-80"}>
              🔖
            </span>
            <span className="tabular-nums text-gray-100 text-sm">{savesShown}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleShare();
            }}
            className={`${actionBtnClass} gap-0.5`}
            aria-label="Share"
          >
            <span aria-hidden>↗</span>
            <span className="font-medium text-gray-200">Share</span>
          </button>
        </div>
      </div>
    </article>
  );
}
