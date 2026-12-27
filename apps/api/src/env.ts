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

export const loadEnv = () => ({
  databaseUrl: required("DATABASE_URL"),
  port: requiredPort("API_PORT"),
  webOrigin: required("WEB_ORIGIN"),
});
