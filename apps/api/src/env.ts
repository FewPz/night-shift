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

export const loadEnv = () => ({
  databaseUrl: required("DATABASE_URL"),
  port: requiredPort("API_PORT"),
  webOrigin: required("WEB_ORIGIN"),
  gameServerUrl: required("GAME_SERVER_INTERNAL_URL"),
  joinTokenSecret: requiredSecret("JOIN_TOKEN_SECRET"),
  serverSecret: requiredSecret("SERVER_TO_SERVER_SECRET"),
  secureCookies: process.env.NODE_ENV === "production",
});
