"use client";

import Link from "next/link";
import { MessageCircle, Heart, Bookmark } from "lucide-react";
import { doc, increment, updateDoc } from "firebase/firestore";

import { auth, db } from "@/src/lib/firebase";
import { createLikeNotification } from "@/src/lib/createLikeNotification";

export type PostCardInput = {
  id: string | number;
  userId?: string;
  username?: string;
  timeAgo?: string;
  time?: string;
  title: string;
  preview: string;
  createdAt?: { seconds?: number } | null;
  likes?: number;
  likedBy?: string[];
  comments?: number;
  saves?: number;
  type?: string;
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

export default function PostCard(props: PostCardInput) {
  if (!props.userId) return null;

  const rawName =
    props.username ?? `user_${props.userId.slice(0, 6)}`;
  const displayHandle = `@${String(rawName).replace(/^@/, "")}`;
  const when = formatTime(props.createdAt);
  const likes = props.likes ?? 0;
  const currentUserId = auth.currentUser?.uid;
  const isFollowing =
    !!props.userId && !!props.currentUserFollowing?.includes(props.userId);
  const hasLiked = currentUserId
    ? props.likedBy?.includes(currentUserId)
    : false;
  const comments = props.comments ?? 0;
  const saves = props.saves ?? 0;

  async function handleLike(post: PostCardInput) {
    try {
      if (!auth.currentUser) {
        return;
      }

      const ref = doc(db, "posts", String(post.id));
      const likerId = auth.currentUser.uid;
      const alreadyLiked = post.likedBy?.includes(likerId) ?? false;

      if (alreadyLiked) {
        await updateDoc(ref, {
          likes: increment(-1),
          likedBy: (post.likedBy || []).filter((uid) => uid !== likerId),
        });
      } else {
        await updateDoc(ref, {
          likes: increment(1),
          likedBy: [...(post.likedBy || []), likerId],
        });

        await createLikeNotification({
          likerUid: likerId,
          postAuthorUserId: post.userId,
          postId: String(post.id),
        });
      }
    } catch (err) {
      console.error("Error toggling like:", err);
    }
  }

  return (
    <article
      className="group overflow-hidden rounded-3xl border border-white/[0.08] bg-white/[0.035] p-5 backdrop-blur-xl shadow-[0_12px_48px_-12px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.04] transition-all duration-300 ease-out animate-[fadeIn_0.4s_ease-out] hover:-translate-y-0.5 hover:border-purple-400/25 hover:bg-white/[0.05] hover:shadow-[0_20px_50px_-14px_rgba(168,85,247,0.22)] hover:ring-purple-400/15 sm:p-6"
      aria-label={`Post: ${props.title}`}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <Link
            href={`/user/${props.userId}`}
            prefetch
            className="block w-full truncate text-left text-[15px] font-semibold tracking-tight text-transparent transition duration-200 [text-shadow:0_0_24px_rgba(232,121,249,0.35)] bg-gradient-to-r from-fuchsia-300 via-white to-cyan-300/90 bg-clip-text hover:from-fuchsia-200 hover:via-white hover:to-cyan-200/95 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0220]"
          >
            <span className="cursor-pointer hover:underline">{displayHandle}</span>
          </Link>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/40">
            {when}
          </p>
        </div>
        {auth.currentUser &&
        props.userId &&
        props.userId !== auth.currentUser.uid &&
        props.toggleFollow ? (
          <button
            type="button"
            onClick={() => {
              const id = props.userId;
              const follow = props.toggleFollow;
              if (id && follow) void follow(id);
            }}
            className="shrink-0 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-xs font-semibold tracking-wide text-white/90 shadow-sm transition-all duration-200 hover:border-purple-400/35 hover:bg-purple-500/15 active:scale-[0.97] sm:text-sm"
          >
            {isFollowing ? "Following" : "Follow"}
          </button>
        ) : null}
      </div>
      <h2 className="mb-3 text-lg font-bold leading-snug tracking-tight text-white/95 transition group-hover:text-white sm:text-[1.05rem]">
        {props.title}
      </h2>
      <p className="mb-5 line-clamp-3 text-[15px] leading-[1.62] text-white/72">
        {props.preview}
      </p>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-2 border-t border-white/[0.06] pt-4 text-sm text-white/55">
        <div
          onClick={() => handleLike(props)}
          className={`flex min-h-10 cursor-pointer select-none items-center gap-2 rounded-xl px-3 py-2 tabular-nums transition duration-200 hover:bg-white/[0.06] hover:text-white active:scale-[0.98] ${
            hasLiked
              ? "text-red-400 [text-shadow:0_0_20px_rgba(248,113,113,0.35)]"
              : "text-white/55"
          }`}
        >
          <Heart
            aria-hidden
            className="shrink-0 opacity-90 transition group-hover:opacity-100"
            size={18}
            strokeWidth={hasLiked ? 2.25 : 2}
          />
          <span className="text-[13px] font-medium">{likes}</span>
        </div>
        <div className="flex min-h-10 cursor-default items-center gap-2 rounded-xl px-3 py-2 tabular-nums text-white/55 transition duration-200 hover:bg-white/[0.04] hover:text-white/90">
          <MessageCircle
            aria-hidden
            className="shrink-0 opacity-90"
            size={18}
            strokeWidth={2}
          />
          <span className="text-[13px] font-medium">{comments}</span>
        </div>
        <div className="flex min-h-10 cursor-default items-center gap-2 rounded-xl px-3 py-2 tabular-nums text-white/55 transition duration-200 hover:bg-white/[0.04] hover:text-white/90">
          <Bookmark
            aria-hidden
            className="shrink-0 opacity-90"
            size={18}
            strokeWidth={2}
          />
          <span className="text-[13px] font-medium">{saves}</span>
        </div>
      </div>
    </article>
  );
}
