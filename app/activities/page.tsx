"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import ActivityFeedCard from "@/components/ActivityFeedCard";
import { fetchActivitiesFeed } from "@/src/lib/fetchActivitiesFeed";
import type { ActivityFeedItem } from "@/src/lib/fetchActivitiesFeed";

export default function ActivitiesPage() {
  const [activities, setActivities] = useState<ActivityFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await fetchActivitiesFeed(20);
        if (!cancelled) setActivities(rows);
      } catch (e) {
        console.error("activities feed:", e);
        if (!cancelled) setError("Could not load activities.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-6 text-white sm:px-6">
      <Link
        href="/"
        className="mb-4 inline-block text-sm text-purple-300 transition hover:text-white"
      >
        ← Home
      </Link>

      <h1 className="text-xl font-semibold text-white">Activity</h1>

      {loading ? (
        <p className="mt-4 text-sm text-gray-400">Loading…</p>
      ) : error ? (
        <p className="mt-4 text-sm text-red-300/90">{error}</p>
      ) : activities.length === 0 ? (
        <p className="mt-4 text-sm text-gray-400">No activity yet.</p>
      ) : (
        <div className="mt-4">
          {activities.map((item) => (
            <ActivityFeedCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
