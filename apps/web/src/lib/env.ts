/** Stops at once when an address is missing. Client libraries would quietly call a stranger's server instead. */
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export const API_URL = required("VITE_API_URL", import.meta.env.VITE_API_URL);
export const GAME_SERVER_URL = required("VITE_GAME_SERVER_URL", import.meta.env.VITE_GAME_SERVER_URL);
