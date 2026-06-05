import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";

import { db } from "@/src/lib/firebase";

export const getOrCreateCommunityChat = async (
  communityId: string,
  name: string,
): Promise<string> => {
  const ref = doc(db, "communityChats", communityId);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    await setDoc(ref, {
      name,
      createdAt: serverTimestamp(),
      members: [],
    });
  }

  return communityId;
};
