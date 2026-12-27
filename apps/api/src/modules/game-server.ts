export interface GameServer {
  /** Opens a match room and returns its Colyseus room id. */
  createRoom: () => Promise<string>;
}

export function connectGameServer(baseUrl: string, serverSecret: string): GameServer {
  return {
    async createRoom() {
      const response = await fetch(new URL("/internal/rooms", baseUrl), {
        method: "POST",
        headers: { authorization: `Bearer ${serverSecret}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error(`Game server answered ${response.status}`);
      const body: unknown = await response.json();
      if (
        typeof body !== "object" ||
        body === null ||
        !("roomId" in body) ||
        typeof body.roomId !== "string"
      ) {
        throw new Error("Game server answered without a room id");
      }
      return body.roomId;
    },
  };
}
