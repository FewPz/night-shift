/** Wire format of the token the api signs and the game-server verifies. */
export const JOIN_TOKEN_ALGORITHM = "HS256";
export const JOIN_TOKEN_ISSUER = "night-shift-api";
export const JOIN_TOKEN_AUDIENCE = "night-shift-game-server";

/** Custom claims. The player id is the standard `sub` claim and the token id is `jti`. */
export interface JoinTokenClaims {
  roomId: string;
  name: string;
}
