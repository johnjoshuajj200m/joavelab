"use client";

import { use, useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Legacy route — redirects to canonical add-chapter under the book.
 */
export default function LegacyCreateChapterRedirect({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const { bookId } = use(params);
  const router = useRouter();

  useEffect(() => {
    if (bookId) router.replace(`/book/${bookId}/add-chapter`);
  }, [bookId, router]);

  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-gray-400">
      Redirecting…
    </div>
  );
}
