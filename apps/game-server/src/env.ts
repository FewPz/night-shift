function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

function requiredSecret(name: string): string {
  const secret = required(name);
  if (secret.length < 32) throw new Error(`${name} must be at least 32 characters`);
  return secret;
}

export function loadEnv() {
  const port = Number(required("GAME_SERVER_PORT"));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("GAME_SERVER_PORT must be a port number");
  }
  return {
    port,
    webOrigin: required("WEB_ORIGIN"),
    apiUrl: required("API_INTERNAL_URL"),
    joinTokenSecret: requiredSecret("JOIN_TOKEN_SECRET"),
    serverSecret: requiredSecret("SERVER_TO_SERVER_SECRET"),
  };
}
