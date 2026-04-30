import { doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";

/** Reads `username` from the Firestore `users/{uid}` document (not from auth/email). */
export async function resolveFromUsername(uid: string): Promise<string> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return "User";
  const d = snap.data() as { username?: string };
  return d.username?.trim() || "User";
}
