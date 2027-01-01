/**
 * What may be in the log. The values of a query come after its first line, and answers of the companies can have anything in
 * them, so only what tells the kind of problem is taken from those.
 */
export function wordsOf(about: unknown): string {
  if (typeof about === "string") return about.split("\n")[0]!.slice(0, 300);
  if (about instanceof Error) {
    const cause = about.cause ? ` (${wordsOf(about.cause)})` : "";
    return `${about.name}: ${wordsOf(about.message)}${cause}`;
  }
  if (typeof about !== "object" || about === null) return "";
  return ["providerId", "status", "statusText", "error", "error_description", "code"]
    .flatMap((key) => {
      const value = (about as Record<string, unknown>)[key];
      return typeof value === "string" || typeof value === "number" ? `${key}=${wordsOf(String(value))}` : [];
    })
    .join(" ");
}
