"use client";



import { useEffect, useRef } from "react";



import { useAuth } from "@/context/AuthContext";

import { auth } from "@/src/lib/firebase";

import { setOffline, setOnline } from "@/src/lib/presence";



/**

 * Keeps `users/{uid}` in sync globally (mounted from root layout only).

 */

export default function PresenceProvider() {

  const { user } = useAuth();

  const uid = user?.uid ?? null;

  const uidRef = useRef<string | null>(null);



  useEffect(() => {

    const handleOffline = () => {

      const id = uidRef.current ?? auth.currentUser?.uid;

      if (id) void setOffline(id);

    };



    window.addEventListener("beforeunload", handleOffline);

    window.addEventListener("pagehide", handleOffline);



    const onVisibility = () => {

      const id = uidRef.current ?? auth.currentUser?.uid;

      if (!id) return;

      if (document.visibilityState === "hidden") void setOffline(id);

      else void setOnline(id);

    };

    document.addEventListener("visibilitychange", onVisibility);



    return () => {

      handleOffline();

      window.removeEventListener("beforeunload", handleOffline);

      window.removeEventListener("pagehide", handleOffline);

      document.removeEventListener("visibilitychange", onVisibility);

    };

  }, []);



  useEffect(() => {

    const prev = uidRef.current;

    if (prev && !uid) {

      void setOffline(prev);

    }

    uidRef.current = uid;

    if (uid) {

      void setOnline(uid);

    }

  }, [uid]);



  return null;

}

