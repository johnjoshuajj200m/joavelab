"use client";

import { use, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Trash2 } from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import { db, auth } from "@/src/lib/firebase";
import {
  arrayRemove,
  arrayUnion,
  increment,
  doc,
  deleteDoc,
  getDocs,
  getDoc,
  onSnapshot,
  collection,
  addDoc,
  serverTimestamp,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { createLikeNotification } from "@/src/lib/createLikeNotification";
import { getDisplayName } from "@/src/lib/getDisplayName";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type PostData = {
  id: string;
  userId?: string;
  username?: string;
  title?: string;
  body?: string;
  content?: string;
  preview?: string;
  likes?: number;
  likesCount?: number;
  likedBy?: string[];
  commentCount?: number;
  commentsCount?: number;
  saveCount?: number;
  savedBy?: string[];
  saves?: number;
};

type CommentData = {
  id: string;
  userId?: string;
  username?: string;
  text?: string;
  parentId?: string | null;
  createdAt?: { seconds?: number } | null;
};

function formatCommentTime(ts?: { seconds?: number } | null) {
  if (!ts?.seconds) return "Just now";
  const now = Date.now();
  const t = ts.seconds * 1000;
  const diff = Math.floor((now - t) / 1000);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function commentInitials(label: string) {
  const u = String(label).replace(/^@/, "").trim();
  if (!u) return "?";
  const parts = u.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase().slice(0, 2);
  }
  return u.slice(0, 2).toUpperCase();
}

export default function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const id = resolvedParams.id;
  const router = useRouter();

  const [post, setPost] = useState<PostData | null>(null);
  const [comments, setComments] = useState<CommentData[]>([]);
  const [commentCount, setCommentCount] = useState(0);
  const [text, setText] = useState("");
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [authUid, setAuthUid] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) =>
      setAuthUid(u?.uid ?? null),
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!id) return;

    const unsubPost = onSnapshot(
      doc(db, "posts", id),
      (snap) => {
        setPost({ id: snap.id, ...(snap.data() as Omit<PostData, "id">) });
      },
      handleSnapshotError,
    );

    const q = query(collection(db, "comments"), where("postId", "==", id));
    const unsubComments = onSnapshot(
      q,
      (snapshot) => {
        setComments(
          snapshot.docs.map((commentDoc) => ({
            id: commentDoc.id,
            ...(commentDoc.data() as Omit<CommentData, "id">),
          })),
        );
        setCommentCount(snapshot.size);
      },
      handleSnapshotError,
    );

    return () => {
      unsubPost();
      unsubComments();
    };
  }, [id]);

  async function syncCommentCount() {
    const q = query(
      collection(db, "comments"),
      where("postId", "==", id),
    );
    const snapshot = await getDocs(q);
    setCommentCount(snapshot.size);
    await updateDoc(doc(db, "posts", id), {
      commentCount: snapshot.size,
      commentsCount: snapshot.size,
    });
  }

  async function handleComment() {
    if (!text.trim()) return;

    const user = auth.currentUser;
    if (!user) return;

    const comment = text.trim();
    const userSnap = await getDoc(doc(db, "users", user.uid));
    const profile = userSnap.exists()
      ? (userSnap.data() as { username?: string })
      : null;
    const username = getDisplayName(user, profile);

    await addDoc(collection(db, "comments"), {
      postId: id,
      text: comment,
      userId: user.uid,
      username,
      createdAt: serverTimestamp(),
      parentId: replyingTo || null,
    });
    await syncCommentCount();

    if (post?.userId && user.uid && post.userId !== user.uid) {
      await addDoc(collection(db, "notifications"), {
        fromUserId: user.uid,
        fromUsername: username,
        toUserId: post.userId,
        type: "comment",
        postId: id,
        createdAt: serverTimestamp(),
        read: false,
      });
    }

    setText("");
    setReplyingTo(null);
  }

  async function handleLike() {
    try {
      if (!post?.id || !auth.currentUser) return;

      const likerId = auth.currentUser.uid;
      const ref = doc(db, "posts", post.id);
      const hasLiked = post.likedBy?.includes(likerId) ?? false;

      if (hasLiked) {
        await updateDoc(ref, {
          likes: increment(-1),
          likesCount: increment(-1),
          likedBy: (post.likedBy || []).filter((uid) => uid !== likerId),
        });
        return;
      }

      await updateDoc(ref, {
        likes: increment(1),
        likesCount: increment(1),
        likedBy: [...(post.likedBy || []), likerId],
      });

      await createLikeNotification({
        likerUid: likerId,
        postAuthorUserId: post.userId,
        postId: post.id,
      });
    } catch (e) {
      console.error("handleLike:", e);
    }
  }

  const handleSave = async () => {
    const user = auth.currentUser;
    if (!user?.uid || !post?.id) return;

    const ref = doc(db, "posts", post.id);
    const ids = post.savedBy || [];
    const already = ids.includes(user.uid);

    try {
      if (already) {
        await updateDoc(ref, {
          savedBy: arrayRemove(user.uid),
          saveCount: increment(-1),
        });
      } else {
        await updateDoc(ref, {
          savedBy: arrayUnion(user.uid),
          saveCount: increment(1),
        });
      }
    } catch (err) {
      console.error("save/unsave post:", err);
    }
  };

  const topLevelComments = useMemo(
    () => comments.filter((c) => !c.parentId),
    [comments],
  );

  const savedByMe = !!(
    authUid &&
    post?.savedBy?.includes(authUid)
  );
  const saveTotal = post?.saveCount ?? post?.saves ?? 0;

  const handleDelete = async (commentId: string) => {
    const confirmDelete = window.confirm("Delete this comment?");
    if (!confirmDelete) return;

    try {
      await deleteDoc(doc(db, "comments", commentId));
      await syncCommentCount();
    } catch (err) {
      console.error(err);
    }
  };

  function CommentItem({
    comment,
    isReply,
  }: {
    comment: CommentData;
    isReply?: boolean;
  }) {
    const label =
      comment.username?.trim() ||
      (comment.userId ? "User" : "anonymous");
    const display = String(label).replace(/^@/, "");
    const initials = commentInitials(display);

    return (
      <div
        className={`group/row flex gap-2.5 rounded-lg px-1 py-1.5 transition-colors hover:bg-white/[0.04] ${isReply ? "py-1" : "py-1.5"}`}
      >
        <div
          className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-white/20 to-white/5 text-[10px] font-bold uppercase tracking-wide text-white/95 ring-1 ring-white/15 ${isReply ? "h-7 w-7 text-[9px]" : "h-9 w-9 text-[11px]"}`}
          aria-hidden
        >
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <p
            className={`font-semibold leading-snug text-white ${isReply ? "text-xs" : "text-sm"}`}
          >
            @{display}
          </p>
          <p
            className={`leading-relaxed text-gray-300 ${isReply ? "mt-0.5 text-xs" : "mt-1 text-sm"}`}
          >
            {comment.text}
          </p>
          <div
            className={`mt-1.5 flex w-full items-center justify-between gap-2 ${isReply ? "text-[11px]" : "text-xs"}`}
          >
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-gray-400">
              <button
                type="button"
                onClick={() => setReplyingTo(comment.id)}
                className="rounded-md px-2 py-0.5 font-semibold text-gray-400 transition hover:bg-white/10 hover:text-purple-300"
              >
                Reply
              </button>
              <span className="shrink-0 text-white/40">
                {formatCommentTime(comment.createdAt)}
              </span>
            </div>
            {comment.userId === auth.currentUser?.uid ? (
              <button
                type="button"
                onClick={() => handleDelete(comment.id)}
                className="shrink-0 rounded-md p-1 text-red-400/90 opacity-70 transition hover:bg-red-500/10 hover:opacity-100"
                aria-label="Delete comment"
              >
                <Trash2 size={isReply ? 14 : 16} strokeWidth={2} />
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  function CommentThread({
    comment,
    comments: allComments,
    depth = 0,
    isLastRoot = false,
  }: {
    comment: CommentData;
    comments: CommentData[];
    depth?: number;
    isLastRoot?: boolean;
  }) {
    const replies = allComments.filter((c) => c.parentId === comment.id);

    return (
      <div
        className={
          depth === 0 && !isLastRoot
            ? "border-b border-white/[0.06] pb-3"
            : ""
        }
      >
        <CommentItem comment={comment} isReply={depth > 0} />
        {replies.length > 0 ? (
          <div
            className="relative ml-6 mt-0.5 space-y-0.5 border-l border-white/25 pl-3"
          >
            {replies.map((r) => (
              <CommentThread
                key={r.id}
                comment={r}
                comments={allComments}
                depth={depth + 1}
              />
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6 text-white">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 shadow-[0_0_20px_rgba(139,92,246,0.15)] backdrop-blur-xl">
          {post?.userId ? (
            <button
              type="button"
              onClick={() => router.push(`/user/${post.userId}`)}
              className="mb-2 block text-left text-sm font-medium text-purple-300/90 hover:text-white"
            >
              @
              {String(
                post?.username?.trim() || "User",
              ).replace(/^@/, "")}
            </button>
          ) : null}

          <p className="text-lg font-semibold text-white">{post?.title}</p>
          <p className="mt-2 text-gray-300">
            {post?.body ?? post?.content ?? post?.preview}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-6 text-sm text-gray-400">
            <button
              type="button"
              onClick={handleLike}
              className={`transition hover:text-white ${
                authUid && post?.likedBy?.includes(authUid)
                  ? "text-pink-400"
                  : ""
              }`}
            >
              ❤️ {post?.likesCount ?? post?.likes ?? 0}
            </button>
            {authUid ? (
              <button
                type="button"
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 transition hover:text-white"
                aria-label={savedByMe ? "Unsave post" : "Save post"}
              >
                <Bookmark
                  className={`h-5 w-5 transition active:opacity-75 ${
                    savedByMe
                      ? "fill-purple-400 text-purple-300"
                      : "text-gray-400"
                  }`}
                  strokeWidth={2}
                />
                <span className="text-sm">
                  {savedByMe ? "Saved" : "Save"}
                </span>
                <span className="text-sm tabular-nums text-white/90">
                  {saveTotal}
                </span>
              </button>
            ) : null}
          </div>
        </div>

        <div className="space-y-2">
          {replyingTo ? (
            <div className="text-sm text-purple-300">Replying to comment…</div>
          ) : null}

          <div className="flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write a comment..."
              className="flex-1 rounded-xl border border-white/10 bg-black/40 px-4 py-2 text-white placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <button
              onClick={handleComment}
              className="rounded-xl bg-gradient-to-r from-purple-500 to-blue-500 px-4 py-2 font-medium text-white shadow-md transition hover:opacity-95"
            >
              Post
            </button>
          </div>
        </div>

        <div className="-mx-1 space-y-0 rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur-xl">
          {topLevelComments.map((comment, i) => (
            <CommentThread
              key={comment.id}
              comment={comment}
              comments={comments}
              depth={0}
              isLastRoot={i === topLevelComments.length - 1}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
