import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";

import { db } from "@/src/lib/firebase";
import { markGroupMemberLastSeen } from "@/src/lib/groupMembers";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Invite codes are uppercase alphanumerics (ambiguous 0/O omitted). */
export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function generateInviteCode(length = 8): string {
  const n = Math.min(10, Math.max(6, length));
  let s = "";
  const cryptoObj = typeof globalThis.crypto !== "undefined" ? globalThis.crypto : undefined;
  for (let i = 0; i < n; i++) {
    const idx = cryptoObj
      ? cryptoObj.getRandomValues(new Uint32Array(1))[0]! % CODE_CHARS.length
      : Math.floor(Math.random() * CODE_CHARS.length);
    s += CODE_CHARS.charAt(idx);
  }
  return s;
}

async function inviteCodeTaken(code: string): Promise<boolean> {
  const q = query(
    collection(db, "groups"),
    where("inviteCode", "==", code),
    limit(1),
  );
  const snap = await getDocs(q);
  return !snap.empty;
}

/** Generate a fresh unique invite code (retries on collision). */
export async function allocateUniqueInviteCode(): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const len = attempt < 8 ? 8 : 10;
    const code = generateInviteCode(len);
    const taken = await inviteCodeTaken(code);
    if (!taken) return code;
  }
  return `${generateInviteCode(10)}${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

export type JoinableGroupSnap = {
  id: string;
  name: string;
  members: string[];
  inviteCode: string;
};

export async function findGroupByInviteCode(
  rawCode: string,
): Promise<JoinableGroupSnap | null> {
  const code = normalizeInviteCode(rawCode);
  if (code.length < 6) return null;

  const q = query(
    collection(db, "groups"),
    where("inviteCode", "==", code),
    limit(1),
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;

  const d = snap.docs[0]!;
  const data = d.data() as {
    name?: string;
    members?: string[];
    inviteCode?: string;
  };
  const inviteCodeStored = normalizeInviteCode(String(data.inviteCode ?? ""));
  return {
    id: d.id,
    name: data.name?.trim() || "Group",
    members: [...(data.members ?? [])],
    inviteCode: inviteCodeStored,
  };
}

/**
 * Ensures legacy groups have inviteCode + createdBy (runs from client when opening invite UI).
 */
export async function ensureGroupInviteFields(groupId: string, ownerFallbackUid?: string | null) {
  const ref = doc(db, "groups", groupId);
  const docSnap = await getDoc(ref);
  if (!docSnap.exists()) return null;

  const data = docSnap.data() as {
    inviteCode?: string;
    createdBy?: string;
    members?: string[];
    name?: string;
  };

  const updates: {
    inviteCode?: string;
    createdBy?: string;
    updatedAt?: ReturnType<typeof serverTimestamp>;
  } = {};
  let inviteCode = data.inviteCode ? normalizeInviteCode(String(data.inviteCode)) : "";

  if (!inviteCode) {
    inviteCode = await allocateUniqueInviteCode();
    updates.inviteCode = inviteCode;
  }

  const members = data.members ?? [];
  if (!data.createdBy) {
    const fallback = ownerFallbackUid ?? members[0];
    if (fallback) updates.createdBy = fallback;
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = serverTimestamp();
    await updateDoc(ref, updates);
  }

  return {
    id: groupId,
    inviteCode,
    name: data.name?.trim() || "Group",
  };
}

export async function joinGroupWithUser(groupId: string, userId: string) {
  const ref = doc(db, "groups", groupId);
  await updateDoc(ref, {
    members: arrayUnion(userId),
    updatedAt: serverTimestamp(),
  });
  await markGroupMemberLastSeen(userId, groupId);
}
