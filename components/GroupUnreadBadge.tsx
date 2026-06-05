"use client";

import { useGroupUnreadCount } from "@/src/lib/useGroupUnreadCount";

type GroupUnreadBadgeProps = {
  userId: string;
  groupId: string;
  /** Pulse animation while unread count &gt; 0 */
  animated?: boolean;
};

export default function GroupUnreadBadge({
  userId,
  groupId,
  animated = false,
}: GroupUnreadBadgeProps) {
  const count = useGroupUnreadCount(userId, groupId);

  if (count <= 0) return null;

  const label = count >= 100 ? "99+" : String(count);

  return (
    <span
      className={
        animated
          ? "inline-flex min-w-[1.375rem] animate-pulse rounded-full bg-linear-to-r from-purple-500 to-blue-500 px-1.5 py-0.5 text-center text-[11px] font-bold text-white shadow-[0_0_10px_rgba(139,92,246,0.45)]"
          : "inline-flex min-w-[1.375rem] rounded-full bg-linear-to-r from-purple-500 to-blue-500 px-1.5 py-0.5 text-center text-[11px] font-bold text-white shadow-[0_0_10px_rgba(139,92,246,0.45)]"
      }
    >
      {label}
    </span>
  );
}
