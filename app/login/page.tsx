import { Suspense } from "react";

import LoginClient from "@/app/login/LoginClient";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-sm text-white/60">
          Loading…
        </div>
      }
    >
      <LoginClient />
    </Suspense>
  );
}
