"use client";

import { updateProfile } from "firebase/auth";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { doc, onSnapshot, serverTimestamp, updateDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";

import Avatar from "@/components/Avatar";
import { useAuth } from "@/context/AuthContext";
import { auth, db, storage } from "@/src/lib/firebase";
import {
  profileAvatarUrl,
  profileUsername,
  type UserProfileDoc,
} from "@/src/lib/userProfileFields";
import { handleSnapshotError } from "@/src/lib/snapshotError";

const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

function validateImageFile(file: File): string | null {
  if (!file.type.startsWith("image/")) {
    return "Please choose an image file.";
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return "Image must be 2MB or smaller.";
  }
  return null;
}

export default function EditProfilePage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const userId = useMemo(() => {
    const raw = params?.userId;
    if (typeof raw === "string" && raw.trim()) return raw.trim();
    if (Array.isArray(raw) && raw[0]) return raw[0];
    return "";
  }, [params]);

  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [remote, setRemote] = useState<UserProfileDoc | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarUploadError, setAvatarUploadError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const isOwner = Boolean(user?.uid && userId && user.uid === userId);

  const revokePreview = () => {
    const u = previewUrlRef.current;
    if (u) URL.revokeObjectURL(u);
    previewUrlRef.current = null;
    setPreviewUrl(null);
  };

  useEffect(() => {
    if (!userId) return;

    const docRef = doc(db, "users", userId);
    const unsub = onSnapshot(
      docRef,
      (snap) => {
        if (!snap.exists()) {
          setRemote(null);
          return;
        }
        const data = snap.data() as UserProfileDoc;
        setRemote(data);
        setUsername(profileUsername(data));
        setBio(typeof data.bio === "string" ? data.bio : "");
      },
      handleSnapshotError,
    );

    return () => unsub();
  }, [userId]);

  useEffect(() => {
    return () => {
      const u = previewUrlRef.current;
      if (u) URL.revokeObjectURL(u);
      previewUrlRef.current = null;
    };
  }, []);

  async function handleAvatarFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";

    if (!file || !auth.currentUser?.uid || !isOwner) return;

    setAvatarUploadError(null);
    const msg = validateImageFile(file);
    if (msg) {
      setAvatarUploadError(msg);
      return;
    }

    revokePreview();
    const objectUrl = URL.createObjectURL(file);
    previewUrlRef.current = objectUrl;
    setPreviewUrl(objectUrl);

    setUploadingAvatar(true);
    try {
      const storageRef = ref(storage, `users/${auth.currentUser.uid}/avatar.jpg`);
      await uploadBytes(storageRef, file, {
        contentType: file.type || "image/jpeg",
      });
      const downloadURL = await getDownloadURL(storageRef);

      await updateDoc(doc(db, "users", auth.currentUser.uid), {
        avatar: downloadURL,
        updatedAt: serverTimestamp(),
      });

      await updateProfile(auth.currentUser, { photoURL: downloadURL });

      revokePreview();
      router.refresh();
    } catch (err) {
      console.error("Avatar upload:", err);
      setAvatarUploadError("Upload failed. Check Storage rules and try again.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!auth.currentUser?.uid || !isOwner || saving) return;

    const trimmedUser = username.trim().replace(/^@/, "");
    if (!trimmedUser) {
      setError("Choose a username.");
      return;
    }

    const trimmedBio = bio.trim();

    setSaving(true);
    setError(null);
    try {
      await updateDoc(doc(db, "users", auth.currentUser.uid), {
        username: trimmedUser,
        bio: trimmedBio,
        updatedAt: serverTimestamp(),
      });
      await updateProfile(auth.currentUser, { displayName: trimmedUser });
      router.push(`/user/${userId}`);
      router.refresh();
    } catch (err) {
      console.error("save profile:", err);
      setError("Couldn’t save. Check your rules and connection.");
    } finally {
      setSaving(false);
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 text-center text-sm text-white/55">
        Loading…
      </div>
    );
  }

  if (!user) {
    router.replace("/login");
    return (
      <div className="p-10 text-center text-gray-400">
        Sign in required.
      </div>
    );
  }

  if (!userId) {
    return <div className="p-10 text-gray-400">Invalid profile.</div>;
  }

  if (!remote) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 text-center text-gray-400">
        Loading profile…
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 text-gray-400">
        <p>You can only edit your own profile.</p>
        <Link href={`/user/${userId}`} className="mt-6 inline-block text-purple-300 hover:text-white">
          View profile
        </Link>
      </div>
    );
  }

  const previewUser = username.trim() || profileUsername(remote);
  const displayedAvatarSrc = previewUrl ?? profileAvatarUrl(remote);

  return (
    <div className="mx-auto max-w-md px-4 pb-16 pt-8 text-white">
      <button
        type="button"
        onClick={() => router.back()}
        className="mb-6 text-sm text-white/55 transition hover:text-white"
      >
        ← Back
      </button>

      <h1 className="text-xl font-bold tracking-tight">Edit Profile</h1>
      <p className="mt-2 text-sm text-white/55">Updates apply everywhere you appear.</p>

      <form
        onSubmit={handleSave}
        className="mt-8 space-y-5 rounded-3xl border border-white/12 bg-white/6 p-6 shadow-xl backdrop-blur-xl"
      >
        <div className="flex flex-col items-center gap-4">
          <div className="relative mx-auto flex h-[112px] w-[112px] items-center justify-center">
            <Avatar
              username={previewUser}
              src={displayedAvatarSrc}
              size={112}
              className={`shadow-[0_0_24px_rgba(139,92,246,0.35)] ${uploadingAvatar ? "opacity-75" : ""}`}
            />
            {uploadingAvatar ? (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-black/45 ring-2 ring-white/15 ring-offset-2 ring-offset-transparent"
                aria-live="polite"
                aria-busy="true"
              >
                <span className="sr-only">Uploading photo…</span>
                <span className="inline-block h-11 w-11 animate-spin rounded-full border-2 border-white/15 border-t-purple-400" />
              </div>
            ) : null}
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-hidden
            tabIndex={-1}
            onChange={handleAvatarFileChange}
          />

          <button
            type="button"
            disabled={uploadingAvatar}
            onClick={() => fileRef.current?.click()}
            className="rounded-full border border-purple-400/40 bg-purple-500/18 px-6 py-2 text-sm font-semibold text-white shadow-[0_0_18px_rgba(139,92,246,0.28)] transition hover:bg-purple-500/28 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {uploadingAvatar ? "Uploading…" : "Upload photo"}
          </button>

          <p className="text-center text-[11px] text-white/40">
            JPG, PNG, WebP or GIF · max 2&nbsp;MB · saved as{" "}
            <code className="rounded bg-white/10 px-1 py-0.5 text-[10px] text-white/70">
              users/{userId}/avatar.jpg
            </code>
          </p>

          {avatarUploadError ? (
            <p
              className="w-full rounded-xl border border-red-400/30 bg-red-500/12 px-3 py-2 text-center text-sm text-red-200"
              role="alert"
            >
              {avatarUploadError}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="username-edit" className="text-xs font-medium uppercase tracking-wide text-white/50">
            Username
          </label>
          <input
            id="username-edit"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="mt-2 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-3 text-sm text-white outline-none focus:border-purple-400/40"
            required
            minLength={1}
          />
        </div>

        <div>
          <label htmlFor="bio-edit" className="text-xs font-medium uppercase tracking-wide text-white/50">
            Bio
          </label>
          <textarea
            id="bio-edit"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={5}
            maxLength={280}
            placeholder="Tell readers something about your writing..."
            className="mt-2 w-full resize-none rounded-xl border border-white/15 bg-black/35 px-3 py-3 text-sm text-white outline-none focus:border-purple-400/40"
          />
          <p className="mt-1 text-right text-[11px] text-white/35">{bio.length}/280</p>
        </div>

        {error ? (
          <p className="rounded-xl border border-red-400/30 bg-red-500/15 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={saving || uploadingAvatar}
          className="w-full rounded-xl bg-linear-to-r from-purple-500 to-blue-500 py-3 text-sm font-semibold text-white shadow-lg shadow-purple-500/25 transition hover:opacity-90 disabled:opacity-45"
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </form>
    </div>
  );
}
