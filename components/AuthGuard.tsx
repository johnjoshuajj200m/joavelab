"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "@/context/AuthContext";
import { isAuthPage, isProtectedPath } from "@/lib/routeAuth";

/**
 * Redirects guests away from protected routes and signed-in users away from auth pages.
 */
export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;

    if (!user && isProtectedPath(pathname)) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    if (user && isAuthPage(pathname)) {
      router.replace("/books");
    }
  }, [loading, user, pathname, router]);

  if (loading && (isProtectedPath(pathname) || isAuthPage(pathname))) {
    return (
      <div className="flex min-h-[50vh] flex-1 items-center justify-center text-sm text-white/60">
        Loading…
      </div>
    );
  }

  if (!loading && !user && isProtectedPath(pathname)) {
    return (
      <div className="flex min-h-[50vh] flex-1 items-center justify-center text-sm text-white/60">
        Redirecting…
      </div>
    );
  }

  if (!loading && user && isAuthPage(pathname)) {
    return (
      <div className="flex min-h-[50vh] flex-1 items-center justify-center text-sm text-white/60">
        Redirecting…
      </div>
    );
  }

  return <>{children}</>;
}
