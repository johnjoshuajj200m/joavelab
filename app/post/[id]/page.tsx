"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { db, auth } from "@/src/lib/firebase";
import {
  increment,
  doc,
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

type PostData = {
  id: string;
  userId?: string;
  username?: string;
  title?: string;
  content?: string;
  preview?: string;
  likes?: number;
  likedBy?: string[];
};

type CommentData = {
  id: string;
  userId?: string;
  username?: string;
  text?: string;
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

export default function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const id = resolvedParams.id;
  const router = useRouter();

  const [post, setPost] = useState<PostData | null>(null);
  const [comments, setComments] = useState<CommentData[]>([]);
  const [text, setText] = useState("");
  const [authUid, setAuthUid] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) =>
      setAuthUid(u?.uid ?? null),
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!id) return;

    const unsubPost = onSnapshot(doc(db, "posts", id), (snap) => {
      setPost({ id: snap.id, ...(snap.data() as Omit<PostData, "id">) });
    });

    const q = query(
      collection(db, "comments"),
      where("postId", "==", id)
    );

    const unsubComments = onSnapshot(q, (snap) => {
      const rows = snap.docs.map((commentDoc) => ({
        id: commentDoc.id,
        ...(commentDoc.data() as Omit<CommentData, "id">),
      }));
      rows.sort(
        (a, b) =>
          (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0),
      );
      setComments(rows);
    });

    return () => {
      unsubPost();
      unsubComments();
    };
  }, [id]);

  async function handleComment() {
    if (!text.trim()) return;
    if (!auth.currentUser) return;

    const currentUserId = auth.currentUser.uid;
    const userSnap = await getDoc(doc(db, "users", currentUserId));

    let username = `user_${currentUserId.slice(0, 6)}`;
    if (userSnap.exists()) {
      const d = userSnap.data() as { username?: string };
      if (d.username?.trim()) username = d.username.trim();
    }

    await addDoc(collection(db, "comments"), {
      postId: id,
      text: text.trim(),
      userId: currentUserId,
      username,
      createdAt: serverTimestamp(),
    });

    if (post?.userId && currentUserId && post.userId !== currentUserId) {
      await addDoc(collection(db, "notifications"), {
        fromUserId: currentUserId,
        fromUsername: username,
        toUserId: post.userId,
        type: "comment",
        postId: id,
        createdAt: serverTimestamp(),
        read: false,
      });
    }

    setText("");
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
          likedBy: (post.likedBy || []).filter((uid) => uid !== likerId),
        });
        return;
      }

      await updateDoc(ref, {
        likes: increment(1),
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

  return (
    <div className="min-h-screen bg-gradient-to-b from-black via-[#0a0014] to-black text-white p-6">
      <div className="max-w-xl mx-auto space-y-6">
        <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
          {post?.userId ? (
            <button
              type="button"
              onClick={() => router.push(`/user/${post.userId}`)}
              className="mb-2 block text-left text-sm font-medium text-purple-300/90 hover:text-white"
            >
              @
              {String(
                post?.username ?? `user_${post.userId.slice(0, 6)}`,
              ).replace(/^@/, "")}
            </button>
          ) : null}

          <p className="font-semibold text-lg">{post?.title}</p>
          <p className="text-white/70 mt-2">
            {post?.content ?? post?.preview}
          </p>

          <div className="mt-4 flex items-center gap-4 text-sm text-white/60">
            <button
              type="button"
              onClick={handleLike}
              className={`transition hover:text-white ${
                authUid && post?.likedBy?.includes(authUid)
                  ? "text-fuchsia-400"
                  : ""
              }`}
            >
              ❤️ {post?.likes ?? 0}
            </button>
          </div>
        </div>

        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a comment..."
            className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 outline-none"
          />
          <button
            onClick={handleComment}
            className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20"
          >
            Post
          </button>
        </div>

        <div className="space-y-3">
          {comments.map((c) => {
            const label =
              c.username ??
              (c.userId ? `user_${c.userId.slice(0, 6)}` : "anonymous");
            return (
              <div
                key={c.id}
                className="rounded-xl border border-white/10 bg-white/5 p-4"
              >
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-purple-300/95">
                    @{String(label).replace(/^@/, "")}
                  </p>
                  <p className="shrink-0 text-[11px] text-white/45">
                    {formatCommentTime(c.createdAt)}
                  </p>
                </div>
                <p className="text-[15px] leading-relaxed text-white/85">
                  {c.text}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
