import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Lets a request through only when it carries the server-to-server secret. */
export function requireServerSecret(secret: string): RequestHandler {
  const expected = digest(`Bearer ${secret}`);
  return (request, response, next) => {
    // Hashing first gives both sides the same length, which timingSafeEqual requires.
    if (timingSafeEqual(digest(request.headers.authorization ?? ""), expected)) next();
    else response.status(401).json({ error: "unauthorized" });
  };
}
