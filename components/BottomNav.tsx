"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, Home, MessageCircle, Plus, Users } from "lucide-react";

const COMPOSE_KEY = "joaveOpenCompose";
const COMPOSE_EVENT = "joave-open-compose";

export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();

  const iconBase = "text-gray-400 transition hover:text-white";
  const iconActive = "text-white";

  const homeActive = pathname === "/";
  const booksActive = pathname === "/books";
  const groupsActive = pathname === "/communities";
  const chatActive =
    pathname === "/messages" || pathname.startsWith("/chat/");
  const createActive = pathname === "/create";

  function handleCreate() {
    router.push("/create");
  }

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 flex items-center justify-around overflow-visible border-t border-white/10 bg-black/40 py-3 backdrop-blur-xl"
      aria-label="Main navigation"
    >
      <Link
        href="/"
        className="flex min-w-[3.5rem] flex-col items-center gap-1 pt-1 text-xs text-gray-400"
      >
        <Home
          className={`h-6 w-6 ${homeActive ? iconActive : iconBase}`}
          strokeWidth={homeActive ? 2.25 : 2}
        />
        <span className={homeActive ? "text-white" : ""}>Home</span>
      </Link>

      <Link
        href="/books"
        className="flex min-w-[3.5rem] flex-col items-center gap-1 pt-1 text-xs text-gray-400"
      >
        <BookOpen
          className={`h-6 w-6 ${booksActive ? iconActive : iconBase}`}
          strokeWidth={booksActive ? 2.25 : 2}
        />
        <span className={booksActive ? "text-white" : ""}>Books</span>
      </Link>

      <div className="flex w-14 flex-col items-center justify-end">
        <button
          type="button"
          onClick={handleCreate}
          aria-label="Open create options"
          className={`-translate-y-6 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-r from-purple-500 to-blue-500 text-white shadow-[0_0_25px_rgba(139,92,246,0.6)] transition hover:scale-110 ${createActive ? "ring-2 ring-white/50" : ""}`}
        >
          <Plus className="h-7 w-7" strokeWidth={2} />
        </button>
        <span className="-mt-4 text-xs text-gray-500">Create</span>
      </div>

      <Link
        href="/communities"
        className="flex min-w-[3.5rem] flex-col items-center gap-1 pt-1 text-xs text-gray-400"
      >
        <Users
          className={`h-6 w-6 ${groupsActive ? iconActive : iconBase}`}
          strokeWidth={groupsActive ? 2.25 : 2}
        />
        <span className={groupsActive ? "text-white" : ""}>Groups</span>
      </Link>

      <Link
        href="/messages"
        className="flex min-w-[3.5rem] flex-col items-center gap-1 pt-1 text-xs text-gray-400"
      >
        <MessageCircle
          className={`h-6 w-6 ${chatActive ? iconActive : iconBase}`}
          strokeWidth={chatActive ? 2.25 : 2}
        />
        <span className={chatActive ? "text-white" : ""}>Chat</span>
      </Link>
    </nav>
  );
}

export { COMPOSE_EVENT, COMPOSE_KEY };
