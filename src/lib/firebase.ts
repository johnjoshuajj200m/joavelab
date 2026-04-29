import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCIql3FhUYIy0lQ9VguWIXyqogwMTuepNk",
  authDomain: "joave-78d41.firebaseapp.com",
  projectId: "joave-78d41",
  storageBucket: "joave-78d41.firebasestorage.app",
  messagingSenderId: "390614526886",
  appId: "1:390614526886:web:7bbbc1fea027635626bd67",
  measurementId: "G-BE2WLFNW5S"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
