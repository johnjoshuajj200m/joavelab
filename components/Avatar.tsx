"use client";

import { useCallback, useEffect, useState } from "react";

function letterFromUsername(username: string): string {
  const u = username.replace(/^@/, "").trim();
  if (!u) return "?";
  return u.charAt(0).toUpperCase();
}

export type AvatarProps = {
  src?: string | null;
  username: string;
  size?: number;
  className?: string;
  alt?: string;
};

/**
 * Profile image with gradient + first-letter fallback on empty URL or load error.
 */
export default function Avatar({
  src,
  username,
  size = 40,
  className = "",
  alt = "",
}: AvatarProps) {
  const [broken, setBroken] = useState(false);
  const trimmed = typeof src === "string" ? src.trim() : "";
  const showImage = trimmed.length > 0 && !broken;
  const s = Math.round(Math.max(20, Math.min(size, 200)));

  useEffect(() => {
    setBroken(false);
  }, [trimmed]);

  const onError = useCallback(() => {
    setBroken(true);
  }, []);

  const boxStyle = {
    width: s,
    height: s,
    minWidth: s,
    minHeight: s,
  } as const;

  const fontPx = Math.max(11, Math.min(Math.round(s * 0.42), 44));

  if (!showImage) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-linear-to-br from-purple-500 to-blue-600 font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] ring-2 ring-white/10 ${className}`}
        style={{ ...boxStyle, fontSize: fontPx }}
        title={username}
        aria-label={username}
      >
        {letterFromUsername(username)}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 overflow-hidden rounded-full ring-2 ring-white/10 ${className}`}
      style={boxStyle}
      title={username}
    >
      <img
        src={trimmed}
        alt={alt || username}
        onError={onError}
        className="h-full w-full object-cover"
        style={boxStyle}
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}
