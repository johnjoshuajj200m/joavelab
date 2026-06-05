import { doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

import { db } from "@/src/lib/firebase";

export async function setOnline(uid: string) {
  if (!uid) return;
  try {
    await updateDoc(doc(db, "users", uid), {
      online: true,
      lastSeen: serverTimestamp(),
    });
  } catch {
    await setDoc(
      doc(db, "users", uid),
      { online: true, lastSeen: serverTimestamp() },
      { merge: true },
    );
  }
}

export async function setOffline(uid: string) {
  if (!uid) return;
  try {
    await updateDoc(doc(db, "users", uid), {
      online: false,
      lastSeen: serverTimestamp(),
    });
  } catch {
    await setDoc(
      doc(db, "users", uid),
      { online: false, lastSeen: serverTimestamp() },
      { merge: true },
    );
  }
}

/** Chat header subtitle from realtime `users/{peer}` snapshot data. */
export function formatLastSeen(
  user: { online?: boolean; lastSeen?: unknown } | null | undefined,
): string {
  if (!user?.lastSeen) return "offline";
  if (user.online === true) return "online";

  let tMs: number | null = null;
  const raw = user.lastSeen;
  if (raw != null && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    if (typeof o.toDate === "function") {
      try {
        const d = (o.toDate as () => Date)();
        if (d instanceof Date && !Number.isNaN(d.getTime())) tMs = d.getTime();
      } catch {
        return "offline";
      }
    } else if (typeof o.seconds === "number" && Number.isFinite(o.seconds)) {
      tMs = o.seconds * 1000;
    }
  }

  if (tMs == null) return "offline";

  const diff = Math.max(0, Date.now() - tMs);
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}
