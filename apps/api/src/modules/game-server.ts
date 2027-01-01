export interface GameServer {
  /** Opens a match room and returns its Colyseus room id. */
  createRoom: () => Promise<string>;
  /** Keeps a place for a player in a public room, and returns the Colyseus room id. */
  quickMatch: (playerId: string) => Promise<string>;
}

export function connectGameServer(baseUrl: string, serverSecret: string): GameServer {
  async function askForRoom(path: string, about: object = {}): Promise<string> {
    const response = await fetch(new URL(path, baseUrl), {
      method: "POST",
      headers: { authorization: `Bearer ${serverSecret}`, "content-type": "application/json" },
      body: JSON.stringify(about),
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
  }
  return {
    createRoom: () => askForRoom("/internal/rooms"),
    quickMatch: (playerId) => askForRoom("/internal/quick-match", { playerId }),
  };
}
