export function handleSnapshotError(error: unknown) {
  const name =
    typeof error === "object" && error && "name" in error
      ? String((error as { name?: unknown }).name ?? "")
      : "";

  if (name === "AbortError") return;
  console.error("Firestore snapshot error:", error);
}
