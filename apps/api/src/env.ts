import { type LoginSettings, PROVIDERS } from "./modules/login";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

function requiredPort(name: string): number {
  const port = Number(required(name));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be a port number`);
  }
  return port;
}

function requiredSecret(name: string): string {
  const secret = required(name);
  if (secret.length < 32) throw new Error(`${name} must be at least 32 characters`);
  return secret;
}

/**
 * The keys for the login. It is an extra, so nothing that is missing here keeps the game from starting: the button of that company
 * is not there, and `problems` says why if somebody has begun to fill it in. As soon as somebody can log in, everybody has to, unless
 * LOGIN_REQUIRED is "false".
 */
export function readLogin(
  env: Record<string, string | undefined>,
  place: Pick<LoginSettings, "origin" | "isBehindProxy">,
): { login?: LoginSettings; problems: string[] } {
  const wanted = env.LOGIN_REQUIRED?.trim().toLowerCase();
  const problems: string[] = [];
  /** Otherwise nobody could play until somebody notices that a key is missing. */
  const withoutLogin = () => {
    if (wanted === "true") problems.push("LOGIN_REQUIRED is ignored, because nobody can log in: everybody plays as a guest");
    return { problems };
  };
  const providers: LoginSettings["providers"] = {};
  for (const provider of PROVIDERS) {
    const name = provider.toUpperCase();
    const [clientId, clientSecret] = [env[`${name}_CLIENT_ID`]?.trim(), env[`${name}_CLIENT_SECRET`]?.trim()];
    if (clientId && clientSecret) providers[provider] = { clientId, clientSecret };
    else if (clientId || clientSecret) {
      problems.push(`nobody can log in with ${provider}: ${name}_CLIENT_${clientId ? "SECRET" : "ID"} is missing`);
    }
  }
  if (Object.keys(providers).length === 0) return withoutLogin();
  const secret = env.BETTER_AUTH_SECRET ?? "";
  if (secret.length < 32) {
    problems.push("nobody can log in at all: BETTER_AUTH_SECRET is missing or has less than 32 characters");
    return withoutLogin();
  }
  return { login: { secret, providers, isRequired: wanted !== "false", ...place }, problems };
}

export function loadEnv() {
  const [port, webOrigin] = [requiredPort("API_PORT"), required("WEB_ORIGIN")];
  // Caddy is in front of it then, and the page and the api have one address.
  const isLive = process.env.NODE_ENV === "production";
  return {
    databaseUrl: required("DATABASE_URL"),
    port,
    webOrigin,
    gameServerUrl: required("GAME_SERVER_INTERNAL_URL"),
    joinTokenSecret: requiredSecret("JOIN_TOKEN_SECRET"),
    serverSecret: requiredSecret("SERVER_TO_SERVER_SECRET"),
    secureCookies: isLive,
    ...readLogin(process.env, { origin: isLive ? webOrigin : `http://localhost:${port}`, isBehindProxy: isLive }),
  };
}
