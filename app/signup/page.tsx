import { Suspense } from "react";

import SignupClient from "@/app/signup/SignupClient";

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-sm text-white/60">
          Loading…
        </div>
      }
    >
      <SignupClient />
    </Suspense>
  );
}
