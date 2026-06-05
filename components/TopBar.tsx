"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, ChevronDown, LogOut, Settings, UserRound } from "lucide-react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";

import { useAuth } from "@/context/AuthContext";
import Avatar from "@/components/Avatar";
import { signOutEverywhere } from "@/lib/auth";
import { db } from "@/src/lib/firebase";
import { getDisplayName } from "@/src/lib/getDisplayName";
import { handleSnapshotError } from "@/src/lib/snapshotError";

type ProfileLike = {
  username?: string | null;
  avatar?: string | null;
};

export default function TopBar() {
  const router = useRouter();
  const { user: authUser, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<ProfileLike | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const user = authUser;

  useEffect(() => {
    function onPointerDown(ev: MouseEvent | TouchEvent) {
      const el = menuRef.current;
      if (!el || !(ev.target instanceof Node) || !el.contains(ev.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, []);

  useEffect(() => {
    if (!authUser?.uid) {
      setProfile(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, "users", authUser.uid),
      (snap) => {
        setProfile(snap.exists() ? (snap.data() as ProfileLike) : null);
      },
      handleSnapshotError,
    );
    return () => unsub();
  }, [authUser?.uid]);

  useEffect(() => {
    if (!authUser?.uid) {
      setUnreadCount(0);
      return;
    }
    const q = query(
      collection(db, "notifications"),
      where("toUserId", "==", authUser.uid),
      where("read", "==", false),
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        setUnreadCount(snapshot.size);
      },
      handleSnapshotError,
    );
    return () => unsub();
  }, [authUser?.uid]);

  const displayName = getDisplayName(authUser ?? null, profile);
  const avatarUrl = profile?.avatar?.trim() || authUser?.photoURL?.trim() || "";

  async function handleLogout() {
    try {
      await signOutEverywhere();
      setMenuOpen(false);
      router.push("/login");
      router.refresh();
    } catch (err) {
      console.error("TopBar logout:", err);
    }
  }

  return (
    <header className="fixed top-0 left-0 z-50 w-full border-b border-white/10 bg-black/50 backdrop-blur-xl">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
        <Link
          href="/"
          className="bg-linear-to-r from-purple-300 to-blue-300 bg-clip-text text-lg font-semibold tracking-wide text-transparent transition hover:from-purple-200 hover:to-blue-200"
        >
          Joave
        </Link>

        <div className="flex items-center gap-4">
          {authLoading ? (
            <span className="inline-block h-8 w-8 animate-pulse rounded-full bg-white/10" />
          ) : user ? (
            <>
              <Link
                href="/notifications"
                className="relative rounded-lg p-1 text-gray-400 transition hover:bg-white/10 hover:text-white"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 min-w-[1.125rem] rounded-full bg-linear-to-r from-purple-500 to-blue-500 px-1 text-center text-[10px] font-semibold leading-tight text-white shadow-[0_0_8px_rgba(139,92,246,0.5)]">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                ) : null}
              </Link>
              <button
                type="button"
                onClick={() => router.push("/settings")}
                className="rounded-lg p-1 text-gray-400 transition hover:bg-white/10 hover:text-white"
                aria-label="Settings"
              >
                <Settings className="h-5 w-5" />
              </button>
              <Link
                href="/library"
                className="rounded-full p-2 text-lg leading-none transition hover:bg-white/10 shadow-[0_0_14px_rgba(168,85,247,0.28)] hover:shadow-[0_0_18px_rgba(168,85,247,0.4)]"
                aria-label="Library"
                title="Library"
              >
                📚
              </Link>
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  aria-expanded={menuOpen}
                  aria-haspopup="true"
                  onClick={() => setMenuOpen((o) => !o)}
                  className="flex max-w-[10rem] items-center gap-1.5 rounded-full border border-white/15 bg-white/8 py-1 pl-1 pr-2 shadow-[0_0_14px_rgba(139,92,246,0.25)] transition hover:border-purple-400/35 hover:bg-white/12 hover:shadow-[0_0_18px_rgba(139,92,246,0.4)] sm:gap-2 sm:pr-2.5"
                >
                  <Avatar
                    username={displayName}
                    src={avatarUrl}
                    size={32}
                    className="shrink-0"
                  />
                  <span className="hidden min-w-0 truncate text-xs font-medium text-white/90 sm:inline sm:max-w-[6.5rem]">
                    {displayName}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-white/50 transition ${menuOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {menuOpen ? (
                  <div
                    className="absolute right-0 z-60 mt-2 w-52 overflow-hidden rounded-2xl border border-white/15 bg-[#14141f]/95 py-2 shadow-[0_0_32px_-4px_rgba(139,92,246,0.45)] backdrop-blur-xl"
                    role="menu"
                  >
                    <div className="border-b border-white/10 px-3 py-2">
                      <p className="truncate text-sm font-semibold text-white">{displayName}</p>
                      {user.email ? (
                        <p className="truncate text-xs text-white/45">{user.email}</p>
                      ) : null}
                    </div>
                    <Link
                      href={`/user/${user.uid}`}
                      role="menuitem"
                      className="flex items-center gap-2 px-3 py-2.5 text-sm text-white/85 transition hover:bg-white/8"
                      onClick={() => setMenuOpen(false)}
                    >
                      <UserRound className="h-4 w-4 text-purple-300" />
                      Profile
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-red-200/95 transition hover:bg-red-500/15"
                      onClick={() => void handleLogout()}
                    >
                      <LogOut className="h-4 w-4" />
                      Log out
                    </button>
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-sm font-semibold text-white shadow-[0_0_20px_-4px_rgba(139,92,246,0.35)] transition hover:border-purple-400/40 hover:bg-white/12"
            >
              Log in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
