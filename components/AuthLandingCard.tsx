"use client";

import Link from "next/link";
import type { ReactNode } from "react";

type AuthLandingCardProps = {
  title: string;
  children: ReactNode;
  footer: ReactNode;
};

/**
 * Wattpad-ish dark gradient card shared by `/login` and `/signup`.
 */
export default function AuthLandingCard({
  title,
  children,
  footer,
}: AuthLandingCardProps) {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] w-full max-w-md flex-col justify-center px-4 pb-16 pt-10 sm:pt-14">
      <div
        className="rounded-3xl border border-white/15 bg-white/[0.06] px-6 py-8 shadow-[0_0_40px_-8px_rgba(139,92,246,0.45)] backdrop-blur-2xl sm:px-8 sm:py-10"
      >
        <h1 className="text-center text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {title}
        </h1>
        <div className="mt-8 space-y-4">{children}</div>
        <div className="mt-8 border-t border-white/10 pt-6 text-center text-sm text-white/65">
          {footer}
        </div>
      </div>
      <Link
        href="/"
        className="mx-auto mt-8 text-xs font-medium text-white/45 transition hover:text-white/85"
      >
        ← Back to Feed
      </Link>
    </div>
  );
}
