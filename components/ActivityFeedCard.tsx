"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import Avatar from "@/components/Avatar";
import type { ActivityFeedItem } from "@/src/lib/fetchActivitiesFeed";
import type { ActivityType } from "@/src/lib/activities";
import { formatTime } from "@/src/lib/formatTime";

function headerLine(type: ActivityType): string {
  switch (type) {
    case "reading_list_add":
      return "added a new story to a reading list";
    case "like":
      return "liked a book";
    case "follow":
      return "started following someone";
    case "comment":
      return "commented on a story";
  }
}

export default function ActivityFeedCard({ item }: { item: ActivityFeedItem }) {
  const hasBook = Boolean(item.bookId);
  const avatarSrc = item.userAvatar?.trim();
  const coverSrc = item.bookCover?.trim();
  const [coverBroken, setCoverBroken] = useState(false);

  useEffect(() => {
    setCoverBroken(false);
  }, [coverSrc]);

  const cardInner = (
    <>
      <div className="flex items-center gap-3 text-sm text-gray-300">
        <Avatar username={item.username} src={avatarSrc} size={32} />
        <span className="min-w-0 leading-snug">
          <b className="text-gray-200">{item.username}</b> {headerLine(item.type)}
        </span>
        <span className="ml-auto shrink-0 text-xs text-gray-500">
          {formatTime(item.createdAt)}
        </span>
      </div>

      {item.type === "reading_list_add" && item.listName ? (
        <div className="mt-2">
          <h3 className="font-semibold text-white">{item.listName}</h3>
        </div>
      ) : null}

      {hasBook ? (
        <div className="mt-3 flex gap-3">
          <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-linear-to-br from-purple-900/80 to-blue-950/90">
            {coverSrc && !coverBroken ? (
              <img
                src={coverSrc}
                alt=""
                className="h-full w-full object-cover"
                onError={() => setCoverBroken(true)}
              />
            ) : null}
          </div>

          <div className="min-w-0 flex-1">
            <p className="font-medium text-white">
              {item.bookTitle?.trim() || "Untitled"}
            </p>

            <p className="mt-0.5 text-xs text-gray-400">Tap to view</p>
          </div>
        </div>
      ) : null}
    </>
  );

  if (hasBook) {
    return (
      <Link
        href={`/book/${item.bookId}`}
        className="block border-b border-white/10 py-4 transition hover:bg-white/3"
      >
        {cardInner}
      </Link>
    );
  }

  return <div className="border-b border-white/10 py-4">{cardInner}</div>;
}
