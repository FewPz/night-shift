import { JOIN_TOKEN_TTL_SECONDS } from "@night-shift/shared";
import {
  JOIN_TOKEN_ALGORITHM,
  JOIN_TOKEN_AUDIENCE,
  JOIN_TOKEN_ISSUER,
  type JoinTokenClaims,
} from "@night-shift/shared/join-token";
import { SignJWT } from "jose";
import type { Player } from "./sessions";

export function createJoinTokenSigner(secret: string) {
  const key = new TextEncoder().encode(secret);
  return (player: Player, gameRoomId: string): Promise<string> =>
    new SignJWT({ roomId: gameRoomId, name: player.name } satisfies JoinTokenClaims)
      .setProtectedHeader({ alg: JOIN_TOKEN_ALGORITHM })
      .setIssuer(JOIN_TOKEN_ISSUER)
      .setAudience(JOIN_TOKEN_AUDIENCE)
      .setSubject(player.id)
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime(`${JOIN_TOKEN_TTL_SECONDS}s`)
      .sign(key);
}
