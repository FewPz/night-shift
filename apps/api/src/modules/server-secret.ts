import { timingSafeEqual } from "node:crypto";

const digest = (value: string) => new Bun.CryptoHasher("sha256").update(value).digest();

/** Tells whether the `authorization` of a request has the server-to-server secret in it. */
export function createServerCheck(secret: string) {
  const expected = digest(`Bearer ${secret}`);
  // Hashing first gives both sides the same length, which timingSafeEqual requires.
  return (authorization = ""): boolean => timingSafeEqual(digest(authorization), expected);
}
