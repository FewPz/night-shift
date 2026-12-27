import { JOIN_TOKEN_TTL_SECONDS } from "@night-shift/shared";
import {
  JOIN_TOKEN_ALGORITHM,
  JOIN_TOKEN_AUDIENCE,
  JOIN_TOKEN_ISSUER,
} from "@night-shift/shared/join-token";
import { jwtVerify } from "jose";

export interface JoinGrant {
  tokenId: string;
  playerId: string;
  roomId: string;
  name: string;
  /** Milliseconds since the epoch. */
  expiresAt: number;
}

export interface JoinTokenVerifier {
  /** Rejects forged, expired and already used tokens. */
  verify: (token: string) => Promise<JoinGrant>;
  /** Marks a token as used. Returns false when it already was. */
  consume: (grant: JoinGrant) => boolean;
}

export function createJoinTokenVerifier(secret: string): JoinTokenVerifier {
  const key = new TextEncoder().encode(secret);
  // In memory is enough: a match room, and so every use of its tokens, lives in this process.
  const used = new Map<string, number>();

  return {
    async verify(token) {
      const { payload } = await jwtVerify(token, key, {
        algorithms: [JOIN_TOKEN_ALGORITHM],
        issuer: JOIN_TOKEN_ISSUER,
        audience: JOIN_TOKEN_AUDIENCE,
        maxTokenAge: JOIN_TOKEN_TTL_SECONDS,
        requiredClaims: ["exp", "jti", "sub"],
      });
      const { jti, sub, exp, roomId, name } = payload;
      if (!jti || !sub || !exp || typeof roomId !== "string" || typeof name !== "string") {
        throw new Error("Join token is missing claims");
      }
      if (used.has(jti)) throw new Error("Join token was already used");
      return { tokenId: jti, playerId: sub, roomId, name, expiresAt: exp * 1000 };
    },

    consume({ tokenId, expiresAt }) {
      const now = Date.now();
      for (const [id, expiry] of used) if (expiry < now) used.delete(id);
      if (used.has(tokenId)) return false;
      used.set(tokenId, expiresAt);
      return true;
    },
  };
}
