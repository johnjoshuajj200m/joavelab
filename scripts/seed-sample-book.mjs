import { initializeApp } from "firebase/app";
import {
  collection,
  doc,
  serverTimestamp,
  setDoc,
  terminate,
  writeBatch,
} from "firebase/firestore";
import { getFirestore } from "firebase/firestore";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing ${name}. Run with --env-file=.env or set it in shell.`);
  }
  return value;
}

const firebaseConfig = {
  apiKey: required("NEXT_PUBLIC_FIREBASE_API_KEY"),
  authDomain: required("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN"),
  projectId: required("NEXT_PUBLIC_FIREBASE_PROJECT_ID"),
  storageBucket: required("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET"),
  messagingSenderId: required("NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID"),
  appId: required("NEXT_PUBLIC_FIREBASE_APP_ID"),
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const bookId = "in-love-with-the-unseen";
const bookRef = doc(db, "books", bookId);

await setDoc(
  bookRef,
  {
    title: "In Love With The Unseen",
    description:
      "A young man from Jos moves to Lagos for school and finds himself caught between fear, identity, and love in a city that never sleeps. In a place where people hide who they are, he meets someone who changes everything.",
    coverUrl: "https://images.unsplash.com/photo-1520975922284-9e0ce827d1d4",
    authorId: "test_user",
    viewsCount: 120,
    likesCount: 45,
    libraryCount: 12,
    createdAt: serverTimestamp(),
  },
  { merge: true },
);

const chapters = [
  {
    id: "chapter-1-arrival-in-lagos",
    title: "Arrival in Lagos",
    content:
      "The bus from Jos arrived before sunrise. Lagos didn’t feel like a place, it felt like pressure. Noise, heat, movement everywhere...",
    order: 1,
  },
  {
    id: "chapter-2-the-boy-in-the-lecture-hall",
    title: "The Boy in the Lecture Hall",
    content:
      "He noticed him before he realized why. It wasn’t just the way he looked, it was the way he didn’t try to be seen...",
    order: 2,
  },
  {
    id: "chapter-3-what-you-dont-say",
    title: "What You Don’t Say",
    content:
      "Some feelings don’t come with words. They come with silence, eye contact, and moments you pretend didn’t happen...",
    order: 3,
  },
];

const batch = writeBatch(db);
for (const chapter of chapters) {
  const chapterRef = doc(collection(bookRef, "chapters"), chapter.id);
  batch.set(
    chapterRef,
    {
      title: chapter.title,
      content: chapter.content,
      order: chapter.order,
      createdAt: serverTimestamp(),
    },
    { merge: true },
  );
}
await batch.commit();
await terminate(db);

console.log(`Seeded book ${bookId} with ${chapters.length} chapters.`);
