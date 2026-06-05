import type { User } from "firebase/auth";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";

import { auth, db } from "@/src/lib/firebase";

const googleProvider = new GoogleAuthProvider();

/**
 * Upsert `users/{uid}`: full doc on first sign-in; light merge afterward (email / avatar).
 */
export async function ensureUserDocument(user: User): Promise<void> {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);

  const derivedName =
    user.displayName?.trim() ||
    user.email?.split("@")[0]?.trim() ||
    "User";

  const handle = derivedName.replace(/^@/, "").trim() || "User";

  if (!snap.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      email: user.email ?? "",
      username: handle,
      name: handle,
      avatar: user.photoURL ?? "",
      bio: "",
      createdAt: serverTimestamp(),
    });
    return;
  }

  const prev = snap.data() as { username?: string };
  await setDoc(
    ref,
    {
      ...(user.email ? { email: user.email } : {}),
      ...(user.photoURL ? { avatar: user.photoURL } : {}),
      ...(!prev.username?.trim() ? { username: handle } : {}),
    },
    { merge: true },
  );
}

/** Google popup — Firestore profile sync runs from `AuthProvider`. */
export async function signInWithGooglePopup(): Promise<User> {
  const { user } = await signInWithPopup(auth, googleProvider);
  return user;
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
): Promise<User> {
  const { user } = await signInWithEmailAndPassword(auth, email.trim(), password);
  return user;
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
): Promise<User> {
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
  return user;
}

export async function signOutEverywhere(): Promise<void> {
  await signOut(auth);
}
