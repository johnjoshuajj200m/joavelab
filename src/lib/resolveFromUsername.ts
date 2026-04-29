import { doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";

/** Reads `username` from the Firestore `users/{uid}` document (not from auth/email). */
export async function resolveFromUsername(uid: string): Promise<string> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return `user_${uid.slice(0, 6)}`;
  const d = snap.data() as { username?: string };
  return d.username?.trim() || `user_${uid.slice(0, 6)}`;
}
